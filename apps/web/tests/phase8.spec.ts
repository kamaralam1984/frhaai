import { expect, test } from "@playwright/test";

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "tablet", "covered on desktop and mobile");
});

test("eye keyboard types with keys, suggestions and backspace", async ({ page }) => {
  await page.goto("/eye-keyboard");
  const box = page.getByLabel("Typed text");
  await box.fill("");
  for (const k of ["h", "e", "l"]) await page.getByRole("button", { name: k, exact: true }).click();
  await expect(box).toHaveValue("hel");
  await page.getByRole("button", { name: "hello", exact: true }).click();
  await expect(box).toHaveValue("hello ");
  await page.getByRole("button", { name: "Backspace" }).click();
  await expect(box).toHaveValue("hello");
  await page.getByRole("button", { name: "हिंदी", exact: true }).click();
  await page.getByRole("button", { name: "क", exact: true }).click();
  await expect(box).toHaveValue("helloक");
  // draft survives reload
  await page.reload();
  await expect(page.getByLabel("Typed text")).toHaveValue("helloक");
});

test("scanning mode selects a row then a key with the Space key", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard test");
  await page.goto("/eye-keyboard");
  await page.getByLabel("Typed text").fill("");
  await page.getByRole("checkbox", { name: "Scanning mode" }).check();
  await page.getByLabel("Scanning speed").fill("3000");
  await expect(page.locator('[data-scan-hl="row"]')).toBeVisible();
  await page.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press(" "); // select first row (suggestions)
  await expect(page.locator('[data-scan-hl="key"]')).toBeVisible();
  await page.keyboard.press(" "); // press first key in it
  await expect(page.getByLabel("Typed text")).not.toHaveValue("");
});

test("communication board speaks tiles, adds custom tiles, and emergency asks first", async ({ page }) => {
  // Speech uses the computer's real voice even in a hidden browser; don't alarm whoever is nearby.
  await page.addInitScript(() => {
    window.speechSynthesis.speak = () => {};
  });
  await page.goto("/communicate");
  await page.getByRole("button", { name: /मुझे पानी चाहिए/ }).first().click();
  await expect(page.getByText("I want water").first()).toBeVisible();
  // custom tile
  await page.getByRole("button", { name: /Add my own tile/ }).click();
  await page.getByLabel("Hindi text").fill("राहुल को बुलाओ");
  await page.getByLabel("English text").fill("Call Rahul");
  await page.getByRole("button", { name: "Add tile" }).click();
  await page.reload();
  await page.getByRole("tab", { name: /All/ }).click();
  await expect(page.getByRole("button", { name: /राहुल को बुलाओ/ })).toBeVisible();
  // emergency → confirmation → alarm screen → cancel
  await page.getByRole("tab", { name: /Needs/ }).click();
  await page.getByRole("button", { name: /इमरजेंसी/ }).click();
  await expect(page.getByRole("alertdialog", { name: /emergency alert/i })).toBeVisible();
  await page.getByRole("button", { name: /Yes/ }).click();
  await expect(page.getByRole("alertdialog", { name: /Help needed/ })).toBeVisible();
  await page.getByRole("button", { name: /cancel/i }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("gesture settings warn about duplicated safety actions", async ({ page }) => {
  await page.goto("/settings/gestures");
  await expect(page.getByRole("heading", { name: "No conflicts" })).toBeVisible();
  await page.getByRole("region", { name: "Blink" }).getByRole("checkbox", { name: "On" }).check();
  await page.getByLabel("Very long eye closure").selectOption("sos");
  await page.getByLabel("Double blink").selectOption("sos");
  await expect(page.getByRole("heading", { name: "Check these settings" })).toBeVisible();
  await expect(page.getByText(/Emergency alert.*” is assigned to 2 gestures/)).toBeVisible();
  await page.getByRole("button", { name: /Reset all gestures/ }).click();
  await expect(page.getByRole("heading", { name: "No conflicts" })).toBeVisible();
});

test("typed voice command runs through the dispatcher and shows in activity", async ({ page }) => {
  await page.goto("/voice");
  await page.getByRole("checkbox", { name: /Let voice commands perform actions/ }).check();
  await page.getByPlaceholder(/type a command/i).fill("go to dashboard");
  await page.getByRole("button", { name: "Send command" }).click();
  await expect(page).toHaveURL(/dashboard/, { timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Recent activity" }).getByText("dashboard")).toBeVisible();
});

test("voice asks before acting on an unclear command", async ({ page }) => {
  await page.goto("/voice");
  await page.getByRole("checkbox", { name: /Let voice commands perform actions/ }).check();
  await page.getByPlaceholder(/type a command/i).fill("scrol dwn");
  await page.getByRole("button", { name: "Send command" }).click();
  await expect(page.getByText("Asked to confirm", { exact: false }).first()).toBeVisible({ timeout: 15_000 });
});

test("setup wizard walks through steps and saves people to the board", async ({ page }) => {
  await page.goto("/setup");
  await page.getByRole("button", { name: /helping someone else/ }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Priya");
  await page.getByRole("button", { name: "Add to communication board" }).click();
  await expect(page.getByRole("button", { name: "Saved to the board" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("link", { name: "Open the communication board" }).click();
  await page.getByRole("tab", { name: /People/ }).click();
  await expect(page.getByRole("button", { name: /Priya को बुलाओ/ })).toBeVisible();
});

test("dashboard shows honest engine states before anything starts", async ({ page }) => {
  await page.goto("/dashboard");
  const inputs = page.getByRole("region", { name: "Inputs" });
  await expect(inputs.getByText("Not started").first()).toBeVisible();
  await expect(inputs.getByText("Not calibrated")).toBeVisible();
  await expect(page.getByText("Active: none")).toBeVisible();
});
