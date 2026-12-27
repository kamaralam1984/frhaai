import { defineBackground } from "wxt/utils/define-background";
import { getModel, getSettings, isRestricted, type ExtStatus, type Msg } from "../src/messages";

/**
 * Service worker: owns the offscreen document (camera + vision), relays gaze points to the
 * active tab's content script, and handles the emergency-stop shortcut.
 */
export default defineBackground(() => {
  let status: ExtStatus = { state: "off", calibrated: false, facePresent: false };
  let activeTabId: number | null = null;
  let offscreenReady: Promise<void> | null = null;
  let resolveReady: (() => void) | null = null;

  const setStatus = (p: Partial<ExtStatus>) => {
    status = { ...status, ...p };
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
    const settings = await getSettings();
    await chrome.runtime.sendMessage({ type: "offscreen:start", model, settings } satisfies Msg).catch(() => {});
  }

  async function stop(reason = "") {
    if (await hasOffscreen()) {
      await chrome.runtime.sendMessage({ type: "offscreen:stop" } satisfies Msg).catch(() => {});
      await chrome.offscreen.closeDocument().catch(() => {});
      offscreenReady = null;
    }
    if (activeTabId !== null) await chrome.tabs.sendMessage(activeTabId, { type: "content:hide" } satisfies Msg).catch(() => {});
    setStatus({ state: "off", facePresent: false, fps: undefined, error: reason || undefined });
  }

  async function refreshActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const prev = activeTabId;
    activeTabId = tab?.id ?? null;
    if (prev !== null && prev !== activeTabId) await chrome.tabs.sendMessage(prev, { type: "content:hide" } satisfies Msg).catch(() => {});
  }

  chrome.tabs.onActivated.addListener(() => void refreshActiveTab());
  chrome.windows.onFocusChanged.addListener(() => void refreshActiveTab());
  void refreshActiveTab();

  chrome.runtime.onMessage.addListener((msg: Msg, _sender, reply) => {
    switch (msg.type) {
      case "popup:start":
        void start().then(() => reply(status));
        return true;
      case "popup:stop":
        void stop().then(() => reply(status));
        return true;
      case "popup:status":
        void getModel().then((m) => {
          setStatus({ calibrated: !!m, quality: m?.validation?.rating });
          reply(status);
        });
        return true;
      case "offscreen:ready":
        resolveReady?.();
        return false;
      case "offscreen:status":
        setStatus(msg.status);
        return false;
      case "offscreen:gaze": {
        if (activeTabId === null) return false;
        const tabId = activeTabId;
        void getSettings().then((settings) =>
          chrome.tabs.get(tabId).then((tab) => {
            if (isRestricted(tab.url)) return;
            return chrome.tabs.sendMessage(tabId, { type: "content:gaze", x: msg.x, y: msg.y, confidence: msg.confidence, screenW: msg.screenW, screenH: msg.screenH, settings } satisfies Msg);
          }),
        ).catch(() => {});
        return false;
      }
      case "offscreen:gesture":
        if (activeTabId !== null) void chrome.tabs.sendMessage(activeTabId, { type: "content:gesture", source: msg.source, gesture: msg.gesture } satisfies Msg).catch(() => {});
        return false;
      case "calibration:saved":
        void getModel().then((m) => setStatus({ calibrated: !!m, quality: m?.validation?.rating }));
        return false;
      default:
        return false;
    }
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.settings && status.state === "running") {
      void getSettings().then((settings) => chrome.runtime.sendMessage({ type: "offscreen:settings", settings } satisfies Msg).catch(() => {}));
    }
  });

  chrome.commands.onCommand.addListener((cmd) => {
    if (cmd === "emergency-stop") void stop("Stopped with the keyboard shortcut.");
    if (cmd === "toggle-tracking") void (status.state === "running" ? stop() : start());
  });
});
