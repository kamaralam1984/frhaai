import { BaseEngine, RateMeter } from "../core";
import type { FaceEngine, FaceFrame } from "../face/face-engine";
import { MedianFilter2D, OneEuro2D, gazeFilterParams } from "../math/one-euro";
import { predict, type CalibrationModel } from "./calibration";
import { extractGazeFeatures, type GazeFeatures } from "./features";

export interface EyeEngineConfig {
  face: FaceEngine;
  model: CalibrationModel | null;
  /** 0 (very smooth, more lag) … 1 (very responsive, more jitter) */
  responsiveness?: number;
}

export interface GazePoint {
  /** Viewport CSS pixels, smoothed */
  x: number;
  y: number;
  /** Unsmoothed model output */
  rawX: number;
  rawY: number;
  /** 0..1: face present, eyes open, head near calibrated pose */
  confidence: number;
  timestamp: number;
  eyesClosed: boolean;
}

export type GazeDirection = "left" | "right" | "up" | "down" | "center";

type EyeExtra = { gaze: GazePoint; features: GazeFeatures; direction: GazeDirection };

/**
 * Turns face frames into screen gaze points using a per-user calibration model.
 * Without a model it still emits raw features (used by the calibration screen) and
 * a coarse eye direction, but no screen coordinates.
 */
export class EyeTrackingEngine extends BaseEngine<EyeEngineConfig, EyeExtra> {
  private unsub: (() => void) | null = null;
  private filter = new OneEuro2D();
  private spikes = new MedianFilter2D(5);
  private meter = new RateMeter(1500);
  private lastConfidence = 0;
  private lastDirection: GazeDirection = "center";
  private lastEmit = 0;

  constructor() {
    super("eye");
  }

  protected override async onInit(config: EyeEngineConfig): Promise<void> {
    this.applyResponsiveness(config.responsiveness ?? 0.5);
  }

  protected override async onStart(): Promise<void> {
    this.unsub?.();
    this.unsub = this.config.face.onFrame((f) => this.handle(f));
    this.filter.reset();
    this.spikes.reset();
    this.meter.reset();
  }

  protected override async onStop(): Promise<void> {
    this.unsub?.();
    this.unsub = null;
  }

  protected override async onDispose(): Promise<void> {
    this.unsub?.();
    this.unsub = null;
  }

  protected override statusDetail() {
    return {
      fps: this.state === "running" ? this.meter.fps : undefined,
      detail: {
        calibrated: !!this.config?.model,
        confidence: Math.round(this.lastConfidence * 100) / 100,
        quality: this.config?.model?.validation?.rating ?? "unvalidated",
      },
    };
  }

  setModel(model: CalibrationModel | null) {
    this.config = { ...this.config, model };
    this.filter.reset();
    this.spikes.reset();
    this.emitStatus();
  }

  getModel() {
    return this.config?.model ?? null;
  }

  setResponsiveness(r: number) {
    this.config = { ...this.config, responsiveness: r };
    this.applyResponsiveness(r);
  }

  onGaze(fn: (g: GazePoint) => void) {
    return this.emitter.on("gaze", fn as never);
  }

  onFeatures(fn: (f: GazeFeatures) => void) {
    return this.emitter.on("features", fn as never);
  }

  onDirection(fn: (d: GazeDirection) => void) {
    return this.emitter.on("direction", fn as never);
  }

  private applyResponsiveness(r: number) {
    const p = gazeFilterParams(r);
    this.filter.set(p.minCutoff, p.beta);
  }

  private handle(frame: FaceFrame) {
    if (this.state !== "running") return;
    const f = extractGazeFeatures(frame);
    if (!f) {
      this.lastConfidence = 0;
      return;
    }
    this.emitter.emit("features", f as never);
    this.updateDirection(f);

    const model = this.config.model;
    if (!model) return;
    const raw = predict(model, f);
    const eyesClosed = f.blink > (model.closedAt ?? 0.5);
    const confidence = this.confidence(f, model, eyesClosed);
    this.lastConfidence = confidence;
    // Hold the cursor still while eyes are closed (blinks shouldn't fling it).
    if (eyesClosed) return;
    const med = this.spikes.filter(raw.x, raw.y);
    const sm = this.filter.filter(med.x, med.y, frame.timestamp);
    const w = model.screen.width;
    const h = model.screen.height;
    const g: GazePoint = {
      x: Math.min(Math.max(sm.x, 0), w),
      y: Math.min(Math.max(sm.y, 0), h),
      rawX: raw.x,
      rawY: raw.y,
      confidence,
      timestamp: frame.timestamp,
      eyesClosed,
    };
    this.meter.tick(frame.timestamp);
    this.emitter.emit("gaze", g as never);
    if (frame.timestamp - this.lastEmit > 1000) {
      this.lastEmit = frame.timestamp;
      this.emitStatus();
    }
  }

  private confidence(f: GazeFeatures, m: CalibrationModel, eyesClosed: boolean) {
    if (eyesClosed) return 0;
    // `min`: someone who kept perfectly still while calibrating must still be allowed normal small movements.
    const out = (v: number, [lo, hi]: [number, number], pad: number, min: number) => {
      const d = v < lo ? lo - v : v > hi ? v - hi : 0;
      return Math.min(d / Math.max((hi - lo) * pad, min), 1);
    };
    const penalty = Math.max(out(f.yaw, m.pose.yaw, 1, 0.2), out(f.pitch, m.pose.pitch, 1, 0.2), out(f.scale, m.pose.scale, 1.5, 0.03));
    return Math.max(0, 1 - penalty) * (1 - Math.min(f.blink, 0.5));
  }

  /** Coarse direction without calibration (useful for simple left/right/up/down commands). */
  private updateDirection(f: GazeFeatures) {
    const h = (f.hL + f.hR) / 2;
    const v = (f.vL + f.vR) / 2;
    let d: GazeDirection = "center";
    if (h < 0.4) d = "left";
    else if (h > 0.6) d = "right";
    else if (v < -0.06) d = "up";
    else if (v > 0.05) d = "down";
    // image is unmirrored: subject looking to their right appears as iris moving image-left
    if (d === "left") d = "right";
    else if (d === "right") d = "left";
    if (d !== this.lastDirection) {
      this.lastDirection = d;
      this.emitter.emit("direction", d as never);
    }
  }
}
