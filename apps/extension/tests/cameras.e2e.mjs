// Choosing between two cameras on the calibration page (Chrome's test pictures, so no face here).
// Usage: node tests/cameras.e2e.mjs
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(here, "..", "..", "web", "package.json"))("@playwright/test");
const EXT = path.join(here, "..", ".output", "chrome-mv3");
const dir = mkdtempSync(path.join(tmpdir(), "frha-cams-"));
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const ctx = await chromium.launchPersistentContext(dir, {
  channel: process.env.EXT_CHANNEL ?? "chromium",
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--disable-features=DisableLoadExtensionCommandLineSwitch", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream=device-count=2"],
});
try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${new URL(sw.url()).host}/calibrate.html`);
  check("the camera list is hidden until the camera is allowed", !(await page.isVisible("#pick")));
  await page.click("#start");
  await page.waitForSelector("#go:not([hidden])", { timeout: 60000 });
  const cams = await page.$$eval("#pick option", (os) => os.map((o) => ({ id: o.value, label: o.textContent })));
  check("every connected camera is offered by name", cams.length === 2 && cams.every((c) => c.id && c.label), cams.map((c) => c.label).join(", "));
  const active = () => page.evaluate(() => {
    const v = document.querySelector("#view video");
    return { id: v.srcObject?.getVideoTracks()[0]?.getSettings().deviceId, live: v.srcObject?.active && v.videoWidth > 0 && !v.paused };
  });
  const first = await active();
  const other = cams.find((c) => c.id !== first.id);
  await page.selectOption("#pick", other.id);
  await page.waitForFunction((id) => document.querySelector("#view video").srcObject?.getVideoTracks()[0]?.getSettings().deviceId === id, other.id, { timeout: 20000 });
  await page.waitForSelector("#go:not([hidden])");
  const now = await active();
  check("switching shows the other camera's live picture", now.live && now.id === other.id && (await page.isVisible("#view")));
  check("and the list shows which one is used", (await page.inputValue("#pick")) === other.id);
} catch (err) {
  check("unexpected error", false, String(err?.message ?? err));
} finally {
  await ctx.close();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
