import { expect, test } from "@playwright/test";

import { cockpitWindows, openCockpit } from "./helpers/cockpit";
import { contrastBehindText } from "./helpers/contrast";

test("the helper measures a known contrast and the worst spot", async ({ page }) => {
  await page.setContent(`<body style="margin:0"><p style="margin:0;color:#fff;background:#767676;font:20px sans-serif">
    text</p><p style="margin:0;width:200px;color:#fff;font:20px sans-serif;white-space:nowrap;overflow:hidden;
    background:linear-gradient(90deg,#000 80%,#999 80%)">long enough to cross the light stripe</p></body>`);
  expect(await contrastBehindText(page, page.locator("p").first())).toBeCloseTo(4.54, 1);
  expect(await contrastBehindText(page, page.locator("p").last())).toBeLessThan(3);
});

test("the helper counts only what lies under the lines of text", async ({ page }) => {
  // Two lines, the second one short. Light behind the empty end of the second line, then under its first letters.
  const paragraph = (background: string) => `<p style="margin:0;width:320px;color:#fff;font:20px/30px sans-serif;
    background:${background}">a long enough first line<br>end</p>`;
  await page.setContent(`<body style="margin:0">
    ${paragraph("linear-gradient(#fff,#fff) right bottom / 50% 50% no-repeat, #000")}
    ${paragraph("linear-gradient(#fff,#fff) 4px bottom / 8px 50% no-repeat, #000")}
  </body>`);
  expect(await contrastBehindText(page, page.locator("p").first())).toBeGreaterThan(15);
  expect(await contrastBehindText(page, page.locator("p").last())).toBeLessThan(3);
});

/** Wide and low: the headline comes closest to the snow there. */
const lowWindows = [
  { width: 1600, height: 700 },
  { width: 1728, height: 700 },
  { width: 2560, height: 700 },
  { width: 1920, height: 720 },
  { width: 2560, height: 800 },
  { width: 2560, height: 950 },
  { width: 3440, height: 1300 },
];

for (const colorScheme of ["dark", "light"] as const) {
  for (const size of [...cockpitWindows, ...lowWindows]) {
    test(`text on the landscape is readable (${size.width}x${size.height}, ${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openCockpit(page, size);
      await page.waitForLoadState("networkidle");

      const texts = [
        ...(await page.locator("header a:visible").all()).map((locator) => ({ locator, minimum: 4.5 })),
        { locator: page.locator("h1"), minimum: 3 },
        { locator: page.locator("main > .lead"), minimum: 4.5 },
      ];
      // The language switch is a key on the dashboard in the cockpit, not a link in the header.
      expect(texts).toHaveLength(6);
      for (const { locator, minimum } of texts) {
        const ratio = await contrastBehindText(page, locator);
        expect.soft(ratio, (await locator.textContent())?.trim()).toBeGreaterThanOrEqual(minimum);
      }
    });
  }

  for (const size of [...cockpitWindows, ...lowWindows.slice(0, 5)]) {
    test(`peak names are readable (${size.width}x${size.height}, ${colorScheme})`, async ({ page }) => {
      test.slow(); // WebKit needs over a second for each picture of a large window.
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openCockpit(page, size);
      await page.waitForLoadState("networkidle");
      await page.locator("[data-dashboard] [data-key=peaks]").click();

      const labels = await page.locator("[data-dashboard] [data-label] > span").all();
      expect(labels).toHaveLength(16);
      for (const locator of [...labels, ...(await page.locator("header a:visible").all())]) {
        const ratio = await contrastBehindText(page, locator);
        expect.soft(ratio, (await locator.textContent())?.trim()).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
}
