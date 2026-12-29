import { defaultBlinkConfig, defaultBlinkMapping, moveClickToDoubleBlink, type BlinkConfig, type BlinkGesture, type BlinkAction } from "@frha/engines/blink";
import { defaultFaceGestureConfig, defaultFaceMapping, type FaceGestureConfig, type FaceMapping } from "@frha/engines/face-movement";
import { defaultHandGestureConfig, defaultHandMapping, type HandGestureConfig, type HandMapping } from "@frha/engines/hand-gesture";
import type { VoiceLang } from "@frha/engines/voice";
import { TOOL_ACTIONS, TOOL_ACTION_LABELS } from "@frha/engines/gaze-tools";
import { MEDIA_ACTIONS, MEETING_ACTIONS, REACTION_ACTIONS, SMART_ACTION_LABELS } from "@frha/engines/actions";

export type BlinkMapping = Record<Exclude<BlinkGesture, "natural-blink">, BlinkAction>;

/** Everything the user can configure about inputs. Stored locally (Guest Mode). */
export interface InputSettings {
  blink: { enabled: boolean; config: BlinkConfig; mapping: BlinkMapping };
  face: { enabled: boolean; config: FaceGestureConfig; mapping: FaceMapping };
  hand: { enabled: boolean; config: HandGestureConfig; mapping: HandMapping };
  voice: { enabled: boolean; lang: VoiceLang; engine: "web-speech" | "vosk"; threshold: number };
  /** Look at the top-left corner for 1.5 s to pause/resume all actions */
  restCorner: boolean;
  /** Remind to rest the eyes every N minutes of eye control (0 = off) */
  fatigueMinutes: number;
  /** 2: closing both eyes twice is the click */
  version: number;
}

export const defaultInputSettings: InputSettings = {
  blink: { enabled: false, config: defaultBlinkConfig, mapping: defaultBlinkMapping },
  face: { enabled: false, config: defaultFaceGestureConfig, mapping: defaultFaceMapping },
  hand: { enabled: false, config: defaultHandGestureConfig, mapping: defaultHandMapping },
  voice: { enabled: false, lang: "hi-IN", engine: "web-speech", threshold: 0.75 },
  restCorner: true,
  fatigueMinutes: 20,
  version: 2,
};

const KEY = "frha-inputs";

export function loadInputSettings(): InputSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultInputSettings;
    const p = JSON.parse(raw) as Partial<InputSettings>;
    const d = defaultInputSettings;
    const blinks = { ...d.blink.mapping, ...p.blink?.mapping };
    if (!p.version && p.blink?.mapping) {
      const { long, double } = moveClickToDoubleBlink(p.blink.mapping["long-blink"], p.blink.mapping["double-blink"]);
      blinks["long-blink"] = long ?? "none";
      blinks["double-blink"] = double ?? "click";
    }
    return {
      blink: { ...d.blink, ...p.blink, config: { ...d.blink.config, ...p.blink?.config }, mapping: blinks },
      face: {
        ...d.face,
        ...p.face,
        config: { ...d.face.config, ...p.face?.config, enabled: { ...d.face.config.enabled, ...p.face?.config?.enabled } },
        mapping: { ...d.face.mapping, ...p.face?.mapping },
      },
      hand: {
        ...d.hand,
        ...p.hand,
        config: { ...d.hand.config, ...p.hand?.config, enabled: { ...d.hand.config.enabled, ...p.hand?.config?.enabled } },
        mapping: { ...d.hand.mapping, ...p.hand?.mapping },
      },
      voice: { ...d.voice, ...p.voice },
      restCorner: p.restCorner ?? d.restCorner,
      fatigueMinutes: p.fatigueMinutes ?? d.fatigueMinutes,
      version: 2,
    };
  } catch {
    return defaultInputSettings;
  }
}

export function saveInputSettings(s: InputSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

/** Human labels shared by settings screens. */
export const ACTION_LABELS: Record<string, string> = {
  none: "Do nothing",
  click: "Click / select",
  back: "Go back",
  forward: "Go forward",
  "scroll-down": "Scroll down",
  "scroll-up": "Scroll up",
  "pause-tracking": "Pause / resume (rest mode)",
  stop: "Stop all tracking",
  sos: "Emergency alert (asks to confirm)",
  ...SMART_ACTION_LABELS,
  ...TOOL_ACTION_LABELS,
};

/** Action menu groups. Each source gets the groups it allows. */
export const ACTION_GROUPS: { label: string; actions: string[] }[] = [
  { label: "Basic", actions: ["none", "click", "back", "forward", "scroll-down", "scroll-up", "top", "close"] },
  { label: "Eye tools", actions: [...TOOL_ACTIONS] },
  { label: "Video & music", actions: [...MEDIA_ACTIONS] },
  { label: "Reactions (works per app)", actions: [...REACTION_ACTIONS] },
  { label: "Meetings (Google Meet, Zoom)", actions: [...MEETING_ACTIONS] },
  { label: "Control & safety", actions: ["pause-tracking", "stop", "sos"] },
];

/** Safety actions each source may use (others get everything else). */
export const SOURCE_EXCLUDES: Record<"blink" | "face" | "hand", string[]> = {
  blink: ["stop"],
  face: ["stop", "sos"],
  hand: ["sos"],
};

export interface Binding {
  source: "blink" | "face" | "hand";
  gesture: string;
  action: string;
}

/** All active gesture→action bindings (enabled sources only). */
export function activeBindings(s: InputSettings): Binding[] {
  const out: Binding[] = [];
  if (s.blink.enabled) for (const [g, a] of Object.entries(s.blink.mapping)) if (a !== "none") out.push({ source: "blink", gesture: g, action: a });
  if (s.face.enabled) for (const [g, a] of Object.entries(s.face.mapping)) if (a !== "none" && s.face.config.enabled[g as keyof FaceMapping]) out.push({ source: "face", gesture: g, action: a });
  if (s.hand.enabled) for (const [g, a] of Object.entries(s.hand.mapping)) if (a !== "none" && s.hand.config.enabled[g as keyof HandMapping]) out.push({ source: "hand", gesture: g, action: a });
  return out;
}

/**
 * Conflicts that make control unsafe or confusing:
 * - the same gesture can't do two things (enforced by the data model),
 * - "stop" and "sos" must each have at most one non-voice binding so they aren't triggered by accident,
 * - opposite actions on gestures of the same body part that are easily confused (e.g. head-up/head-down mapped to the same action).
 */
export function findConflicts(s: InputSettings): string[] {
  const b = activeBindings(s);
  const msgs: string[] = [];
  for (const critical of ["stop", "sos"]) {
    const n = b.filter((x) => x.action === critical);
    if (n.length > 1) msgs.push(`“${ACTION_LABELS[critical]}” is assigned to ${n.length} gestures (${n.map((x) => x.gesture).join(", ")}). Keep only one to avoid accidental triggers.`);
  }
  if (s.blink.enabled && s.blink.mapping["long-blink"] !== "none" && s.blink.mapping["very-long-closure"] === s.blink.mapping["long-blink"]) {
    msgs.push("Long blink and very long closure do the same thing; a very long closure would trigger it twice.");
  }
  const clickers = b.filter((x) => x.action === "click");
  if (clickers.length > 3) msgs.push(`Click is assigned to ${clickers.length} gestures. More click gestures mean more accidental clicks.`);
  return msgs;
}
