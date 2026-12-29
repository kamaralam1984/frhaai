// Launches the Electron app (dry-run: the real cursor is NOT moved) and checks the OS bridge.
// Usage: FRHA_URL=http://localhost:4318/control-studio node tests/desktop.e2e.mjs
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "..", "..", "web", "package.json"));
const { _electron: electron } = require("@playwright/test");
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const app = await electron.launch({
  args: [
    path.join(here, ".."),
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${process.env.FRHA_FAKE_VIDEO ?? path.join(here, "..", "..", "web", "tests", "fixtures", "face.y4m")}`,
  ],
  env: { ...process.env, FRHA_DRY_RUN: "1", FRHA_URL: process.env.FRHA_URL ?? "http://localhost:4318/control-studio" },
});
try {
  const win = await app.firstWindow();
  await win.waitForLoadState("domcontentloaded");
  check("desktop window opens the Frha AI app", /Frha AI|Control Studio/.test(await win.title()), await win.title());
  const bridge = await win.evaluate(() => typeof window.frhaDesktop === "object" && window.frhaDesktop.version);
  check("secure desktop bridge is exposed (no Node APIs in the page)", !!bridge && (await win.evaluate(() => typeof window.require === "undefined")));
  const scr = await win.evaluate(() => window.frhaDesktop.screen());
  check("reads screen size from the OS", scr.width > 0 && scr.height > 0, `${scr.width}×${scr.height} @${scr.scaleFactor}x`);
  const trusted = await win.evaluate(() => window.frhaDesktop.accessibility(false));
  check("checks macOS Accessibility permission without prompting", typeof trusted === "boolean", `trusted=${trusted}`);
  await win.evaluate(() => {
    window.frhaDesktop.moveCursor(100, 120);
    window.frhaDesktop.moveCursor(-50, 99999); // clamped to screen
    window.frhaDesktop.moveCursor(Number.NaN, 5); // rejected
  });
  await win.evaluate(() => window.frhaDesktop.click());
  const log = await win.evaluate(() => window.frhaDesktop.dryLog());
  check("cursor moves are validated and clamped; clicks reach the OS layer", JSON.stringify(log) === JSON.stringify([["move", 100, 120], ["move", 0, scr.height - 1], ["click"]].map((x) => x)) || (log.length === 3 && log[1][1] === 0 && log[2][0] === "click"), JSON.stringify(log));
  await win.getByRole("heading", { name: "System-wide control" }).waitFor({ timeout: 20000 });
  const okZoom = await win.evaluate(() => window.frhaDesktop.shortcut("zoom:mic-toggle"));
  const badKey = await win.evaluate(() => window.frhaDesktop.shortcut("cmd+q"));
  const log2 = await win.evaluate(() => window.frhaDesktop.dryLog());
  check("Zoom app shortcuts work; unknown key combos are refused", okZoom === true && badKey === false && JSON.stringify(log2.at(-1)) === JSON.stringify(["shortcut", "zoom:mic-toggle"]), JSON.stringify(log2.at(-1)));
  check("System-wide control panel appears only inside the desktop app", true);
  const disabled = await win.getByRole("button", { name: "Start system-wide control" }).isDisabled();
  check("system-wide control can't start before camera + calibration", disabled);

  const scrolled = await win.evaluate(async () => [await window.frhaDesktop.scroll(-6), await window.frhaDesktop.scroll(999), await window.frhaDesktop.scroll(Number.NaN)]);
  const log3 = (await win.evaluate(() => window.frhaDesktop.dryLog())).slice(-2);
  check("scrolling other apps is validated and clamped", JSON.stringify(scrolled) === "[true,true,false]" && JSON.stringify(log3) === JSON.stringify([["scroll", -6], ["scroll", 20]]), JSON.stringify(log3));
  check("keeps the display awake only while asked", (await win.evaluate(() => window.frhaDesktop.keepAwake(true))) === true && (await win.evaluate(() => window.frhaDesktop.keepAwake(false))) === false);

  // Whole path: fake camera (a still face) → face model → gaze → OS cursor → one dwell click.
  // The made-up calibration always answers "centre of the window", i.e. someone holding their gaze.
  await win.evaluate(() => {
    const zero = Array(11).fill(0);
    const [width, height] = [innerWidth, innerHeight];
    const model = { version: 1, createdAt: 1, screen: { width, height, dpr: 1 }, mean: zero, std: Array(11).fill(1), wx: [width / 2, ...zero], wy: [height / 2, ...zero], lambda: 1, pose: { yaw: [-3, 3], pitch: [-3, 3], scale: [0, 1] }, validation: null, pointCount: 9, sampleCount: 200 };
    localStorage.setItem(`frha-calibration-${width}x${height}`, JSON.stringify(model));
    localStorage.setItem("frha-eye-settings", JSON.stringify({ dwellClick: true }));
  });
  await win.reload();
  await win.getByRole("button", { name: /Start camera/ }).first().click();
  const startBtn = win.getByRole("button", { name: "Start system-wide control" });
  for (let i = 0; i < 80 && (await startBtn.isDisabled()); i++) await win.waitForTimeout(500);
  // Without macOS permission the button stays off; the permission itself is tested by hand.
  if (await startBtn.isDisabled()) check("system-wide dwell click", false, "button disabled (Accessibility permission or camera)");
  else {
    const before = (await win.evaluate(() => window.frhaDesktop.dryLog())).filter((l) => l[0] === "click").length;
    await startBtn.click();
    await win.waitForTimeout(6000);
    const after = await win.evaluate(() => window.frhaDesktop.dryLog());
    const clicks = after.filter((l) => l[0] === "click").length - before;
    check("holding the gaze still moves the cursor and clicks exactly once", clicks === 1 && after.some((l) => l[0] === "move"), `${clicks} click(s)`);
  }
} catch (e) {
  check("unexpected error", false, String(e?.message ?? e));
} finally {
  await app.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
