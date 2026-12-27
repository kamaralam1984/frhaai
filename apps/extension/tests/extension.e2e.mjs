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

  // 1. Calibration page (grants camera permission to the extension, calibrates)
  const cal = await ctx.newPage();
  await cal.goto(`chrome-extension://${id}/calibrate.html`);
  await cal.click("#start");
  await cal.waitForFunction(() => document.querySelector("#face")?.textContent === "Detected", null, { timeout: 60000 });
  check("calibration page starts camera and detects a face", true);
  await cal.click("#go");
  await cal.waitForFunction(() => /Saved\.|didn't finish/.test(document.querySelector("#result")?.textContent ?? ""), null, { timeout: 90000 });
  const resultText = await cal.textContent("#result");
  check("calibration completes and reports measured accuracy", /Saved\..*average error \d+px/.test(resultText ?? ""), resultText ?? "");
  check("still photo is not reported as good accuracy", !/Accuracy: good/.test(resultText ?? ""));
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
  check("face is detected by the offscreen engine", !!st.facePresent);

  // 3. Gaze reaches the page's content script (pointer host appears)
  const appeared = await site.waitForFunction(() => !!document.querySelector("html > div[data-gaze-ignore]"), null, { timeout: 30000 }).then(() => true).catch(() => false);
  check("gaze pointer appears on a normal website", appeared);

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
} catch (err) {
  check("unexpected error", false, String(err?.message ?? err));
} finally {
  await ctx.close();
  rmSync(userDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
