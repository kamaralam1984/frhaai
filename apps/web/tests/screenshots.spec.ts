import { test } from "@playwright/test";

const shots = ["/", "/features", "/accessibility", "/dashboard", "/control-studio", "/login", "/pricing"];

for (const route of shots) {
  test(`screenshot ${route}`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const name = route === "/" ? "home" : route.slice(1).replace(/\//g, "-");
    await page.screenshot({ path: `test-results/shots/${info.project.name}-${name}.png`, fullPage: true });
  });
}
