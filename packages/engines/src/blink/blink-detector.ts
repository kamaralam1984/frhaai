/**
 * Pure blink-pattern detector (no DOM, no MediaPipe) so it can be unit-tested with
 * synthetic signals. Feed it per-frame eye-closure scores; it emits gestures.
 */

export type BlinkGesture =
  | "natural-blink" // short closure of both eyes — informational only, never an action by default
  | "double-blink"
  | "long-blink"
  | "very-long-closure"
  | "wink-left" // subject's left eye
  | "wink-right";

export interface BlinkConfig {
  /** Closure score above which an eye counts as closed, relative to the open-eye baseline (0..1 of remaining range). */
  closeLevel: number;
  /** Re-open level (hysteresis), relative like closeLevel. Must be < closeLevel. */
  openLevel: number;
  /** Closures shorter than this are noise. */
  minBlinkMs: number;
  /** Both-eye closure at least this long = long blink. Natural blinks are ~100–400 ms. */
  longBlinkMs: number;
  /** Closures longer than this become "very-long-closure" (e.g. emergency gesture, rest). */
  veryLongMs: number;
  /** Two natural blinks within this window = double blink. */
  doubleWindowMs: number;
  /** One eye closed, the other clearly open, for at least this long = wink. */
  winkMs: number;
  /** Minimum time between two emitted action gestures. */
  cooldownMs: number;
}

export const defaultBlinkConfig: BlinkConfig = {
  closeLevel: 0.5,
  openLevel: 0.3,
  minBlinkMs: 50,
  longBlinkMs: 700,
  veryLongMs: 2500,
  doubleWindowMs: 550,
  winkMs: 300,
  cooldownMs: 900,
};

export interface BlinkSample {
  t: number;
  /** Closure 0 (open) … 1 (closed) for each eye */
  left: number;
  right: number;
  /** false when face lost / head turned too far / looking down — frame is ignored for gestures */
  reliable: boolean;
}

export interface BlinkEmit {
  gesture: BlinkGesture;
  t: number;
  durationMs: number;
  /** 0..1 how clearly the pattern matched */
  confidence: number;
}

type EyeState = { closed: boolean; since: number };

export class BlinkDetector {
  private L: EyeState = { closed: false, since: 0 };
  private R: EyeState = { closed: false, since: 0 };
  private bothSince: number | null = null;
  private longFired = false;
  private veryLongFired = false;
  private winkFired = false;
  private lastNatural = -Infinity;
  private lastAction = -Infinity;
  private baseL = 0.1;
  private baseR = 0.1;
  private naturalTimes: number[] = [];

  constructor(public cfg: BlinkConfig = defaultBlinkConfig) {}

  reset() {
    this.L = { closed: false, since: 0 };
    this.R = { closed: false, since: 0 };
    this.bothSince = null;
    this.longFired = this.veryLongFired = this.winkFired = false;
  }

  /** Natural blinks per minute over the last 60 s (informational). */
  blinkRate(now: number) {
    this.naturalTimes = this.naturalTimes.filter((t) => now - t < 60_000);
    return this.naturalTimes.length;
  }

  baselines() {
    return { left: this.baseL, right: this.baseR };
  }

  private thresholds(base: number) {
    const range = 1 - base;
    return { close: base + range * this.cfg.closeLevel, open: base + range * this.cfg.openLevel };
  }

  private canAct(t: number) {
    return t - this.lastAction >= this.cfg.cooldownMs;
  }

  private act(out: BlinkEmit[], e: BlinkEmit) {
    if (!this.canAct(e.t)) return;
    this.lastAction = e.t;
    out.push(e);
  }

  update(s: BlinkSample): BlinkEmit[] {
    const out: BlinkEmit[] = [];
    if (!s.reliable) {
      // Don't let unreliable frames create or finish gestures.
      this.reset();
      return out;
    }
    // Slowly adapt the open-eye baseline while eyes are open (narrow eyes have higher resting scores).
    if (!this.L.closed && !this.R.closed) {
      if (s.left < 0.45) this.baseL += (s.left - this.baseL) * 0.02;
      if (s.right < 0.45) this.baseR += (s.right - this.baseR) * 0.02;
    }
    const tl = this.thresholds(this.baseL);
    const tr = this.thresholds(this.baseR);

    const step = (eye: EyeState, v: number, th: { close: number; open: number }) => {
      if (!eye.closed && v >= th.close) return { closed: true, since: s.t };
      if (eye.closed && v <= th.open) return { closed: false, since: s.t };
      return eye;
    };
    const prevBoth = this.L.closed && this.R.closed;
    this.L = step(this.L, s.left, tl);
    this.R = step(this.R, s.right, tr);
    const both = this.L.closed && this.R.closed;

    // ---- both-eye closure ----
    if (both && !prevBoth) {
      this.bothSince = s.t;
      this.longFired = this.veryLongFired = false;
    }
    if (both && this.bothSince !== null) {
      const d = s.t - this.bothSince;
      if (!this.longFired && d >= this.cfg.longBlinkMs) {
        this.longFired = true;
        this.act(out, { gesture: "long-blink", t: s.t, durationMs: d, confidence: 1 });
      }
      if (!this.veryLongFired && d >= this.cfg.veryLongMs) {
        this.veryLongFired = true;
        this.lastAction = -Infinity; // always allow the very-long gesture
        this.act(out, { gesture: "very-long-closure", t: s.t, durationMs: d, confidence: 1 });
      }
    }
    if (!both && prevBoth && this.bothSince !== null) {
      const d = s.t - this.bothSince;
      this.bothSince = null;
      if (d >= this.cfg.minBlinkMs && d < this.cfg.longBlinkMs) {
        this.naturalTimes.push(s.t);
        out.push({ gesture: "natural-blink", t: s.t, durationMs: d, confidence: 1 });
        if (s.t - this.lastNatural <= this.cfg.doubleWindowMs) {
          this.lastNatural = -Infinity;
          this.act(out, { gesture: "double-blink", t: s.t, durationMs: d, confidence: 0.9 });
        } else {
          this.lastNatural = s.t;
        }
      }
    }

    // ---- winks: one eye closed while the other is clearly open ----
    const clearlyOpenL = s.left <= tl.open;
    const clearlyOpenR = s.right <= tr.open;
    const winkL = this.L.closed && !this.R.closed && clearlyOpenR;
    const winkR = this.R.closed && !this.L.closed && clearlyOpenL;
    if (!winkL && !winkR) this.winkFired = false;
    if (!this.winkFired && (winkL || winkR)) {
      const since = winkL ? this.L.since : this.R.since;
      const d = s.t - since;
      if (d >= this.cfg.winkMs) {
        this.winkFired = true;
        const other = winkL ? s.right : s.left;
        this.act(out, { gesture: winkL ? "wink-left" : "wink-right", t: s.t, durationMs: d, confidence: Math.max(0, 1 - other * 1.5) });
      }
    }
    return out;
  }
}
