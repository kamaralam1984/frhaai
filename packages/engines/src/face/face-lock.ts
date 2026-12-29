import { FACE_OVAL } from "./landmarks";
import type { Point3 } from "./face-engine";

/** Who is in front of the camera, compared with the person who calibrated. */
export type OwnerState = "off" | "nobody" | "checking" | "owner" | "other";

/** Similarity (-1..1) of two face codes. */
export const similarity = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    aa += a[i]! ** 2;
    bb += b[i]! ** 2;
  }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
};

// Measured on photos of 34 people (LFW), codes made from five photos: strangers reached 0.41 at most in 1163
// comparisons, the same person was above 0.5 in 96%.
/** One look this alike is enough… */
const SURE = 0.5;
/** …this alike must happen twice in a row… */
const ACCEPT = 0.44;
/** …and the owner has to fall below this several times in a row to be locked out (hand on the face, bad light). */
const KEEP = 0.35;
const MISSES = 3;

interface Track {
  x: number;
  y: number;
  size: number;
  seen: number;
  state: "checking" | "owner" | "other";
  good: number;
  bad: number;
  checked: number;
}

/**
 * Lets only the calibrated person control the pointer. A face is compared when it appears and again every
 * few seconds; in between it is followed from frame to frame, so a face that jumps (one person replacing
 * another) has to prove itself again before it can do anything.
 */
export class FaceLock {
  private owner: number[] | null = null;
  private tracks: Track[] = [];
  private busy = false;
  private generation = 0;
  state: OwnerState = "off";

  constructor(private identify: (face: Point3[]) => Promise<ArrayLike<number> | null>) {}

  setOwner(code: number[] | null) {
    this.owner = code;
    this.tracks = [];
    this.generation++;
    this.state = code ? "nobody" : "off";
  }

  get active() {
    return !!this.owner;
  }

  /** Index of the face that may control, or -1. */
  pick(faces: Point3[][], now: number, aspect = 16 / 9): number {
    if (!this.owner) return faces.length ? 0 : -1;
    const boxes = faces.map((f) => place(f, aspect));
    const old = this.tracks;
    this.tracks = boxes.map((b) => {
      const same = old.filter((t) => now - t.seen < 400 && Math.hypot(t.x - b.x, t.y - b.y) < b.size * 0.5 && t.size / b.size < 1.5 && b.size / t.size < 1.5);
      // Two candidates close together: impossible to say who is who, so ask again.
      const crowded = boxes.some((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < b.size * 0.5);
      const t = same.length === 1 && !crowded ? same[0]! : { state: "checking" as const, good: 0, bad: 0, checked: -Infinity };
      return { ...t, ...b, seen: now };
    });
    // Carry verdicts that are still being worked out over to the new objects.
    this.check(faces, now);
    const i = this.tracks.findIndex((t) => t.state === "owner");
    this.state = i >= 0 ? "owner" : !faces.length ? "nobody" : this.tracks.some((t) => t.state === "checking") ? "checking" : "other";
    return i;
  }

  private check(faces: Point3[][], now: number) {
    if (this.busy) return;
    const every = { checking: 150, other: 500, owner: this.tracks.length > 1 ? 700 : 2000 };
    let next = -1;
    let most = 0;
    this.tracks.forEach((t, i) => {
      const wait = t.state === "owner" && t.bad ? 250 : every[t.state];
      const due = (now - t.checked) / wait;
      if (due >= 1 && due > most && frontal(faces[i]!)) {
        most = due;
        next = i;
      }
    });
    if (next < 0) return;
    const at = this.tracks[next]!;
    const { x, y, size } = at;
    at.checked = now;
    this.busy = true;
    const generation = this.generation;
    void this.identify(faces[next]!)
      .catch(() => null)
      .then((code) => {
        this.busy = false;
        if (!code || generation !== this.generation || !this.owner) return;
        // The face has moved on a few frames; it is the one continuing the same track.
        const t = this.tracks.find((q) => q.checked === now && Math.hypot(q.x - x, q.y - y) < size);
        if (t) judge(t, similarity(code, this.owner));
      });
  }
}

function judge(t: Track, s: number) {
  if (t.state === "owner") {
    t.bad = s < KEEP ? t.bad + 1 : 0;
    if (t.bad >= MISSES) Object.assign(t, { state: "other", good: 0, bad: 0 });
    return;
  }
  t.good = s >= ACCEPT ? t.good + 1 : 0;
  t.bad = s >= ACCEPT ? 0 : t.bad + 1;
  if (s >= SURE || t.good >= 2) Object.assign(t, { state: "owner", good: 0, bad: 0 });
  else if (t.bad >= MISSES) t.state = "other";
}

/** Middle and width of a face, in units of the picture's height. */
function place(f: Point3[], aspect: number) {
  const xs = FACE_OVAL.map((i) => f[i]!.x * aspect);
  const ys = FACE_OVAL.map((i) => f[i]!.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  return { x: (left + right) / 2, y: (top + bottom) / 2, size: Math.max(right - left, 1e-3) };
}

/** A face turned to the side looks different to the recogniser, so wait until it faces the camera. */
export function frontal(f: Point3[]) {
  const l = f[33]!.x, r = f[263]!.x, nose = f[1]!.x;
  const w = r - l;
  return w > 0 && Math.abs((nose - l) / w - 0.5) < 0.3;
}

/** One code from many looks during calibration, or null when they don't belong to the same person. */
export function ownerCode(codes: ArrayLike<number>[]): number[] | null {
  if (codes.length < 5) return null;
  const unit = codes.map((c) => {
    const n = Math.hypot(...Array.from(c)) || 1;
    return Array.from(c, (v) => v / n);
  });
  // Compare with the most typical look, not with the average: the average of two people resembles both.
  const like = (u: number[]) => unit.filter((o) => similarity(u, o) >= 0.45);
  const mine = unit.map(like).reduce((a, b) => (b.length > a.length ? b : a));
  if (mine.length < unit.length * 0.8) return null;
  return mine[0]!.map((_, j) => Math.round((mine.reduce((s, u) => s + u[j]!, 0) / mine.length) * 1e4) / 1e4);
}
