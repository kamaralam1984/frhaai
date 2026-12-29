/**
 * DOM pointer helpers for gaze control: magnetic snapping to interactive elements
 * and dwell-to-click with safeguards. Used by the web app and the extension content script.
 */

import { smoothstep } from "../math/gaze-stabilizer";

export const INTERACTIVE_SELECTOR =
  'a[href], button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"], [role="switch"], [role="link"], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable]:not([contenteditable="false"]), [data-gaze-target]';

export interface SnapOptions {
  /** Max distance (px) from the gaze point to an element edge to snap. 0 disables snapping. */
  radius: number;
  root?: ParentNode;
  /** Elements to ignore (e.g. the cursor itself) */
  ignore?: (el: Element) => boolean;
  /** Currently snapped element: kept until another one is clearly closer, so the pointer doesn't hop between neighbours. */
  current?: HTMLElement | null;
  /** How much closer (px) another element must be to take over from `current`. Default 35. */
  stickiness?: number;
}

interface Cached {
  el: HTMLElement;
  rect: DOMRect;
}

/** Caches element rects; call invalidate() on scroll/resize/DOM change. */
export class TargetIndex {
  private items: Cached[] = [];
  private stamp = 0;
  constructor(private maxAgeMs = 400) {}

  invalidate() {
    this.stamp = 0;
  }

  get(opts: SnapOptions, now: number): Cached[] {
    if (now - this.stamp < this.maxAgeMs) return this.items;
    const root = opts.root ?? document;
    const out: Cached[] = [];
    root.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR).forEach((el) => {
      if (opts.ignore?.(el) || el.closest("[data-gaze-ignore]")) return;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return;
      out.push({ el, rect: r });
    });
    this.items = out;
    this.stamp = now;
    return out;
  }
}

function distToRect(x: number, y: number, r: DOMRect) {
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

/**
 * Where to draw the pointer for a gaze at (x, y) near a control. Small controls pull it to their centre;
 * inside big ones (cards, videos) it keeps following the eyes. The pull grows as the gaze gets closer,
 * so the pointer glides in and out instead of hopping from control to control.
 */
export function magnetPoint(x: number, y: number, r: { left: number; right: number; top: number; bottom: number }, radius: number) {
  const axis = (v: number, lo: number, hi: number) => {
    const inset = Math.min((hi - lo) / 2, 40);
    return Math.min(Math.max(v, lo + inset), hi - inset);
  };
  const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  const pull = radius > 0 ? 1 - smoothstep(radius * 0.3, radius, d) : 0;
  return { x: x + (axis(x, r.left, r.right) - x) * pull, y: y + (axis(y, r.top, r.bottom) - y) * pull };
}

/** Nearest interactive element to (x, y) within radius, with the point where the pointer should be drawn. */
export function findSnapTarget(index: TargetIndex, x: number, y: number, opts: SnapOptions, now: number) {
  if (opts.radius <= 0) {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(INTERACTIVE_SELECTOR) ?? null;
    return hit ? { el: hit, x, y, distance: 0 } : null;
  }
  let best: Cached | null = null;
  let bestD = Infinity;
  for (const c of index.get(opts, now)) {
    const d = distToRect(x, y, c.rect);
    // prefer smaller elements when distances tie (e.g. a button inside a card link)
    const score = d + (d === 0 ? Math.sqrt(c.rect.width * c.rect.height) / 1000 : 0);
    if (score < bestD) {
      bestD = score;
      best = c;
    }
  }
  if (!best || bestD > opts.radius) return null;
  const held = opts.current && opts.current !== best.el ? index.get(opts, now).find((c) => c.el === opts.current) : undefined;
  if (held) {
    const d = distToRect(x, y, held.rect);
    const h = held.rect, b = best.rect;
    // A small button inside a big card must still be reachable while the card is held.
    const nested = b.left >= h.left && b.right <= h.right && b.top >= h.top && b.bottom <= h.bottom;
    if (!nested && d <= opts.radius && d - bestD < (opts.stickiness ?? 35)) {
      best = held;
      bestD = d;
    }
  }
  return { el: best.el, ...magnetPoint(x, y, best.rect, opts.radius), distance: bestD };
}

/**
 * Moves the visible pointer like a hand would: it speeds up, travels and slows down, without jumps or
 * overshoot (a critically damped spring). Time-based, so it looks the same at any frame rate.
 */
export class GlidePointer {
  private pos: { x: number; y: number } | null = null;
  private vel = { x: 0, y: 0 };
  private last = 0;
  /** Arrived and standing still here */
  private still: { x: number; y: number } | null = null;
  private opts: { smoothMs: number; maxSpeed: number; slack: number };
  /**
   * smoothMs: roughly how long a move takes to settle in. maxSpeed: px per second.
   * slack: once arrived, stand still until the target is more than this many px away.
   */
  constructor(opts: { smoothMs?: number; maxSpeed?: number; slack?: number } = {}) {
    this.opts = { smoothMs: 105, maxSpeed: 2600, slack: 0, ...opts };
  }

  step(target: { x: number; y: number }, now: number) {
    if (this.still) {
      if (Math.hypot(target.x - this.still.x, target.y - this.still.y) <= this.opts.slack) {
        this.last = now;
        return { ...this.still };
      }
      this.still = null;
    }
    if (!this.pos) {
      this.pos = { ...target };
      this.vel = { x: 0, y: 0 };
      this.last = now;
      return { ...this.pos };
    }
    const dt = Math.min(Math.max(now - this.last, 0), 100) / 1000;
    this.last = now;
    // Short equal steps, so slow and fast displays draw the same path.
    const steps = Math.ceil(dt / 0.006);
    for (let i = 0; i < steps; i++) this.pos = this.advance(this.pos, target, dt / steps);
    if (this.opts.slack > 0 && Math.hypot(target.x - this.pos.x, target.y - this.pos.y) < 1) {
      this.still = { ...this.pos };
      this.vel = { x: 0, y: 0 };
    }
    return { ...this.pos };
  }

  private advance(pos: { x: number; y: number }, target: { x: number; y: number }, dt: number) {
    const tau = this.opts.smoothMs / 1000;
    let dx = pos.x - target.x;
    let dy = pos.y - target.y;
    // Limiting the distance the spring sees limits its speed on long moves.
    const dist = Math.hypot(dx, dy);
    const limit = this.opts.maxSpeed * tau;
    if (dist > limit) {
      dx *= limit / dist;
      dy *= limit / dist;
    }
    const goal = { x: pos.x - dx, y: pos.y - dy };
    const w = 2 / tau;
    const decay = Math.exp(-w * dt);
    const axis = (d: number, v: number) => {
      const k = v + w * d;
      return { d: (d + k * dt) * decay, v: (v - w * k * dt) * decay };
    };
    const ax = axis(dx, this.vel.x);
    const ay = axis(dy, this.vel.y);
    const next = { x: goal.x + ax.d, y: goal.y + ay.d };
    this.vel = { x: ax.v, y: ay.v };
    // The target can jump back while the pointer is moving; never slide past it.
    if ((target.x - pos.x) * (next.x - target.x) + (target.y - pos.y) * (next.y - target.y) > 0) {
      next.x = target.x;
      next.y = target.y;
      this.vel = { x: 0, y: 0 };
    }
    return next;
  }

  reset() {
    this.pos = this.still = null;
  }
}

/**
 * Keeps the chosen control while the gaze only brushes a neighbour: another one (or none) has to be
 * looked at for a moment before it takes over.
 */
export class SteadyTarget {
  el: HTMLElement | null = null;
  private next: HTMLElement | null = null;
  private since = 0;
  constructor(private holdMs = 130) {}

  update(el: HTMLElement | null, now: number) {
    if (this.el && !this.el.isConnected) this.el = null;
    if (el === this.el) this.next = this.el;
    else if (!this.el) this.el = this.next = el;
    else if (el !== this.next) {
      this.next = el;
      this.since = now;
    } else if (now - this.since >= this.holdMs) this.el = el;
    return this.el;
  }

  reset() {
    this.el = this.next = null;
  }
}

/** The lids are already moving, and the gaze estimate with them, this long before the eyes count as closed. */
const LIDS_MS = 120;

/**
 * What was being looked at before a deliberate blink. Closing the eyes disturbs the gaze estimate, so a
 * blink must act on what was aimed at before it began, not on whatever is under the pointer afterwards.
 */
export class AimMemory<T> {
  private seen: { on: T | null; x: number; y: number; t: number }[] = [];
  constructor(private windowMs = 600) {}

  note(on: T | null, x: number, y: number, now: number) {
    this.seen.push({ on, x, y, t: now });
    while (this.seen.length && now - this.seen[0]!.t > 4000) this.seen.shift();
  }

  /** `blinkStart`: when the first closure of the gesture began. Null when nothing was aimed at. */
  before(blinkStart: number): { on: T; x: number; y: number } | null {
    const until = blinkStart - LIDS_MS;
    const seen = this.seen.filter((s) => s.t <= until && s.t > until - this.windowMs);
    const count = new Map<T, number>();
    for (const s of seen) if (s.on !== null) count.set(s.on, (count.get(s.on) ?? 0) + 1);
    const best = [...count].sort((a, b) => b[1] - a[1])[0];
    // An unsteady gaze slips off a small control now and then; a third of the time is aiming at it.
    if (!best || best[1] < seen.length / 3) return null;
    const on = best[0];
    const at = seen.filter((s) => s.on === on);
    const mean = (k: "x" | "y") => at.reduce((sum, s) => sum + s[k], 0) / at.length;
    return { on, x: mean("x"), y: mean("y") };
  }

  clear() {
    this.seen = [];
  }
}

export interface DwellOptions {
  dwellMs: number;
  /** After a selection, the same element can't be selected again until gaze leaves it. */
  requireLeave: boolean;
  /** Minimum time between any two selections */
  cooldownMs: number;
  /** Grace period: brief exits (e.g. jitter, blinks) shorter than this don't reset progress */
  graceMs: number;
}

export interface DwellState {
  target: HTMLElement | null;
  progress: number; // 0..1
}

export class DwellSelector {
  private target: HTMLElement | null = null;
  private start = 0;
  private lastSeen = 0;
  private lastSelect = -Infinity;
  private locked: HTMLElement | null = null;

  constructor(public opts: DwellOptions) {}

  reset() {
    this.target = null;
    this.locked = null;
  }

  /** Feed the current snapped element each frame. Returns state and whether a selection fired. */
  update(el: HTMLElement | null, now: number): DwellState & { selected: HTMLElement | null } {
    if (this.locked && el !== this.locked) this.locked = null;

    if (el && el === this.target) {
      this.lastSeen = now;
    } else if (el && el !== this.target) {
      this.target = el;
      this.start = now;
      this.lastSeen = now;
    } else if (!el && this.target && now - this.lastSeen > this.opts.graceMs) {
      this.target = null;
    }

    if (!this.target || this.target === this.locked || now - this.lastSelect < this.opts.cooldownMs) {
      return { target: this.target, progress: 0, selected: null };
    }
    const progress = Math.min((now - this.start) / this.opts.dwellMs, 1);
    if (progress >= 1) {
      const sel = this.target;
      this.lastSelect = now;
      if (this.opts.requireLeave) this.locked = sel;
      this.start = now;
      return { target: sel, progress: 1, selected: sel };
    }
    return { target: this.target, progress, selected: null };
  }
}

/** Activate an element the way a user click would, including focus for inputs. */
export function activate(el: HTMLElement) {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    el.focus();
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.click();
    return;
  }
  el.focus({ preventScroll: true });
  el.click();
}
