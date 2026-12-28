/**
 * Smoothing for webcam gaze. Eyes alternate between holding still and jumping, so this does too:
 * while the gaze rests it averages heavily, and when it really moves it follows at once.
 *
 * "Really moves" is judged against the noise measured right now, not a fixed pixel or speed limit.
 * Noise differs a lot between cameras, lighting and parts of the screen (up/down is noisier than
 * sideways), and a fixed limit is what makes a pointer shaky in one corner and sluggish in another.
 */
export class GazeStabilizer {
  private recent: { x: number; y: number; t: number }[] = [];
  private pos: { x: number; y: number } | null = null;
  private noise = { x: START_NOISE, y: START_NOISE };
  private last = 0;
  /** Seconds since the gaze last moved */
  private resting = 0;
  private tauRest = 0.35;

  constructor(responsiveness = 0.5) {
    this.setResponsiveness(responsiveness);
  }

  /** 0 = very smooth, 1 = very responsive */
  setResponsiveness(r: number) {
    this.tauRest = 0.55 - 0.43 * Math.min(Math.max(r, 0), 1);
  }

  /** t in milliseconds */
  filter(x: number, y: number, t: number) {
    // After a gap (face lost, long blink) old points say nothing about the present.
    if (this.pos && t - this.last > 600) this.recent = [];
    const dt = this.pos ? Math.min(Math.max((t - this.last) / 1000, 1e-3), 0.2) : 0;
    this.last = t;

    // A median over a fixed time removes single-frame spikes at any frame rate.
    this.recent.push({ x, y, t });
    while (this.recent.length > 3 && t - this.recent[0]!.t > MEDIAN_MS) this.recent.shift();
    const mx = middle(this.recent.map((p) => p.x));
    const my = middle(this.recent.map((p) => p.y));
    if (!this.pos) {
      this.pos = { x: mx, y: my };
      return { ...this.pos };
    }

    const dx = mx - this.pos.x;
    const dy = my - this.pos.y;
    const moved = smoothstep(1.3, 3.2, Math.hypot(dx / this.noise.x, dy / this.noise.y));
    // Learn the noise only while the gaze rests; a jump is not noise.
    const learn = (1 - moved) * (1 - Math.exp(-dt / 0.8));
    this.noise.x = clampNoise(this.noise.x + learn * (Math.min(Math.abs(x - mx) * 1.4, this.noise.x * 3) - this.noise.x));
    this.noise.y = clampNoise(this.noise.y + learn * (Math.min(Math.abs(y - my) * 1.4, this.noise.y * 3) - this.noise.y));

    // Just after a jump there is little to average yet: settle quickly first, then grow calmer.
    this.resting = (this.resting + dt) * (1 - moved);
    const rest = 1 - Math.exp(-dt / Math.min(this.tauRest, 0.07 + 0.6 * this.resting));
    const follow = 1 - Math.exp(-dt / TAU_MOVE);
    const a = rest + (follow - rest) * moved;
    this.pos = { x: this.pos.x + a * dx, y: this.pos.y + a * dy };
    return { ...this.pos };
  }

  reset() {
    this.recent = [];
    this.pos = null;
    this.resting = 0;
    this.noise = { x: START_NOISE, y: START_NOISE };
  }
}

const START_NOISE = 35;
const MEDIAN_MS = 140;
const TAU_MOVE = 0.045;
const clampNoise = (n: number) => Math.min(Math.max(n, 4), 110);
const middle = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

export function smoothstep(from: number, to: number, v: number) {
  const k = Math.min(Math.max((v - from) / (to - from), 0), 1);
  return k * k * (3 - 2 * k);
}
