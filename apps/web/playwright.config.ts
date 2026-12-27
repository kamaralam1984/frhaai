import { defineConfig, devices } from "@playwright/test";

// Unusual port: this machine runs many other dev servers on 3000–3500.
const PORT = 4318;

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
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
