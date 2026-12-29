// End-to-end test of the built extension in Google Chrome with a fake camera playing a real face photo.
// Usage: node tests/extension.e2e.mjs <baseUrl of a running Frha web server>
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "..", "..", "web", "package.json"));
const { chromium } = require("@playwright/test");

const EXT = path.join(here, "..", ".output", "chrome-mv3");
const FIXTURE = path.join(here, "..", "..", "web", "tests", "fixtures", "face.y4m");
const BASE = process.argv[2] ?? "http://localhost:4318";
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const userDir = mkdtempSync(path.join(tmpdir(), "frha-ext-"));
// Branded Google Chrome no longer honours --load-extension, so use Playwright's Chromium
// ("chromium" channel = full browser in new headless mode, which supports extensions).
const ctx = await chromium.launchPersistentContext(userDir, {
  channel: process.env.EXT_CHANNEL ?? "chromium",
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [
    `--disable-extensions-except=${EXT}`,
    `--load-extension=${EXT}`,
    "--disable-features=DisableLoadExtensionCommandLineSwitch",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${FIXTURE}`,
  ],
});

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const id = new URL(sw.url()).host;
  check("extension loads and service worker starts", !!id, id);

  // Chrome's own error list, the one behind the red "Errors" button.
  const manager = await ctx.newPage();
  await manager.goto("chrome://extensions");
  await manager.evaluate(async (id) => {
    await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
    await chrome.developerPrivate.updateExtensionConfiguration({ extensionId: id, errorCollection: true });
  }, id);
  const errors = () => manager.evaluate(async (id) => {
    const i = await chrome.developerPrivate.getExtensionInfo(id);
    return [...i.runtimeErrors, ...i.manifestErrors].map((e) => e.message.slice(0, 200));
  }, id);

  // 1. Calibration page (grants camera permission to the extension, calibrates)
  const cal = await ctx.newPage();
  // The vision library reports statistics once a minute; make that every second so the test sees it.
  await cal.addInitScript(() => {
    const every = window.setInterval.bind(window);
    window.setInterval = (fn, ms, ...rest) => every(fn, ms === 60_000 ? 1000 : ms, ...rest);
  });
  await cal.goto(`chrome-extension://${id}/calibrate.html`);
  await cal.click("#start");
  await cal.waitForFunction(() => document.querySelector("#face")?.textContent === "Detected", null, { timeout: 60000 });
  check("calibration page starts camera and detects a face", true);
  await cal.click("#go");
  await cal.waitForFunction(() => !document.querySelector("#done").hidden || /didn't finish/.test(document.querySelector("#result")?.textContent ?? ""), null, { timeout: 150000 });
  const resultText = `${await cal.textContent("#donetitle")} ${await cal.textContent("#donetext")}`;
  check("calibration completes and reports measured accuracy", /Saved.*misses by \d+ px/i.test(resultText ?? ""), resultText ?? "");
  check("still photo is not reported as good accuracy", !/Accuracy: good/.test(resultText ?? ""));
  check("the finished screen replaces the camera screen", (await cal.isVisible("#startnow")) && (await cal.isVisible("#again")) && !(await cal.isVisible("#camcard")) && !(await cal.isVisible("#start")));
  // A poor run must not replace a better earlier one.
  const better = (px) => cal.evaluate(async (px) => {
    const { model } = await chrome.storage.local.get("model");
    if (px) await chrome.storage.local.set({ model: { ...model, createdAt: 7, validation: { ...model.validation, rating: "good", meanErrorPx: px } } });
    return model.createdAt;
  }, px);
  await better(1);
  await cal.click("#again");
  await cal.waitForSelector("#go:not([hidden])", { timeout: 60000 });
  await cal.waitForFunction(() => document.querySelector("#face")?.textContent === "Detected", null, { timeout: 30000 });
  await cal.click("#go");
  await cal.waitForSelector("#done:not([hidden])", { timeout: 150000 });
  check("a better earlier calibration is kept", (await better()) === 7 && /earlier calibration was better/.test(await cal.textContent("#donetitle")), await cal.textContent("#donetext"));
  await cal.click("#usenew");
  await cal.waitForFunction(() => document.querySelector("#usenew").hidden);
  check("unless the person chooses the new one", (await better()) !== 7);
  const calErrors = await errors();
  check("calibrating leaves no errors in Chrome's list", calErrors.length === 0, calErrors.join(" | "));
  await cal.close();

  // 2. Start tracking from the popup
  const site = await ctx.newPage();
  await site.goto(`${BASE}/pricing`);
  await site.bringToFront();
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: "popup:start" }));
  await site.bringToFront();
  let st = { state: "unknown" };
  for (let i = 0; i < 60; i++) {
    st = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "popup:status" }));
    if (st.state === "running" || st.state === "error") break;
    await site.waitForTimeout(1000);
  }
  check("tracking starts in the offscreen document", st.state === "running", JSON.stringify(st));
  const asked = Date.now();
  while (!st.facePresent && Date.now() - asked < 10_000) {
    await site.waitForTimeout(200);
    st = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "popup:status" }));
  }
  check("face is detected by the offscreen engine", !!st.facePresent);
  check(`the person who calibrated is recognised (${Date.now() - asked} ms)`, st.owner === "owner", JSON.stringify(st));
  const camera = await popup.evaluate(async () => (await chrome.storage.local.get("camera")).camera);
  check("the calibration remembers its camera", camera?.id.length > 10 && st.camera === camera.label, JSON.stringify(camera?.label));
  const gone = await popup.evaluate(async () => {
    await chrome.runtime.sendMessage({ type: "popup:stop" });
    const { camera } = await chrome.storage.local.get("camera");
    await chrome.storage.local.set({ camera: { id: "0".repeat(64), label: "USB camera" } });
    await chrome.runtime.sendMessage({ type: "popup:start" });
    let s;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 200));
      s = await chrome.runtime.sendMessage({ type: "popup:status" });
      if (s.state === "error" || s.state === "running") break;
    }
    await chrome.runtime.sendMessage({ type: "popup:stop" });
    await chrome.storage.local.set({ camera });
    return s;
  });
  check("an unplugged camera is reported instead of using another one", gone.state === "error" && /USB camera.*isn't connected/.test(gone.error ?? ""), JSON.stringify(gone));
  // Someone else's face code: the same face must lose control.
  const swap = (rev) => popup.evaluate(async (rev) => {
    await chrome.runtime.sendMessage({ type: "popup:stop" });
    const { model } = await chrome.storage.local.get("model");
    if (rev) await chrome.storage.local.set({ model: { ...model, owner: [...model.owner].reverse() }, mine: model });
    else await chrome.storage.local.set({ model: (await chrome.storage.local.get("mine")).mine });
    await chrome.runtime.sendMessage({ type: "popup:start" });
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const s = await chrome.runtime.sendMessage({ type: "popup:status" });
      if (s.owner === "other" || s.owner === "owner") return s;
    }
    return null;
  }, rev);
  const stranger = await swap(true);
  check("anyone else is locked out", stranger?.owner === "other" && !stranger.facePresent, JSON.stringify(stranger));
  const back = await swap(false);
  check("and the owner gets control back", back?.owner === "owner", JSON.stringify(back));
  await site.bringToFront();

  // A calibration from earlier: the pointer is lined up as soon as control starts.
  // The photo can't follow dots, so its own calibration is mostly noise; this one always gives one place.
  const made = (at) => popup.evaluate(async (at) => {
    const { model } = await chrome.storage.local.get("model");
    if (!at) return model.createdAt;
    await chrome.runtime.sendMessage({ type: "popup:stop" });
    const flat = (v) => [v, ...model.mean.map(() => 0)];
    await chrome.storage.local.set({ model: { ...model, createdAt: at, wx: flat(700), wy: flat(400), offset: undefined } });
    await chrome.runtime.sendMessage({ type: "popup:start" });
  }, at);
  await made(1);
  let lined = false;
  for (let i = 0; i < 60 && !lined; i++) {
    await site.waitForTimeout(500);
    lined = (await made()) > 1;
  }
  check("an older calibration is re-centred when control starts", lined);

  // 3. Gaze reaches the page's content script (pointer host appears)
  const appeared = await site.waitForFunction(() => !!document.querySelector("html > div[data-gaze-ignore]"), null, { timeout: 30000 }).then(() => true).catch(() => false);
  check("gaze pointer appears on a normal website", appeared);

  // The confirm dialog must stay invisible until a risky click: nothing of ours may cover the page.
  const covered = await site.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest("[data-gaze-ignore]"));
  check("confirm dialog does not cover the page by default", appeared && !covered);

  // 4. Blocklisted page: no pointer
  await site.goto(`${BASE}/login`);
  await site.bringToFront();
  await site.waitForTimeout(3000);
  const onLogin = await site.evaluate(() => !!document.querySelector("html > div[data-gaze-ignore]"));
  check("no pointer on blocklisted sign-in page", !onLogin);

  // 5. Emergency stop
  await site.goto(`${BASE}/pricing`);
  await site.bringToFront();
  await site.waitForFunction(() => !!document.querySelector("html > div[data-gaze-ignore]"), null, { timeout: 30000 }).catch(() => {});
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: "popup:stop" }));
  await site.waitForTimeout(1500);
  const after = await site.evaluate(() => !!document.querySelector("html > div[data-gaze-ignore]"));
  const st2 = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "popup:status" }));
  check("stop removes the pointer and turns tracking off", !after && st2.state === "off", JSON.stringify(st2));

  // 6. Browser bar, driven with made-up gaze points (camera tracking is off here)
  await popup.close();
  await site.bringToFront();
  const tabs = () => sw.evaluate(() => chrome.tabs.query({}).then((ts) => ts.map((t) => ({ id: t.id, active: t.active, url: t.pendingUrl || t.url }))));
  const siteTab = (await tabs()).find((t) => t.url.includes("/pricing"));
  const look = (tabId, x, y, ms) =>
    sw.evaluate(async ({ tabId, x, y, ms }) => {
      const { settings: saved } = await chrome.storage.local.get("settings");
      const settings = { dwellClick: true, dwellMs: 700, snapRadius: 80, responsiveness: 0.45, blinkClick: true, restCorner: true, cursorSize: 36, blocklist: [], disabledSites: [], gestureActions: {}, ...saved };
      const end = Date.now() + ms;
      while (Date.now() < end) {
        await chrome.tabs.sendMessage(tabId, { type: "content:gaze", x, y, confidence: 1, screenW: 1280, screenH: 800, settings }).catch(() => {});
        await new Promise((r) => setTimeout(r, 33));
      }
    }, { tabId, x, y, ms });
  const ours = (x, y) => site.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-gaze-ignore]"), [x, y]);
  await look(siteTab.id, 640, 500, 500);
  check("browser bar is closed while reading the page", !(await ours(640, 50)));
  await look(siteTab.id, 640, 0, 900);
  check("looking at the top edge opens the browser bar", await ours(640, 50));
  await look(siteTab.id, 640, 500, 1300);
  check("looking away closes the browser bar", !(await ours(640, 50)));
  const n0 = (await tabs()).length;
  await look(siteTab.id, 640, 0, 750);
  await look(siteTab.id, 640, 50, 1300);
  const t1 = await tabs();
  check("New tab opens a page where the pointer works", t1.length === n0 + 1 && /^https:\/\/www\.google\.com/.test(t1.find((t) => t.active)?.url ?? ""), JSON.stringify(t1));
  await site.bringToFront();
  await look(siteTab.id, 640, 500, 1300);
  await look(siteTab.id, 820, 0, 750);
  await look(siteTab.id, 820, 50, 1300);
  check("Close tab asks first", (await tabs()).length === n0 + 1 && (await ours(640, 400)));
  await look(siteTab.id, 540, 440, 1500);
  check("Close tab closes after Yes", !(await tabs()).some((t) => t.id === siteTab.id));
  const allErrors = await errors();
  check("Chrome shows no Errors button after the whole run", allErrors.length === 0, allErrors.join(" | "));
} catch (err) {
  check("unexpected error", false, String(err?.message ?? err));
} finally {
  await ctx.close();
  rmSync(userDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
