/**
 * Head and facial gesture detector. Pure logic: feed pose + blendshape samples, get gestures.
 * Gestures are measured relative to the user's neutral pose (captured at start or on demand),
 * require holding past a dead zone, and need a return to neutral before repeating.
 */

export type FaceGesture =
  | "head-up"
  | "head-down"
  | "head-left" // user's left
  | "head-right"
  | "tilt-left"
  | "tilt-right"
  | "mouth-open"
  | "smile"
  | "face-lost"
  | "face-found";

export interface FaceGestureConfig {
  /** Degrees beyond neutral to count as a gesture */
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  /** Blendshape level 0..1 */
  mouthOpen: number;
  smile: number;
  /** Gesture must be held this long */
  holdMs: number;
  cooldownMs: number;
  /** Face missing this long → face-lost */
  faceLostMs: number;
  enabled: Record<Exclude<FaceGesture, "face-lost" | "face-found">, boolean>;
}

export const defaultFaceGestureConfig: FaceGestureConfig = {
  yawDeg: 18,
  pitchDeg: 14,
  rollDeg: 16,
  mouthOpen: 0.55,
  smile: 0.6,
  holdMs: 350,
  cooldownMs: 900,
  faceLostMs: 2000,
  enabled: {
    "head-up": true,
    "head-down": true,
    "head-left": true,
    "head-right": true,
    "tilt-left": false,
    "tilt-right": false,
    "mouth-open": true,
    smile: false,
  },
};

export interface FaceSample {
  t: number;
  face: boolean;
  /** radians */
  yaw: number;
  pitch: number;
  roll: number;
  jawOpen: number;
  smile: number;
}

export interface FaceGestureEmit {
  gesture: FaceGesture;
  t: number;
  /** how far past the threshold (1 = exactly at threshold) */
  strength: number;
}

const DEG = Math.PI / 180;

type Candidate = Exclude<FaceGesture, "face-lost" | "face-found">;

export class FaceGestureDetector {
  private neutral: { yaw: number; pitch: number; roll: number } | null = null;
  private neutralBuf: { yaw: number; pitch: number; roll: number }[] = [];
  private active: { g: Candidate; since: number; fired: boolean } | null = null;
  private lastAction = -Infinity;
  private needNeutral = false;
  private lastFaceAt = -Infinity;
  private lost = false;

  constructor(public cfg: FaceGestureConfig = defaultFaceGestureConfig) {}

  /** Re-capture neutral pose from the next ~0.5 s of frames. */
  recenter() {
    this.neutral = null;
    this.neutralBuf = [];
    this.active = null;
  }

  getNeutral() {
    return this.neutral;
  }

  /** Current offsets from neutral in degrees (for UI meters). */
  offsets(s: FaceSample) {
    if (!this.neutral) return null;
    return {
      yaw: (s.yaw - this.neutral.yaw) / DEG,
      pitch: (s.pitch - this.neutral.pitch) / DEG,
      roll: (s.roll - this.neutral.roll) / DEG,
    };
  }

  update(s: FaceSample): FaceGestureEmit[] {
    const out: FaceGestureEmit[] = [];
    if (!s.face) {
      if (!this.lost && s.t - this.lastFaceAt > this.cfg.faceLostMs && this.lastFaceAt > -Infinity) {
        this.lost = true;
        out.push({ gesture: "face-lost", t: s.t, strength: 1 });
      }
      this.active = null;
      return out;
    }
    if (this.lost) {
      this.lost = false;
      out.push({ gesture: "face-found", t: s.t, strength: 1 });
    }
    this.lastFaceAt = s.t;

    if (!this.neutral) {
      this.neutralBuf.push({ yaw: s.yaw, pitch: s.pitch, roll: s.roll });
      if (this.neutralBuf.length >= 15) {
        const med = (k: "yaw" | "pitch" | "roll") => {
          const v = this.neutralBuf.map((p) => p[k]).sort((a, b) => a - b);
          return v[Math.floor(v.length / 2)]!;
        };
        this.neutral = { yaw: med("yaw"), pitch: med("pitch"), roll: med("roll") };
      }
      return out;
    }

    const dy = (s.yaw - this.neutral.yaw) / DEG;
    const dp = (s.pitch - this.neutral.pitch) / DEG;
    const dr = (s.roll - this.neutral.roll) / DEG;
    const c = this.cfg;

    // Pick the strongest candidate past its threshold.
    const cands: { g: Candidate; k: number }[] = [];
    // Video is not mirrored: a turn to the user's left shows as negative yaw in MediaPipe's frame.
    if (dy <= -c.yawDeg) cands.push({ g: "head-left", k: -dy / c.yawDeg });
    if (dy >= c.yawDeg) cands.push({ g: "head-right", k: dy / c.yawDeg });
    if (dp <= -c.pitchDeg) cands.push({ g: "head-up", k: -dp / c.pitchDeg });
    if (dp >= c.pitchDeg) cands.push({ g: "head-down", k: dp / c.pitchDeg });
    if (dr >= c.rollDeg) cands.push({ g: "tilt-left", k: dr / c.rollDeg });
    if (dr <= -c.rollDeg) cands.push({ g: "tilt-right", k: -dr / c.rollDeg });
    if (s.jawOpen >= c.mouthOpen) cands.push({ g: "mouth-open", k: s.jawOpen / c.mouthOpen });
    if (s.smile >= c.smile) cands.push({ g: "smile", k: s.smile / c.smile });
    const enabledCands = cands.filter((x) => c.enabled[x.g]).sort((a, b) => b.k - a.k);
    const best = enabledCands[0];

    // Return-to-neutral: all head offsets well inside the dead zone and no expression.
    const nearNeutral = Math.abs(dy) < c.yawDeg * 0.5 && Math.abs(dp) < c.pitchDeg * 0.5 && Math.abs(dr) < c.rollDeg * 0.5 && s.jawOpen < c.mouthOpen * 0.6 && s.smile < c.smile * 0.7;
    if (nearNeutral) this.needNeutral = false;

    if (!best) {
      this.active = null;
      return out;
    }
    if (!this.active || this.active.g !== best.g) this.active = { g: best.g, since: s.t, fired: false };
    if (!this.active.fired && !this.needNeutral && s.t - this.active.since >= c.holdMs && s.t - this.lastAction >= c.cooldownMs) {
      this.active.fired = true;
      this.lastAction = s.t;
      this.needNeutral = true;
      out.push({ gesture: best.g, t: s.t, strength: Math.round(best.k * 100) / 100 });
    }
    return out;
  }
}
