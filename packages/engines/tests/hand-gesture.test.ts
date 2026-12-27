import { describe, expect, it } from "vitest";
import { HandGestureDetector, defaultHandGestureConfig, type HandGesture, type HandSample } from "../src/hand-gesture/hand-gesture-detector";

function run(samples: Omit<HandSample, "t">[], cfg = defaultHandGestureConfig) {
  const d = new HandGestureDetector({ ...cfg });
  let t = 0;
  return samples.flatMap((s) => d.update({ ...s, t: (t += 80) }).map((e) => e.gesture)) as HandGesture[];
}
const pose = (label: string, n: number, score = 0.9) => Array.from({ length: n }, () => ({ hand: true, label, score, wrist: { x: 0.5, y: 0.6 } }));

describe("HandGestureDetector", () => {
  it("needs several stable frames before reporting a pose", () => {
    expect(run(pose("Thumb_Up", 3))).toEqual([]);
    expect(run(pose("Thumb_Up", 6))).toEqual(["thumb-up"]);
  });

  it("ignores low-confidence classifications", () => {
    expect(run(pose("Thumb_Up", 10, 0.4))).toEqual([]);
  });

  it("does not repeat while the pose is held", () => {
    expect(run(pose("Open_Palm", 30))).toEqual(["open-palm"]);
  });

  it("filters flickering labels", () => {
    const flicker = Array.from({ length: 20 }, (_, i) => ({ hand: true, label: i % 2 ? "Victory" : "Closed_Fist", score: 0.8, wrist: { x: 0.5, y: 0.5 } }));
    expect(run(flicker)).toEqual([]);
  });

  it("detects swipes in the user's direction", () => {
    const move = (from: number, to: number) => Array.from({ length: 5 }, (_, i) => ({ hand: true, label: "None", score: 0.9, wrist: { x: from + ((to - from) * i) / 4, y: 0.5 } }));
    expect(run(move(0.75, 0.3))).toEqual(["swipe-right"]); // image x decreases = user's right
    expect(run(move(0.3, 0.75))).toEqual(["swipe-left"]);
  });

  it("rejects diagonal motion as a swipe", () => {
    const diag = Array.from({ length: 5 }, (_, i) => ({ hand: true, label: "None", score: 0.9, wrist: { x: 0.3 + 0.1 * i, y: 0.2 + 0.1 * i } }));
    expect(run(diag)).toEqual([]);
  });

  it("applies cooldown between gestures", () => {
    expect(run([...pose("Thumb_Up", 5), ...pose("Victory", 5)])).toEqual(["thumb-up"]);
  });

  it("respects disabled gestures", () => {
    expect(run(pose("ILoveYou", 8))).toEqual([]);
  });
});
