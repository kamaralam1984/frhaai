import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/** Accounts, sync, export, password reset, admin and deletion against a real (test) PostgreSQL. */
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "account flows run once, on desktop");
});

const MAIL = path.join(__dirname, "..", ".data", "mail-test.log");
const stamp = Date.now();
const user = { name: "Test User", email: `user${stamp}@frha.test`, password: "correct-horse-battery" };
const adminUser = { name: "Admin", email: "admin@frha.test", password: "admin-password-123" };

function linkFor(email: string, subject: RegExp): string {
  const lines = readFileSync(MAIL, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { to: string; subject: string; text: string });
  const m = lines.reverse().find((l) => l.to === email && subject.test(l.subject));
  const url = m?.text.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error(`no mail for ${email}`);
  return url;
}

async function register(page: Page, u: typeof user) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(u.name);
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(u.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible({ timeout: 20_000 });
  await page.goto(linkFor(u.email, /Verify/));
}

// Sign-in is rate limited (a security feature), so each account signs in once and reuses its session.
let userCtx: BrowserContext;
let userPage: Page;
test.beforeAll(async ({ browser }) => {
  userCtx = await browser.newContext();
  userPage = await userCtx.newPage();
});
test.afterAll(async () => {
  await userCtx?.close();
});

async function login(page: Page, u: typeof user) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(u.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account/, { timeout: 20_000 });
}

/** Better Auth allows 3 sign-ins per 10 seconds from one address. */
const signInCooldown = (page: Page) => page.waitForTimeout(11_000);

test("health endpoint reports the database", async ({ request }) => {
  const r = await request.get("/api/health");
  expect(r.status()).toBe(200);
  expect(await r.json()).toMatchObject({ ok: true, database: "up", accounts: true });
});

test("APIs reject anonymous access", async ({ request }) => {
  expect((await request.get("/api/sync")).status()).toBe(401);
  expect((await request.get("/api/admin/providers")).status()).toBe(403);
});

test("sign-up requires email verification, then sign-in works", async () => {
  const page = userPage;
  await register(page, user);
  await login(page, user);
  await expect(page.getByText(user.email)).toBeVisible();
});

test("settings sync up and down, and data export", async () => {
  const page = userPage;
  await page.goto("/account");
  await page.getByRole("button", { name: /Save this device/ }).click();
  await expect(page.getByText("Settings saved to your account.")).toBeVisible();
  await page.getByRole("button", { name: /Load my settings here/ }).click();
  await expect(page.getByText("Settings loaded onto this device.")).toBeVisible();
  const r = await page.request.get("/api/account/export");
  expect(r.status()).toBe(200);
  const j = await r.json();
  expect(j.user.email).toBe(user.email);
  expect(JSON.stringify(j)).not.toContain("password");
});

test("normal users can't open the admin panel", async () => {
  const page = userPage;
  await page.goto("/admin");
  await expect(page).toHaveURL(/dashboard/);
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
});

test("password reset by email", async () => {
  const page = userPage;
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(linkFor(user.email, /Reset/));
  await expect(page).toHaveURL(/reset-password\?token=/);
  user.password = "new-password-456789";
  await page.getByLabel("New password", { exact: true }).fill(user.password);
  await page.getByLabel("Confirm new password").fill(user.password);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, user);
});

test("admin manages providers with encrypted keys and audit log", async ({ page }) => {
  await register(page, adminUser);
  await login(page, adminUser);
  await expect(page.getByText("Admin", { exact: true }).first()).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("region", { name: "System health" }).getByText("up")).toBeVisible();
  await page.goto("/admin/providers");
  await page.getByRole("radio", { name: /Paid/ }).click();
  await expect(page.getByRole("radio", { name: /Paid/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Add provider" }).click();
  await page.getByLabel("API key").first().fill("sk-test-1234567890abcdef");
  await page.getByLabel(/Monthly spending limit/).first().fill("5");
  await page.getByRole("button", { name: "Save provider" }).first().click();
  await expect(page.getByText(/saved: sk-…cdef/)).toBeVisible({ timeout: 15_000 });
  const api = await (await page.request.get("/api/admin/providers")).json();
  expect(JSON.stringify(api)).not.toContain("sk-test-1234567890abcdef");
  await page.goto("/admin/logs");
  await expect(page.getByText("providers.update").first()).toBeVisible();
  await expect(page.getByText("providers.mode").first()).toBeVisible();
  // cloud AI stays off until explicitly enabled
  const ai = await page.request.post("/api/ai/summarize", { data: { text: "hello" } });
  expect(ai.status()).toBe(403);
});

test("admin switches for sign-up and sync are enforced", async ({ page, browser }) => {
  await signInCooldown(page);
  await login(page, adminUser);
  const flag = async (key: string, enabled: boolean) => expect((await page.request.put("/api/admin/settings", { data: { key, enabled } })).status()).toBe(200);
  await flag("sync", false);
  expect((await userPage.request.get("/api/sync")).status()).toBe(403);
  await flag("sync", true);
  expect((await userPage.request.get("/api/sync")).status()).toBe(200);
  await flag("registration", false);
  const ctx = await browser.newContext();
  const guest = await ctx.newPage();
  await guest.goto("/register");
  await guest.getByLabel("Name").fill("Late");
  await guest.getByLabel("Email").fill(`late${stamp}@frha.test`);
  await guest.getByLabel("Password").fill("long-enough-password");
  await guest.getByRole("button", { name: "Create account" }).click();
  await expect(guest.getByText(/New accounts are not open yet/)).toBeVisible();
  await ctx.close();
  await flag("registration", true);
});

test("sign-in never redirects to another site", async ({ page }) => {
  await signInCooldown(page);
  await page.goto("/login?next=//example.com/phish");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/account/, { timeout: 20_000 });
});

test("account deletion removes the user", async () => {
  const page = userPage;
  await page.goto("/account");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/dashboard/, { timeout: 15_000 });
  // the session is gone and the account no longer exists
  expect((await page.request.get("/api/sync")).status()).toBe(401);
});
