import { describe, expect, it } from "vitest";
import { MedianFilter2D, OneEuro2D, OneEuroFilter, gazeFilterParams, ridgeFit, solve } from "../src/math";

describe("solve", () => {
  it("solves a 3x3 system", () => {
    const x = solve([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3])!;
    expect(x.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([2, 3, -1]);
  });
  it("returns null for singular systems", () => {
    expect(solve([[1, 2], [2, 4]], [1, 2])).toBeNull();
  });
});

describe("ridgeFit", () => {
  it("recovers a linear relation with tiny lambda", () => {
    const X: number[][] = [];
    const y: number[] = [];
    for (let i = 0; i < 50; i++) {
      const a = Math.sin(i), b = Math.cos(i * 1.7);
      X.push([1, a, b]);
      y.push(5 + 3 * a - 2 * b);
    }
    const w = ridgeFit(X, y, 1e-6);
    expect(w[0]).toBeCloseTo(5, 3);
    expect(w[1]).toBeCloseTo(3, 3);
    expect(w[2]).toBeCloseTo(-2, 3);
  });
});

describe("OneEuroFilter", () => {
  it("smooths jitter around a constant value", () => {
    const f = new OneEuroFilter(0.5, 0.001);
    let out = 0;
    for (let i = 0; i < 120; i++) out = f.filter(100 + (i % 2 ? 5 : -5), i * 33);
    expect(Math.abs(out - 100)).toBeLessThan(2.5);
  });
  it("follows a step change", () => {
    const f = new OneEuroFilter(1, 0.05);
    let out = 0;
    for (let i = 0; i < 10; i++) out = f.filter(0, i * 33);
    for (let i = 10; i < 40; i++) out = f.filter(500, i * 33);
    expect(out).toBeGreaterThan(480);
  });
});

describe("gaze smoothing", () => {
  // Deterministic noise, roughly normal, sd 1
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = () => (rnd() + rnd() + rnd() + rnd() - 2) * Math.sqrt(3);
  const run = (params: { minCutoff: number; beta: number }, median: boolean) => {
    const f = new OneEuro2D(params.minCutoff, params.beta);
    const m = new MedianFilter2D(5);
    const xs: number[] = [];
    for (let i = 0; i < 600; i++) {
      const spike = i % 40 === 0 ? 400 : 0;
      const p = { x: (i < 300 ? 300 : 1100) + noise() * 45 + spike, y: 0 };
      const q = median ? m.filter(p.x, p.y) : p;
      xs.push(f.filter(q.x, q.y, i * 33).x);
    }
    const still = xs.slice(100, 300);
    const step = still.slice(1).map((v, i) => Math.abs(v - still[i]!));
    return { travel: step.reduce((a, b) => a + b, 0) / step.length, settle: xs.slice(300).findIndex((v) => v > 1020) * 33 };
  };
  it("is several times calmer than the old settings and still follows a look across the screen", () => {
    const before = run({ minCutoff: 0.8, beta: 0.0191 }, false);
    const after = run(gazeFilterParams(0.45), true);
    console.log({ before, after });
    expect(after.travel).toBeLessThan(before.travel / 4);
    expect(after.settle).toBeGreaterThan(0);
    expect(after.settle).toBeLessThan(900);
  });
});
