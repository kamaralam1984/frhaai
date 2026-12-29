import { BaseEngine, RateMeter } from "../core";
import type { FaceEngine, FaceFrame } from "../face/face-engine";
import { GazeStabilizer } from "../math/gaze-stabilizer";
import { facingAway, predict, type CalibrationModel } from "./calibration";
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
  /** Smoothed but not limited to the calibrated window: the page may reach further now (full screen) */
  freeX: number;
  freeY: number;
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
 * The frames just before and after a blink have half-covered irises and read as a glance downwards.
 * Skips frames while the lids move fast and briefly after the eyes open again.
 */
export class BlinkGuard {
  private last: { blink: number; t: number } | null = null;
  private closedAt = -Infinity;
  private holdSince: number | null = null;

  hold(blink: number, closed: boolean, t: number): boolean {
    const speed = this.last ? Math.abs(blink - this.last.blink) / Math.max((t - this.last.t) / 1000, 1e-3) : 0;
    this.last = { blink, t };
    if (closed) {
      this.closedAt = t;
      this.holdSince = null;
      return true;
    }
    if (speed <= 4 && t - this.closedAt >= 80) {
      this.holdSince = null;
      return false;
    }
    // Never for long: with a noisy eyelid signal the pointer must keep working.
    this.holdSince ??= t;
    return t - this.holdSince < 200;
  }

  reset() {
    this.last = null;
    this.closedAt = -Infinity;
    this.holdSince = null;
  }
}

/**
 * Turns face frames into screen gaze points using a per-user calibration model.
 * Without a model it still emits raw features (used by the calibration screen) and
 * a coarse eye direction, but no screen coordinates.
 */
export class EyeTrackingEngine extends BaseEngine<EyeEngineConfig, EyeExtra> {
  private unsub: (() => void) | null = null;
  private filter = new GazeStabilizer();
  private lids = new BlinkGuard();
  private meter = new RateMeter(1500);
  private lastConfidence = 0;
  private lastDirection: GazeDirection = "center";
  private lastEmit = 0;

  constructor() {
    super("eye");
  }

  protected override async onInit(config: EyeEngineConfig): Promise<void> {
    this.filter.setResponsiveness(config.responsiveness ?? 0.5);
  }

  protected override async onStart(): Promise<void> {
    this.unsub?.();
    this.unsub = this.config.face.onFrame((f) => this.handle(f));
    this.filter.reset();
    this.lids.reset();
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
    this.emitStatus();
  }

  /**
   * A confirmed click shows how far off the gaze was. Move a small part of the way each time, so the
   * pointer follows slow changes in posture without one wrong click upsetting it.
   */
  nudge(dx: number, dy: number) {
    const m = this.config?.model;
    if (!m || !Number.isFinite(dx + dy)) return null;
    const part = (d: number) => Math.min(Math.max(d * 0.15, -15), 15);
    const offset = { x: (m.offset?.x ?? 0) + part(dx), y: (m.offset?.y ?? 0) + part(dy) };
    this.config = { ...this.config, model: { ...m, offset } };
    return this.config.model;
  }

  getModel() {
    return this.config?.model ?? null;
  }

  setResponsiveness(r: number) {
    this.config = { ...this.config, responsiveness: r };
    this.filter.setResponsiveness(r);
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
    const confidence = facingAway(model, f) ? 0 : this.confidence(f, model, eyesClosed);
    this.lastConfidence = confidence;
    // Hold the cursor still while the eyes are closed or the lids are on their way (blinks shouldn't fling it).
    if (this.lids.hold(f.blink, eyesClosed, frame.timestamp)) return;
    const sm = this.filter.filter(raw.x, raw.y, frame.timestamp);
    const w = model.screen.width;
    const h = model.screen.height;
    const g: GazePoint = {
      x: Math.min(Math.max(sm.x, 0), w),
      y: Math.min(Math.max(sm.y, 0), h),
      freeX: sm.x,
      freeY: sm.y,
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
    // Lids drop when looking down. Only count them when they get close to this person's closed level,
    // otherwise the bottom of the screen always looks untrustworthy and stops responding.
    const lids = f.blink / (m.closedAt ?? 0.5);
    return Math.max(0, 1 - penalty) * (1 - 0.5 * Math.min(Math.max((lids - 0.7) / 0.3, 0), 1));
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
