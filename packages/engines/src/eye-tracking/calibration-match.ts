/**
 * Calibrations are stored per window size. On phones the address bar sliding away changes the
 * height, and small window changes happen all the time, so accept the nearest similar size
 * instead of losing the calibration. Gaze stays in the calibrated coordinates, which share
 * the same top-left origin.
 */
export function parseSize(key: string): { width: number; height: number } | null {
  const m = /(\d+)x(\d+)$/.exec(key);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : null;
}

export function nearestSize<T extends { width: number; height: number }>(sizes: T[], width: number, height: number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const s of sizes) {
    const dw = Math.abs(s.width - width) / width;
    const dh = Math.abs(s.height - height) / height;
    if (dw > 0.03 || dh > 0.25) continue;
    const d = dw * 4 + dh;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
