import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

/**
 * Eye tracking + blink pipeline with a fake camera playing a still photo of a real face.
 * A still image cannot follow calibration dots, so the honest expected result is a
 * low accuracy rating — this verifies the flow and that quality is reported truthfully.
 */
const FIXTURE = path.join(__dirname, "fixtures", "face.y4m");
const BASE = "http://localhost:4318";

test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "camera tests run once, on desktop");
});

async function open(urlPath: string) {
  const browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FIXTURE}`] });
  const context = await browser.newContext({ permissions: ["camera"], viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto(`${BASE}${urlPath}`);
  return { browser, page };
}

test("calibration runs end to end and reports measured quality", async () => {
  test.setTimeout(150_000);
  const { browser, page } = await open("/calibrate");
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.getByRole("button", { name: "Continue" }).click({ timeout: 60_000 });
  await expect(page.getByText("Face visible")).toBeVisible();
  const start = page.getByRole("button", { name: /Start (calibration|anyway)/ });
  await expect(start).toBeEnabled({ timeout: 20_000 });
  await start.click();
  await expect(page.getByRole("dialog", { name: "Eye calibration in progress" })).toBeVisible();
  await expect(page.getByText(/Checking accuracy: point 1 of 6/)).toBeVisible({ timeout: 80_000 });
  await expect(page.getByRole("heading", { name: "Calibration result" })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/Good|Fair|Poor/).first()).toBeVisible();
  await expect(page.getByText(/\d+ px/).first()).toBeVisible();
  // A still photo cannot look at the dots, so accuracy must not be reported as good.
  await expect(page.getByText("Good accuracy")).toHaveCount(0);
  await page.getByRole("button", { name: "Save and use" }).click();
  await expect(page).toHaveURL(/control-studio/);
  await expect(page.getByRole("button", { name: "Turn off eye control" })).toBeVisible({ timeout: 20_000 });
  const saved = await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("frha-calibration-")));
  expect(saved).toBe(true);
  // Emergency stop: Esc stops everything and releases the camera.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Camera is off")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Stop all tracking" })).toHaveCount(0);
  await browser.close();
});

test("calibration can be cancelled with Esc", async () => {
  test.setTimeout(90_000);
  const { browser, page } = await open("/calibrate");
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.getByRole("button", { name: "Continue" }).click({ timeout: 60_000 });
  await page.getByRole("button", { name: /Start (calibration|anyway)/ }).click({ timeout: 20_000 });
  await expect(page.getByRole("dialog", { name: "Eye calibration in progress" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Eye calibration in progress" })).toHaveCount(0, { timeout: 10_000 });
  await browser.close();
});

test("blink test shows live signal and no false actions from open eyes", async () => {
  test.setTimeout(90_000);
  const { browser, page } = await open("/blink-test");
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText(/Blinks per minute/)).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  await expect(page.getByText(/Nothing yet/)).toBeVisible();
  // toggling actions persists
  const toggle = page.getByRole("checkbox", { name: /Let blink gestures perform actions/ });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Let blink gestures perform actions/ })).toBeChecked();
  await browser.close();
});

test("fitting head angles to someone who doesn't move changes nothing", async () => {
  test.setTimeout(90_000);
  const { browser, page } = await open("/face-test");
  await page.getByRole("button", { name: "Start camera" }).click();
  const fit = page.getByRole("button", { name: "Fit to my movement" });
  await expect(fit).toBeEnabled({ timeout: 60_000 });
  const before = await page.getByLabel("Turn angle").inputValue();
  await fit.click();
  await expect(page.getByText("Not enough movement was seen")).toBeVisible({ timeout: 20_000 });
  expect(await page.getByLabel("Turn angle").inputValue()).toBe(before);
  await browser.close();
});

test("re-centre shifts the saved calibration to where the person is looking", async () => {
  test.setTimeout(90_000);
  const { browser, page } = await open("/calibrate");
  // A saved calibration whose answer is always the same wrong place: 200 px right of and 100 px below the centre.
  await page.evaluate(() => {
    const zero = Array(11).fill(0);
    const [width, height] = [innerWidth, innerHeight];
    const model = { version: 1, createdAt: 1, screen: { width, height, dpr: 1 }, mean: zero, std: Array(11).fill(1), wx: [width / 2 + 200, ...zero], wy: [height / 2 + 100, ...zero], lambda: 1, pose: { yaw: [-3, 3], pitch: [-3, 3], scale: [0, 1] }, validation: null, pointCount: 9, sampleCount: 200 };
    localStorage.setItem(`frha-calibration-${width}x${height}`, JSON.stringify(model));
  });
  await page.reload();
  await expect(page.getByText(/Eye tracking has improved since you last calibrated/)).toBeVisible();
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.getByRole("button", { name: /Re-centre pointer/ }).click({ timeout: 60_000 });
  await expect(page.getByText("Pointer re-centred.")).toBeVisible({ timeout: 15_000 });
  const offset = await page.evaluate(() => JSON.parse(localStorage.getItem(`frha-calibration-${innerWidth}x${innerHeight}`)!).offset);
  expect(offset.x).toBeCloseTo(-200, 0);
  expect(offset.y).toBeCloseTo(-100, 0);
  await browser.close();
});
