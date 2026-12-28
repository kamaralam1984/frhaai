import { describe, expect, it } from "vitest";
import { GlidePointer } from "../src/actions/gaze-pointer";

describe("GlidePointer", () => {
  it("never exceeds the speed limit and arrives without overshoot", () => {
    const g = new GlidePointer();
    g.step({ x: 0, y: 0 }, 0);
    let prev = 0;
    for (let t = 16; t <= 1500; t += 16) {
      const { x } = g.step({ x: 1200, y: 0 }, t);
      expect(x - prev).toBeLessThanOrEqual((1800 * 16) / 1000 + 1e-6);
      expect(x).toBeGreaterThanOrEqual(prev);
      expect(x).toBeLessThanOrEqual(1200);
      prev = x;
    }
    expect(prev).toBeGreaterThan(1195);
  });
});
