import { defineConfig, devices } from "@playwright/test";

// Unusual port: this machine runs many other dev servers on 3000–3500.
const PORT = 4318;
const TEST_DB_PORT = 54439;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  // The dev machine is a 4-core i5-7400; more workers cause navigation timeouts, not real failures.
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Playwright's bundled Chromium doesn't support macOS 13, so use the installed Google Chrome.
    channel: "chrome",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { channel: "chrome", viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: "mobile", use: { channel: "chrome", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
  ],
  webServer: [
    {
      // Isolated, throwaway PostgreSQL for tests.
      command: "rm -rf .data/pg-test .data/mail-test.log && node scripts/dev-db.mjs",
      env: { DEV_DB_PORT: String(TEST_DB_PORT), DEV_DB_DIR: ".data/pg-test" },
      port: TEST_DB_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `pnpm exec prisma migrate deploy && pnpm exec next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        DATABASE_URL: `postgresql://frha:frha-dev@localhost:${TEST_DB_PORT}/frha`,
        BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
        BETTER_AUTH_URL: `http://localhost:${PORT}`,
        SECRETS_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        ADMIN_EMAILS: "admin@frha.test",
        MAIL_LOG_FILE: ".data/mail-test.log",
      },
    },
  ],
});
