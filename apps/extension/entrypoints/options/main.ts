import "../../src/ui.css";
import { MEDIA_ACTIONS, MEETING_ACTIONS, REACTION_ACTIONS, SMART_ACTION_LABELS } from "@frha/engines/actions";
import { GAZE_TOOL_LABELS, TOOL_ACTIONS, TOOL_ACTION_LABELS, type GazeToolSettings } from "@frha/engines/gaze-tools";
import { BLINK_GESTURES, BROWSER_ACTIONS, BROWSER_ACTION_LABELS, GESTURE_NAMES, HEAD_GESTURES, clearAttention, defaultGestureActions, defaultSettings, getSettings, saveSettings } from "../../src/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const BASIC: Record<string, string> = {
  none: "Do nothing",
  click: "Click / select",
  back: "Go back",
  forward: "Go forward",
  "scroll-down": "Scroll down",
  "scroll-up": "Scroll up",
  top: SMART_ACTION_LABELS.top,
  close: SMART_ACTION_LABELS.close,
  "pause-tracking": "Pause / resume",
};
const GROUPS: [string, string[]][] = [
  ["Basic", ["none", "click", "back", "forward", "scroll-down", "scroll-up", "top", "close", "pause-tracking"]],
  ["Eye tools", [...TOOL_ACTIONS]],
  ["Browser window", [...BROWSER_ACTIONS]],
  ["Video & music", [...MEDIA_ACTIONS]],
  ["Reactions (works per app)", [...REACTION_ACTIONS]],
  ["Meetings (Google Meet, Zoom)", [...MEETING_ACTIONS]],
];
const label = (a: string) => BASIC[a] ?? TOOL_ACTION_LABELS[a as keyof typeof TOOL_ACTION_LABELS] ?? BROWSER_ACTION_LABELS[a as keyof typeof BROWSER_ACTION_LABELS] ?? SMART_ACTION_LABELS[a as keyof typeof SMART_ACTION_LABELS] ?? a;

function renderMap(boxId: string, source: "blink" | "head", gestures: readonly string[], map: Record<string, string>) {
  const box = $(boxId);
  box.innerHTML = "";
  for (const g of gestures) {
    const key = `${source}:${g}`;
    const row = document.createElement("label");
    row.className = "row";
    row.style.gap = "12px";
    const name = document.createElement("span");
    name.textContent = GESTURE_NAMES[g] ?? g;
    const sel = document.createElement("select");
    sel.style.cssText = "min-height:36px;max-width:60%;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);padding:0 8px";
    for (const [glabel, acts] of GROUPS) {
      const og = document.createElement("optgroup");
      og.label = glabel;
      for (const a of acts) {
        const o = document.createElement("option");
        o.value = a;
        o.textContent = label(a);
        og.append(o);
      }
      sel.append(og);
    }
    sel.value = map[key] ?? "none";
    sel.onchange = async () => {
      const cur = await getSettings();
      await saveSettings({ ...cur, gestureActions: { ...cur.gestureActions, [key]: sel.value } });
      $("map-saved").textContent = `Saved: ${GESTURE_NAMES[g]} → ${label(sel.value)}`;
    };
    row.append(name, sel);
    box.append(row);
  }
}

function renderTools(tools: GazeToolSettings) {
  const box = $("tools");
  box.innerHTML = "";
  for (const key of Object.keys(GAZE_TOOL_LABELS) as (keyof GazeToolSettings)[]) {
    const row = document.createElement("label");
    row.style.alignItems = "flex-start";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = tools[key];
    check.style.marginTop = "4px";
    check.onchange = async () => {
      const cur = await getSettings();
      await saveSettings({ ...cur, tools: { ...cur.tools, [key]: check.checked } });
    };
    const text = document.createElement("span");
    const hint = document.createElement("span");
    hint.className = "muted";
    hint.style.display = "block";
    hint.textContent = GAZE_TOOL_LABELS[key].hint;
    text.append(GAZE_TOOL_LABELS[key].label, hint);
    row.append(check, text);
    box.append(row);
  }
}

$("forget-maps").onclick = async () => {
  const n = await clearAttention();
  $("maps-cleared").textContent = `Deleted (${n} page${n === 1 ? "" : "s"})`;
};

$("map-reset").onclick = async () => {
  await saveSettings({ ...(await getSettings()), gestureActions: defaultGestureActions });
  $("map-saved").textContent = "Gestures reset";
  void load();
};

async function load() {
  const s = await getSettings();
  renderMap("blink-map", "blink", BLINK_GESTURES, s.gestureActions);
  renderMap("head-map", "head", HEAD_GESTURES, s.gestureActions);
  renderTools(s.tools);
  $<HTMLInputElement>("smooth").value = String(1 - s.responsiveness);
  $<HTMLTextAreaElement>("blocklist").value = s.blocklist.join("\n");
  const ul = $("disabled");
  ul.innerHTML = "";
  if (!s.disabledSites.length) ul.innerHTML = "<li>None</li>";
  for (const h of s.disabledSites) {
    const li = document.createElement("li");
    li.textContent = `${h} `;
    const b = document.createElement("button");
    b.textContent = "Turn back on";
    b.onclick = async () => {
      const cur = await getSettings();
      await saveSettings({ ...cur, disabledSites: cur.disabledSites.filter((x) => x !== h) });
      void load();
    };
    li.append(b);
    ul.append(li);
  }
}

$("smooth").onchange = async () => {
  await saveSettings({ ...(await getSettings()), responsiveness: 1 - Number($<HTMLInputElement>("smooth").value) });
};
$("save").onclick = async () => {
  const lines = $<HTMLTextAreaElement>("blocklist").value.split("\n").map((l) => l.trim()).filter(Boolean);
  await saveSettings({ ...(await getSettings()), blocklist: lines });
  $("saved").textContent = "Saved";
  setTimeout(() => ($("saved").textContent = ""), 1500);
};
$("forget").onclick = async () => {
  await chrome.storage.local.clear();
  await saveSettings(defaultSettings);
  $("saved").textContent = "Calibration and settings deleted";
  void load();
};
void load();
