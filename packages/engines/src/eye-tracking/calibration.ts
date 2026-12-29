import { median, ridgeFit, dot } from "../math/ridge";
import type { ViewportPlace } from "./viewport-place";
import { BASIC_FEATURES, featureVector, hasRichFeatures, type GazeFeatures } from "./features";

export interface CalibrationSample {
  /** Target in CSS pixels (viewport) */
  target: { x: number; y: number };
  features: GazeFeatures;
  /** Captured while the head was moving on purpose with the eyes on one dot */
  headMove?: boolean;
}

export interface CalibrationModel {
  version: 1;
  createdAt: number;
  screen: { width: number; height: number; dpr: number };
  mean: number[];
  std: number[];
  wx: number[];
  wy: number[];
  lambda: number;
  /** Regularisation of the vertical axis, when it differs from `lambda` */
  lambdaY?: number;
  /** Constant shift from a quick re-centre, in CSS px */
  offset?: { x: number; y: number };
  /** Head pose seen during calibration, to judge confidence later. `reach`: how far from `home` the head turned to look at the dots. */
  pose: { yaw: [number, number]; pitch: [number, number]; scale: [number, number]; home?: { yaw: number; pitch: number }; reach?: { yaw: [number, number]; pitch: [number, number] } };
  /** Where on the display the page was while calibrating (display units), and its zoom */
  place?: ViewportPlace;
  /** Face code (128 numbers) of the person who calibrated, when only they may control the pointer */
  owner?: number[];
  /** Measured on held-out validation points (CSS px). Null until validated. */
  validation: CalibrationQuality | null;
  pointCount: number;
  sampleCount: number;
  /**
   * Eye-closure level above which this person's eyes count as closed. Lids drop when looking
   * down, so a fixed level would freeze the pointer near the bottom of the screen for some people.
   */
  closedAt?: number;
}

export interface CalibrationQuality {
  meanErrorPx: number;
  medianErrorPx: number;
  /** Mean error as % of the screen diagonal */
  errorPctDiag: number;
  rating: "good" | "fair" | "poor";
  points: { target: { x: number; y: number }; estimate: { x: number; y: number }; errorPx: number }[];
}

/** 9-point grid (3x3) at 10% / 50% / 90% of the viewport. */
export function ninePointGrid(width: number, height: number, margin = 0.1) {
  const xs = [margin, 0.5, 1 - margin];
  const ys = [margin, 0.5, 1 - margin];
  const pts: { x: number; y: number }[] = [];
  for (const y of ys) for (const x of xs) pts.push({ x: Math.round(x * width), y: Math.round(y * height) });
  // Start in the centre, then go around — easier on the eyes than row-by-row.
  const order = [4, 0, 1, 2, 5, 8, 7, 6, 3];
  return order.map((i) => pts[i]!);
}

/**
 * 13 points: the 9-point grid pushed out to 5% from the edges, plus 4 inner points. The pointer is
 * only reliable where it was taught, so the dots have to reach (nearly) as far as the screen does.
 */
export function thirteenPointGrid(width: number, height: number, margin = 0.05) {
  const inner = [
    { x: 0.25, y: 0.25 },
    { x: 0.75, y: 0.25 },
    { x: 0.75, y: 0.75 },
    { x: 0.25, y: 0.75 },
  ].map((p) => ({ x: Math.round(p.x * width), y: Math.round(p.y * height) }));
  return [...ninePointGrid(width, height, margin), ...inner];
}

export function fivePointGrid(width: number, height: number, margin = 0.1) {
  return [
    { x: 0.5, y: 0.5 },
    { x: margin, y: margin },
    { x: 1 - margin, y: margin },
    { x: 1 - margin, y: 1 - margin },
    { x: margin, y: 1 - margin },
  ].map((p) => ({ x: Math.round(p.x * width), y: Math.round(p.y * height) }));
}

/** Validation points sit between calibration points so they are genuinely held out. Two are near the sides. */
export function validationPoints(width: number, height: number) {
  return [
    { x: 0.4, y: 0.25 },
    { x: 0.92, y: 0.3 },
    { x: 0.65, y: 0.6 },
    { x: 0.6, y: 0.9 },
    { x: 0.35, y: 0.7 },
    { x: 0.08, y: 0.4 },
  ].map((p) => ({ x: Math.round(p.x * width), y: Math.round(p.y * height) }));
}

/** Feature order from featureVector: h, v, h², v², hv, hL-hR, yaw, pitch, noseX, noseY, scale, then corner, corner², h·corner, open, lookX, lookY. */
const STD_FLOOR = [0, 0, 0, 0, 0, 0, 0.05, 0.05, 0.03, 0.03, 0.01, 0, 0, 0, 0.02, 0.05, 0.05];
const LAMBDAS = [0.3, 1, 3, 10, 30, 100];

function quantile(xs: number[], q: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
}

/** Reduce each target's samples to robust per-feature medians plus a subset of raw samples. */
function robust(samples: CalibrationSample[], rich: boolean): Row[] {
  const byTarget = new Map<string, CalibrationSample[]>();
  const moving = samples.filter((s) => s.headMove);
  for (const s of samples) {
    if (s.headMove) continue;
    const k = `${s.target.x},${s.target.y}`;
    const arr = byTarget.get(k) ?? [];
    arr.push(s);
    byTarget.set(k, arr);
  }
  const out: Row[] = [];
  for (const arr of byTarget.values()) {
    // drop frames with closed eyes
    const closed = Math.max(0.45, median(arr.map((s) => s.features.blink)) + 0.15);
    const open = arr.filter((s) => s.features.blink < closed);
    const use = open.length >= 3 ? open : arr;
    const vecs = use.map((s) => featureVector(s.features, rich));
    // keep raw rows close to the per-target median (trims saccades and blinks)
    const med = vecs[0]!.map((_, j) => median(vecs.map((v) => v[j]!)));
    const dist = vecs.map((v) => Math.hypot(v[0]! - med[0]!, v[1]! - med[1]!));
    const cutoff = median(dist) * 2.5 + 1e-9;
    for (let i = 0; i < vecs.length; i++) if (dist[i]! <= cutoff) out.push({ target: use[i]!.target, vec: vecs[i]! });
  }
  // Head-movement frames differ from each other on purpose, so only blinks are removed. They all share
  // one target, so take an even spread instead of letting them outweigh the other dots.
  const closedLimit = Math.max(0.45, moving.length ? median(moving.map((s) => s.features.blink)) + 0.15 : 0);
  const open = moving.filter((s) => s.features.blink < closedLimit);
  const every = Math.max(1, Math.ceil(open.length / MAX_HEAD_ROWS));
  open.forEach((s, i) => i % every === 0 && out.push({ target: s.target, vec: featureVector(s.features, rich), headMove: true }));
  return out;
}

type Row = { target: { x: number; y: number }; vec: number[]; headMove?: boolean };
const MAX_HEAD_ROWS = 80;
const dotId = (r: Row) => `${r.target.x},${r.target.y}`;

/**
 * Regularisation pulls predictions towards the middle, so the pointer would stop short of the edges.
 * Measure by how much on the calibration dots and stretch the axis back.
 */
function unshrink(X: number[][], rows: Row[], w: number[], axis: "x" | "y"): number[] {
  const groups = new Map<string, { t: number; p: number[] }>();
  rows.forEach((r, i) => {
    if (r.headMove) return;
    const g = groups.get(dotId(r)) ?? { t: r.target[axis], p: [] };
    g.p.push(dot(X[i]!, w));
    groups.set(dotId(r), g);
  });
  const pts = [...groups.values()].map((g) => ({ t: g.t, p: median(g.p) }));
  const mt = pts.reduce((s, q) => s + q.t, 0) / pts.length;
  const mp = pts.reduce((s, q) => s + q.p, 0) / pts.length;
  const varT = pts.reduce((s, q) => s + (q.t - mt) ** 2, 0);
  const slope = varT > 0 ? pts.reduce((s, q) => s + (q.t - mt) * (q.p - mp), 0) / varT : 1;
  // Under one half the eyes barely moved with the dots: stretching would only amplify noise.
  if (slope >= 1 || slope < 0.5) return w;
  return w.map((v, j) => (j === 0 ? (v - mp) / slope + mt : v / slope));
}

function fitRows(rows: Row[], lambda: number, lambdaY = lambda) {
  const d = rows[0]!.vec.length;
  const mean = new Array<number>(d).fill(0);
  for (const r of rows) r.vec.forEach((v, j) => (mean[j]! += v / rows.length));
  const std = new Array<number>(d).fill(0);
  for (const r of rows) r.vec.forEach((v, j) => (std[j]! += (v - mean[j]!) ** 2 / rows.length));
  // The head is held still while calibrating, so its features barely vary. Without a floor that tiny
  // spread is stretched to full scale and a small head movement later throws the pointer across the screen.
  for (let j = 0; j < d; j++) std[j] = Math.max(Math.sqrt(std[j]!), STD_FLOOR[j] ?? 0) || 1;
  const X = rows.map((r) => [1, ...r.vec.map((v, j) => (v - mean[j]!) / std[j]!)]);
  return {
    mean,
    std,
    wx: unshrink(X, rows, ridgeFit(X, rows.map((r) => r.target.x), lambda), "x"),
    wy: unshrink(X, rows, ridgeFit(X, rows.map((r) => r.target.y), lambdaY), "y"),
  };
}

/**
 * Pick the regularisation that best predicts dots the fit has not seen (leave one dot out).
 * Each axis gets its own: looking up and down is a much weaker signal than left and right.
 */
function chooseLambda(rows: Row[]): { x: number; y: number } {
  const ids = [...new Set(rows.filter((r) => !r.headMove).map(dotId))];
  if (ids.length < 5) return { x: 1, y: 1 };
  const best = { x: 1, y: 1 };
  const bestErr = { x: Infinity, y: Infinity };
  for (const lambda of LAMBDAS) {
    const err = { x: 0, y: 0 };
    for (const k of ids) {
      const test = rows.filter((r) => !r.headMove && dotId(r) === k);
      const m = fitRows(rows.filter((r) => dotId(r) !== k), lambda);
      const est = test.map((r) => project(m, r.vec));
      const t = test[0]!.target;
      err.x += Math.abs(median(est.map((e) => e.x)) - t.x);
      err.y += Math.abs(median(est.map((e) => e.y)) - t.y);
    }
    for (const axis of ["x", "y"] as const) {
      if (err[axis] < bestErr[axis]) {
        bestErr[axis] = err[axis];
        best[axis] = lambda;
      }
    }
  }
  return best;
}

function project(m: Pick<CalibrationModel, "mean" | "std" | "wx" | "wy">, v: number[]) {
  const z = [1, ...v.map((x, j) => (x - m.mean[j]!) / m.std[j]!)];
  return { x: dot(z, m.wx), y: dot(z, m.wy) };
}

/** Fit gaze → screen. Without an explicit lambda, the best one for this person's data is chosen. */
export function fitCalibration(samples: CalibrationSample[], screen: { width: number; height: number; dpr: number }, lambdaOpt?: number, lambdaYOpt = lambdaOpt): CalibrationModel {
  const rich = samples.every((s) => hasRichFeatures(s.features));
  const rows = robust(samples, rich);
  const targets = new Set(rows.map((r) => `${r.target.x},${r.target.y}`));
  if (targets.size < 4 || rows.length < 20) {
    throw new Error("Not enough calibration data. Keep your face in view and look at each dot until it disappears.");
  }
  const auto = lambdaOpt === undefined ? chooseLambda(rows) : null;
  const lambda = lambdaOpt ?? auto!.x;
  const lambdaY = lambdaYOpt ?? auto?.y ?? lambda;
  const { mean, std, wx, wy } = fitRows(rows, lambda, lambdaY);
  const yaws = samples.map((s) => s.features.yaw);
  const pitches = samples.map((s) => s.features.pitch);
  const scales = samples.map((s) => s.features.scale);
  const range = (xs: number[]): [number, number] => [Math.min(...xs), Math.max(...xs)];
  return {
    version: 1,
    createdAt: Date.now(),
    screen,
    mean,
    std,
    wx,
    wy,
    lambda,
    lambdaY,
    pose: { yaw: range(yaws), pitch: range(pitches), scale: range(scales), home: homePose(samples), reach: headReach(samples) },
    validation: null,
    pointCount: targets.size,
    sampleCount: rows.length,
    closedAt: closedLevel(samples),
  };
}

/** How the head is held when simply looking at the screen; the head-movement step says nothing about that. */
function homePose(samples: CalibrationSample[]) {
  const still = samples.filter((s) => !s.headMove);
  return { yaw: median(still.map((s) => s.features.yaw)), pitch: median(still.map((s) => s.features.pitch)) };
}

/** Many people turn their head towards what they look at. That is looking at the screen, not away from it. */
function headReach(samples: CalibrationSample[]) {
  const home = homePose(samples);
  const dots = [...groupByTarget(samples.filter((s) => !s.headMove)).values()];
  const range = (pick: "yaw" | "pitch"): [number, number] => {
    const at = dots.map((d) => median(d.map((s) => s.features[pick])) - home[pick]);
    return [Math.min(...at), Math.max(...at)];
  };
  return { yaw: range("yaw"), pitch: range("pitch") };
}

function groupByTarget(samples: CalibrationSample[]) {
  const out = new Map<string, CalibrationSample[]>();
  for (const s of samples) {
    const k = `${s.target.x},${s.target.y}`;
    out.set(k, [...(out.get(k) ?? []), s]);
  }
  return out;
}

const AWAY = 0.35; // about 20 degrees
/** How much further than at the outermost dots the head may turn */
const BEYOND = 0.2;

/** The face is turned away from the screen. The gaze estimate is a guess then, however sure it looks. */
export function facingAway(model: CalibrationModel, f: Pick<GazeFeatures, "yaw" | "pitch">) {
  const { yaw, pitch, home, reach } = model.pose;
  const at = home ?? { yaw: (yaw[0] + yaw[1]) / 2, pitch: (pitch[0] + pitch[1]) / 2 };
  const out = (d: number, [lo, hi]: [number, number] = [0, 0]) => d < Math.min(-AWAY, lo - BEYOND) || d > Math.max(AWAY, hi + BEYOND);
  return out(f.yaw - at.yaw, reach?.yaw) || out(f.pitch - at.pitch, reach?.pitch);
}

/** Per-person closed-eye level: comfortably above this person's open-eye readings at every dot. */
function closedLevel(samples: CalibrationSample[]) {
  const byTarget = new Map<string, number[]>();
  for (const s of samples) {
    const k = `${s.target.x},${s.target.y}`;
    byTarget.set(k, [...(byTarget.get(k) ?? []), s.features.blink]);
  }
  // The median per dot ignores blinks; the highest one is usually a bottom dot.
  const open = quantile([...byTarget.values()].map((b) => median(b)), 0.9);
  return Math.min(0.75, Math.max(0.5, open + 0.15));
}

export function predict(model: CalibrationModel, f: GazeFeatures): { x: number; y: number } {
  const p = project(model, featureVector(f, model.mean.length > BASIC_FEATURES));
  return model.offset ? { x: p.x + model.offset.x, y: p.y + model.offset.y } : p;
}

/** Made before the newer eye signals existed. Still works, but calibrating again is more accurate. */
export const isOldCalibration = (m: CalibrationModel) => m.mean.length <= BASIC_FEATURES;

const widen = (a: [number, number], b: [number, number]): [number, number] => [Math.min(a[0], b[0]), Math.max(a[1], b[1])];

/**
 * People never sit exactly as they did while calibrating, and that moves the whole pointer, often by more
 * than the size of a button. Worth a quick re-centre when control starts, unless that was just measured.
 */
export const shouldCheckCentre = (m: CalibrationModel, now = Date.now()) => now - m.createdAt > 120_000;

/**
 * Quick fix after sitting differently: the person looks at one known point and the whole map is
 * shifted to match. Keeps everything else that was learned.
 */
export function recenter(model: CalibrationModel, samples: CalibrationSample[]): CalibrationModel {
  const open = samples.filter((s) => s.features.blink < (model.closedAt ?? 0.5));
  if (open.length < 8) throw new Error("Your eyes weren't visible long enough. Face the camera and look at the dot.");
  const preds = open.map((s) => predict(model, s.features));
  const spread = (axis: "x" | "y") => median(preds.map((p) => Math.abs(p[axis] - median(preds.map((q) => q[axis])))));
  if (Math.max(spread("x"), spread("y")) > 0.1 * Math.hypot(model.screen.width, model.screen.height)) {
    throw new Error("Your eyes were moving. Keep looking at the dot until it disappears.");
  }
  const t = open[0]!.target;
  const dx = t.x - median(preds.map((p) => p.x));
  const dy = t.y - median(preds.map((p) => p.y));
  if (Math.hypot(dx, dy) > 0.4 * Math.hypot(model.screen.width, model.screen.height)) {
    throw new Error("Too much has changed since the last calibration. Please calibrate again.");
  }
  const seen = (pick: (f: GazeFeatures) => number): [number, number] => {
    const m = median(open.map((s) => pick(s.features)));
    return [m, m];
  };
  return {
    ...model,
    createdAt: Date.now(),
    offset: { x: (model.offset?.x ?? 0) + dx, y: (model.offset?.y ?? 0) + dy },
    pose: { yaw: widen(model.pose.yaw, seen((f) => f.yaw)), pitch: widen(model.pose.pitch, seen((f) => f.pitch)), scale: widen(model.pose.scale, seen((f) => f.scale)), home: homePose(open), reach: model.pose.reach },
  };
}

/** Measure real error on held-out points. Thresholds are relative to screen size. */
export function evaluate(model: CalibrationModel, samples: CalibrationSample[]): CalibrationQuality {
  const byTarget = new Map<string, CalibrationSample[]>();
  for (const s of samples) {
    if (s.features.blink >= (model.closedAt ?? 0.45)) continue;
    const k = `${s.target.x},${s.target.y}`;
    byTarget.set(k, [...(byTarget.get(k) ?? []), s]);
  }
  const points: CalibrationQuality["points"] = [];
  for (const arr of byTarget.values()) {
    const preds = arr.map((s) => predict(model, s.features));
    const est = { x: median(preds.map((p) => p.x)), y: median(preds.map((p) => p.y)) };
    const t = arr[0]!.target;
    points.push({ target: t, estimate: est, errorPx: Math.hypot(est.x - t.x, est.y - t.y) });
  }
  if (!points.length) throw new Error("No validation data was captured.");
  const errs = points.map((p) => p.errorPx);
  const meanErrorPx = errs.reduce((a, b) => a + b, 0) / errs.length;
  const diag = Math.hypot(model.screen.width, model.screen.height);
  const errorPctDiag = (meanErrorPx / diag) * 100;
  const rating = errorPctDiag <= 6 ? "good" : errorPctDiag <= 11 ? "fair" : "poor";
  return { meanErrorPx: Math.round(meanErrorPx), medianErrorPx: Math.round(median(errs)), errorPctDiag: Math.round(errorPctDiag * 10) / 10, rating, points };
}
