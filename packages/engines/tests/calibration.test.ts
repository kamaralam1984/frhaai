import { describe, expect, it } from "vitest";
import { evaluate, fitCalibration, ninePointGrid, predict, validationPoints, type CalibrationSample } from "../src/eye-tracking/calibration";
import { nearestSize, parseSize } from "../src/eye-tracking/calibration-match";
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

  it("stays usable after small head movements", () => {
    let worst = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const model = fitCalibration(collect(ninePointGrid(W, H), 25, 0.02, seed), { width: W, height: H, dpr: 1 });
      for (const t of validationPoints(W, H)) {
        const f = feat(t.x, t.y, 0, rng(3));
        const p = predict(model, { ...f, yaw: 0.05, pitch: -0.05, noseX: 0.53, noseY: 0.48, scale: 0.105 });
        worst = Math.max(worst, Math.hypot(p.x - t.x, p.y - t.y));
      }
    }
    expect(worst).toBeLessThan(250);
  });

  it("keeps bottom-of-screen samples when looking down lowers the lids", () => {
    const lower = (s: CalibrationSample) => ({ ...s, features: { ...s.features, blink: 0.05 + 0.5 * (s.target.y / H) } });
    const model = fitCalibration(collect(ninePointGrid(W, H), 25, 0.01).map(lower), { width: W, height: H, dpr: 1 });
    expect(model.closedAt!).toBeGreaterThan(0.6);
    expect(model.closedAt!).toBeLessThanOrEqual(0.75);
    expect(evaluate(model, collect(validationPoints(W, H), 15, 0.01, 7).map(lower)).points).toHaveLength(validationPoints(W, H).length);
  });

  it("finds the calibration for a similar window size only", () => {
    const sizes = [parseSize("frha-calibration-390x844")!, parseSize("frha-calibration-1440x900")!];
    expect(nearestSize(sizes, 390, 720)).toEqual({ width: 390, height: 844 }); // address bar shown
    expect(nearestSize(sizes, 844, 390)).toBeNull(); // rotated
    expect(nearestSize(sizes, 1000, 900)).toBeNull(); // resized
    expect(parseSize("nope")).toBeNull();
  });
});
