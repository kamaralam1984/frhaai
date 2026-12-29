import { describe, expect, it } from "vitest";
import { alignment } from "../src/face/face-identifier";
import { FaceLock, frontal, ownerCode, similarity } from "../src/face/face-lock";
import type { Point3 } from "../src/face/face-engine";

/** A flat face mesh: the outline is a circle, eyes and nose where the checks look. `who` travels in z. */
function face(x: number, y: number, who: number, turn = 0): Point3[] {
  const f = Array.from({ length: 478 }, (_, i) => ({ x: x + 0.05 * Math.cos(i * 2.4), y: y + 0.09 * Math.sin(i * 2.4), z: who }));
  f[33] = { x: x - 0.03, y: y - 0.02, z: who };
  f[263] = { x: x + 0.03, y: y - 0.02, z: who };
  f[1] = { x: x + turn, y, z: who };
  return f;
}
const ME = [1, 0, 0], OTHER = [0.1, 1, 0];
const code = (who: number) => (who === 1 ? ME : who === 3 ? [0.44, 0.9, 0] : OTHER);

function room() {
  let checks = 0;
  const lock = new FaceLock(async (f) => (checks++, code(f[0]!.z)));
  lock.setOwner(ME);
  let now = 0;
  const run = async (ms: number, faces: () => Point3[][]) => {
    let i = -1;
    for (const end = now + ms; now < end; now += 33) {
      i = lock.pick(faces(), now);
      await Promise.resolve().then(() => {}).then(() => {}).then(() => {});
    }
    return i;
  };
  return { lock, run, checks: () => checks };
}

describe("FaceLock", () => {
  it("lets everyone when it is off", () => {
    const lock = new FaceLock(async () => null);
    expect(lock.pick([face(0.5, 0.5, 2)], 0)).toBe(0);
    expect(lock.pick([], 1)).toBe(-1);
    expect(lock.state).toBe("off");
  });

  it("gives control to the owner quickly and never to someone else", async () => {
    const a = room();
    expect(a.lock.pick([face(0.5, 0.5, 1)], 0)).toBe(-1); // not before the first check
    expect(await a.run(200, () => [face(0.5, 0.5, 1)])).toBe(0);
    expect(a.lock.state).toBe("owner");
    const b = room();
    for (let i = 0; i < 20; i++) expect(await b.run(500, () => [face(0.5, 0.5, 2)])).toBe(-1);
    expect(b.lock.state).toBe("other");
  });

  it("follows the owner past people in the background, in any order", async () => {
    const { run } = room();
    expect(await run(1500, () => [face(0.2, 0.5, 2), face(0.6, 0.5, 1)])).toBe(1);
    expect(await run(1000, () => [face(0.6, 0.5, 1), face(0.2, 0.5, 2)])).toBe(0);
    expect(await run(1000, () => [face(0.2, 0.5, 2)])).toBe(-1); // the owner left
  });

  it("takes control away when someone takes the owner's seat", async () => {
    const { run, lock } = room();
    await run(500, () => [face(0.5, 0.5, 1)]);
    await run(700, () => []);
    expect(lock.state).toBe("nobody");
    expect(await run(1000, () => [face(0.5, 0.5, 2)])).toBe(-1); // away for a moment
    await run(1000, () => [face(0.5, 0.5, 1)]);
    // Swapped between two frames without a gap: found out by the regular check.
    expect(await run(4000, () => [face(0.5, 0.5, 2)])).toBe(-1);
  });

  it("two faces close together must both prove themselves again", async () => {
    const { run, lock } = room();
    await run(500, () => [face(0.5, 0.5, 1)]);
    const i = lock.pick([face(0.5, 0.5, 1), face(0.52, 0.5, 2)], 505);
    expect(i).toBe(-1);
  });

  it("keeps the owner through poor looks and turned heads", async () => {
    const { run } = room();
    await run(500, () => [face(0.5, 0.5, 1)]);
    expect(await run(5000, () => [face(0.5, 0.5, 3)])).toBe(0); // alike, but less
    expect(await run(5000, () => [face(0.5, 0.5, 2, 0.028)])).toBe(0); // turned: not compared
  });

  it("checks rarely once the owner is known", async () => {
    const { run, checks } = room();
    await run(10_000, () => [face(0.5, 0.5, 1)]);
    expect(checks()).toBeLessThan(8);
  });
});

describe("face codes", () => {
  it("averages one person and refuses a mix of two", () => {
    const noisy = (c: number[], i: number) => c.map((v, j) => v + 0.1 * Math.sin(i * 7 + j));
    const mine = Array.from({ length: 10 }, (_, i) => noisy(ME, i));
    expect(similarity(ownerCode(mine)!, ME)).toBeGreaterThan(0.98);
    expect(ownerCode(mine.slice(0, 4))).toBeNull();
    expect(ownerCode([...mine.slice(0, 5), ...Array.from({ length: 5 }, (_, i) => noisy([0, 1, 0], i))])).toBeNull();
  });

  it("lays a tilted face upright on the template", () => {
    const T = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
    const a = 0.4, s = 3;
    const f: Point3[] = [];
    [468, 473, 1, 61, 291].forEach((id, i) => {
      const [x, y] = T[i]!;
      f[id] = { x: (s * (x! * Math.cos(a) - y! * Math.sin(a)) + 400) / 1280, y: (s * (x! * Math.sin(a) + y! * Math.cos(a)) + 100) / 720, z: 0 };
    });
    const m = alignment(f, 1280, 720);
    const p = f[1]!;
    expect(m.a * p.x * 1280 - m.b * p.y * 720 + m.tx).toBeCloseTo(56.0252, 2);
    expect(m.b * p.x * 1280 + m.a * p.y * 720 + m.ty).toBeCloseTo(71.7366, 2);
  });

  it("knows a face looking at the camera", () => {
    expect(frontal(face(0.5, 0.5, 1))).toBe(true);
    expect(frontal(face(0.5, 0.5, 1, 0.028))).toBe(false);
  });
});
