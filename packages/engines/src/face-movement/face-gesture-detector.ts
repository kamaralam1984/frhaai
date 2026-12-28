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

type Pose = { yaw: number; pitch: number; roll: number };
type Neutral = Pose & { jaw: number; smile: number };
type Row = Neutral & { t: number };

/** Once a gesture has started it lasts until it falls below this share of its threshold. */
const RELEASE = 0.75;
/** Another movement has to be this much stronger to take over from the one in progress. */
const TAKEOVER = 1.25;
/** Holding a new position this long and this still means the person sits differently now. */
const SETTLE_MS = 6000;
const SETTLE_DEG = 4;

export class FaceGestureDetector {
  private neutral: Neutral | null = null;
  private neutralBuf: Row[] = [];
  /** Neutral before the last posture change. Going back to it is not a gesture. */
  private previous: Neutral | null = null;
  private still: { from: Pose; since: number } | null = null;
  private smooth: Row | null = null;
  private active: { g: Candidate; since: number; fired: boolean } | null = null;
  private lastAction = -Infinity;
  private needNeutral = false;
  private lastFaceAt = -Infinity;
  private lost = false;

  constructor(public cfg: FaceGestureConfig = defaultFaceGestureConfig) {}

  /** Re-capture neutral pose from the next ~0.5 s of steady frames. */
  recenter() {
    this.neutral = this.previous = this.smooth = this.still = null;
    this.neutralBuf = [];
    this.active = null;
    this.needNeutral = false;
  }

  getNeutral() {
    return this.neutral;
  }

  /** Current offsets from neutral in degrees (for UI meters). */
  offsets(s: FaceSample) {
    return this.neutral ? degrees(s, this.neutral) : null;
  }

  /** Neutral comes from half a second of holding still, not from whatever the head did when the camera started. */
  private capture(s: FaceSample) {
    this.neutralBuf.push({ t: s.t, yaw: s.yaw, pitch: s.pitch, roll: s.roll, jaw: s.jawOpen, smile: s.smile });
    const waited = s.t - this.neutralBuf[0]!.t;
    const recent = this.neutralBuf.filter((p) => s.t - p.t <= 550);
    if (waited < 450 || recent.length < 5) return;
    const spread = (k: "yaw" | "pitch" | "roll") => (Math.max(...recent.map((p) => p[k])) - Math.min(...recent.map((p) => p[k]))) / DEG;
    // People who can't keep their head still get the average position after a few seconds.
    const restless = Math.max(spread("yaw"), spread("pitch"), spread("roll")) > 5;
    if (restless && waited < 3000) return;
    const from = restless ? this.neutralBuf : recent;
    const med = (k: keyof Neutral) => from.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(from.length / 2)]!;
    this.neutral = { yaw: med("yaw"), pitch: med("pitch"), roll: med("roll"), jaw: Math.min(med("jaw"), 0.4), smile: Math.min(med("smile"), 0.4) };
    this.neutralBuf = [];
  }

  update(s: FaceSample): FaceGestureEmit[] {
    const out: FaceGestureEmit[] = [];
    if (!s.face) {
      if (!this.lost && s.t - this.lastFaceAt > this.cfg.faceLostMs && this.lastFaceAt > -Infinity) {
        this.lost = true;
        out.push({ gesture: "face-lost", t: s.t, strength: 1 });
      }
      // A turned head can hide the face for a frame or two; keep the gesture going.
      if (s.t - this.lastFaceAt > 200) this.active = this.smooth = this.still = null;
      return out;
    }
    if (this.lost) {
      this.lost = false;
      out.push({ gesture: "face-found", t: s.t, strength: 1 });
    }
    this.lastFaceAt = s.t;

    if (!this.neutral) {
      this.capture(s);
      return out;
    }

    // Light smoothing (~60 ms): jitter around the threshold must not restart the hold.
    const last = this.smooth;
    const a = last ? 1 - Math.exp(-Math.max(s.t - last.t, 1) / 60) : 1;
    const mix = (from: number | undefined, to: number) => (from === undefined ? to : from + (to - from) * a);
    const p: Row = { t: s.t, yaw: mix(last?.yaw, s.yaw), pitch: mix(last?.pitch, s.pitch), roll: mix(last?.roll, s.roll), jaw: mix(last?.jaw, s.jawOpen), smile: mix(last?.smile, s.smile) };
    const dt = last ? Math.min(s.t - last.t, 200) : 0;
    this.smooth = p;

    if (this.previous && this.isNear(p, this.previous) && !this.isNear(p, this.neutral)) {
      [this.neutral, this.previous] = [this.previous, this.neutral];
      this.active = null;
    }
    const n = this.neutral;
    const d = degrees(p, n);
    const c = this.cfg;
    // Expressions count from this person's resting face.
    const jaw = (p.jaw - n.jaw) / (1 - n.jaw);
    const smile = (p.smile - n.smile) / (1 - n.smile);

    // Video is not mirrored: a turn to the user's left shows as negative yaw in MediaPipe's frame.
    const strength: Record<Candidate, number> = {
      "head-left": -d.yaw / c.yawDeg,
      "head-right": d.yaw / c.yawDeg,
      "head-up": -d.pitch / c.pitchDeg,
      "head-down": d.pitch / c.pitchDeg,
      "tilt-left": d.roll / c.rollDeg,
      "tilt-right": -d.roll / c.rollDeg,
      "mouth-open": jaw / c.mouthOpen,
      smile: smile / c.smile,
    };

    if (this.isNear(p, n)) {
      this.needNeutral = false;
      this.still = null;
      // Follow slow slumping, so the dead zone stays centred on how the person sits now.
      const k = 1 - Math.exp(-dt / 15_000);
      for (const key of ["yaw", "pitch", "roll"] as const) n[key] += (p[key] - n[key]) * k;
    } else {
      this.adoptPosture(p);
    }

    let best: Candidate | null = null;
    for (const g of Object.keys(strength) as Candidate[]) {
      if (c.enabled[g] && strength[g] >= 1 && (!best || strength[g] > strength[best])) best = g;
    }
    const held = this.active;
    if (held && c.enabled[held.g] && strength[held.g] >= RELEASE && (!best || strength[best] < strength[held.g] * TAKEOVER)) best = held.g;
    if (!best) {
      this.active = null;
      return out;
    }
    if (!this.active || this.active.g !== best) this.active = { g: best, since: s.t, fired: false };
    if (!this.active.fired && !this.needNeutral && s.t - this.active.since >= c.holdMs && s.t - this.lastAction >= c.cooldownMs) {
      this.active.fired = true;
      this.lastAction = s.t;
      this.needNeutral = true;
      out.push({ gesture: best, t: s.t, strength: Math.round(Math.max(1, strength[best]) * 100) / 100 });
    }
    return out;
  }

  /** Head well inside the dead zone and no expression. */
  private isNear(p: Neutral, n: Neutral) {
    const d = degrees(p, n);
    const c = this.cfg;
    return Math.abs(d.yaw) < c.yawDeg * 0.5 && Math.abs(d.pitch) < c.pitchDeg * 0.5 && Math.abs(d.roll) < c.rollDeg * 0.5 && (p.jaw - n.jaw) / (1 - n.jaw) < c.mouthOpen * 0.6 && (p.smile - n.smile) / (1 - n.smile) < c.smile * 0.7;
  }

  private adoptPosture(p: Row) {
    if (this.still) {
      const d = degrees(p, this.still.from);
      if (Math.max(Math.abs(d.yaw), Math.abs(d.pitch), Math.abs(d.roll)) > SETTLE_DEG) this.still = null;
    }
    this.still ??= { from: { yaw: p.yaw, pitch: p.pitch, roll: p.roll }, since: p.t };
    if (p.t - this.still.since < SETTLE_MS) return;
    this.previous = this.neutral;
    this.neutral = { ...this.neutral!, yaw: p.yaw, pitch: p.pitch, roll: p.roll };
    this.still = this.active = null;
  }
}

function degrees(p: Pose, n: Pose) {
  return { yaw: (p.yaw - n.yaw) / DEG, pitch: (p.pitch - n.pitch) / DEG, roll: (p.roll - n.roll) / DEG };
}

export interface MovementRange {
  left: number;
  right: number;
  up: number;
  down: number;
  tiltLeft: number;
  tiltRight: number;
}

/**
 * Thresholds that fit how far someone can comfortably move (degrees). The weaker side decides, so
 * both directions are reachable; directions the person didn't use keep their current value.
 */
export function fitThresholds(m: MovementRange, current: Pick<FaceGestureConfig, "yawDeg" | "pitchDeg" | "rollDeg">) {
  const fit = (a: number, b: number, now: number, min: number, max: number) => {
    const used = [a, b].filter((v) => v >= min / 0.6);
    return used.length ? Math.round(Math.min(max, Math.max(min, Math.min(...used) * 0.6))) : now;
  };
  return {
    yawDeg: fit(m.left, m.right, current.yawDeg, 8, 30),
    pitchDeg: fit(m.up, m.down, current.pitchDeg, 6, 25),
    rollDeg: fit(m.tiltLeft, m.tiltRight, current.rollDeg, 8, 28),
  };
}
