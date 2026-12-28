import { nearestSize, parseSize, refitWithExtra, type CalibrationModel, type CalibrationSample } from "@frha/engines/eye-tracking";
import { isDisplayCalibration } from "@/lib/engines/gaze-space";

/**
 * Raw calibration samples are small numeric feature vectors (no images) kept in this
 * browser so the model can be refined from confirmed selections (implicit recalibration).
 */
type Size = { width: number; height: number };
const key = (kind: "base" | "extra", s: Size) => `frha-calib-${kind}-${s.width}x${s.height}`;
const MODEL = "frha-calibration-";

/** The calibration for this window size, or for a nearly identical one (e.g. a phone's address bar moved). */
export function loadCalibration(): CalibrationModel | null {
  try {
    const sizes = Object.keys(localStorage).filter((k) => k.startsWith(MODEL)).map(parseSize).filter((x) => x !== null);
    const read = (s: Size | null) => {
      const raw = s && localStorage.getItem(`${MODEL}${s.width}x${s.height}`);
      const m = raw ? (JSON.parse(raw) as CalibrationModel) : null;
      return m?.version === 1 ? m : null;
    };
    const found = read(nearestSize(sizes, window.innerWidth, window.innerHeight));
    // Desktop app: a full-screen calibration also works when the window is smaller (see gaze-space.ts).
    return found ?? ("frhaDesktop" in window ? read(sizes.find((x) => isDisplayCalibration({ ...x, dpr: 1 })) ?? null) : null);
  } catch {
    return null;
  }
}

export function saveCalibration(m: CalibrationModel) {
  try {
    localStorage.setItem(`${MODEL}${m.screen.width}x${m.screen.height}`, JSON.stringify(m));
  } catch {}
}

export function removeCalibration(s: Size) {
  try {
    localStorage.removeItem(`${MODEL}${s.width}x${s.height}`);
    localStorage.removeItem(key("base", s));
    localStorage.removeItem(key("extra", s));
  } catch {}
}

/** Bigger controls say little about where on them the person looked, so they'd teach the model wrong. */
export const isPreciseTarget = (r: { width: number; height: number }) => r.width <= 160 && r.height <= 120;

export function saveBaseSamples(samples: CalibrationSample[], size: Size) {
  try {
    localStorage.setItem(key("base", size), JSON.stringify(samples));
    localStorage.removeItem(key("extra", size));
  } catch {}
}

/** Forget confirmed selections, e.g. after a re-centre: they were recorded before the shift. */
export function clearConfirmed(size: Size) {
  try {
    localStorage.removeItem(key("extra", size));
  } catch {}
}

function read(kind: "base" | "extra", size: Size): CalibrationSample[] {
  try {
    return JSON.parse(localStorage.getItem(key(kind, size)) ?? "[]") as CalibrationSample[];
  } catch {
    return [];
  }
}

let pending = 0;

/** Record where the user actually looked when a selection was confirmed; refit every 5 confirmations. */
export function recordConfirmed(sample: CalibrationSample, model: CalibrationModel): CalibrationModel | null {
  const base = read("base", model.screen);
  if (!base.length) return null;
  const extra = [...read("extra", model.screen), sample].slice(-60);
  try {
    localStorage.setItem(key("extra", model.screen), JSON.stringify(extra));
  } catch {}
  pending++;
  if (pending < 5) return null;
  pending = 0;
  try {
    // Confirmed selections are weighted by repeating them a few times.
    const weighted = extra.flatMap((s) => [s, s, s]);
    return refitWithExtra(base, weighted, model);
  } catch {
    return null;
  }
}
