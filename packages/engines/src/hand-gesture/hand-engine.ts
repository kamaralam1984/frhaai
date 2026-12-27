import type { GestureRecognizer, GestureRecognizerResult } from "@mediapipe/tasks-vision";
import { BaseEngine, RateMeter, eventId, type EngineError } from "../core";
import { HandGestureDetector, defaultHandGestureConfig, type HandGesture, type HandGestureConfig, type HandGestureEmit } from "./hand-gesture-detector";

import type { SmartAction } from "../actions/smart-actions";

export type HandAction = "none" | "click" | "back" | "forward" | "scroll-down" | "scroll-up" | "pause-tracking" | "stop" | SmartAction;

export type HandMapping = Record<HandGesture, HandAction>;

/** Defaults: thumbs-up confirms, open palm pauses, swipes navigate. Others off. */
export const defaultHandMapping: HandMapping = {
  "open-palm": "pause-tracking",
  "closed-fist": "none",
  "pointing-up": "scroll-up",
  "thumb-up": "click",
  "thumb-down": "none",
  victory: "scroll-down",
  "i-love-you": "none",
  "swipe-left": "back",
  "swipe-right": "forward",
};

export interface HandEngineConfig {
  wasmBaseUrl: string;
  modelUrl: string;
  video: HTMLVideoElement;
  /** Lower than face tracking to save CPU on ordinary laptops (default 12). */
  maxFps?: number;
  delegate?: "GPU" | "CPU";
  detector?: Partial<HandGestureConfig>;
  mapping?: Partial<HandMapping>;
}

export interface HandFrame {
  t: number;
  hand: boolean;
  label?: string;
  score?: number;
  handedness?: string;
  /** 21 landmarks normalised 0..1 (unmirrored) */
  landmarks: { x: number; y: number }[];
}

type Extra = { gesture: HandGestureEmit; frame: HandFrame };

export class HandGestureEngine extends BaseEngine<HandEngineConfig, Extra> {
  private recognizer: GestureRecognizer | null = null;
  private detector = new HandGestureDetector();
  private mapping: HandMapping = { ...defaultHandMapping };
  private raf: number | null = null;
  private lastRun = 0;
  private lastVideoTime = -1;
  private meter = new RateMeter(2000);
  private delegate: "GPU" | "CPU" = "GPU";
  private lastStatus = 0;

  constructor() {
    super("hand");
  }

  protected override async onInit(c: HandEngineConfig) {
    this.detector.cfg = { ...defaultHandGestureConfig, ...c.detector, enabled: { ...defaultHandGestureConfig.enabled, ...c.detector?.enabled } };
    this.mapping = { ...defaultHandMapping, ...c.mapping };
    const vision = await import("@mediapipe/tasks-vision");
    let fileset;
    try {
      fileset = await vision.FilesetResolver.forVisionTasks(c.wasmBaseUrl);
    } catch (err) {
      throw handError("WasmLoadFailed", `Could not load the vision runtime (${(err as Error).message}).`);
    }
    const create = (delegate: "GPU" | "CPU") =>
      vision.GestureRecognizer.createFromOptions(fileset, { baseOptions: { modelAssetPath: c.modelUrl, delegate }, runningMode: "VIDEO", numHands: 1 });
    try {
      this.recognizer = await create(c.delegate ?? "GPU");
      this.delegate = c.delegate ?? "GPU";
    } catch {
      try {
        this.recognizer = await create("CPU");
        this.delegate = "CPU";
      } catch (err) {
        throw handError("ModelLoadFailed", `The hand model could not be loaded (${(err as Error).message}).`);
      }
    }
  }

  protected override async onStart() {
    if (!this.recognizer) throw handError("NotInitialised", "Hand engine is not initialised.");
    this.detector.reset();
    this.meter.reset();
    this.loop();
  }

  protected override async onStop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  protected override onPause() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  protected override onResume() {
    this.loop();
  }

  protected override async onDispose() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.recognizer?.close();
    this.recognizer = null;
  }

  protected override statusDetail() {
    return {
      fps: this.state === "running" ? this.meter.fps : undefined,
      latencyMs: this.state === "running" ? this.meter.latencyMs : undefined,
      detail: { delegate: this.delegate, current: this.detector.getCurrent() ?? "none" },
    };
  }

  setDetectorConfig(p: Partial<HandGestureConfig>) {
    this.detector.cfg = { ...this.detector.cfg, ...p, enabled: { ...this.detector.cfg.enabled, ...p.enabled } };
  }

  setMapping(m: Partial<HandMapping>) {
    this.mapping = { ...this.mapping, ...m };
  }

  onGesture(fn: (g: HandGestureEmit) => void) {
    return this.emitter.on("gesture", fn as never);
  }

  onFrame(fn: (f: HandFrame) => void) {
    return this.emitter.on("frame", fn as never);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (this.state !== "running" || !this.recognizer) return;
    const v = this.config.video;
    const now = performance.now();
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime || now - this.lastRun < 1000 / (this.config.maxFps ?? 12)) return;
    this.lastVideoTime = v.currentTime;
    this.lastRun = now;
    let res: GestureRecognizerResult;
    const t0 = performance.now();
    try {
      res = this.recognizer.recognizeForVideo(v, now);
    } catch (err) {
      this.fail(handError("InferenceFailed", (err as Error).message));
      return;
    }
    this.meter.tick(now, performance.now() - t0);
    this.handle(res, now);
    if (now - this.lastStatus > 800) {
      this.lastStatus = now;
      this.emitStatus();
    }
  };

  private handle(res: GestureRecognizerResult, t: number) {
    const lm = res.landmarks?.[0];
    const top = res.gestures?.[0]?.[0];
    const frame: HandFrame = {
      t,
      hand: !!lm,
      label: top?.categoryName,
      score: top?.score,
      handedness: res.handedness?.[0]?.[0]?.categoryName,
      landmarks: lm ? lm.map((p) => ({ x: p.x, y: p.y })) : [],
    };
    this.emitter.emit("frame", frame as never);
    const emits = this.detector.update({ t, hand: frame.hand, label: frame.label, score: frame.score, wrist: lm?.[0] ? { x: lm[0].x, y: lm[0].y } : undefined });
    for (const g of emits) {
      this.emitter.emit("gesture", g as never);
      const action = this.mapping[g.gesture];
      if (!action || action === "none") continue;
      this.emitter.emit("event", { id: eventId(), source: "hand", action, confidence: g.confidence, timestamp: g.t, metadata: { gesture: g.gesture } } as never);
    }
  }
}

function handError(code: string, message: string): EngineError {
  return { code, message, recoverable: true };
}
