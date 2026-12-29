import { defineBackground } from "wxt/utils/define-background";
import { shouldCheckCentre } from "@frha/engines/eye-tracking";
import { getCamera, getModel, getSettings, isBlocked, isRestricted, type BrowserAction, type ExtSettings, type ExtStatus, type Msg } from "../src/messages";

/**
 * Service worker: owns the offscreen document (camera + vision), relays gaze points to the
 * active tab's content script, and handles the emergency-stop shortcut.
 */
export default defineBackground(() => {
  let status: ExtStatus = { state: "off", calibrated: false, facePresent: false };
  let activeTabId: number | null = null;
  let activeTabUrl: string | undefined;
  let activeZoom = 1;
  // Gaze arrives ~30 times a second; reading storage and the tab each time wastes CPU.
  let settingsCache: Promise<ExtSettings> | null = null;
  const cachedSettings = () => (settingsCache ??= getSettings());
  // Nobody sits exactly as they did while calibrating, so line the pointer up when control starts.
  let checkCentre: "no" | "due" | "asking" = "no";
  let offscreenReady: Promise<void> | null = null;
  let resolveReady: (() => void) | null = null;

  const setStatus = (p: Partial<ExtStatus>) => {
    status = { ...status, ...p };
    // Hands-free users don't touch mouse or keyboard, so the display would switch off mid-use.
    if (p.state === "running") chrome.power.requestKeepAwake("display");
    else if (p.state === "off" || p.state === "error") chrome.power.releaseKeepAwake();
    void chrome.action.setBadgeText({ text: status.state === "running" ? "ON" : "" });
    void chrome.action.setBadgeBackgroundColor({ color: status.state === "error" ? "#d64545" : "#16845b" });
  };

  async function hasOffscreen() {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType] });
    return ctx.length > 0;
  }

  async function start() {
    const model = await getModel();
    setStatus({ state: "starting", error: undefined, calibrated: !!model });
    if (!model) {
      setStatus({ state: "error", error: "Calibrate first so Frha AI knows where you are looking." });
      await chrome.tabs.create({ url: chrome.runtime.getURL("/calibrate.html") });
      return;
    }
    if (!(await hasOffscreen())) {
      // The offscreen script announces itself; wait for that before sending "start" (avoids a lost message).
      offscreenReady = new Promise<void>((r) => (resolveReady = r));
      await chrome.offscreen.createDocument({
        url: "/offscreen.html",
        reasons: ["USER_MEDIA" as chrome.offscreen.Reason],
        justification: "Webcam frames are processed locally to estimate where the user is looking.",
      });
    }
    if (offscreenReady) await Promise.race([offscreenReady, new Promise((r) => setTimeout(r, 5000))]);
    checkCentre = shouldCheckCentre(model) ? "due" : "no";
    const settings = await getSettings();
    await chrome.runtime.sendMessage({ type: "offscreen:start", model, settings, camera: await getCamera() } satisfies Msg).catch(() => {});
  }

  async function stop(reason = "") {
    if (await hasOffscreen()) {
      await chrome.runtime.sendMessage({ type: "offscreen:stop" } satisfies Msg).catch(() => {});
      await chrome.offscreen.closeDocument().catch(() => {});
      offscreenReady = null;
    }
    chrome.tts.stop();
    if (activeTabId !== null) await chrome.tabs.sendMessage(activeTabId, { type: "content:hide" } satisfies Msg).catch(() => {});
    setStatus({ state: "off", facePresent: false, owner: undefined, fps: undefined, error: reason || undefined });
  }

  async function refreshActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const prev = activeTabId;
    activeTabId = tab?.id ?? null;
    activeTabUrl = tab?.url;
    if (tab?.id !== undefined) activeZoom = await chrome.tabs.getZoom(tab.id).catch(() => 1);
    if (prev !== null && prev !== activeTabId) await chrome.tabs.sendMessage(prev, { type: "content:hide" } satisfies Msg).catch(() => {});
  }

  // Chrome's own new-tab page doesn't allow extensions, so the pointer would vanish there.
  const NEW_TAB_URL = "https://www.google.com/";
  let minimizedWindowId: number | null = null;

  async function browserAction(action: BrowserAction, tab: chrome.tabs.Tab) {
    if (tab.id === undefined) return;
    if (action === "minimize") {
      await chrome.windows.update(tab.windowId, { state: "minimized" });
      minimizedWindowId = tab.windowId;
      return;
    }
    if (action === "new-tab") {
      await chrome.tabs.create({ url: NEW_TAB_URL, windowId: tab.windowId, index: tab.index + 1 });
      return;
    }
    // Only move to tabs where the pointer works; otherwise a hands-free user would be stuck.
    const settings = await getSettings();
    const all = await chrome.tabs.query({ windowId: tab.windowId });
    const usable = all.filter((t) => t.id === tab.id || (!isRestricted(t.url) && !isBlocked(t.url ?? "", settings)));
    const i = usable.findIndex((t) => t.id === tab.id);
    const step = action === "next-tab" ? 1 : -1;
    const other = usable.length > 1 ? usable[(i + step + usable.length) % usable.length] : undefined;
    if (other?.id !== undefined) await chrome.tabs.update(other.id, { active: true });
    if (action === "close-tab") {
      if (!other) await chrome.tabs.create({ url: NEW_TAB_URL, windowId: tab.windowId });
      await chrome.tabs.remove(tab.id);
    }
  }

  chrome.windows.onFocusChanged.addListener((id) => {
    if (id === minimizedWindowId) minimizedWindowId = null;
  });
  chrome.tabs.onActivated.addListener(() => void refreshActiveTab());
  chrome.windows.onFocusChanged.addListener(() => void refreshActiveTab());
  // Every site can have its own zoom.
  chrome.tabs.onZoomChange.addListener((z) => {
    if (z.tabId === activeTabId) activeZoom = z.newZoomFactor;
  });
  chrome.tabs.onUpdated.addListener((id, change) => {
    if (id === activeTabId && change.url) activeTabUrl = change.url;
  });
  void refreshActiveTab();

  chrome.runtime.onMessage.addListener((msg: Msg, sender, reply) => {
    switch (msg.type) {
      case "popup:start":
        void start().then(() => reply(status));
        return true;
      case "popup:stop":
        void stop().then(() => reply(status));
        return true;
      case "popup:status":
        void Promise.all([getModel(), getCamera()]).then(([m, camera]) => {
          setStatus({ camera: m ? camera?.label : undefined, calibrated: !!m, quality: m?.validation?.rating, outdated: !!m && !m.place, lockable: !!m?.owner });
          reply(status);
        });
        return true;
      case "offscreen:ready":
        resolveReady?.();
        return false;
      case "offscreen:status":
        setStatus(msg.status);
        if (msg.status.owner === "other" && activeTabId !== null) void chrome.tabs.sendMessage(activeTabId, { type: "content:stranger" } satisfies Msg).catch(() => {});
        return false;
      case "offscreen:gaze": {
        if (activeTabId === null || isRestricted(activeTabUrl)) return false;
        const tabId = activeTabId;
        void cachedSettings()
          .then((settings) => chrome.tabs.sendMessage(tabId, { type: "content:gaze", x: msg.x, y: msg.y, confidence: msg.confidence, screenW: msg.screenW, screenH: msg.screenH, place: msg.place, zoom: activeZoom, settings } satisfies Msg))
          .then(async () => {
            if (checkCentre !== "due" || msg.confidence < 0.35) return;
            checkCentre = "asking";
            // Pages where the pointer is off can't do it: stays due until the person is on one that can.
            const ok = await chrome.tabs.sendMessage(tabId, { type: "content:start-recenter", auto: true } satisfies Msg).catch(() => false);
            if (checkCentre === "asking") checkCentre = ok ? "no" : "due";
          })
          .catch(() => {});
        return false;
      }
      case "content:browser":
        if (sender.tab) void browserAction(msg.action, sender.tab).catch(() => {});
        return false;
      case "content:open-tab":
        // Only web addresses, next to the page that asked.
        if (sender.tab && /^https?:\/\//i.test(msg.url)) void chrome.tabs.create({ url: msg.url, windowId: sender.tab.windowId, index: sender.tab.index + 1 }).catch(() => {});
        return false;
      case "content:speak":
        // Pages may not speak before a real click, which hands-free users never make; extensions may.
        chrome.tts.speak(msg.text.slice(0, 5000), { lang: /[\u0900-\u097f]/.test(msg.text) ? "hi-IN" : "en-IN", rate: 0.95 });
        return false;
      case "calibration:update":
        void chrome.storage.local.set({ model: msg.model });
        return false;
      case "offscreen:gesture":
        if (minimizedWindowId !== null && msg.source === "blink" && msg.gesture === "very-long-closure") {
          const id = minimizedWindowId;
          minimizedWindowId = null;
          void chrome.windows.update(id, { state: "normal", focused: true }).catch(() => {});
          return false;
        }
        if (activeTabId !== null) void chrome.tabs.sendMessage(activeTabId, { type: "content:gesture", source: msg.source, gesture: msg.gesture, ago: msg.ago } satisfies Msg).catch(() => {});
        return false;
      case "calibration:saved":
        if (status.state === "running") void start(); // use the new calibration, and its camera, at once
        void getModel().then((m) => setStatus({ calibrated: !!m, quality: m?.validation?.rating, outdated: !!m && !m.place, lockable: !!m?.owner }));
        return false;
      default:
        return false;
    }
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings) settingsCache = null;
    if (changes.settings && status.state === "running") {
      void getSettings().then((settings) => chrome.runtime.sendMessage({ type: "offscreen:settings", settings } satisfies Msg).catch(() => {}));
    }
  });

  chrome.commands.onCommand.addListener((cmd) => {
    if (cmd === "emergency-stop") void stop("Stopped with the keyboard shortcut.");
    if (cmd === "toggle-tracking") void (status.state === "running" ? stop() : start());
  });
});
