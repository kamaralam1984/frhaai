import { nearestSize, parseSize, type CalibrationModel } from "@frha/engines/eye-tracking";
import { isDisplayCalibration, pagePlace } from "@/lib/engines/gaze-space";

type Size = { width: number; height: number };
const MODEL = "frha-calibration-";
/** Eye measurements stored by earlier versions to learn from clicks. Not used any more. */
const OLD_SAMPLES = "frha-calib-";

/** The page is on the display the calibration was made on; the eyes point elsewhere for another one. */
function onSameDisplay(m: CalibrationModel) {
  const s = window.screen as Screen & { availLeft?: number; availTop?: number };
  const left = s.availLeft ?? 0, top = s.availTop ?? 0;
  const x = m.place!.left + (m.screen.width * m.place!.zoom) / 2;
  const y = m.place!.top + (m.screen.height * m.place!.zoom) / 2;
  return x >= left && x <= left + s.width && y >= top && y <= top + s.height;
}

/**
 * The calibration to use now. One that knows where its window was fits any window on that display. Older
 * ones, phones and the desktop app need the same window size, or nearly (e.g. a phone's address bar moved).
 */
export function loadCalibration(): CalibrationModel | null {
  try {
    const sizes = Object.keys(localStorage).filter((k) => k.startsWith(MODEL)).map(parseSize).filter((x) => x !== null);
    const read = (s: Size | null) => {
      const raw = s && localStorage.getItem(`${MODEL}${s.width}x${s.height}`);
      const m = raw ? (JSON.parse(raw) as CalibrationModel) : null;
      return m?.version === 1 ? m : null;
    };
    if (pagePlace()) {
      const placed = sizes.map(read).filter((m) => !!m?.place && onSameDisplay(m)) as CalibrationModel[];
      if (placed.length) return placed.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
    }
    // One made on another display would point to the wrong place here.
    const found = read(nearestSize(sizes, window.innerWidth, window.innerHeight));
    if (found && !(found.place && pagePlace())) return found;
    // Desktop app: a full-screen calibration also works when the window is smaller (see gaze-space.ts).
    return "frhaDesktop" in window ? read(sizes.find((x) => isDisplayCalibration({ ...x, dpr: 1 })) ?? null) : null;
  } catch {
    return null;
  }
}

export function saveCalibration(m: CalibrationModel) {
  try {
    localStorage.setItem(`${MODEL}${m.screen.width}x${m.screen.height}`, JSON.stringify(m));
    for (const k of Object.keys(localStorage)) if (k.startsWith(OLD_SAMPLES)) localStorage.removeItem(k);
  } catch {}
}

export function removeCalibration(s: Size) {
  try {
    localStorage.removeItem(`${MODEL}${s.width}x${s.height}`);
    for (const k of Object.keys(localStorage)) if (k.startsWith(OLD_SAMPLES)) localStorage.removeItem(k);
  } catch {}
}

/** Bigger controls say little about where on them the person looked, so they'd teach the model wrong. */
export const isPreciseTarget = (r: { width: number; height: number }) => r.width <= 160 && r.height <= 120;
