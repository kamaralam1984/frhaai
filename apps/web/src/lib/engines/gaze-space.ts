import type { CalibrationModel } from "@frha/engines/eye-tracking";

type Screen = CalibrationModel["screen"];

/**
 * Gaze comes out in the coordinates of the window it was calibrated in. In the desktop app that is
 * usually the full screen, while the window may be smaller later, so convert before using it.
 */
export function isDisplayCalibration(cal: Screen | undefined | null): cal is Screen {
  if (!cal || typeof window === "undefined" || !("frhaDesktop" in window)) return false;
  return Math.abs(cal.width - window.screen.width) < 20 && Math.abs(window.screen.height - cal.height) < 60;
}

const windowOrigin = () => ({ x: window.screenX, y: window.screenY + (window.outerHeight - window.innerHeight) });

/** Gaze → point on the display. */
export function gazeToScreen(cal: Screen | undefined | null, x: number, y: number) {
  if (isDisplayCalibration(cal)) return { x, y: y + window.screen.height - cal.height };
  const o = windowOrigin();
  return { x: o.x + x, y: o.y + y };
}

/** Gaze → point in this window (may fall outside it when the window is smaller than the screen). */
export function gazeToViewport(cal: Screen | undefined | null, x: number, y: number) {
  if (!isDisplayCalibration(cal)) return { x: Math.min(x, innerWidth), y: Math.min(y, innerHeight) };
  const s = gazeToScreen(cal, x, y);
  const o = windowOrigin();
  return { x: s.x - o.x, y: s.y - o.y };
}
