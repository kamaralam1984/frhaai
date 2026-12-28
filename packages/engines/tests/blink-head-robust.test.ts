import { describe, expect, it } from "vitest";
import { BlinkDetector, defaultBlinkConfig } from "../src/blink/blink-detector";
import { BlinkEngine } from "../src/blink/blink-engine";
import type { FaceEngine, FaceFrame } from "../src/face/face-engine";
import * as Face from "../src/face-movement/face-gesture-detector";

// Awkward but ordinary situations; synthetic signals, not recordings of real people.
type B = [ms: number, left: number, right: number, reliable?: boolean];
function blink(segs: B[], rest = 0.05, dt = 33) {
  const d = new BlinkDetector({ ...defaultBlinkConfig });
  const out: string[] = [];
  let t = 0;
  for (const [ms, left, right, reliable = true] of [[2000, rest, rest] as B, ...segs]) {
    for (let i = 0; i < Math.max(1, Math.round(ms / dt)); i++) out.push(...d.update({ t: (t += dt), left, right, reliable }).map((e) => e.gesture));
  }
  return out.filter((g) => g !== "natural-blink");
}

describe("blinks in awkward conditions", () => {
  it("a flickering or lost frame doesn't cancel a long blink", () => {
    expect(blink([[400, 0.9, 0.9], [33, 0.2, 0.2], [500, 0.9, 0.9], [500, 0.05, 0.05]])).toEqual(["long-blink"]);
    expect(blink([[400, 0.9, 0.9], [66, 0, 0, false], [500, 0.9, 0.9], [500, 0.05, 0.05]])).toEqual(["long-blink"]);
  });
  it("one eye opening a moment later is not a wink", () => {
    expect(blink([[1800, 0.9, 0.9], [66, 0.9, 0.05], [800, 0.05, 0.05]])).toEqual(["long-blink"]);
  });
  it("sees a wink when the other eye narrows too", () => {
    expect(blink([[500, 0.9, 0.38], [600, 0.05, 0.05]])).toEqual(["wink-left"]);
  });
  it("learns eyes that never read as fully closed", () => {
    const natural = Array.from({ length: 8 }, () => [[1500, 0.05, 0.05], [130, 0.48, 0.48]] as B[]).flat();
    expect(blink([...natural, [1000, 0.05, 0.05], [1000, 0.48, 0.48], [500, 0.05, 0.05]])).toEqual(["long-blink"]);
  });
  it("works for eyes that are half closed at rest", () => {
    expect(blink([[3000, 0.55, 0.55], [1000, 0.95, 0.95], [500, 0.55, 0.55]], 0.55)).toEqual(["long-blink"]);
  });
  it("long and double blinks also work on a slow camera", () => {
    expect(blink([[1000, 0.9, 0.9], [500, 0.05, 0.05]], 0.05, 90)).toEqual(["long-blink"]);
    expect(blink([[180, 0.9, 0.9], [180, 0.05, 0.05], [180, 0.9, 0.9], [900, 0.05, 0.05]], 0.05, 90)).toEqual(["double-blink"]);
  });
});

describe("BlinkEngine", () => {
  async function engine(segs: [ms: number, blink: number, down: number, pitch?: number][]) {
    let feed: (f: FaceFrame) => void = () => {};
    const e = new BlinkEngine();
    const out: string[] = [];
    e.onGesture((g) => g.gesture !== "natural-blink" && out.push(g.gesture));
    await e.init({ face: { onFrame: (fn: typeof feed) => ((feed = fn), () => {}) } as unknown as FaceEngine });
    await e.start();
    let t = 0;
    for (const [ms, b, down, pitch = 0] of segs) {
      const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
      for (let i = 0; i < Math.round(ms / 33); i++)
        feed({ timestamp: (t += 33), faceDetected: true, landmarks: [], videoWidth: 640, videoHeight: 480, matrix: [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1], blendshapes: { eyeBlinkLeft: b, eyeBlinkRight: b, eyeLookDownLeft: down, eyeLookDownRight: down } });
    }
    return out;
  }
  it("accepts a long blink although closed eyes also read as looking down", async () => {
    expect(await engine([[1500, 0.05, 0.1], [33, 0.5, 0.7], [1000, 0.9, 0.8], [33, 0.5, 0.7], [500, 0.05, 0.1]])).toEqual(["long-blink"]);
  });
  it("still ignores someone looking down", async () => {
    expect(await engine([[1500, 0.05, 0.1], [2000, 0.6, 0.8], [500, 0.05, 0.1]])).toEqual([]);
    expect(await engine([[1500, 0.05, 0.1], [600, 0.6, 0.8], [1500, 0.85, 0.85], [500, 0.05, 0.1]])).toEqual([]);
  });
  it("works when the camera looks up at the face, e.g. a tablet on the lap", async () => {
    expect(await engine([[1500, 0.05, 0.1, 0.5], [1000, 0.9, 0.3, 0.5], [500, 0.05, 0.1, 0.5]])).toEqual(["long-blink"]);
  });
});

const D = Math.PI / 180;
type H = { ms: number; yaw?: number; pitch?: number; jitter?: number; to?: number; smile?: number };
function head(segs: H[]) {
  const d = new Face.FaceGestureDetector({ ...Face.defaultFaceGestureConfig, enabled: { ...Face.defaultFaceGestureConfig.enabled, smile: true } });
  const out: string[] = [];
  let t = 0;
  for (const s of segs) {
    const n = Math.round(s.ms / 33);
    for (let i = 0; i < n; i++) {
      const from = s.yaw ?? 0;
      const yaw = from + ((s.to ?? from) - from) * (i / n) + (s.jitter ?? 0) * (i % 2 ? 1 : -1);
      out.push(...d.update({ t: (t += 33), face: true, yaw: yaw * D, pitch: (s.pitch ?? 0) * D, roll: 0, jawOpen: 0.05, smile: s.smile ?? 0.1 }).map((e) => e.gesture));
    }
  }
  return out;
}

describe("head gestures in awkward conditions", () => {
  it("jitter around the threshold doesn't restart the hold", () => {
    expect(head([{ ms: 1000 }, { ms: 900, yaw: 19, jitter: 2.5 }, { ms: 500 }])).toEqual(["head-right"]);
  });
  it("waits for a still head before choosing neutral", () => {
    expect(head([{ ms: 500, yaw: 30, to: 0 }, { ms: 3000 }])).toEqual([]);
    expect(head([{ ms: 500, yaw: 30, to: 0 }, { ms: 1500 }, { ms: 700, yaw: 25 }, { ms: 500 }])).toEqual(["head-right"]);
  });
  it("follows slow slumping without false gestures", () => {
    expect(head([{ ms: 1000 }, { ms: 120_000, yaw: 0, to: 25 }, { ms: 3000, yaw: 25 }, { ms: 700, yaw: 0 }])).toEqual(["head-left"]);
  });
  it("keeps working after a change of posture, and going back is not a gesture", () => {
    const moved = [{ ms: 1000 }, { ms: 9000, yaw: 25 }];
    expect(head([...moved, { ms: 700, yaw: 50 }, { ms: 600, yaw: 25 }])).toEqual(["head-right", "head-right"]);
    expect(head([...moved, { ms: 3000, yaw: 0 }])).toEqual(["head-right"]);
  });
  it("measures a smile from the resting face", () => {
    expect(head([{ ms: 1000, smile: 0.35 }, { ms: 1500, smile: 0.62 }])).toEqual([]);
    expect(head([{ ms: 1000, smile: 0.35 }, { ms: 800, smile: 0.95 }])).toEqual(["smile"]);
  });
  it("fits thresholds to a small range of movement", () => {
    const now = { yawDeg: 18, pitchDeg: 14, rollDeg: 16 };
    expect(Face.fitThresholds({ left: 15, right: 40, up: 12, down: 20, tiltLeft: 0, tiltRight: 2 }, now)).toEqual({ yawDeg: 9, pitchDeg: 7, rollDeg: 16 });
  });
});
