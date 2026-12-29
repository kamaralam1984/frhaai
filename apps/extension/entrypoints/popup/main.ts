import "../../src/ui.css";
import { getSettings, isRestricted, saveSettings, type ExtStatus, type Msg } from "../../src/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function render(st?: ExtStatus) {
  const status = st ?? ((await chrome.runtime.sendMessage({ type: "popup:status" } satisfies Msg)) as ExtStatus);
  const running = status.state === "running" || status.state === "starting";
  $("start").hidden = running;
  $("stop").hidden = !running;
  $("recenter").hidden = status.state !== "running";
  const badge = $("badge");
  badge.textContent = status.state === "running" ? (status.owner === "other" ? "🔒 Someone else" : status.owner === "checking" ? "Checking face…" : status.facePresent ? "On · face seen" : "On · no face") : status.state === "starting" ? "Starting…" : status.state === "error" ? "Error" : "Off";
  badge.className = `badge ${status.state === "running" ? "on" : status.state === "error" ? "err" : ""}`;
  $("msg").textContent = status.error ?? (status.calibrated ? `Calibrated${status.quality ? ` · ${status.quality} accuracy` : ""}.` : "Not calibrated yet. Press Calibrate first.");
  $<HTMLInputElement>("owner").disabled = !status.lockable;
  $("ownerhint").textContent = status.lockable ? "" : "Calibrate again and choose “only my face”.";
  if (status.outdated && !status.error) $("msg").textContent = "Please calibrate again: this version tracks better, but only with a new calibration.";
  if (status.camera && !status.error) $("msg").textContent += ` Camera: ${status.camera}`;
  $("calibrate").textContent = status.calibrated ? "Recalibrate" : "Calibrate";
}

async function init() {
  const s = await getSettings();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const restricted = isRestricted(tab?.url);
  let host = "";
  try {
    host = tab?.url ? new URL(tab.url).hostname : "";
  } catch {}
  $("host").textContent = restricted ? "this page" : host;
  const site = $<HTMLInputElement>("site");
  site.checked = !restricted && !s.disabledSites.includes(host);
  site.disabled = restricted;
  if (restricted) $("msg").textContent = "Browsers don't allow extensions on this page (settings, extension store or PDF viewer).";

  const showDwell = () => ($("dwellrow").hidden = !$<HTMLInputElement>("dwellclick").checked);
  const bind = (id: string, key: "blinkClick" | "dwellClick" | "restCorner" | "ownerOnly") => {
    const el = $<HTMLInputElement>(id);
    el.checked = s[key];
    el.onchange = async () => {
      showDwell();
      await saveSettings({ ...(await getSettings()), [key]: el.checked });
    };
  };
  bind("blink", "blinkClick");
  bind("dwellclick", "dwellClick");
  showDwell();
  bind("rest", "restCorner");
  bind("owner", "ownerOnly");
  const range = (id: string, key: "dwellMs" | "snapRadius", fmt: (v: number) => string) => {
    const el = $<HTMLInputElement>(id);
    el.value = String(s[key]);
    $(`${id}v`).textContent = fmt(s[key]);
    el.oninput = async () => {
      $(`${id}v`).textContent = fmt(Number(el.value));
      await saveSettings({ ...(await getSettings()), [key]: Number(el.value) });
    };
  };
  range("dwell", "dwellMs", (v) => `${(v / 1000).toFixed(1)} s`);
  range("snap", "snapRadius", (v) => (v ? `${v} px` : "Off"));

  site.onchange = async () => {
    const cur = await getSettings();
    const set = new Set(cur.disabledSites);
    if (site.checked) set.delete(host);
    else set.add(host);
    await saveSettings({ ...cur, disabledSites: [...set] });
  };
  $("start").onclick = async () => render((await chrome.runtime.sendMessage({ type: "popup:start" } satisfies Msg)) as ExtStatus);
  $("stop").onclick = async () => render((await chrome.runtime.sendMessage({ type: "popup:stop" } satisfies Msg)) as ExtStatus);
  $("recenter").onclick = async () => {
    if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, { type: "content:start-recenter" } satisfies Msg).catch(() => {});
    window.close(); // the popup would cover the dot
  };
  $("calibrate").onclick = () => void chrome.tabs.create({ url: chrome.runtime.getURL("/calibrate.html") });
  $("camera").onclick = () => void chrome.tabs.create({ url: chrome.runtime.getURL("/calibrate.html") });
  $("options").onclick = (e) => {
    e.preventDefault();
    void chrome.runtime.openOptionsPage();
  };
  await render();
  setInterval(() => void render(), 1000);
}

void init();
