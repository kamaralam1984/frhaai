import path from "node:path";
import { expect, test, chromium } from "@playwright/test";

/**
 * Real camera pipeline tests. Chrome's fake capture device plays a Y4M file made from a
 * real photo of a person (tests/fixtures/face.y4m), so MediaPipe runs on an actual face.
 * This verifies the software pipeline; it is not a substitute for testing with a live webcam.
 */
const FIXTURE = path.join(__dirname, "fixtures", "face.y4m");
const BASE = "http://localhost:4318";

test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "camera tests run once, on desktop");
});

async function launch(args: string[]) {
  return chromium.launch({ channel: "chrome", args });
}

test("camera starts, face is detected, then camera is released", async () => {
  const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FIXTURE}`]);
  const context = await browser.newContext({ permissions: ["camera"] });
  const page = await context.newPage();
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText("Face detected", { exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/\d+ fps/)).toBeVisible({ timeout: 15_000 });
  const live = await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    const s = v.srcObject as MediaStream | null;
    return s?.getVideoTracks()[0]?.readyState;
  });
  expect(live).toBe("live");
  await page.getByRole("button", { name: "Stop camera" }).click();
  await expect(page.getByText("Camera is off")).toBeVisible();
  const released = await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).srcObject === null);
  expect(released).toBe(true);
  await browser.close();
});

test("camera keeps running across app pages, and is released when leaving the app (unmount)", async () => {
  const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FIXTURE}`]);
  const context = await browser.newContext({ permissions: ["camera"] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as { __tracks: MediaStreamTrack[] };
    w.__tracks = [];
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await orig(c);
      w.__tracks.push(...s.getTracks());
      return s;
    };
  });
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText("Face detected", { exact: true })).toBeVisible({ timeout: 45_000 });
  // Inside the app shell, tracking continues so eye control works on every page.
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole("button", { name: "Stop all tracking" })).toBeVisible();
  const live = await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.some((t) => t.readyState === "live"));
  expect(live).toBe(true);
  // Leaving the app shell (client-side navigation to the public site) releases the camera.
  await page.getByRole("link", { name: "Frha AI home" }).first().click();
  await expect(page).toHaveURL(`${BASE}/`);
  await page.waitForTimeout(800);
  const states = await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState));
  expect(states.length).toBeGreaterThan(0);
  expect(states.every((s) => s === "ended")).toBe(true);
  await browser.close();
});

test("permission denied shows a clear message", async () => {
  const browser = await launch(["--use-fake-device-for-media-stream", "--deny-permission-prompts"]);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText(/Camera permission was denied/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await browser.close();
});

test("no camera present shows a clear message", async () => {
  const browser = await launch(["--use-fake-ui-for-media-stream"]);
  const context = await browser.newContext({ permissions: ["camera"] });
  const page = await context.newPage();
  // Simulate a machine with no camera at the API level.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Requested device not found", "NotFoundError"));
    navigator.mediaDevices.enumerateDevices = async () => [];
  });
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText(/No camera was found/)).toBeVisible({ timeout: 20_000 });
  await browser.close();
});

test("camera disconnect mid-session is reported", async () => {
  const browser = await launch(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${FIXTURE}`]);
  const context = await browser.newContext({ permissions: ["camera"] });
  const page = await context.newPage();
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText("Face detected", { exact: true })).toBeVisible({ timeout: 45_000 });
  // Simulate unplugging: fire the track's "ended" event as the browser does on disconnect.
  await page.evaluate(() => {
    const s = (document.querySelector("video") as HTMLVideoElement).srcObject as MediaStream;
    const t = s.getVideoTracks()[0]!;
    t.stop();
    t.dispatchEvent(new Event("ended"));
  });
  await expect(page.getByText(/camera was disconnected/i)).toBeVisible({ timeout: 10_000 });
  await browser.close();
});

test("a camera that never responds shows help instead of spinning forever", async () => {
  test.setTimeout(60_000);
  const browser = await launch(["--use-fake-ui-for-media-stream"]);
  const context = await browser.newContext({ permissions: ["camera"] });
  const page = await context.newPage();
  // Simulate the OS never answering (e.g. macOS camera access not granted to the browser).
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(() => {});
  });
  await page.goto(`${BASE}/camera-test`);
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByText(/The camera didn.t respond/)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText(/Privacy & Security/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await browser.close();
});
