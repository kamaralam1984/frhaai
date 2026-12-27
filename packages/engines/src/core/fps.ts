/** Rolling FPS + latency meter over a time window. */
export class RateMeter {
  private stamps: number[] = [];
  private durations: number[] = [];
  constructor(private windowMs = 1000) {}

  tick(now: number, durationMs?: number) {
    this.stamps.push(now);
    if (durationMs !== undefined) this.durations.push(durationMs);
    const cutoff = now - this.windowMs;
    while (this.stamps.length && this.stamps[0]! < cutoff) this.stamps.shift();
    if (this.durations.length > 60) this.durations.splice(0, this.durations.length - 60);
  }

  get fps(): number {
    if (this.stamps.length < 2) return 0;
    const span = this.stamps[this.stamps.length - 1]! - this.stamps[0]!;
    return span > 0 ? Math.round(((this.stamps.length - 1) * 1000) / span) : 0;
  }

  get latencyMs(): number | undefined {
    if (!this.durations.length) return undefined;
    return Math.round((this.durations.reduce((a, b) => a + b, 0) / this.durations.length) * 10) / 10;
  }

  reset() {
    this.stamps = [];
    this.durations = [];
  }
}
