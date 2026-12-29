import { describe, expect, it } from "vitest";
import { AimMemory, GlidePointer, SteadyTarget } from "../src/actions/gaze-pointer";
import { BlinkDetector, defaultBlinkConfig, defaultBlinkMapping, moveClickToDoubleBlink } from "../src/blink";
import { GazeStabilizer } from "../src/math";
import { rng } from "./eye-sim";

describe("a pointer that stays where the eyes rest", () => {
  /** Webcam gaze: fast jitter plus a slow wander, 45 px in all. Then a real move of `step` px. */
  const watch = (seed: number, step: number) => {
    const n = rng(seed), f = new GazeStabilizer(0.45), glide = new GlidePointer({ smoothMs: 140, slack: 12 });
    let wx = 0, wy = 0;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < 270; i++) {
      const k = Math.exp(-1 / 30 / 0.4), q = Math.sqrt(1 - k * k);
      wx = wx * k + n() * q * 27;
      wy = wy * k + n() * q * 27;
      const p = f.filter((i < 135 ? 200 : 200 + step) + wx + n() * 36, 400 + wy + n() * 36, i * 33.3);
      out.push(glide.step(p, i * 33.3));
    }
    return out;
  };
  const seeds = Array.from({ length: 16 }, (_, i) => i + 1);

  it("hardly travels while resting", () => {
    const speeds = seeds.map((s) => {
      const rest = watch(s, 400).slice(60, 135);
      return rest.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - rest[i]!.x, p.y - rest[i]!.y), 0) / 2.47;
    });
    const mean = speeds.reduce((a, b) => a + b) / speeds.length;
    console.log("visible travel at rest, px/s:", mean.toFixed(0));
    expect(mean).toBeLessThan(45); // was 71 with the earlier filter
  });

  it("still follows a look at something else quickly", () => {
    for (const step of [400, 1000]) for (const s of seeds) {
      const frames = watch(s, step).slice(135).findIndex((p) => p.x > 200 + step * 0.8);
      expect(frames).toBeGreaterThan(0);
      expect(frames * 33.3).toBeLessThan(800);
    }
  });
});

describe("GlidePointer with slack", () => {
  it("stands still for small changes and arrives exactly after bigger ones", () => {
    const g = new GlidePointer({ slack: 12 });
    let t = 0;
    const go = (x: number, ms: number) => {
      let p = { x: 0, y: 0 };
      for (let i = 0; i < ms; i += 16) p = g.step({ x, y: 0 }, (t += 16));
      return p.x;
    };
    go(100, 200);
    expect(go(109, 500)).toBe(100);
    expect(Math.abs(go(200, 1500) - 200)).toBeLessThan(1);
  });
});

describe("SteadyTarget", () => {
  const el = (id: string) => ({ id, isConnected: true }) as unknown as HTMLElement;
  it("ignores a brush past a neighbour but follows a real look", () => {
    const s = new SteadyTarget(130), a = el("a"), b = el("b");
    expect(s.update(a, 0)).toBe(a);
    expect(s.update(b, 33)).toBe(a);
    expect(s.update(a, 99)).toBe(a);
    expect(s.update(b, 132)).toBe(a);
    expect(s.update(b, 200)).toBe(a);
    expect(s.update(b, 270)).toBe(b);
    expect(s.update(null, 300)).toBe(b);
    expect(s.update(null, 440)).toBe(null);
  });
});

describe("AimMemory", () => {
  it("answers what was looked at before the blink, whatever the closing eyes did", () => {
    const m = new AimMemory<string>();
    for (let t = 0; t <= 1000; t += 33) m.note("send", 500 + (t % 2), 300, t);
    m.note("delete", 520, 420, 1050); // lids coming down
    m.note("delete", 530, 460, 1300); // open between the two closures
    expect(m.before(1100)?.on).toBe("send");
    expect(m.before(1100)?.y).toBe(300);
  });
  it("answers nothing when nothing was aimed at, or too long ago", () => {
    const m = new AimMemory<string>();
    for (let t = 0; t <= 1000; t += 33) m.note(t < 300 ? "a" : null, 0, 0, t);
    expect(m.before(1100)).toBe(null);
    expect(m.before(3000)).toBe(null);
  });
});

describe("closing both eyes twice", () => {
  const run = (segs: [ms: number, closed: boolean][]) => {
    const d = new BlinkDetector({ ...defaultBlinkConfig });
    const out: { ago: number; gesture: string }[] = [];
    let t = 0;
    for (const [ms, closed] of [[2000, false] as [number, boolean], ...segs])
      for (let i = 0; i < Math.round(ms / 33); i++) {
        const v = closed ? 0.9 : 0.05;
        for (const e of d.update({ t: (t += 33), left: v, right: v, reliable: true })) if (e.gesture !== "natural-blink") out.push({ gesture: e.gesture, ago: e.t - e.startedAt! });
      }
    return out;
  };
  it("is the click by default, and nothing else is", () => {
    expect(Object.entries(defaultBlinkMapping).filter(([, a]) => a === "click")).toEqual([["double-blink", "click"]]);
  });
  it("works fast and slow, and says when the first closure began", () => {
    for (const [close, gap] of [[130, 130], [200, 300], [400, 400]] as const) {
      const [g, ...rest] = run([[close, true], [gap, false], [close, true], [800, false]]);
      expect(g?.gesture, `${close}/${gap}`).toBe("double-blink");
      expect(Math.abs(g!.ago - (2 * close + gap))).toBeLessThan(80);
      expect(rest).toEqual([]);
    }
  });
  it("two ordinary blinks a second apart are not a click", () => {
    expect(run([[130, true], [900, false], [130, true], [900, false]])).toEqual([]);
  });
  it("older settings move over, except a double blink the person had given a job", () => {
    expect(moveClickToDoubleBlink("click", "none")).toEqual({ long: "none", double: "click" });
    expect(moveClickToDoubleBlink("back", "none")).toEqual({ long: "back", double: "click" });
    expect(moveClickToDoubleBlink("click", "love")).toEqual({ long: "click", double: "love" });
  });
});
