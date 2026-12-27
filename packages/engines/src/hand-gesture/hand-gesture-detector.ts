/**
 * Smooths per-frame hand-gesture classifications into stable gestures and detects swipes
 * from wrist motion. Pure logic for unit testing.
 */

export type HandGesture =
  | "open-palm"
  | "closed-fist"
  | "pointing-up"
  | "thumb-up"
  | "thumb-down"
  | "victory" // two fingers
  | "i-love-you"
  | "swipe-left" // from the user's point of view
  | "swipe-right";

export const RECOGNIZER_LABELS: Record<string, HandGesture | undefined> = {
  Open_Palm: "open-palm",
  Closed_Fist: "closed-fist",
  Pointing_Up: "pointing-up",
  Thumb_Up: "thumb-up",
  Thumb_Down: "thumb-down",
  Victory: "victory",
  ILoveYou: "i-love-you",
};

export interface HandGestureConfig {
  /** Minimum classifier score */
  minScore: number;
  /** Consecutive agreeing frames required */
  stableFrames: number;
  cooldownMs: number;
  /** Swipe: minimum horizontal travel (fraction of frame width) within swipeWindowMs */
  swipeDistance: number;
  swipeWindowMs: number;
  /** Max vertical drift allowed during a swipe (fraction of frame height) */
  swipeMaxDrift: number;
  enabled: Record<HandGesture, boolean>;
}

export const defaultHandGestureConfig: HandGestureConfig = {
  minScore: 0.6,
  stableFrames: 4,
  cooldownMs: 1000,
  swipeDistance: 0.28,
  swipeWindowMs: 450,
  swipeMaxDrift: 0.15,
  enabled: {
    "open-palm": true,
    "closed-fist": true,
    "pointing-up": true,
    "thumb-up": true,
    "thumb-down": true,
    victory: true,
    "i-love-you": false,
    "swipe-left": true,
    "swipe-right": true,
  },
};

export interface HandSample {
  t: number;
  hand: boolean;
  /** Top classifier label (MediaPipe category name) and score */
  label?: string;
  score?: number;
  /** Wrist position normalised 0..1 in the unmirrored video frame */
  wrist?: { x: number; y: number };
}

export interface HandGestureEmit {
  gesture: HandGesture;
  t: number;
  confidence: number;
}

export class HandGestureDetector {
  private run: { g: HandGesture; n: number; score: number } | null = null;
  private current: HandGesture | null = null;
  private lastAction = -Infinity;
  private track: { t: number; x: number; y: number }[] = [];

  constructor(public cfg: HandGestureConfig = defaultHandGestureConfig) {}

  reset() {
    this.run = null;
    this.current = null;
    this.track = [];
  }

  getCurrent() {
    return this.current;
  }

  private emit(out: HandGestureEmit[], g: HandGesture, t: number, confidence: number) {
    if (!this.cfg.enabled[g] || t - this.lastAction < this.cfg.cooldownMs) return;
    this.lastAction = t;
    out.push({ gesture: g, t, confidence });
  }

  update(s: HandSample): HandGestureEmit[] {
    const out: HandGestureEmit[] = [];
    if (!s.hand) {
      this.reset();
      return out;
    }

    // ---- swipe from wrist motion ----
    if (s.wrist) {
      this.track.push({ t: s.t, x: s.wrist.x, y: s.wrist.y });
      while (this.track.length && s.t - this.track[0]!.t > this.cfg.swipeWindowMs) this.track.shift();
      if (this.track.length >= 3) {
        const first = this.track[0]!;
        const dx = s.wrist.x - first.x;
        const ys = this.track.map((p) => p.y);
        const drift = Math.max(...ys) - Math.min(...ys);
        if (Math.abs(dx) >= this.cfg.swipeDistance && drift <= this.cfg.swipeMaxDrift) {
          // Unmirrored frame: the user's hand moving to their right appears to move left (x decreases).
          const g: HandGesture = dx < 0 ? "swipe-right" : "swipe-left";
          this.emit(out, g, s.t, Math.min(1, Math.abs(dx) / (this.cfg.swipeDistance * 1.5)));
          this.track = [];
          this.run = null;
          return out;
        }
      }
    }

    // ---- static poses ----
    const g = s.label ? RECOGNIZER_LABELS[s.label] : undefined;
    if (!g || (s.score ?? 0) < this.cfg.minScore) {
      this.run = null;
      this.current = null;
      return out;
    }
    if (this.run && this.run.g === g) {
      this.run.n++;
      this.run.score = Math.max(this.run.score, s.score ?? 0);
    } else {
      this.run = { g, n: 1, score: s.score ?? 0 };
    }
    if (this.run.n === this.cfg.stableFrames && this.current !== g) {
      this.current = g;
      this.emit(out, g, s.t, this.run.score);
    }
    return out;
  }
}
