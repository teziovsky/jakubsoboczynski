import { expect, test } from "@playwright/test";

const overscroll = (page: import("@playwright/test").Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);

test("no vertical bounce with a mouse or trackpad", async ({ page }) => {
  for (const path of ["/", "/projekty/"]) {
    await page.goto(path);
    expect(await overscroll(page)).toBe("none");
  }
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the bounce and pull to refresh stay", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium emulates a coarse pointer");
    await page.goto("/");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    expect(await overscroll(page)).toBe("auto");
  });
});
