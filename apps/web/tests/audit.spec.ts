import { expect, test } from "@playwright/test";

/** Regressions found in the December 2026 audit. */
test.beforeEach(({}, info) => {
  test.skip(info.project.name === "tablet", "covered on desktop and mobile");
});

const fakeModel = (width: number, height: number) => ({
  version: 1, createdAt: 1, screen: { width, height, dpr: 1 }, mean: Array(11).fill(0), std: Array(11).fill(1), wx: [width / 2, ...Array(11).fill(0)], wy: [height / 2, ...Array(11).fill(0)],
  lambda: 1, pose: { yaw: [0, 0], pitch: [0, 0], scale: [0, 0] }, validation: { meanErrorPx: 50, medianErrorPx: 50, errorPctDiag: 3, rating: "good", points: [] }, pointCount: 9, sampleCount: 200,
});

test("calibration survives the phone address bar, but not rotation", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone behaviour");
  await page.addInitScript((m) => localStorage.setItem("frha-calibration-390x844", JSON.stringify(m)), fakeModel(390, 844));
  await page.goto("/control-studio");
  const badge = page.getByText(/^Calibrated/);
  await expect(badge).toBeVisible();
  await page.setViewportSize({ width: 390, height: 740 });
  await page.waitForTimeout(600);
  await expect(badge).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByText("Not calibrated")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(badge).toBeVisible();
});

test("typing a command needs no microphone", async ({ page }) => {
  await page.goto("/voice");
  await page.getByPlaceholder(/type a command/i).fill("scroll down");
  await page.getByRole("button", { name: "Send command" }).click();
  await expect(page.getByText("“scroll down”", { exact: false }).last()).toBeVisible();
  await expect(page.getByText("Microphone is off")).toBeVisible();
});

test("security and caching headers", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "same on every device");
  const home = await request.get("/");
  expect(home.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect((await request.head("/models/face_landmarker.task")).headers()["cache-control"]).toContain("max-age=86400");
  expect(await (await request.get("/sw.js")).text()).toContain("frha-v2");
});

test("no page breaks the content security policy", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
  for (const p of ["/", "/dashboard", "/communicate", "/memory", "/login"]) {
    await page.goto(p);
    await page.waitForTimeout(300);
  }
  expect(blocked).toEqual([]);
});

test("opening many pages quickly never hits the sign-in rate limit", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "same on every device");
  for (let i = 0; i < 45; i++) expect((await request.get("/api/auth/get-session")).status()).toBe(200);
});
