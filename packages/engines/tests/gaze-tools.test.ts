import { describe, expect, it, vi } from "vitest";
import { AttentionMap, EdgeScroller, LookAway, pieceAt, suggestCommon, translationTarget } from "../src/gaze-tools";

const hold = (s: EdgeScroller, y: number, from: number, ms: number, ok = true, bars = { top: 0, bottom: 0 }) => {
  let v = 0;
  for (let t = from; t <= from + ms; t += 33) v = s.speed(y, 800, t, () => ok, bars);
  return v;
};

describe("EdgeScroller", () => {
  it("waits, then scrolls faster further out", () => {
    expect(hold(new EdgeScroller(), 780, 0, 400)).toBe(0);
    const near = hold(new EdgeScroller(), 710, 0, 3000), far = hold(new EdgeScroller(), 795, 0, 3000);
    expect(near).toBeGreaterThan(50);
    expect(far).toBeGreaterThan(near * 2);
    expect(hold(new EdgeScroller(), 20, 0, 3000)).toBeLessThan(0);
  });
  it("starts below a header that stays in place, and still works at the very top", () => {
    const bars = { top: 112, bottom: 0 };
    expect(hold(new EdgeScroller(), 170, 0, 3000)).toBe(0);
    expect(hold(new EdgeScroller(), 170, 0, 3000, true, bars)).toBeLessThan(0);
    expect(hold(new EdgeScroller(), 0, 0, 3000, true, bars)).toBeLessThan(-200);
  });
  it("rests in the middle and at the end of the page", () => {
    expect(hold(new EdgeScroller(), 400, 0, 3000)).toBe(0);
    expect(hold(new EdgeScroller(), 780, 0, 3000, false)).toBe(0);
  });
});

describe("pieceAt", () => {
  it("finds sentences and words in English and Hindi", () => {
    const en = "It rains. Take an umbrella! Bye.";
    expect(en.slice(...pieceAt(en, 12, "sentence"))).toBe("Take an umbrella!");
    expect(en.slice(...pieceAt(en, 20, "word"))).toBe("umbrella");
    const hi = "मुझे पानी चाहिए। धन्यवाद।";
    expect(hi.slice(...pieceAt(hi, 2, "sentence"))).toBe("मुझे पानी चाहिए।");
    expect(hi.slice(...pieceAt(hi, 6, "word"))).toBe("पानी");
    expect(pieceAt(en, 5, "paragraph")).toEqual([0, en.length]);
  });
});

describe("LookAway", () => {
  const video = () => ({ paused: false, isConnected: true, pause: vi.fn(function (this: { paused: boolean }) { this.paused = true; }), play: vi.fn(async () => {}) });
  it("pauses after looking away and resumes only what it paused", () => {
    const v = video();
    const l = new LookAway(() => (v.paused ? null : (v as unknown as HTMLVideoElement)), 2000);
    expect(l.check(9000)).toBe(false); // never looked yet
    for (let t = 10_000; t < 11_000; t += 50) l.looking(t);
    expect(l.check(11_500)).toBe(false); // a blink
    expect(l.check(13_100)).toBe(true);
    l.looking(13_200); // a glance is not enough
    expect(v.play).not.toHaveBeenCalled();
    for (let t = 13_250; t < 14_000; t += 50) l.looking(t);
    expect(v.play).toHaveBeenCalledTimes(1);
  });
  it("leaves a video alone that the person paused", () => {
    const l = new LookAway(() => null);
    l.looking(1000);
    expect(l.check(9000)).toBe(false);
  });
});

describe("small helpers", () => {
  it("attention map adds up time per square and ignores long gaps", () => {
    const m = new AttentionMap();
    m.add(45, 5, 33);
    m.add(70, 30, 33);
    m.add(10, 10, 60_000);
    expect(m.data).toEqual({ "1,0": 66, "0,0": 200 });
  });
  it("suggests words and picks a translation direction", () => {
    expect(suggestCommon("wat")).toContain("water");
    expect(suggestCommon("पा")).toContain("पानी");
    expect(suggestCommon("")).toEqual([]);
    expect(translationTarget("पानी").to).toBe("en");
    expect(translationTarget("water").to).toBe("hi");
  });
});
