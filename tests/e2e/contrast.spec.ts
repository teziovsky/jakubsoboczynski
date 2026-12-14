import { type Page, expect, test } from "@playwright/test";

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
  for (const [home, size] of [
    ...[...cockpitWindows, ...lowWindows].map((size) => ["/", size] as const),
    // English: the longer header words over the snow.
    ...[...cockpitWindows, ...lowWindows.slice(0, 5)].map((size) => ["/en/", size] as const),
  ]) {
    test(`text on the landscape is readable (${home} ${size.width}x${size.height}, ${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openCockpit(page, size, home);
      await page.waitForLoadState("networkidle");

      const texts = [
        ...(await page.locator("header a:visible").all()).map((locator) => ({ locator, minimum: 4.5 })),
        { locator: page.locator("h1"), minimum: 3 },
        { locator: page.locator("main > .lead"), minimum: 4.5 },
      ];
      // The brand and four pages; the language switch is a key on the dashboard in the cockpit.
      expect(texts).toHaveLength(7);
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

/**
 * Marks every shown element whose own text is drawn in the accent (--act) or the muted (--mu) colour, as each
 * resolves where the element is (the cockpit pins them to their dark values), and returns their selectors.
 */
const tokenTexts = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const probe = document.createElement("span");
    for (const [index, element] of [...document.body.querySelectorAll("*")].entries()) {
      const ownText = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
      if (!ownText || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { color } = getComputedStyle(element);
      for (const token of ["act", "mu"]) {
        probe.style.color = `var(--${token})`;
        element.append(probe);
        const tokenColor = getComputedStyle(probe).color;
        probe.remove();
        if (color !== tokenColor) continue;
        element.setAttribute("data-token-text", `${token}-${index}`);
        found.push(`[data-token-text="${token}-${index}"]`);
      }
    }
    return found;
  });

/** Where the accent and the muted colour are text: the road pages, the phone homepage and the open menu. */
const tokenPages = [
  ...["/", "/wayfold/", "/projekty/", "/o-mnie/", "/uses/", "/nie-ma-takiej-strony/"],
  ...["/en/", "/en/wayfold/", "/en/projekty/", "/en/o-mnie/", "/en/uses/", "/en/404/"],
];

for (const colorScheme of ["light", "dark"] as const) {
  for (const size of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    for (const path of tokenPages) {
      test(`accent and muted text is readable (${path}, ${size.width}x${size.height}, ${colorScheme})`, async ({
        page,
      }) => {
        test.slow();
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await openCockpit(page, size, path);
        await page.waitForLoadState("networkidle");
        const selectors = await tokenTexts(page);
        for (const selector of selectors) {
          const locator = page.locator(selector);
          await locator.evaluate((element) => element.scrollIntoView({ block: "center" }));
          const ratio = await contrastBehindText(page, locator);
          expect.soft(ratio, `${selector} "${(await locator.textContent())?.trim()}"`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  test(`the current page in the open menu is readable (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await openCockpit(page, { width: 390, height: 844 }, "/o-mnie/");
    await page.locator("header > .menu-button").click();
    const current = page.locator("#visor-menu a[aria-current=page]");
    await expect(current).toBeVisible();
    expect(await contrastBehindText(page, current)).toBeGreaterThanOrEqual(4.5);
  });
}

for (const size of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`the accent and the muted colour are readable on the concrete (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await openCockpit(page, size, "/o-mnie/");
    await page.waitForLoadState("networkidle");
    // Two lines of each colour in the content column, straight on the ground of the road.
    await page.locator(".road-content").evaluate((content) => {
      for (const token of ["act", "mu"]) {
        const line = document.createElement("p");
        line.dataset["sample"] = token;
        line.style.cssText = `color: var(--${token}); font-size: 16px; background: none`;
        line.textContent = "Przykładowy tekst w tym kolorze, dość długi, żeby objąć więcej ziaren betonu.";
        content.prepend(line);
      }
    });
    for (const token of ["act", "mu"]) {
      const sample = page.locator(`[data-sample=${token}]`);
      await sample.evaluate((element) => element.scrollIntoView({ block: "center" }));
      expect.soft(await contrastBehindText(page, sample), `--${token}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}
