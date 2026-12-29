import type { CalibrationSample } from "../src/eye-tracking/calibration";
import type { GazeFeatures } from "../src/eye-tracking/features";

/**
 * Someone who looks around with the head as much as with the eyes, in front of a 21.5" screen.
 * The proportions and noise follow a real calibration recorded on 2026-12-27 (see TESTING_REPORT.md):
 * about 80% of every glance is head movement, the irises barely move and their positions are noisy,
 * and the head is often still turning when a dot starts recording. Still a model, not a measurement.
 */
export const W = 2048, H = 1030;
const SW = 47.6, SH = 24, DIST = 60, EYE = 0.4;
const FPS = 25;

export interface Person {
  n: () => number;
  /** Share of a glance done by the head */
  follow: number;
  head: { yaw: number; pitch: number };
  /** Slow change of posture */
  sit: { dx: number; dy: number; dz: number; slump: number };
}

export const person = (n: () => number, follow = 0.8): Person => ({ n, follow, head: { yaw: 0, pitch: 0.1 }, sit: { dx: 0, dy: 0, dz: 0, slump: 0 } });

const angles = (p: Person, x: number, y: number) => ({
  ax: Math.atan(((x / W - 0.5) * SW - p.sit.dx) / (DIST + p.sit.dz)),
  ay: Math.atan((1 + (y / H) * SH - p.sit.dy) / (DIST + p.sit.dz)),
});

function features(p: Person, x: number, y: number): GazeFeatures {
  const { n, head, sit } = p;
  const { ax, ay } = angles(p, x, y);
  const gx = ax - head.yaw, gy = ay - head.pitch;
  const j = (sd: number) => n() * sd;
  const h = 0.5 + EYE * Math.sin(gx) + j(0.006), c = 0.02 + EYE * Math.sin(gy) + j(0.004);
  const lid = j(0.006), mid = 0.5 * EYE * Math.sin(gy);
  return {
    hL: h + j(0.01), hR: h + j(0.012), vL: c - mid + lid + j(0.005), vR: c - mid + lid + j(0.005),
    yaw: head.yaw + j(0.006), pitch: head.pitch + sit.slump + j(0.008), roll: 0,
    noseX: 0.5 - sit.dx / 60 - head.yaw * 0.17 + j(0.001), noseY: 0.55 + sit.dy / 40 + head.pitch * 0.25 + j(0.001),
    scale: (0.075 * DIST) / (DIST + sit.dz) + j(0.0005),
    blink: Math.min(1, 0.15 + Math.max(0, gy) * 0.9 + Math.abs(j(0.04))),
    corner: c + j(0.006), open: 0.32 - 0.45 * Math.sin(gy) + 2 * lid + j(0.008),
    lookX: 1.3 * gx + j(0.06), lookY: 1.5 * gy - 0.2 + j(0.08),
  };
}

/** Look at a point for a while; the head starts after a reaction time and eases into place. */
export function watch(p: Person, x: number, y: number, ms: number): GazeFeatures[] {
  const { n, sit } = p;
  sit.dx += n() * 0.15; sit.dy += n() * 0.12; sit.dz += n() * 0.25; sit.slump += n() * 0.006;
  const follow = p.follow + n() * 0.06;
  const { ax, ay } = angles(p, x, y);
  const goal = { yaw: ax * follow, pitch: 0.1 + (ay - 0.1) * follow };
  const from = { ...p.head };
  const tau = 300 + 120 * Math.abs(n());
  return Array.from({ length: Math.round((ms / 1000) * FPS) }, (_, i) => {
    const t = Math.max(0, (i * 1000) / FPS - 280);
    const k = 1 - Math.exp(-t / tau);
    p.head = { yaw: from.yaw + (goal.yaw - from.yaw) * k, pitch: from.pitch + (goal.pitch - from.pitch) * k };
    return features(p, x, y);
  });
}

/** What the calibration screen records: the dot shows for `settle` ms before the `collect` ms count. */
export function record(p: Person, pts: { x: number; y: number }[], settle = 650, collect = 1100): CalibrationSample[] {
  return pts.flatMap((target) => watch(p, target.x, target.y, settle + collect).slice(Math.round((settle / 1000) * FPS)).map((f) => ({ target, features: f })));
}

/** The head-movement step: eyes on the middle while the head turns. */
export function headStep(p: Person): CalibrationSample[] {
  const target = { x: W / 2, y: H / 2 };
  watch(p, target.x, target.y, 650);
  return Array.from({ length: 6 * FPS }, (_, i) => {
    const a = (i / (6 * FPS)) * Math.PI * 4;
    p.head = { yaw: 0.3 * Math.sin(a), pitch: 0.15 + 0.15 * Math.sin(a / 2 + 1) };
    return { target, headMove: true, features: features(p, target.x, target.y) };
  });
}
