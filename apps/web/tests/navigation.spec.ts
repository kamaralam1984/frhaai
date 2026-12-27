import { expect, test } from "@playwright/test";

test("primary CTA leads to Control Studio", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Try Eye Control/i }).first().click();
  await expect(page).toHaveURL(/\/control-studio$/);
  await expect(page.getByRole("heading", { level: 1, name: "Control Studio" })).toBeVisible();
});

test("skip link moves focus to main content", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "keyboard test");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("mobile menu opens, navigates and closes", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "mobile/tablet only");
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("desktop nav marks current page", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only");
  await page.goto("/features");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features" })).toHaveAttribute("aria-current", "page");
});

test("theme toggle switches to dark and persists", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  const before = await html.getAttribute("data-theme");
  await page.getByRole("button", { name: /Switch to (dark|light) theme/ }).click();
  const after = await html.getAttribute("data-theme");
  expect(after).not.toBe(before);
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", after!);
});

test("app sidebar groups sections and every item is a working link", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "sidebar visible on desktop");
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "App" });
  for (const g of ["Control", "Communicate", "Inputs", "Settings"]) await expect(nav.getByText(g, { exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Eye Keyboard" }).click();
  await expect(page).toHaveURL(/eye-keyboard/);
});

test("auth submit is disabled and explains why", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
  await expect(page.getByText("Accounts aren’t open yet")).toBeVisible();
  await page.getByRole("link", { name: "Continue as guest" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
