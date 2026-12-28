/**
 * One Euro filter (Casiez et al., CHI 2012): low jitter when still, low lag when moving.
 * minCutoff: lower = smoother at rest. beta: higher = less lag on fast moves.
 */
class LowPass {
  private y: number | null = null;
  filter(x: number, alpha: number) {
    this.y = this.y === null ? x : alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
  last() {
    return this.y;
  }
  reset() {
    this.y = null;
  }
}

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuroFilter {
  private x = new LowPass();
  private dx = new LowPass();
  private lastT: number | null = null;

  constructor(
    public minCutoff = 1.0,
    public beta = 0.007,
    public dCutoff = 1.0,
  ) {}

  /** t in milliseconds */
  filter(value: number, t: number): number {
    const dt = this.lastT === null ? 1 / 30 : Math.max((t - this.lastT) / 1000, 1e-3);
    this.lastT = t;
    const prev = this.x.last();
    const dValue = prev === null ? 0 : (value - prev) / dt;
    const edx = this.dx.filter(dValue, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.x.filter(value, alpha(cutoff, dt));
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.lastT = null;
  }
}

/** Median of the last few points: removes single-frame spikes without softening real eye jumps. */
export class MedianFilter2D {
  private buf: { x: number; y: number }[] = [];
  constructor(private size = 5) {}
  filter(x: number, y: number) {
    this.buf.push({ x, y });
    if (this.buf.length > this.size) this.buf.shift();
    const mid = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
    return { x: mid(this.buf.map((p) => p.x)), y: mid(this.buf.map((p) => p.y)) };
  }
  reset() {
    this.buf = [];
  }
}

/**
 * One Euro settings for gaze in CSS pixels, from a 0 (smooth) … 1 (responsive) slider.
 * beta multiplies speed in px/s, and webcam jitter alone reaches hundreds of px/s,
 * so it has to stay small or the filter switches itself off.
 */
export function gazeFilterParams(responsiveness: number) {
  const k = Math.min(Math.max(responsiveness, 0), 1);
  return { minCutoff: 0.12 + k * 0.9, beta: 0.0003 + k * 0.003 };
}

export class OneEuro2D {
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;
  constructor(minCutoff = 1, beta = 0.007) {
    this.fx = new OneEuroFilter(minCutoff, beta);
    this.fy = new OneEuroFilter(minCutoff, beta);
  }
  set(minCutoff: number, beta: number) {
    this.fx.minCutoff = this.fy.minCutoff = minCutoff;
    this.fx.beta = this.fy.beta = beta;
  }
  filter(x: number, y: number, t: number) {
    return { x: this.fx.filter(x, t), y: this.fy.filter(y, t) };
  }
  reset() {
    this.fx.reset();
    this.fy.reset();
  }
}
