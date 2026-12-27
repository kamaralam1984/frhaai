import { expect, test } from "@playwright/test";
import { allRoutes } from "./routes";

/**
 * Fixed layout viewport (no mobile auto-zoom), so a page that is wider than the screen
 * is caught instead of being silently zoomed out like a phone browser would.
 */
const widths = [320, 375, 1024];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "runs its own viewports once");
});

for (const width of widths) {
  test(`no page is wider than a ${width}px screen`, async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
    const wide: string[] = [];
    for (const route of allRoutes) {
      await page.goto(route, { waitUntil: "networkidle" });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) wide.push(`${route} (+${over}px)`);
    }
    await page.close();
    expect(wide).toEqual([]);
  });
}

test("controls are at least 44px tall on touch screens", async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const small: string[] = [];
  for (const route of ["/", "/dashboard", "/control-studio", "/settings/gestures", "/communicate", "/login", "/memory"]) {
    await page.goto(route, { waitUntil: "networkidle" });
    small.push(
      ...(await page.evaluate((r) => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("button, select, [role=button], [role=tab], a.inline-flex")) {
          const b = el.getBoundingClientRect();
          if (b.width === 0 || el.closest("[aria-hidden='true'],[data-gaze-ignore]") || el.closest("[data-scan-root]")) continue;
          if (b.height < 43.5) out.push(`${r}: ${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 25)} ${Math.round(b.height)}px`);
        }
        return out;
      }, route)),
    );
  }
  await ctx.close();
  expect(small).toEqual([]);
});
