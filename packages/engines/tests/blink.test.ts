import { describe, expect, it } from "vitest";
import { BlinkDetector, defaultBlinkConfig, type BlinkGesture } from "../src/blink/blink-detector";

/** Build a 30 fps signal from segments [durationMs, left, right]. */
function run(segments: [number, number, number][], reliable = true) {
  const d = new BlinkDetector({ ...defaultBlinkConfig });
  const out: BlinkGesture[] = [];
  let t = 0;
  // settle baseline with open eyes
  for (let i = 0; i < 60; i++) d.update({ t: (t += 33), left: 0.05, right: 0.05, reliable });
  for (const [ms, l, r] of segments) {
    const n = Math.max(1, Math.round(ms / 33));
    for (let i = 0; i < n; i++) out.push(...d.update({ t: (t += 33), left: l, right: r, reliable }).map((e) => e.gesture));
  }
  return out;
}

const open = (ms: number): [number, number, number] => [ms, 0.05, 0.05];
const closed = (ms: number): [number, number, number] => [ms, 0.9, 0.9];

describe("BlinkDetector", () => {
  it("treats a normal blink as natural (never an action)", () => {
    const g = run([open(500), closed(150), open(500)]);
    expect(g).toEqual(["natural-blink"]);
  });

  it("ignores single-frame noise", () => {
    expect(run([open(300), [33, 0.9, 0.9], open(300)])).toEqual([]);
  });

  it("does not create actions from a minute of natural blinking", () => {
    const segs: [number, number, number][] = [];
    for (let i = 0; i < 17; i++) segs.push(open(3200), closed(120 + (i % 4) * 40));
    const g = run([...segs, open(400)]);
    expect(g.filter((x) => x !== "natural-blink")).toEqual([]);
    expect(g.filter((x) => x === "natural-blink").length).toBe(17);
  });

  it("detects a long blink once", () => {
    expect(run([open(300), closed(1000), open(300)])).toEqual(["long-blink"]);
  });

  it("detects a double blink", () => {
    expect(run([open(300), closed(130), open(200), closed(130), open(600)])).toEqual(["natural-blink", "natural-blink", "double-blink"]);
  });

  it("detects a very long closure after the long blink", () => {
    expect(run([open(300), closed(2800), open(300)])).toEqual(["long-blink", "very-long-closure"]);
  });

  it("detects winks for each eye", () => {
    expect(run([open(300), [500, 0.9, 0.05], open(600)])).toEqual(["wink-left"]);
    expect(run([open(300), [500, 0.05, 0.9], open(600)])).toEqual(["wink-right"]);
  });

  it("ignores everything when frames are unreliable", () => {
    expect(run([open(300), closed(1000), open(300)], false)).toEqual([]);
  });

  it("applies cooldown between actions", () => {
    const g = run([open(300), closed(800), open(100), closed(800), open(300)]);
    expect(g.filter((x) => x === "long-blink").length).toBe(1);
  });

  it("adapts to narrow eyes with a higher resting score", () => {
    const d = new BlinkDetector({ ...defaultBlinkConfig });
    let t = 0;
    for (let i = 0; i < 300; i++) d.update({ t: (t += 33), left: 0.35, right: 0.35, reliable: true });
    // resting 0.35 must not count as closed
    const out = [];
    for (let i = 0; i < 40; i++) out.push(...d.update({ t: (t += 33), left: 0.38, right: 0.38, reliable: true }));
    expect(out).toEqual([]);
  });
});
