import { BaseEngine, eventId } from "../core";
import type { FaceEngine, FaceFrame } from "../face/face-engine";
import { headPose } from "../eye-tracking/features";
import { FaceGestureDetector, defaultFaceGestureConfig, type FaceGesture, type FaceGestureConfig, type FaceGestureEmit, type FaceSample } from "./face-gesture-detector";

import type { SmartAction } from "../actions/smart-actions";
import type { ToolAction } from "../gaze-tools/settings";

export type FaceAction = "none" | "click" | "back" | "forward" | "scroll-down" | "scroll-up" | "pause-tracking" | SmartAction | ToolAction;

export type FaceMapping = Record<Exclude<FaceGesture, "face-lost" | "face-found">, FaceAction>;

/** Conservative defaults: nod down/up scrolls, turn left goes back. Mouth open/smile do nothing until chosen. */
export const defaultFaceMapping: FaceMapping = {
  "head-up": "scroll-up",
  "head-down": "scroll-down",
  "head-left": "back",
  "head-right": "none",
  "tilt-left": "none",
  "tilt-right": "none",
  "mouth-open": "none",
  smile: "none",
};

export interface FaceMovementConfig {
  face: FaceEngine;
  detector?: Partial<FaceGestureConfig>;
  mapping?: Partial<FaceMapping>;
}

export interface FacePoseReading {
  t: number;
  face: boolean;
  offsets: { yaw: number; pitch: number; roll: number } | null;
  jawOpen: number;
  smile: number;
}

type Extra = { gesture: FaceGestureEmit; pose: FacePoseReading };

export class FaceMovementEngine extends BaseEngine<FaceMovementConfig, Extra> {
  private detector = new FaceGestureDetector();
  private mapping: FaceMapping = { ...defaultFaceMapping };
  private unsub: (() => void) | null = null;

  constructor() {
    super("face-move");
  }

  protected override async onInit(c: FaceMovementConfig) {
    this.detector.cfg = { ...defaultFaceGestureConfig, ...c.detector, enabled: { ...defaultFaceGestureConfig.enabled, ...c.detector?.enabled } };
    this.mapping = { ...defaultFaceMapping, ...c.mapping };
  }

  protected override async onStart() {
    this.detector.recenter();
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
    return { detail: { neutralCaptured: !!this.detector.getNeutral() } };
  }

  recenter() {
    this.detector.recenter();
  }

  setDetectorConfig(p: Partial<FaceGestureConfig>) {
    this.detector.cfg = { ...this.detector.cfg, ...p, enabled: { ...this.detector.cfg.enabled, ...p.enabled } };
  }

  setMapping(m: Partial<FaceMapping>) {
    this.mapping = { ...this.mapping, ...m };
  }

  onGesture(fn: (g: FaceGestureEmit) => void) {
    return this.emitter.on("gesture", fn as never);
  }

  onPose(fn: (p: FacePoseReading) => void) {
    return this.emitter.on("pose", fn as never);
  }

  private handle(f: FaceFrame) {
    if (this.state !== "running") return;
    const pose = headPose(f.matrix);
    const b = f.blendshapes;
    const s: FaceSample = {
      t: f.timestamp,
      face: f.faceDetected,
      ...pose,
      jawOpen: b.jawOpen ?? 0,
      smile: ((b.mouthSmileLeft ?? 0) + (b.mouthSmileRight ?? 0)) / 2,
    };
    this.emitter.emit("pose", { t: s.t, face: s.face, offsets: f.faceDetected ? this.detector.offsets(s) : null, jawOpen: s.jawOpen, smile: s.smile } as never);
    for (const g of this.detector.update(s)) {
      this.emitter.emit("gesture", g as never);
      if (g.gesture === "face-lost" || g.gesture === "face-found") {
        this.emitter.emit("event", { id: eventId(), source: "face", action: g.gesture, confidence: 1, timestamp: g.t, metadata: { gesture: g.gesture } } as never);
        continue;
      }
      const action = this.mapping[g.gesture];
      if (!action || action === "none") continue;
      this.emitter.emit("event", {
        id: eventId(),
        source: "face",
        action,
        confidence: Math.min(1, 0.6 + (g.strength - 1)),
        timestamp: g.t,
        metadata: { gesture: g.gesture, strength: g.strength },
      } as never);
    }
  }
}
