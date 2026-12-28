import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { allRoutes } from "./routes";

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    // Decided before a page is opened: a burst of 27 pages opened only to be skipped freezes Chrome in the other worker for up to a minute.
    test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop" && theme === "dark", "dark mode axe run on desktop only"));
    for (const route of allRoutes) {
      test(`axe: ${route} (${theme}) has no serious violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.goto(route, { waitUntil: "networkidle" });
        // let reveal animations settle
        await page.waitForTimeout(300);
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        const summary = serious.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
        expect(summary).toEqual([]);
      });
    }
  });
}
