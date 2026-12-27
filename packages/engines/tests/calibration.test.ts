import { describe, expect, it } from "vitest";
import { evaluate, fitCalibration, ninePointGrid, predict, validationPoints, type CalibrationSample } from "../src/eye-tracking/calibration";
import type { GazeFeatures } from "../src/eye-tracking/features";

const W = 1440, H = 900;

/** Synthetic eye model: iris ratios vary smoothly with the target, plus noise. */
function feat(x: number, y: number, noise: number, rnd: () => number): GazeFeatures {
  const n = () => (rnd() - 0.5) * noise;
  const h = 0.35 + 0.3 * (x / W) + n();
  const v = -0.04 + 0.08 * (y / H) + n() * 0.3;
  return { hL: h + 0.01, hR: h - 0.01, vL: v, vR: v, yaw: n() * 0.05, pitch: n() * 0.05, roll: 0, noseX: 0.5 + n() * 0.01, noseY: 0.5 + n() * 0.01, scale: 0.1 + n() * 0.002, blink: 0.05 };
}

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function collect(points: { x: number; y: number }[], perPoint: number, noise: number, seed = 1): CalibrationSample[] {
  const r = rng(seed);
  return points.flatMap((t) => Array.from({ length: perPoint }, () => ({ target: t, features: feat(t.x, t.y, noise, r) })));
}

describe("calibration", () => {
  it("9-point grid covers the screen and starts in the centre", () => {
    const g = ninePointGrid(W, H);
    expect(g).toHaveLength(9);
    expect(g[0]).toEqual({ x: W / 2, y: H / 2 });
  });

  it("learns a mapping that generalises to held-out points", () => {
    const model = fitCalibration(collect(ninePointGrid(W, H), 25, 0.01), { width: W, height: H, dpr: 1 }, 0.5);
    const q = evaluate(model, collect(validationPoints(W, H), 15, 0.01, 7));
    expect(q.meanErrorPx).toBeLessThan(60);
    expect(q.rating).toBe("good");
    const p = predict(model, feat(W / 2, H / 2, 0, rng(3)));
    expect(Math.abs(p.x - W / 2)).toBeLessThan(60);
  });

  it("reports poor quality honestly when data is noisy", () => {
    const model = fitCalibration(collect(ninePointGrid(W, H), 25, 0.25), { width: W, height: H, dpr: 1 }, 1);
    const q = evaluate(model, collect(validationPoints(W, H), 15, 0.25, 9));
    expect(q.rating).not.toBe("good");
  });

  it("refuses to fit with too little data", () => {
    expect(() => fitCalibration(collect(ninePointGrid(W, H).slice(0, 2), 5, 0.01), { width: W, height: H, dpr: 1 })).toThrow();
  });
});
