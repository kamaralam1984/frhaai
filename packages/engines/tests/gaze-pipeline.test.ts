import { describe, expect, it } from "vitest";
import { evaluate, facingAway, fitCalibration, isOldCalibration, validationPoints, predict, recenter, shouldCheckCentre, thirteenPointGrid, type CalibrationModel, type CalibrationSample } from "../src/eye-tracking/calibration";
import { BlinkGuard } from "../src/eye-tracking/eye-engine";
import { movePlace, viewportPlace } from "../src/eye-tracking/viewport-place";
import { GazeStabilizer } from "../src/math";
import * as turner from "./head-turner-sim";
import { H, STILL, W, look, rng, type Head } from "./eye-sim";

const screen = { width: W, height: H, dpr: 1 };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
type Noise = () => number;

function dots(n: Noise): CalibrationSample[] {
  return thirteenPointGrid(W, H).flatMap((target) => {
    const head: Head = { yaw: n() * 0.012, pitch: n() * 0.012, dx: n() * 0.3, dy: n() * 0.2, dz: n() * 0.4 };
    return Array.from({ length: 30 }, () => ({ target, features: look(target.x, target.y, n, 1, head) }));
  });
}
function headStage(n: Noise): CalibrationSample[] {
  const target = { x: W / 2, y: H / 2 };
  return Array.from({ length: 150 }, (_, i) => {
    const a = (i / 150) * Math.PI * 4;
    return { target, headMove: true, features: look(target.x, target.y, n, 1, { yaw: 0.15 * Math.sin(a), pitch: 0.1 * Math.sin(a / 2), dx: 0.6 * Math.sin(a), dy: 0, dz: Math.sin(a / 2) }) };
  });
}
const spots = [0.03, 0.5, 0.97].flatMap((y) => [0.03, 0.5, 0.97].map((x) => ({ x: x * W, y: y * H })));
function error(m: CalibrationModel, n: Noise, head: () => Head = () => STILL) {
  return mean(spots.map((t) => {
    const pose = head();
    const ps = Array.from({ length: 12 }, () => predict(m, look(t.x, t.y, n, 1, pose)));
    return Math.hypot(mean(ps.map((p) => p.x)) - t.x, mean(ps.map((p) => p.y)) - t.y);
  }));
}

describe("calibration on the simulated eye", () => {
  const seeds = [1, 2, 3, 4];
  const fits = seeds.map((s) => {
    const n = rng(s);
    const base = dots(n);
    return { n, base, plain: fitCalibration(base, screen), full: fitCalibration([...base, ...headStage(n)], screen) };
  });

  it("reaches the corners and edges", () => {
    expect(mean(fits.map((f) => error(f.full, f.n)))).toBeLessThan(35);
  });

  it("learns from the head-movement step to ignore head movement", () => {
    const moved = (n: Noise) => () => ({ yaw: n() * 0.07, pitch: n() * 0.05, dx: n() * 1.5, dy: n(), dz: n() * 2 });
    const plain = mean(fits.map((f) => error(f.plain, f.n, moved(f.n))));
    const full = mean(fits.map((f) => error(f.full, f.n, moved(f.n))));
    expect(full).toBeLessThan(plain * 0.7);
  });

  it("re-centres after a change of posture, but not while the eyes wander", () => {
    const { n, base, full } = fits[0]!;
    const shifted: CalibrationModel = { ...full, offset: { x: 150, y: -90 } };
    const c = { x: W / 2, y: H / 2 };
    const fixed = recenter(shifted, Array.from({ length: 30 }, () => ({ target: c, features: look(c.x, c.y, n) })));
    expect(error(shifted, n)).toBeGreaterThan(130);
    expect(error(fixed, n)).toBeLessThan(45);
    expect(shouldCheckCentre(fixed)).toBe(false);
    expect(shouldCheckCentre({ ...fixed, createdAt: Date.now() - 600_000 })).toBe(true);
    const wander = Array.from({ length: 30 }, (_, i) => ({ target: c, features: look(i % 2 ? 100 : W - 100, c.y, n) }));
    expect(() => recenter(full, wander)).toThrow(/Keep looking/);
    expect(() => recenter({ ...full, offset: { x: 1400, y: 0 } }, base.slice(0, 30))).toThrow(/calibrate again/);
  });

  it("still accepts samples and models saved before the new signals existed", () => {
    const old = dots(rng(9)).map((s) => {
      const { corner: _c, open: _o, lookX: _x, lookY: _y, ...features } = s.features;
      return { ...s, features };
    });
    const m = fitCalibration(old, screen);
    expect(isOldCalibration(m)).toBe(true);
    expect(isOldCalibration(fits[0]!.full)).toBe(false);
    // New frames carry the extra signals; an old model must ignore them.
    expect(error(m, rng(3))).toBeLessThan(120);
  });
});

describe("GazeStabilizer", () => {
  const run = (sd: number, fps: number) => {
    const n = rng(5), f = new GazeStabilizer(0.45), xs: number[] = [];
    for (let i = 0; i < fps * 6; i++) xs.push(f.filter((i < fps * 3 ? 200 : 1200) + n() * sd, 450 + n() * sd, (i * 1000) / fps).x);
    const rest = xs.slice(fps * 1.5, fps * 3);
    const m = mean(rest);
    return { jitter: Math.sqrt(mean(rest.map((x) => (x - m) ** 2))), // Within the noise itself counts as arrived: closer than that can't be told apart.
      arrive: (xs.slice(fps * 3).findIndex((x) => x > 1200 - Math.max(70, 1.5 * sd)) * 1000) / fps };
  };
  it("is calm at rest and quick on a jump, whatever the noise and frame rate", () => {
    for (const sd of [10, 45, 90]) for (const fps of [15, 30, 60]) {
      const r = run(sd, fps);
      expect(r.jitter, `sd ${sd} fps ${fps}`).toBeLessThan(sd / 3);
      expect(r.arrive).toBeGreaterThan(0);
      expect(r.arrive, `sd ${sd} fps ${fps}`).toBeLessThan(450);
    }
  });
  it("ignores a single-frame spike", () => {
    const f = new GazeStabilizer(0.5);
    for (let i = 0; i < 30; i++) f.filter(500, 500, i * 33);
    expect(f.filter(1400, 100, 30 * 33)).toEqual({ x: 500, y: 500 });
  });
});

describe("BlinkGuard", () => {
  it("holds through a blink, lets looking down pass, and never holds for long", () => {
    const g = new BlinkGuard();
    const blink = [0.1, 0.1, 0.35, 0.8, 0.8, 0.4, 0.1, 0.1, 0.1, 0.1];
    expect(blink.map((b, i) => g.hold(b, b > 0.6, i * 33))).toEqual([false, false, true, true, true, true, true, false, false, false]);
    g.reset();
    expect(Array.from({ length: 20 }, (_, i) => g.hold(0.1 + i * 0.02, false, i * 33)).some(Boolean)).toBe(false);
    g.reset();
    const noisy = Array.from({ length: 30 }, (_, i) => g.hold(i % 2 ? 0.1 : 0.4, false, i * 33));
    expect(noisy.slice(10).some((h) => !h)).toBe(true);
  });
});

describe("real-life use", () => {
  it("knows a turned face from the head-movement step of the calibration", () => {
    const n = rng(6);
    const wide = headStage(n).map((s, i) => ({ ...s, features: { ...s.features, yaw: 0.6 * Math.sin(i / 10) } }));
    const m = fitCalibration([...dots(n), ...wide], screen);
    expect(m.pose.yaw[1]).toBeGreaterThan(0.5); // the range alone would call a turned face normal
    expect(facingAway(m, { yaw: 0.5, pitch: 0 })).toBe(true);
    expect(facingAway(m, { yaw: -0.5, pitch: 0 })).toBe(true);
    expect(facingAway(m, { yaw: 0.2, pitch: 0.15 })).toBe(false);
  });

  it("puts the pointer in the right place in full screen, another window and another zoom", () => {
    // Calibrated below 87 px of tabs and address bar.
    const cal = viewportPlace(1, { screenX: 0, screenY: 25, outerHeight: 875, innerHeight: 788 });
    expect(cal.top).toBe(112);
    const full = viewportPlace(1, { screenX: 0, screenY: 0, outerHeight: 900, innerHeight: 900 });
    expect(movePlace({ x: 700, y: 400 }, cal, full)).toEqual({ x: 700, y: 512 });
    const zoomed = viewportPlace(1.25, { screenX: 100, screenY: 25, outerHeight: 875, innerHeight: 630.4 });
    const p = movePlace({ x: 600, y: 250 }, cal, zoomed);
    expect(p.x).toBeCloseTo(400);
    expect(p.y).toBeCloseTo(200);
    const back = movePlace(p, zoomed, cal);
    expect(back.x).toBeCloseTo(600);
  });

  it("loses no accuracy by also learning from the check dots", () => {
    const before: number[] = [], after: number[] = [];
    for (const s of [11, 12, 13, 14, 15, 16]) {
      const n = rng(s);
      const base = [...dots(n), ...headStage(n)];
      const check = validationPoints(W, H).flatMap((target) => Array.from({ length: 30 }, () => ({ target, features: look(target.x, target.y, n) })));
      const m = fitCalibration(base, screen);
      expect(evaluate(m, check).rating).toBe("good");
      before.push(error(m, n));
      after.push(error(fitCalibration([...base, ...check], screen), n));
    }
    console.log("edge error px", mean(before).toFixed(1), "->", mean(after).toFixed(1));
    expect(mean(after)).toBeLessThanOrEqual(mean(before) * 1.02);
  }, 20_000);
});

describe("someone who looks around by turning the head", () => {
  const size = { width: turner.W, height: turner.H, dpr: 1 };
  const spotsOn = [0.04, 0.5, 0.96].flatMap((y) => [0.03, 0.5, 0.97].map((x) => ({ x: x * turner.W, y: y * turner.H })));
  const off = (p: turner.Person, m: CalibrationModel) =>
    mean(spotsOn.map((t) => {
      const q = turner.watch(p, t.x, t.y, 2200).slice(-12).map((f) => predict(m, f));
      return Math.hypot(mean(q.map((r) => r.x)) - t.x, mean(q.map((r) => r.y)) - t.y);
    }));

  it("is accurate, and is again after sitting differently and re-centring", () => {
    const fresh: number[] = [], moved: number[] = [], fixed: number[] = [];
    for (let s = 1; s <= 8; s++) {
      const p = turner.person(rng(s));
      const m = fitCalibration([...turner.record(p, thirteenPointGrid(turner.W, turner.H)), ...turner.headStep(p), ...turner.record(p, validationPoints(turner.W, turner.H))], size);
      fresh.push(off(p, m));
      p.sit.dx += 1; p.sit.dy += 1.5; p.sit.dz += 3; p.sit.slump += 0.05;
      moved.push(off(p, m));
      fixed.push(off(p, recenter(m, turner.record(p, [{ x: turner.W / 2, y: turner.H / 2 }]))));
    }
    console.log("head turner px: fresh", mean(fresh).toFixed(0), "sat differently", mean(moved).toFixed(0), "re-centred", mean(fixed).toFixed(0));
    expect(mean(fresh)).toBeLessThan(100);
    expect(mean(fixed)).toBeLessThan(110);
    expect(mean(fixed)).toBeLessThan(mean(moved) / 2);
  });

  it("doesn't take looking at the edge of the screen for looking away", () => {
    const p = turner.person(rng(1), 1);
    const m = fitCalibration(turner.record(p, thirteenPointGrid(turner.W, turner.H)), size);
    // The head angles of a real calibration: middle -0.03, right edge -0.375, left edge 0.16.
    const real: CalibrationModel = { ...m, pose: { ...m.pose, home: { yaw: -0.03, pitch: -0.08 }, reach: { yaw: [-0.345, 0.19], pitch: [-0.09, 0.23] } } };
    expect(facingAway({ ...real, pose: { ...real.pose, reach: undefined } }, { yaw: -0.4, pitch: -0.08 })).toBe(true); // before
    expect(facingAway(real, { yaw: -0.4, pitch: -0.08 })).toBe(false);
    expect(facingAway(real, { yaw: -0.65, pitch: -0.08 })).toBe(true);
    expect(facingAway(real, { yaw: 0.4, pitch: -0.08 })).toBe(true);
    expect(facingAway(m, { yaw: m.pose.home!.yaw + m.pose.reach!.yaw[1] + 0.1, pitch: m.pose.home!.pitch })).toBe(false);
  });
});
