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
  /** Two natural blinks within this window = double blink. A slow second closure gets extra time. */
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
  doubleWindowMs: 600,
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
  /** false when the head is turned enough to hide part of one eye: no winks then */
  frontal?: boolean;
  /** The lids can be read although `reliable` is false (looking down): enough for quick blinks, not for long ones */
  lids?: boolean;
}

export interface BlinkEmit {
  gesture: BlinkGesture;
  t: number;
  durationMs: number;
  /** 0..1 how clearly the pattern matched */
  confidence: number;
  /** When the eyes first closed for this gesture (for a double blink: the first of the two) */
  startedAt?: number;
}

type EyeState = { closed: boolean; since: number };

const quantile = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(q * v.length))]!;

/** How far this person's lid score travels, learned while they use it. */
class EyeRange {
  base = 0.1;
  private peaks: number[] = [];
  private first: number[] | null = [];

  /** Score → 0 (this eye open) … 1 (this eye shut) */
  norm(v: number) {
    return (v - this.base) / this.range();
  }

  /** Score at a normalised level (for drawing the threshold) */
  at(level: number) {
    return this.base + level * this.range();
  }

  private range() {
    // Some lids, glasses or cameras never read as fully closed. Trust that only after several blinks, and
    // never go below half the scale: a glance downwards must not start to look like a closure.
    const peak = this.peaks.length >= 5 ? quantile(this.peaks, 0.8) : 1;
    return Math.max(Math.min(peak, 1) - this.base, Math.min(0.5, 1 - this.base));
  }

  /** The first moments set the resting level directly, so narrow or drooping eyes work from the start. */
  starting(v: number) {
    if (!this.first) return false;
    this.first.push(v);
    if (this.first.length < 12) return true;
    this.base = Math.min(quantile(this.first, 0.3), 0.6);
    this.first = null;
    return false;
  }

  rest(v: number) {
    if (this.norm(v) < 0.35) this.base += (v - this.base) * (v < this.base ? 0.08 : 0.02);
  }

  blinked(peak: number) {
    this.peaks.push(peak);
    if (this.peaks.length > 12) this.peaks.shift();
  }
}

/**
 * Two quick blinks in a row, by the shape of the movement: both lids jump up from where they were just now
 * and come back at once. Measured against the last second instead of a fixed "shut" level, so it also works
 * when the eyes close only lightly, are narrow, or look down (closed eyes read as looking down, too).
 */
class QuickBlinks {
  private recent: { t: number; l: number; r: number }[] = [];
  private closed: { since: number; l: number; r: number; uneven: boolean } | null = null;
  private last: { start: number; end: number } | null = null;

  /** Returns when the first of the two blinks began, once the second one ends. */
  update(t: number, l: number, r: number, cfg: BlinkConfig): number | null {
    if (this.recent.length && t - this.recent.at(-1)!.t > 400) this.reset();
    this.recent.push({ t, l, r });
    while (t - this.recent[0]!.t > 1300) this.recent.shift();
    if (t - this.recent[0]!.t < 400) return null;
    if (!this.closed) {
      const restL = quantile(this.recent.map((s) => s.l), 0.3);
      const restR = quantile(this.recent.map((s) => s.r), 0.3);
      if (rise(l, r, restL, restR) >= jump(restL, restR, cfg)) this.closed = { since: t, l: restL, r: restR, uneven: Math.abs(l - restL - (r - restR)) > 0.35 };
      return null;
    }
    const c = this.closed;
    if (rise(l, r, c.l, c.r) > jump(c.l, c.r, cfg) * 0.55) {
      if (Math.abs(l - c.l - (r - c.r)) > 0.35) c.uneven = true; // one eye only
      // The lids stay down: a glance downwards or a long closure, not a blink.
      if (t - c.since > cfg.longBlinkMs) this.reset();
      return null;
    }
    this.closed = null;
    const d = t - c.since;
    if (d < cfg.minBlinkMs || c.uneven) return null;
    const first = this.last;
    if (first && t - first.end - Math.max(0, d - 150) <= cfg.doubleWindowMs) {
      this.last = null;
      return first.start;
    }
    this.last = { start: c.since, end: t };
    return null;
  }

  reset() {
    this.recent = [];
    this.closed = this.last = null;
  }
}
const rise = (l: number, r: number, restL: number, restR: number) => Math.min((l - restL + r - restR) / 2, Math.min(l - restL, r - restR) * 1.6);
const jump = (restL: number, restR: number, cfg: BlinkConfig) => Math.max(0.18, cfg.closeLevel * 0.7 * (1 - (restL + restR) / 2));

/** Bad frames (motion blur, a hand in front of the face) shorter than this don't cancel a closure. */
const GAP_MS = 160;

export class BlinkDetector {
  private L: EyeState = { closed: false, since: 0 };
  private R: EyeState = { closed: false, since: 0 };
  private rangeL = new EyeRange();
  private rangeR = new EyeRange();
  private bothSince: number | null = null;
  private reopenAt: number | null = null;
  private longFired = false;
  private veryLongFired = false;
  private wink: { eye: "left" | "right"; since: number; fired: boolean } | null = null;
  private lastBoth = -Infinity;
  private quick = new QuickBlinks();
  private lastAction = -Infinity;
  private naturalTimes: number[] = [];
  private lastT = -Infinity;
  private badSince: number | null = null;
  /** Rise and fall of the lid score, to learn how high it gets for this person */
  private excursion: { since: number; l: number; r: number } | null = null;

  constructor(public cfg: BlinkConfig = defaultBlinkConfig) {}

  /** Forget the gesture in progress. What was learned about the person's eyes is kept. */
  reset() {
    this.L = { closed: false, since: 0 };
    this.R = { closed: false, since: 0 };
    this.bothSince = this.reopenAt = null;
    this.longFired = this.veryLongFired = false;
    this.wink = null;
    this.excursion = null;
  }

  /** Natural blinks per minute over the last 60 s (informational). */
  blinkRate(now: number) {
    this.naturalTimes = this.naturalTimes.filter((t) => now - t < 60_000);
    return this.naturalTimes.length;
  }

  baselines() {
    return { left: this.rangeL.base, right: this.rangeR.base };
  }

  /** Raw score at which the eyes currently count as closed (average of both). */
  closeAt() {
    return (this.rangeL.at(this.cfg.closeLevel) + this.rangeR.at(this.cfg.closeLevel)) / 2;
  }

  /** Both lids are down much further than looking down alone would bring them. */
  shut(left: number, right: number) {
    return Math.min(this.rangeL.norm(left), this.rangeR.norm(right)) >= 0.75;
  }

  private act(out: BlinkEmit[], e: BlinkEmit) {
    if (e.t - this.lastAction < this.cfg.cooldownMs) return;
    this.lastAction = e.t;
    out.push(e);
  }

  private learn(s: BlinkSample, l: number, r: number) {
    if (!this.L.closed && !this.R.closed) {
      this.rangeL.rest(s.left);
      this.rangeR.rest(s.right);
    }
    // Only quick up-and-down movements of both lids are blinks; a glance down lasts longer.
    if (Math.min(l, r) > 0.2) {
      this.excursion ??= { since: s.t, l: 0, r: 0 };
      this.excursion.l = Math.max(this.excursion.l, s.left);
      this.excursion.r = Math.max(this.excursion.r, s.right);
    } else if (this.excursion) {
      if (s.t - this.excursion.since <= 350) {
        this.rangeL.blinked(this.excursion.l);
        this.rangeR.blinked(this.excursion.r);
      }
      this.excursion = null;
    }
  }

  update(s: BlinkSample): BlinkEmit[] {
    const out: BlinkEmit[] = [];
    if (s.reliable || s.lids) {
      const startedAt = this.quick.update(s.t, s.left, s.right, this.cfg);
      if (startedAt !== null) this.act(out, { gesture: "double-blink", t: s.t, durationMs: s.t - startedAt, confidence: 0.9, startedAt });
    }
    if (!s.reliable) {
      // Unreliable frames never create or finish gestures, but a very short gap doesn't cancel one either.
      this.badSince ??= s.t;
      if (s.t - this.badSince > GAP_MS) this.reset();
      return out;
    }
    this.badSince = null;
    const dt = s.t - this.lastT;
    this.lastT = s.t;
    if (dt > 1000) this.reset();
    const startL = this.rangeL.starting(s.left);
    const startR = this.rangeR.starting(s.right);
    if (startL || startR) return out;

    const l = this.rangeL.norm(s.left);
    const r = this.rangeR.norm(s.right);
    this.learn(s, l, r);

    const step = (eye: EyeState, v: number) => {
      if (!eye.closed && v >= this.cfg.closeLevel) return { closed: true, since: s.t };
      if (eye.closed && v <= this.cfg.openLevel) return { closed: false, since: s.t };
      return eye;
    };
    const prevBoth = this.L.closed && this.R.closed;
    const nextL = step(this.L, l);
    const nextR = step(this.R, r);

    // During a deliberate closure one flickering frame must not start the count again, so wait for a second
    // one. Short blinks and slow cameras skip this: there every frame counts.
    if (prevBoth && !(nextL.closed && nextR.closed) && this.bothSince !== null && dt <= 50 && s.t - this.bothSince > 250 && this.reopenAt === null) {
      this.reopenAt = s.t;
      return out;
    }
    const openedAt = this.reopenAt ?? s.t;
    this.reopenAt = null;
    this.L = nextL;
    this.R = nextR;
    const both = this.L.closed && this.R.closed;

    // ---- both-eye closure ----
    if (both && !prevBoth) {
      this.bothSince = s.t;
      this.longFired = this.veryLongFired = false;
    }
    if (both) this.lastBoth = s.t;
    if (both && this.bothSince !== null) {
      const d = s.t - this.bothSince;
      if (!this.longFired && d >= this.cfg.longBlinkMs) {
        this.longFired = true;
        this.act(out, { gesture: "long-blink", t: s.t, durationMs: d, confidence: 1, startedAt: this.bothSince });
      }
      if (!this.veryLongFired && d >= this.cfg.veryLongMs) {
        this.veryLongFired = true;
        this.lastAction = -Infinity; // always allow the very-long gesture
        this.act(out, { gesture: "very-long-closure", t: s.t, durationMs: d, confidence: 1 });
      }
    }
    if (!both && prevBoth && this.bothSince !== null) {
      const d = openedAt - this.bothSince;
      this.bothSince = null;
      if (d >= this.cfg.minBlinkMs && d < this.cfg.longBlinkMs) {
        this.naturalTimes.push(s.t);
        out.unshift({ gesture: "natural-blink", t: s.t, durationMs: d, confidence: 1 });
      }
    }

    // ---- winks ----
    // Hardly anyone can close one eye without the other narrowing, so compare the two eyes instead of
    // asking for a wide-open second eye. A turned head hides one eye and would look the same.
    const eye = this.L.closed && !this.R.closed ? "left" : this.R.closed && !this.L.closed ? "right" : null;
    const other = eye === "left" ? r : l;
    const gap = Math.abs(l - r);
    // Lids rarely open at the same instant: the slower one after a blink is not a wink.
    const settled = s.t - this.lastBoth > 200;
    if (eye && s.frontal !== false && settled && gap >= 0.35 && other < this.cfg.closeLevel * 0.9) {
      if (this.wink?.eye !== eye) this.wink = { eye, since: s.t, fired: false };
      const d = s.t - this.wink.since;
      if (!this.wink.fired && d >= this.cfg.winkMs) {
        this.wink.fired = true;
        this.act(out, { gesture: eye === "left" ? "wink-left" : "wink-right", t: s.t, durationMs: d, confidence: Math.min(1, 0.5 + gap * 0.6) });
      }
    } else if (!eye || both) {
      this.wink = null;
    } else if (this.wink && !this.wink.fired) {
      this.wink = null;
    }
    return out;
  }
}
