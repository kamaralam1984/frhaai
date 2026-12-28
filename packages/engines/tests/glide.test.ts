import { describe, expect, it } from "vitest";
import { GlidePointer, magnetPoint } from "../src/actions/gaze-pointer";

describe("GlidePointer", () => {
  it("never exceeds the speed limit and arrives without overshoot", () => {
    const g = new GlidePointer();
    g.step({ x: 0, y: 0 }, 0);
    let prev = 0;
    for (let t = 16; t <= 1500; t += 16) {
      const { x } = g.step({ x: 1200, y: 0 }, t);
      expect(x - prev).toBeLessThanOrEqual((2600 * 16) / 1000 + 1e-6);
      expect(x).toBeGreaterThanOrEqual(prev);
      expect(x).toBeLessThanOrEqual(1200);
      prev = x;
    }
    expect(prev).toBeGreaterThan(1195);
  });

  it("speeds up and slows down gradually, at any frame rate", () => {
    const at200: number[] = [];
    for (const dt of [10, 20, 40]) {
      const g = new GlidePointer();
      const xs = [g.step({ x: 0, y: 0 }, 0).x];
      for (let t = dt; t <= 900; t += dt) xs.push(g.step({ x: 600, y: 0 }, t).x);
      const v = xs.slice(1).map((x, i) => ((x - xs[i]!) / dt) * 1000);
      expect(v[0]!).toBeLessThan(Math.max(...v)); // no instant full speed
      expect(xs.at(-1)!).toBeGreaterThan(599);
      at200.push(xs[200 / dt]!);
    }
    expect(Math.max(...at200) - Math.min(...at200)).toBeLessThan(25);
  });
});

describe("magnetPoint", () => {
  const button = { left: 500, right: 600, top: 300, bottom: 340 };
  const card = { left: 100, right: 900, top: 100, bottom: 700 };
  it("centres on small controls but follows the eyes inside big ones", () => {
    expect(magnetPoint(560, 310, button, 80)).toEqual({ x: 560, y: 320 });
    expect(magnetPoint(505, 335, button, 80)).toEqual({ x: 540, y: 320 });
    expect(magnetPoint(300, 600, card, 80)).toEqual({ x: 300, y: 600 });
  });
  it("has no jump at the edge of its reach, so every spot stays reachable", () => {
    expect(magnetPoint(420, 320, button, 80)).toEqual({ x: 420, y: 320 });
    let prev = magnetPoint(400, 320, button, 80).x;
    for (let x = 401; x <= 700; x++) {
      const p = magnetPoint(x, 320, button, 80).x;
      expect(Math.abs(p - prev)).toBeLessThan(6);
      prev = p;
    }
  });
});
