/** Share of the screen height at the top and bottom where looking scrolls. */
const ZONE = 0.13;
const START_MS = 600;

/**
 * Scroll by looking near the bottom or top. Starts after a short pause so a passing glance does nothing,
 * then speeds up the further out and the longer the person looks. Pure logic: returns px per second.
 */
export class EdgeScroller {
  private dir = 0;
  private since = 0;

  /** `topInset`: strip at the very top reserved for something else (the browser bar). */
  speed(y: number, height: number, now: number, allowed: (dir: 1 | -1) => boolean, topInset = 0): number {
    const zone = height * ZONE;
    const dir = y > height - zone ? 1 : y < zone + topInset && y >= topInset ? -1 : 0;
    if (dir === 0 || !allowed(dir)) {
      this.dir = 0;
      return 0;
    }
    if (dir !== this.dir) {
      this.dir = dir;
      this.since = now;
    }
    const held = now - this.since;
    if (held < START_MS) return 0;
    const depth = Math.min(1, dir > 0 ? (y - (height - zone)) / zone : (zone + topInset - y) / zone);
    const ramp = Math.min(1, (held - START_MS) / 900);
    return dir * height * (0.12 + 0.5 * depth) * (0.35 + 0.65 * ramp);
  }

  reset() {
    this.dir = 0;
  }
}

const canScroll = (el: Element, dir: number) => (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0);

/** The innermost thing under the gaze that can still scroll this way, else the page. */
export function scrollTarget(x: number, y: number, dir: 1 | -1): Element | null {
  for (let el = document.elementFromPoint(x, y); el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll|overlay/.test(getComputedStyle(el).overflowY) && canScroll(el, dir)) return el;
  }
  const page = document.scrollingElement;
  return page && canScroll(page, dir) ? page : null;
}

/** Bars that stay in place while the page scrolls; their buttons must stay clickable. */
export function isPinned(el: Element | null) {
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true;
  return false;
}
