/** Where a page's top-left corner sits on the display, in display units, and how far the page is zoomed. */
export interface ViewportPlace {
  left: number;
  top: number;
  zoom: number;
}

/**
 * Tabs and address bar sit above the page and disappear in full screen (a YouTube video, F11), and each
 * site can have its own zoom. The eyes look at the display, not at the page, so both must be known.
 */
export function viewportPlace(zoom: number, w: Pick<Window, "screenX" | "screenY" | "outerHeight" | "innerHeight"> = window): ViewportPlace {
  return { left: w.screenX, top: w.screenY + Math.max(0, w.outerHeight - w.innerHeight * zoom), zoom };
}

/** Page coordinates of the calibrated window → page coordinates of the current one. */
export function movePlace(p: { x: number; y: number }, from: ViewportPlace, to: ViewportPlace) {
  return { x: (from.left + p.x * from.zoom - to.left) / to.zoom, y: (from.top + p.y * from.zoom - to.top) / to.zoom };
}
