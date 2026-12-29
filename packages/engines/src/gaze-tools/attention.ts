export const CELL = 40;
const MAX_CELLS = 3000;
export type AttentionData = Record<string, number>;

/** Milliseconds of looking per 40 px square of a page. Numbers only: no text, no pictures. */
export class AttentionMap {
  constructor(public data: AttentionData = {}) {}

  add(x: number, y: number, ms: number) {
    const k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    if (!(k in this.data) && Object.keys(this.data).length >= MAX_CELLS) return;
    this.data[k] = Math.round((this.data[k] ?? 0) + Math.min(ms, 200));
  }

  /** Paint the visible part; `ox`/`oy` is the scroll position. */
  draw(ctx: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number) {
    ctx.clearRect(0, 0, w, h);
    const top = Math.max(1, ...Object.values(this.data));
    for (const [k, ms] of Object.entries(this.data)) {
      const [cx, cy] = k.split(",").map(Number) as [number, number];
      const x = (cx + 0.5) * CELL - ox;
      const y = (cy + 0.5) * CELL - oy;
      if (x < -80 || y < -80 || x > w + 80 || y > h + 80) continue;
      const heat = Math.sqrt(ms / top);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 60);
      g.addColorStop(0, `hsla(${220 - 220 * heat}, 90%, 50%, ${0.15 + 0.4 * heat})`);
      g.addColorStop(1, "hsla(220, 90%, 50%, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 60, y - 60, 120, 120);
    }
  }
}

/** Pauses the video after looking away for a while; resumes only what it paused itself. */
export class LookAway {
  private seen = 0;
  private back = 0;
  private paused: HTMLVideoElement | null = null;

  constructor(
    private find: () => HTMLVideoElement | null = playingVideo,
    private awayMs = 1200,
  ) {}

  /** Call for every gaze sample that is on the screen. */
  looking(now: number) {
    if (now - this.seen > 400) this.back = now;
    this.seen = now;
    if (this.paused && now - this.back > 500) {
      const v = this.paused;
      this.paused = null;
      if (v.isConnected && v.paused) void v.play().catch(() => {});
    }
  }

  /** Call regularly, also when no gaze arrives. Returns true when it just paused a video. */
  check(now: number) {
    if (!this.seen || this.paused || now - this.seen < this.awayMs) return false;
    const v = this.find();
    if (!v) return false;
    v.pause();
    this.paused = v;
    return true;
  }

  reset() {
    this.seen = 0;
    this.paused = null;
  }
}

function playingVideo() {
  let best: HTMLVideoElement | null = null;
  let area = 200 * 150;
  for (const v of document.querySelectorAll("video")) {
    const r = v.getBoundingClientRect();
    if (v.paused || v.ended || r.bottom < 0 || r.top > innerHeight || r.width * r.height <= area) continue;
    area = r.width * r.height;
    best = v;
  }
  return best;
}
