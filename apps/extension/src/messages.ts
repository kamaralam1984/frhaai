import type { CalibrationModel } from "@frha/engines/eye-tracking";

export interface ExtSettings {
  dwellMs: number;
  snapRadius: number;
  responsiveness: number;
  blinkClick: boolean;
  restCorner: boolean;
  cursorSize: number;
  /** URL substrings where Frha AI never acts (banking, passwords…) */
  blocklist: string[];
  /** hostnames the user switched off */
  disabledSites: string[];
}

export const defaultSettings: ExtSettings = {
  dwellMs: 1000,
  snapRadius: 80,
  responsiveness: 0.45,
  blinkClick: true,
  restCorner: true,
  cursorSize: 36,
  blocklist: ["netbanking", "onlinesbi", "hdfcbank", "icicibank", "paypal.com", "paytm.com/payment", "accounts.google.com", "/login", "/signin", "/checkout"],
  disabledSites: [],
};

export type RunState = "off" | "starting" | "running" | "error";

export interface ExtStatus {
  state: RunState;
  error?: string;
  calibrated: boolean;
  quality?: string;
  facePresent: boolean;
  fps?: number;
  /** last startup step reached (for diagnostics) */
  stage?: string;
}

export type Msg =
  | { type: "popup:start" }
  | { type: "popup:stop" }
  | { type: "popup:status" }
  | { type: "offscreen:start"; model: CalibrationModel | null; settings: ExtSettings }
  | { type: "offscreen:stop" }
  | { type: "offscreen:ready" }
  | { type: "offscreen:settings"; settings: ExtSettings }
  | { type: "offscreen:status"; status: Partial<ExtStatus> }
  | { type: "offscreen:gaze"; x: number; y: number; confidence: number; screenW: number; screenH: number }
  | { type: "offscreen:blink"; gesture: string }
  | { type: "content:gaze"; x: number; y: number; confidence: number; screenW: number; screenH: number; settings: ExtSettings }
  | { type: "content:blink"; gesture: string }
  | { type: "content:hide" }
  | { type: "calibration:saved" };

export async function getSettings(): Promise<ExtSettings> {
  const r = await chrome.storage.local.get("settings");
  return { ...defaultSettings, ...(r.settings as Partial<ExtSettings> | undefined) };
}

export async function saveSettings(s: ExtSettings) {
  await chrome.storage.local.set({ settings: s });
}

export async function getModel(): Promise<CalibrationModel | null> {
  const r = await chrome.storage.local.get("model");
  return (r.model as CalibrationModel | undefined) ?? null;
}

export function isRestricted(url?: string) {
  if (!url) return true;
  return /^(chrome|edge|about|chrome-extension|devtools|view-source):/i.test(url) || /chromewebstore\.google\.com|chrome\.google\.com\/webstore/i.test(url) || /\.pdf($|\?)/i.test(url);
}

export function isBlocked(url: string, s: ExtSettings) {
  try {
    const host = new URL(url).hostname;
    if (s.disabledSites.includes(host)) return true;
  } catch {}
  return s.blocklist.some((b) => b && url.toLowerCase().includes(b.toLowerCase()));
}
