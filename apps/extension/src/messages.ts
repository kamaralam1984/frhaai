import { moveClickToDoubleBlink } from "@frha/engines/blink";
import type { CalibrationModel, ViewportPlace } from "@frha/engines/eye-tracking";
import type { OwnerState } from "@frha/engines/face";
import { defaultGazeToolSettings, type AttentionData, type GazeToolSettings } from "@frha/engines/gaze-tools";

export interface ExtSettings {
  /** Looking at something long enough clicks it. Off: only a deliberate blink clicks. */
  dwellClick: boolean;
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
  /** "blink:wink-right" → "love", "head:smile" → "none"… Actions adapt to each site. */
  gestureActions: Record<string, string>;
  /** Scroll by looking, keyboard, click menu… */
  tools: GazeToolSettings;
  /** Only the person who calibrated may control (needs a calibration that recorded their face) */
  ownerOnly: boolean;
  /** 2: closing both eyes twice is the click */
  version: number;
}

/** The camera a calibration was made with. Another one sits elsewhere and sees the eyes differently. */
export interface CameraChoice {
  id: string;
  label: string;
}

export const BLINK_GESTURES = ["long-blink", "double-blink", "wink-left", "wink-right", "very-long-closure"] as const;
export const HEAD_GESTURES = ["head-up", "head-down", "head-left", "head-right", "tilt-left", "tilt-right", "mouth-open", "smile"] as const;

export const GESTURE_NAMES: Record<string, string> = {
  "long-blink": "Long blink",
  "double-blink": "Close both eyes twice",
  "wink-left": "Left-eye wink",
  "wink-right": "Right-eye wink",
  "very-long-closure": "Eyes closed 2 s",
  "head-up": "Nod up",
  "head-down": "Nod down",
  "head-left": "Turn head left",
  "head-right": "Turn head right",
  "tilt-left": "Tilt head left",
  "tilt-right": "Tilt head right",
  "mouth-open": "Open mouth",
  smile: "Smile",
};

/** Browser window controls. Pages can't reach the real tab strip, so the service worker does these. */
export const BROWSER_ACTIONS = ["previous-tab", "next-tab", "new-tab", "close-tab", "minimize"] as const;
export type BrowserAction = (typeof BROWSER_ACTIONS)[number];
export const BROWSER_ACTION_LABELS: Record<BrowserAction, string> = {
  "previous-tab": "◀ Previous tab",
  "next-tab": "Next tab ▶",
  "new-tab": "＋ New tab",
  "close-tab": "✕ Close tab",
  minimize: "— Minimize",
};
export const isBrowserAction = (a: string): a is BrowserAction => (BROWSER_ACTIONS as readonly string[]).includes(a);

export const defaultGestureActions: Record<string, string> = {
  "blink:long-blink": "none",
  "blink:double-blink": "click",
  "blink:wink-left": "play-pause",
  "blink:wink-right": "love",
  "blink:very-long-closure": "pause-tracking",
  "head:head-up": "none",
  "head:head-down": "none",
  "head:head-left": "none",
  "head:head-right": "none",
  "head:tilt-left": "none",
  "head:tilt-right": "none",
  "head:mouth-open": "none",
  "head:smile": "none",
};

export const defaultSettings: ExtSettings = {
  dwellClick: false,
  dwellMs: 1000,
  snapRadius: 80,
  responsiveness: 0.45,
  blinkClick: true,
  restCorner: true,
  cursorSize: 36,
  blocklist: ["netbanking", "onlinesbi", "hdfcbank", "icicibank", "paypal.com", "paytm.com/payment", "accounts.google.com", "/login", "/signin", "/checkout"],
  disabledSites: [],
  gestureActions: defaultGestureActions,
  tools: defaultGazeToolSettings,
  ownerOnly: true,
  version: 2,
};

export type RunState = "off" | "starting" | "running" | "error";

export interface ExtStatus {
  state: RunState;
  error?: string;
  calibrated: boolean;
  quality?: string;
  /** Calibrated with an older version that didn't record enough for today's accuracy */
  outdated?: boolean;
  facePresent: boolean;
  /** Who is in front of the camera; "off" when anyone may control */
  owner?: OwnerState;
  /** The calibration includes a face code */
  lockable?: boolean;
  fps?: number;
  /** Name of the camera the calibration was made with */
  camera?: string;
  /** last startup step reached (for diagnostics) */
  stage?: string;
}

export type Msg =
  | { type: "popup:start" }
  | { type: "popup:stop" }
  | { type: "popup:status" }
  | { type: "offscreen:start"; model: CalibrationModel | null; settings: ExtSettings; camera?: CameraChoice }
  | { type: "offscreen:stop" }
  | { type: "offscreen:ready" }
  | { type: "offscreen:settings"; settings: ExtSettings }
  | { type: "offscreen:status"; status: Partial<ExtStatus> }
  | { type: "offscreen:gaze"; x: number; y: number; confidence: number; screenW: number; screenH: number; place?: ViewportPlace }
  /** ago: ms between the start of the gesture and now */
  | { type: "offscreen:gesture"; source: "blink" | "head"; gesture: string; ago?: number }
  | { type: "content:gaze"; x: number; y: number; confidence: number; screenW: number; screenH: number; place?: ViewportPlace; zoom?: number; settings: ExtSettings }
  | { type: "content:gesture"; source: "blink" | "head"; gesture: string; ago?: number }
  | { type: "content:browser"; action: BrowserAction }
  | { type: "content:hide" }
  /** Someone other than the calibrated person is in front of the camera */
  | { type: "content:stranger" }
  | { type: "content:open-tab"; url: string }
  | { type: "content:speak"; text: string }
  /** Asks the offscreen document to measure while the person looks at this point (in the calibrated window's coordinates) */
  | { type: "content:recenter"; at?: { x: number; y: number } }
  /** A click was confirmed this far from the measured gaze (in the calibrated window's coordinates) */
  | { type: "content:confirmed"; dx: number; dy: number }
  /** auto: when control starts. Replies true once the page is doing it. */
  | { type: "content:start-recenter"; auto?: boolean }
  | { type: "calibration:update"; model: CalibrationModel }
  | { type: "calibration:saved" };

export async function getSettings(): Promise<ExtSettings> {
  const r = await chrome.storage.local.get("settings");
  const saved = r.settings as Partial<ExtSettings> | undefined;
  const gestures = { ...saved?.gestureActions };
  if (saved && !saved.version) {
    const { long, double } = moveClickToDoubleBlink(gestures["blink:long-blink"], gestures["blink:double-blink"]);
    if (long) gestures["blink:long-blink"] = long;
    if (double) gestures["blink:double-blink"] = double;
  }
  return { ...defaultSettings, ...saved, version: 2, gestureActions: { ...defaultGestureActions, ...gestures }, tools: { ...defaultGazeToolSettings, ...saved?.tools } };
}

export async function saveSettings(s: ExtSettings) {
  await chrome.storage.local.set({ settings: s });
}

export async function getModel(): Promise<CalibrationModel | null> {
  const r = await chrome.storage.local.get("model");
  return (r.model as CalibrationModel | undefined) ?? null;
}

export async function getCamera(): Promise<CameraChoice | undefined> {
  return (await chrome.storage.local.get("camera")).camera as CameraChoice | undefined;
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

// ---------- attention map (this device only) ----------
const MAP_PREFIX = "attention:";
const MAX_PAGES = 30;

export async function loadAttention(page: string): Promise<AttentionData | null> {
  const r = await chrome.storage.local.get(MAP_PREFIX + page);
  return ((r[MAP_PREFIX + page] as { cells: AttentionData } | undefined)?.cells) ?? null;
}

export async function saveAttention(page: string, cells: AttentionData | null) {
  if (!cells) return chrome.storage.local.remove(MAP_PREFIX + page);
  await chrome.storage.local.set({ [MAP_PREFIX + page]: { at: Date.now(), cells } });
  const all = Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith(MAP_PREFIX)) as [string, { at: number }][];
  const old = all.sort((a, b) => b[1].at - a[1].at).slice(MAX_PAGES).map(([k]) => k);
  if (old.length) await chrome.storage.local.remove(old);
}

export async function clearAttention() {
  const keys = Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith(MAP_PREFIX));
  await chrome.storage.local.remove(keys);
  return keys.length;
}
