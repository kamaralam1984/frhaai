import { refitWithExtra, type CalibrationModel, type CalibrationSample } from "@frha/engines/eye-tracking";

/**
 * Raw calibration samples are small numeric feature vectors (no images) kept in this
 * browser so the model can be refined from confirmed selections (implicit recalibration).
 */
const key = (kind: "base" | "extra") => `frha-calib-${kind}-${window.innerWidth}x${window.innerHeight}`;

export function saveBaseSamples(samples: CalibrationSample[]) {
  try {
    localStorage.setItem(key("base"), JSON.stringify(samples));
    localStorage.removeItem(key("extra"));
  } catch {}
}

function read(kind: "base" | "extra"): CalibrationSample[] {
  try {
    return JSON.parse(localStorage.getItem(key(kind)) ?? "[]") as CalibrationSample[];
  } catch {
    return [];
  }
}

let pending = 0;

/** Record where the user actually looked when a selection was confirmed; refit every 5 confirmations. */
export function recordConfirmed(sample: CalibrationSample, model: CalibrationModel): CalibrationModel | null {
  const base = read("base");
  if (!base.length) return null;
  const extra = [...read("extra"), sample].slice(-60);
  try {
    localStorage.setItem(key("extra"), JSON.stringify(extra));
  } catch {}
  pending++;
  if (pending < 5) return null;
  pending = 0;
  try {
    // Confirmed selections are weighted by repeating them a few times.
    const weighted = extra.flatMap((s) => [s, s, s]);
    return refitWithExtra(base, weighted, model.screen, model.lambda, model.validation);
  } catch {
    return null;
  }
}
