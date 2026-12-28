/**
 * DOM pointer helpers for gaze control: magnetic snapping to interactive elements
 * and dwell-to-click with safeguards. Used by the web app and the extension content script.
 */

export const INTERACTIVE_SELECTOR =
  'a[href], button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [role="tab"], [role="switch"], [role="link"], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [data-gaze-target]';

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

/** Nearest interactive element to (x, y) within radius; returns the snapped point (element centre). */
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
  return { el: best.el, x: best.rect.left + best.rect.width / 2, y: best.rect.top + best.rect.height / 2, distance: bestD };
}

/**
 * Moves the visible pointer towards its target at a calm, limited speed instead of jumping.
 * Time-based, so it looks the same at any frame rate.
 */
export class GlidePointer {
  private pos: { x: number; y: number } | null = null;
  private last = 0;
  /** tauMs: easing time constant. maxSpeed: px per second. restPx: ignore target drift smaller than this. */
  constructor(private opts = { tauMs: 110, maxSpeed: 1800, restPx: 1 }) {}

  step(target: { x: number; y: number }, now: number) {
    if (!this.pos) {
      this.pos = { ...target };
      this.last = now;
      return { ...this.pos };
    }
    const dt = Math.min(Math.max(now - this.last, 0), 100);
    this.last = now;
    const dx = target.x - this.pos.x;
    const dy = target.y - this.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.opts.restPx) {
      const move = Math.min(dist * (1 - Math.exp(-dt / this.opts.tauMs)), (this.opts.maxSpeed * dt) / 1000);
      this.pos.x += (dx / dist) * move;
      this.pos.y += (dy / dist) * move;
    }
    return { ...this.pos };
  }

  reset() {
    this.pos = null;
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
