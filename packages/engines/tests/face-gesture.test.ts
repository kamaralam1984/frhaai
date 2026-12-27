import { describe, expect, it } from "vitest";
import { FaceGestureDetector, defaultFaceGestureConfig, type FaceGesture } from "../src/face-movement/face-gesture-detector";

const D = Math.PI / 180;
type Seg = { ms: number; yaw?: number; pitch?: number; roll?: number; jaw?: number; smile?: number; face?: boolean };

function run(segs: Seg[]) {
  const d = new FaceGestureDetector({ ...defaultFaceGestureConfig, enabled: { ...defaultFaceGestureConfig.enabled, smile: true, "tilt-left": true, "tilt-right": true } });
  const out: FaceGesture[] = [];
  let t = 0;
  const all: Seg[] = [{ ms: 1000 }, ...segs];
  for (const s of all) {
    for (let i = 0; i < Math.max(1, Math.round(s.ms / 33)); i++) {
      out.push(...d.update({ t: (t += 33), face: s.face ?? true, yaw: (s.yaw ?? 0) * D, pitch: (s.pitch ?? 0) * D, roll: (s.roll ?? 0) * D, jawOpen: s.jaw ?? 0.05, smile: s.smile ?? 0.1 }).map((e) => e.gesture));
    }
  }
  return out;
}

describe("FaceGestureDetector", () => {
  it("ignores small involuntary movements inside the dead zone", () => {
    const segs: Seg[] = [];
    for (let i = 0; i < 40; i++) segs.push({ ms: 200, yaw: (i % 2 ? 1 : -1) * 8, pitch: (i % 3) * 4 - 4 });
    expect(run(segs)).toEqual([]);
  });

  it("detects a held head turn once", () => {
    expect(run([{ ms: 800, yaw: -25 }, { ms: 500 }])).toEqual(["head-left"]);
    expect(run([{ ms: 800, yaw: 25 }, { ms: 500 }])).toEqual(["head-right"]);
  });

  it("requires holding (a quick glance does not count)", () => {
    expect(run([{ ms: 200, yaw: 30 }, { ms: 500 }])).toEqual([]);
  });

  it("requires a return to neutral before repeating", () => {
    expect(run([{ ms: 3000, pitch: 20 }])).toEqual(["head-down"]);
    expect(run([{ ms: 600, pitch: 20 }, { ms: 1200 }, { ms: 600, pitch: 20 }, { ms: 300 }])).toEqual(["head-down", "head-down"]);
  });

  it("detects nod up, tilt, mouth open and smile", () => {
    expect(run([{ ms: 600, pitch: -20 }, { ms: 300 }])).toEqual(["head-up"]);
    expect(run([{ ms: 600, roll: 22 }, { ms: 300 }])).toEqual(["tilt-left"]);
    expect(run([{ ms: 600, jaw: 0.8 }, { ms: 300 }])).toEqual(["mouth-open"]);
    expect(run([{ ms: 600, smile: 0.85 }, { ms: 300 }])).toEqual(["smile"]);
  });

  it("respects disabled gestures", () => {
    const d = new FaceGestureDetector({ ...defaultFaceGestureConfig, enabled: { ...defaultFaceGestureConfig.enabled, "head-left": false } });
    let t = 0;
    const out: FaceGesture[] = [];
    for (let i = 0; i < 30; i++) d.update({ t: (t += 33), face: true, yaw: 0, pitch: 0, roll: 0, jawOpen: 0, smile: 0 });
    for (let i = 0; i < 30; i++) out.push(...d.update({ t: (t += 33), face: true, yaw: -30 * D, pitch: 0, roll: 0, jawOpen: 0, smile: 0 }).map((e) => e.gesture));
    expect(out).toEqual([]);
  });

  it("reports face lost and found", () => {
    expect(run([{ ms: 2500, face: false }, { ms: 300 }])).toEqual(["face-lost", "face-found"]);
  });

  it("is relative to the captured neutral pose (user slightly turned)", () => {
    const d = new FaceGestureDetector(defaultFaceGestureConfig);
    let t = 0;
    const out: FaceGesture[] = [];
    for (let i = 0; i < 40; i++) out.push(...d.update({ t: (t += 33), face: true, yaw: 12 * D, pitch: 0, roll: 0, jawOpen: 0, smile: 0 }).map((e) => e.gesture));
    expect(out).toEqual([]);
  });
});
