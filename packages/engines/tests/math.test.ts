import { describe, expect, it } from "vitest";
import { OneEuroFilter, ridgeFit, solve } from "../src/math";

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
