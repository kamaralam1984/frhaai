import type { GazeFeatures } from "../src/eye-tracking/features";

/**
 * A simplified person in front of a laptop: a 34 x 21 cm screen, 55 cm away, camera above it.
 * Eyeballs rotate towards the target, lids follow the iris, the head can turn and shift, and every
 * measurement is noisy. It is a model for comparing versions and catching regressions, not a
 * measurement of real-world accuracy.
 */
export const W = 1440, H = 900;
const SW = 34, SH = 21, DIST = 55, EYE = 0.4; // EYE: eyeball radius / eye width

export function rng(seed: number) {
  let s = seed * 7919 + 17;
  const u = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return () => (u() + u() + u() + u() - 2) * Math.sqrt(3); // roughly normal, sd 1
}

export interface Head { yaw: number; pitch: number; dx: number; dy: number; dz: number }
export const STILL: Head = { yaw: 0, pitch: 0, dx: 0, dy: 0, dz: 0 };

export function look(x: number, y: number, n: () => number, noise = 1, head: Head = STILL): GazeFeatures {
  const z = DIST + head.dz;
  const gx = Math.atan(((x / W - 0.5) * SW - head.dx) / z) - head.yaw;
  const gy = Math.atan((1 + (y / H) * SH - head.dy) / z) - head.pitch;
  const h = 0.5 + EYE * Math.sin(gx);
  const c = 0.02 + EYE * Math.sin(gy);
  const midLid = 0.5 * EYE * Math.sin(gy);
  const common = n() * 0.0025 * noise, commonV = n() * 0.0025 * noise;
  const lid = n() * 0.004 * noise;
  const j = (sd: number) => n() * sd * noise;
  return {
    hL: h + common + j(0.003), hR: h + common + j(0.003),
    vL: c - midLid + commonV + lid + j(0.003), vR: c - midLid + commonV + lid + j(0.003),
    yaw: head.yaw + j(0.006), pitch: head.pitch + j(0.008), roll: 0,
    noseX: 0.5 - head.dx / 60 - head.yaw * 0.12 + j(0.001), noseY: 0.5 + head.dy / 40 + head.pitch * 0.12 + j(0.001),
    scale: (0.1 * DIST) / z + j(0.0005),
    blink: Math.min(1, 0.08 + Math.max(0, gy) * 0.9 + Math.abs(j(0.01))),
    corner: c + commonV + j(0.004),
    open: 0.32 - 0.45 * Math.sin(gy) + 2 * lid + j(0.004),
    lookX: 1.3 * gx + j(0.03),
    lookY: 1.5 * gy - 0.2 + j(0.04),
  };
}
