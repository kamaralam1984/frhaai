import { activate } from "@frha/engines/actions";

/**
 * Minimal action executor (Phase 4–7). Phase 8 replaces direct calls with the fusion dispatcher
 * (confidence, conflicts, confirmations), but the actions themselves live here.
 */
export type AppAction = "none" | "click" | "back" | "forward" | "scroll-down" | "scroll-up" | "pause-tracking" | "sos" | "home" | "dashboard" | "open-keyboard" | "read-page" | "search" | "stop";

export interface ActionContext {
  pauseTracking: () => void;
  stopAll: () => void;
  navigate: (href: string) => void;
  onSos?: () => void;
  readPage?: () => void;
  search?: (q?: string) => void;
}

/** The element the gaze pointer is on, else the focused element. */
export function currentTarget(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-gaze-hover]") ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
}

export function runAction(action: AppAction, ctx: ActionContext): string | null {
  switch (action) {
    case "click": {
      // Scanning mode listens for this and selects the highlighted row/key instead.
      const scan = new CustomEvent("frha:select", { cancelable: true });
      if (!window.dispatchEvent(scan)) return "Selected";
      const el = currentTarget();
      if (!el) return "Nothing selected to click";
      activate(el);
      return `Clicked “${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40)}”`;
    }
    case "back":
      history.back();
      return "Went back";
    case "forward":
      history.forward();
      return "Went forward";
    case "scroll-down":
      window.scrollBy({ top: Math.round(innerHeight * 0.6), behavior: "smooth" });
      return "Scrolled down";
    case "scroll-up":
      window.scrollBy({ top: -Math.round(innerHeight * 0.6), behavior: "smooth" });
      return "Scrolled up";
    case "pause-tracking":
      ctx.pauseTracking();
      return "Eye control paused";
    case "stop":
      ctx.stopAll();
      return "All tracking stopped";
    case "home":
      ctx.navigate("/");
      return "Opened home";
    case "dashboard":
      ctx.navigate("/dashboard");
      return "Opened dashboard";
    case "open-keyboard":
      ctx.navigate("/eye-keyboard");
      return "Opened keyboard";
    case "read-page":
      ctx.readPage?.();
      return "Reading page";
    case "search":
      ctx.search?.();
      return "Search";
    case "sos":
      ctx.onSos?.();
      return "Emergency alert";
    default:
      return null;
  }
}
