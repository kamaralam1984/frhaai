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

  /** `bars`: height of headers and footers that stay in place. The zones start where the moving page does. */
  speed(y: number, height: number, now: number, allowed: (dir: 1 | -1) => boolean, bars = { top: 0, bottom: 0 }): number {
    const zone = height * ZONE;
    const low = height - bars.bottom - zone;
    const high = bars.top + zone;
    const dir = y > low ? 1 : y < high ? -1 : 0;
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
    const depth = Math.min(1, dir > 0 ? (y - low) / zone : (high - y) / zone);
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

/** The bar that stays in place while the page scrolls, if this element is part of one. */
export function pinnedBar(el: Element | null): Element | null {
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return e;
  return null;
}

/** Height of the headers stuck to the top and the footers stuck to the bottom (YouTube, Google and most sites have them). */
export function pinnedBars(x: number): { top: number; bottom: number } {
  const max = innerHeight * 0.25; // taller than this is a dialog or side panel, narrower than half the page a floating button
  const wide = innerWidth / 2;
  let top = 0;
  let bottom = 0;
  for (let i = 0; i < 3; i++) {
    const r = pinnedBar(document.elementFromPoint(x, top + 2))?.getBoundingClientRect();
    if (!r || r.width < wide || r.bottom <= top + 2 || r.bottom > max) break;
    top = r.bottom;
  }
  for (let i = 0; i < 3; i++) {
    const r = pinnedBar(document.elementFromPoint(x, innerHeight - bottom - 2))?.getBoundingClientRect();
    if (!r || r.width < wide || innerHeight - r.top <= bottom + 2 || innerHeight - r.top > max) break;
    bottom = innerHeight - r.top;
  }
  return { top, bottom };
}
