import { BaseEngine, eventId } from "../core";
import type { FaceEngine, FaceFrame } from "../face/face-engine";
import { headPose } from "../eye-tracking/features";
import { BlinkDetector, defaultBlinkConfig, type BlinkConfig, type BlinkEmit, type BlinkGesture } from "./blink-detector";

import type { SmartAction } from "../actions/smart-actions";
import type { ToolAction } from "../gaze-tools/settings";

export type BlinkAction = "none" | "click" | "back" | "forward" | "scroll-down" | "scroll-up" | "pause-tracking" | "sos" | SmartAction | ToolAction;

export interface BlinkEngineConfig {
  face: FaceEngine;
  detector?: Partial<BlinkConfig>;
  /** Gesture → action. Natural blinks can never be mapped. */
  mapping?: Partial<Record<Exclude<BlinkGesture, "natural-blink">, BlinkAction>>;
  /** Max head rotation (radians) for reliable blink reading. */
  maxYaw?: number;
  maxPitch?: number;
}

/** Safe defaults: only closing both eyes twice clicks; everything else is off until the user turns it on. */
export const defaultBlinkMapping: Record<Exclude<BlinkGesture, "natural-blink">, BlinkAction> = {
  "long-blink": "none",
  "double-blink": "click",
  "very-long-closure": "none",
  "wink-left": "none",
  "wink-right": "none",
};

/**
 * Settings saved before the double blink became the click: move the click over, unless the person had
 * given the double blink another job.
 */
export function moveClickToDoubleBlink<T extends string>(long: T | undefined, double: T | undefined) {
  if ((double ?? "none") !== "none") return { long, double };
  return { long: long === undefined || long === "click" ? ("none" as T) : long, double: "click" as T };
}

export interface BlinkSignal {
  t: number;
  left: number;
  right: number;
  reliable: boolean;
  lids?: boolean;
  frontal?: boolean;
  /** Score at which this person's eyes currently count as closed */
  closeAt?: number;
  reason?: "no-face" | "head-turned" | "looking-down";
}

type BlinkExtra = { gesture: BlinkEmit; signal: BlinkSignal };

/**
 * Reads eye closure from MediaPipe blendshapes, filters unreliable frames, and turns
 * deliberate patterns into InteractionEvents (source "blink").
 */
export class BlinkEngine extends BaseEngine<BlinkEngineConfig, BlinkExtra> {
  private detector = new BlinkDetector();
  private unsub: (() => void) | null = null;
  private mapping = { ...defaultBlinkMapping };
  private lastRate = 0;
  /** Usual head position. A tablet on the lap sees every face from below; that is not a turned head. */
  private usual: { yaw: number; pitch: number } | null = null;
  private lastT = 0;
  private downSince: number | null = null;
  /** A real closure is in progress */
  private closing = false;

  constructor() {
    super("blink");
  }

  protected override async onInit(c: BlinkEngineConfig) {
    this.detector.cfg = { ...defaultBlinkConfig, ...c.detector };
    this.mapping = { ...defaultBlinkMapping, ...c.mapping };
  }

  protected override async onStart() {
    this.detector.reset();
    this.usual = null;
    this.downSince = null;
    this.unsub?.();
    this.unsub = this.config.face.onFrame((f) => this.handle(f));
  }

  protected override async onStop() {
    this.unsub?.();
    this.unsub = null;
  }

  protected override async onDispose() {
    this.unsub?.();
  }

  protected override statusDetail() {
    const b = this.detector.baselines();
    return { detail: { blinksPerMinute: this.lastRate, baselineLeft: Math.round(b.left * 100) / 100, baselineRight: Math.round(b.right * 100) / 100 } };
  }

  setDetectorConfig(p: Partial<BlinkConfig>) {
    this.detector.cfg = { ...this.detector.cfg, ...p };
  }

  getDetectorConfig() {
    return this.detector.cfg;
  }

  setMapping(m: Partial<Record<Exclude<BlinkGesture, "natural-blink">, BlinkAction>>) {
    this.mapping = { ...this.mapping, ...m };
  }

  getMapping() {
    return { ...this.mapping };
  }

  onGesture(fn: (g: BlinkEmit) => void) {
    return this.emitter.on("gesture", fn as never);
  }

  onSignal(fn: (s: BlinkSignal) => void) {
    return this.emitter.on("signal", fn as never);
  }

  private handle(f: FaceFrame) {
    if (this.state !== "running") return;
    const sig = this.signal(f);
    this.emitter.emit("signal", sig as never);
    for (const g of this.detector.update(sig)) {
      this.emitter.emit("gesture", g as never);
      if (g.gesture === "natural-blink") continue;
      const action = this.mapping[g.gesture];
      if (!action || action === "none") continue;
      this.emitter.emit("event", {
        id: eventId(),
        source: "blink",
        action,
        confidence: g.confidence,
        timestamp: g.t,
        metadata: { gesture: g.gesture, durationMs: Math.round(g.durationMs) },
      } as never);
    }
    const rate = this.detector.blinkRate(f.timestamp);
    if (rate !== this.lastRate) {
      this.lastRate = rate;
      this.emitStatus();
    }
  }

  private signal(f: FaceFrame): BlinkSignal {
    const t = f.timestamp;
    if (!f.faceDetected) return { t, left: 0, right: 0, reliable: false, reason: "no-face" };
    const b = f.blendshapes;
    const left = b.eyeBlinkLeft ?? 0;
    const right = b.eyeBlinkRight ?? 0;
    const closeAt = this.detector.closeAt();
    const pose = headPose(f.matrix);
    const usual = (this.usual ??= { yaw: clamp(pose.yaw, 0.3), pitch: clamp(pose.pitch, 0.3) });
    const k = 1 - Math.exp(-Math.min(Math.max(t - this.lastT, 0), 200) / 8000);
    this.lastT = t;
    usual.yaw = clamp(usual.yaw + (pose.yaw - usual.yaw) * k, 0.3);
    usual.pitch = clamp(usual.pitch + (pose.pitch - usual.pitch) * k, 0.3);
    const yaw = Math.abs(pose.yaw - usual.yaw);
    if (yaw > (this.config.maxYaw ?? 0.5) || Math.abs(pose.pitch - usual.pitch) > (this.config.maxPitch ?? 0.45)) {
      return { t, left, right, closeAt, reliable: false, reason: "head-turned" };
    }
    // Looking far down lowers the lids and mimics a closure, but closing the eyes also reads as looking down.
    // Someone who was looking down first, or whose lids aren't fully shut, is looking down.
    const down = Math.min(b.eyeLookDownLeft ?? 0, b.eyeLookDownRight ?? 0) > 0.65;
    const shut = this.detector.shut(left, right);
    if (!down) this.downSince = null;
    else if (!shut) this.downSince ??= t;
    if (down && (!shut || (this.downSince !== null && t - this.downSince > 150 && !this.closing))) {
      return { t, left, right, closeAt, reliable: false, lids: true, reason: "looking-down" };
    }
    this.closing = shut;
    return { t, left, right, closeAt, reliable: true, frontal: Math.abs(pose.yaw) < 0.35 };
  }
}

const clamp = (v: number, max: number) => Math.min(Math.max(v, -max), max);
