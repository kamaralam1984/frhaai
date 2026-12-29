import { movePlace, viewportPlace, type CalibrationModel, type ViewportPlace } from "@frha/engines/eye-tracking";

type Screen = CalibrationModel["screen"];
type Calibrated = Pick<CalibrationModel, "screen" | "place">;
type Gaze = { x: number; y: number; freeX: number; freeY: number };

const ZOOMS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

/** Pages can't ask for their zoom. The window is as wide as the page, so the two widths tell, unless a side panel is open. */
function pageZoom() {
  const r = window.outerWidth / window.innerWidth;
  return ZOOMS.find((z) => Math.abs(r - z) / z < 0.012) ?? 1;
}

/**
 * Where this page sits on the display. Null on touch screens (their bars also sit below the page, and
 * the window can't be moved) and in the desktop app, which calibrates the whole screen instead.
 */
export function pagePlace(): ViewportPlace | null {
  if ("frhaDesktop" in window || window.matchMedia("(pointer: coarse)").matches) return null;
  return viewportPlace(pageZoom());
}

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

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

/**
 * Gaze → point in this window. The eyes look at the display, not at the page: when the window was moved,
 * resized, zoomed or made full screen since calibrating, the same glance lands elsewhere on the page.
 */
export function gazeToViewport(cal: Calibrated | undefined | null, g: Gaze) {
  const here = cal?.place && pagePlace();
  if (cal?.place && here) {
    const p = movePlace({ x: g.freeX, y: g.freeY }, cal.place, here);
    return { x: clamp(p.x, innerWidth), y: clamp(p.y, innerHeight) };
  }
  if (!isDisplayCalibration(cal?.screen)) return { x: Math.min(g.x, innerWidth), y: Math.min(g.y, innerHeight) };
  const s = gazeToScreen(cal?.screen, g.x, g.y); // may fall outside the window when it is smaller than the screen
  const o = windowOrigin();
  return { x: s.x - o.x, y: s.y - o.y };
}

/** The other way: a point in this window → the calibration's coordinates. */
export function viewportToGaze(cal: Calibrated, p: { x: number; y: number }) {
  const here = cal.place && pagePlace();
  if (cal.place && here) return movePlace(p, here, cal.place);
  if (!isDisplayCalibration(cal.screen)) return p;
  const zero = gazeToScreen(cal.screen, 0, 0);
  const o = windowOrigin();
  return { x: p.x + o.x - zero.x, y: p.y + o.y - zero.y };
}
