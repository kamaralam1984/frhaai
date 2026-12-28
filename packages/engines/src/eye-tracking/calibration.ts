import { median, ridgeFit, dot } from "../math/ridge";
import { featureVector, type GazeFeatures } from "./features";

export interface CalibrationSample {
  /** Target in CSS pixels (viewport) */
  target: { x: number; y: number };
  features: GazeFeatures;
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
  /** Head pose seen during calibration, to judge confidence later */
  pose: { yaw: [number, number]; pitch: [number, number]; scale: [number, number] };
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

export function fivePointGrid(width: number, height: number, margin = 0.1) {
  return [
    { x: 0.5, y: 0.5 },
    { x: margin, y: margin },
    { x: 1 - margin, y: margin },
    { x: 1 - margin, y: 1 - margin },
    { x: margin, y: 1 - margin },
  ].map((p) => ({ x: Math.round(p.x * width), y: Math.round(p.y * height) }));
}

/** Validation points sit between calibration points so they are genuinely held out. */
export function validationPoints(width: number, height: number) {
  return [
    { x: 0.3, y: 0.3 },
    { x: 0.7, y: 0.3 },
    { x: 0.7, y: 0.7 },
    { x: 0.3, y: 0.7 },
  ].map((p) => ({ x: Math.round(p.x * width), y: Math.round(p.y * height) }));
}

/** Feature order from featureVector: h, v, h², v², hv, hL-hR, yaw, pitch, noseX, noseY, scale. */
const STD_FLOOR = [0, 0, 0, 0, 0, 0, 0.05, 0.05, 0.03, 0.03, 0.01];
const LAMBDAS = [0.3, 1, 3, 10, 30, 100];

function quantile(xs: number[], q: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
}

/** Reduce each target's samples to robust per-feature medians plus a subset of raw samples. */
function robust(samples: CalibrationSample[]) {
  const byTarget = new Map<string, CalibrationSample[]>();
  for (const s of samples) {
    const k = `${s.target.x},${s.target.y}`;
    const arr = byTarget.get(k) ?? [];
    arr.push(s);
    byTarget.set(k, arr);
  }
  const out: { target: { x: number; y: number }; vec: number[] }[] = [];
  for (const arr of byTarget.values()) {
    // drop frames with closed eyes
    const closed = Math.max(0.45, median(arr.map((s) => s.features.blink)) + 0.15);
    const open = arr.filter((s) => s.features.blink < closed);
    const use = open.length >= 3 ? open : arr;
    const vecs = use.map((s) => featureVector(s.features));
    // keep raw rows close to the per-target median (trims saccades and blinks)
    const med = vecs[0]!.map((_, j) => median(vecs.map((v) => v[j]!)));
    const dist = vecs.map((v) => Math.hypot(v[0]! - med[0]!, v[1]! - med[1]!));
    const cutoff = median(dist) * 2.5 + 1e-9;
    for (let i = 0; i < vecs.length; i++) if (dist[i]! <= cutoff) out.push({ target: use[i]!.target, vec: vecs[i]! });
  }
  return out;
}

type Row = { target: { x: number; y: number }; vec: number[] };

function fitRows(rows: Row[], lambda: number) {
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
    wx: ridgeFit(X, rows.map((r) => r.target.x), lambda),
    wy: ridgeFit(X, rows.map((r) => r.target.y), lambda),
  };
}

/** Pick the regularisation that best predicts dots the fit has not seen (leave one dot out). */
function chooseLambda(rows: Row[]): number {
  const id = (r: Row) => `${r.target.x},${r.target.y}`;
  const ids = [...new Set(rows.map(id))];
  if (ids.length < 5) return 1;
  let best = 1;
  let bestErr = Infinity;
  for (const lambda of LAMBDAS) {
    let sum = 0;
    for (const k of ids) {
      const test = rows.filter((r) => id(r) === k);
      const m = fitRows(rows.filter((r) => id(r) !== k), lambda);
      const est = test.map((r) => project(m, r.vec));
      const t = test[0]!.target;
      sum += Math.hypot(median(est.map((e) => e.x)) - t.x, median(est.map((e) => e.y)) - t.y);
    }
    if (sum < bestErr) {
      bestErr = sum;
      best = lambda;
    }
  }
  return best;
}

function project(m: Pick<CalibrationModel, "mean" | "std" | "wx" | "wy">, v: number[]) {
  const z = [1, ...v.map((x, j) => (x - m.mean[j]!) / m.std[j]!)];
  return { x: dot(z, m.wx), y: dot(z, m.wy) };
}

/** Fit gaze → screen. Without an explicit lambda, the best one for this person's data is chosen. */
export function fitCalibration(samples: CalibrationSample[], screen: { width: number; height: number; dpr: number }, lambdaOpt?: number): CalibrationModel {
  const rows = robust(samples);
  const targets = new Set(rows.map((r) => `${r.target.x},${r.target.y}`));
  if (targets.size < 4 || rows.length < 20) {
    throw new Error("Not enough calibration data. Keep your face in view and look at each dot until it disappears.");
  }
  const lambda = lambdaOpt ?? chooseLambda(rows);
  const { mean, std, wx, wy } = fitRows(rows, lambda);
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
    pose: { yaw: range(yaws), pitch: range(pitches), scale: range(scales) },
    validation: null,
    pointCount: targets.size,
    sampleCount: rows.length,
    closedAt: closedLevel(samples),
  };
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
  return project(model, featureVector(f));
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

/**
 * Implicit recalibration: blend a confirmed selection (where the user really looked)
 * into the model by refitting on stored samples + the new one. Caller keeps the sample buffer.
 */
export function refitWithExtra(base: CalibrationSample[], extra: CalibrationSample[], screen: CalibrationModel["screen"], lambda: number, prevValidation: CalibrationQuality | null) {
  const maxExtra = 60; // recent confirmed selections only
  const model = fitCalibration([...base, ...extra.slice(-maxExtra)], screen, lambda);
  model.validation = prevValidation;
  return model;
}
