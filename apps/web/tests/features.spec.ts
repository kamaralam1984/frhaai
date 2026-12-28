import { expect, test } from "@playwright/test";

test("device check runs real browser checks", async ({ page }) => {
  await page.goto("/control-studio");
  // Chrome alone needs about 4 s to list cameras and microphones on the dev Mac; the whole check takes 8 to 10 s there.
  await expect(page.getByText(/of \d+ checks ready/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Secure connection").first()).toBeVisible();
  await expect(page.getByText("Text-to-speech").first()).toBeVisible();
  await page.getByRole("button", { name: "Run device check again" }).click();
  await expect(page.getByText(/of \d+ checks ready/)).toBeVisible();
});

test("accessibility settings apply and persist", async ({ page }) => {
  await page.goto("/accessibility");
  const html = page.locator("html");
  await page.getByText("Extra large", { exact: true }).click();
  await expect(html).toHaveAttribute("data-text-size", "xlarge");
  await page.getByRole("switch", { name: "High contrast" }).click();
  await expect(html).toHaveAttribute("data-contrast", "high");
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await expect(html).toHaveAttribute("data-motion", "reduce");
  await page.goto("/");
  await expect(html).toHaveAttribute("data-text-size", "xlarge");
  await expect(html).toHaveAttribute("data-contrast", "high");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.goto("/accessibility");
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(html).toHaveAttribute("data-text-size", "default");
  await expect(html).not.toHaveAttribute("data-contrast", "high");
});

test("FAQ accordion expands", async ({ page }) => {
  await page.goto("/");
  const q = page.getByRole("button", { name: "Is my camera video uploaded anywhere?" });
  await q.click();
  await expect(q).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/Video frames are never sent to our servers/)).toBeVisible();
});

test("dashboard shows real device info", async ({ page }) => {
  await page.goto("/dashboard");
  const vw = page.viewportSize()!.width;
  await expect(page.getByText(`${vw} ×`).first()).toBeVisible();
});
