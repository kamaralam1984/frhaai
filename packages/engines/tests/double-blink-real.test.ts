import { describe, expect, it } from "vitest";
import { BlinkEngine } from "../src/blink/blink-engine";
import type { FaceEngine, FaceFrame } from "../src/face/face-engine";
import { rng } from "./eye-sim";

/**
 * Lids as the face model reports them: they rise and fall smoothly, often without reading as fully shut,
 * the scores are noisy, and closed eyes also read as looking down. Made-up signals, not recordings.
 */
interface Move { at: number; close: number; peak: number; down?: number; ramp?: number; one?: boolean }
async function lids(moves: Move[], o: { fps?: number; ms?: number; rest?: number; lookDown?: number; noise?: number; seed?: number; phase?: number } = {}) {
  const { fps = 30, ms = 5500, rest = 0.1, lookDown = 0.1, noise = 0.015, seed = 1, phase = 0 } = o;
  let feed: (f: FaceFrame) => void = () => {};
  const e = new BlinkEngine(), out: string[] = [], n = rng(seed);
  e.onGesture((g) => g.gesture !== "natural-blink" && out.push(g.gesture));
  await e.init({ face: { onFrame: (fn: typeof feed) => ((feed = fn), () => {}) } as unknown as FaceEngine });
  await e.start();
  for (let t = phase; t < ms; t += 1000 / fps) {
    let l = rest, r = rest, d = lookDown;
    for (const m of moves) {
      const ramp = m.ramp ?? 80;
      const c = Math.max(0, Math.min(1, (t - m.at + ramp) / ramp, (m.at + m.close + ramp - t) / ramp));
      l = Math.max(l, rest + (m.peak - rest) * c);
      if (!m.one) r = Math.max(r, rest + (m.peak - rest) * c);
      d = Math.max(d, lookDown + ((m.down ?? 0.8) - lookDown) * c);
    }
    feed({ timestamp: t, faceDetected: true, landmarks: [], videoWidth: 640, videoHeight: 480, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], blendshapes: { eyeBlinkLeft: l + n() * noise, eyeBlinkRight: r + n() * noise, eyeLookDownLeft: d, eyeLookDownRight: d } });
  }
  return out;
}
const twice = (close: number, gap: number, peak: number, down = 0.8): Move[] => [{ at: 3000, close, peak, down }, { at: 3000 + close + gap, close, peak, down }];
const share = async (moves: Move[], o: Parameters<typeof lids>[1]) => {
  let ok = 0;
  for (let i = 0; i < 12; i++) if ((await lids(moves, { ...o, seed: i + 1, phase: (i / 12) * (1000 / (o?.fps ?? 30)) })).join() === "double-blink") ok++;
  return ok / 12;
};

describe("closing both eyes twice, as cameras see it", () => {
  it("is found when the eyes close only lightly, or while looking down", async () => {
    const rows: Record<string, unknown>[] = [];
    let worst = 1;
    for (const fps of [12, 20, 30]) for (const peak of [0.55, 0.7, 0.9]) for (const [rest, lookDown] of [[0.1, 0.1], [0.3, 0.5]] as const) {
      const row = { fps, peak, rest, quick: await share(twice(80, 200, peak), { fps, rest, lookDown }), normal: await share(twice(130, 250, peak), { fps, rest, lookDown }), slow: await share(twice(250, 380, peak), { fps, rest, lookDown }) };
      rows.push(row);
      if (peak - rest >= 0.4) worst = Math.min(worst, row.normal, row.slow);
    }
    console.table(rows);
    expect(worst).toBeGreaterThanOrEqual(0.9);
  });

  it("works while reading the bottom of the page", async () => {
    expect(await share(twice(150, 250, 0.85, 0.95), { rest: 0.42, lookDown: 0.75 })).toBeGreaterThanOrEqual(0.9);
  });

  it("is not seen in ordinary behaviour", async () => {
    const quiet = async (moves: Move[], o: Parameters<typeof lids>[1] = {}) => {
      for (const seed of [1, 2, 3]) expect(await lids(moves, { ...o, seed })).toEqual([]);
    };
    await quiet(Array.from({ length: 16 }, (_, i) => ({ at: 2000 + i * 3400 + (i % 3) * 300, close: 60 + (i % 4) * 40, peak: 0.6 + (i % 3) * 0.15 })), { ms: 60_000 }); // blinking for a minute
    await quiet([{ at: 2000, close: 1500, peak: 0.45, down: 0.8 }, { at: 4300, close: 1500, peak: 0.45, down: 0.8 }], { ms: 8000 }); // looking down and up again
    await quiet([{ at: 2000, close: 300, peak: 0.4, down: 0.75 }, { at: 2700, close: 300, peak: 0.4, down: 0.75 }]); // two short glances down
    await quiet([], { ms: 30_000, noise: 0.05 }); // a noisy camera
    for (const g of [await lids([{ at: 3000, close: 100, peak: 0.8, down: 0.1, one: true }, { at: 3400, close: 100, peak: 0.8, down: 0.1, one: true }])]) expect(g).not.toContain("double-blink"); // one eye
  });
});
