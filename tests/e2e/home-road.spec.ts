import { type Locator, type Page, expect, test } from "@playwright/test";

import { openCockpit, sectionIds } from "./helpers/cockpit";
import { contrastBehindText } from "./helpers/contrast";

type Size = { width: number; height: number };

/** Below 900 px the homepage is the phone layout, from 900 px up to the cockpit it is the road in two columns. */
const phones: Size[] = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 820, height: 1180 },
];
const desks: Size[] = [
  { width: 1024, height: 768 },
  { width: 1366, height: 650 },
];
const desktop = { width: 1440, height: 900 };
const roadSections = sectionIds.slice(0, 4);
/** What the gauge says next to each section. */
const labels: Record<string, RegExp> = {
  wayfold: /^dni do App Store$/,
  doswiadczenie: /^(rok|lata|lat) zawodowo$/,
  narzedzia: /^instalacji$/,
  pomoc: /^obszary$/,
};
const name = ({ width, height }: Size) => `${width}x${height}`;

const section = (page: Page, id: string) => page.locator(`[data-section="${id}"]`);
const sign = (page: Page, id: string) => section(page, id).locator(".road-sign");
const asideGauge = (page: Page) => page.locator(".road-aside [data-gauge]");
const phoneKeys = (page: Page) => page.locator(".road-car [data-key]");
const box = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);

/** Puts the top of an element at the given share of the window height, without smooth scrolling. */
async function scrollToShare(locator: Locator, share: number) {
  await locator.evaluate((element, at) => {
    const top = element.getBoundingClientRect().top + scrollY - innerHeight * at;
    scrollTo({ top, behavior: "instant" });
  }, share);
}

// The homepage in both languages: the English text must fit the same road.
for (const home of ["/", "/en/"]) {
  for (const size of [...phones, ...desks]) {
    test(`no horizontal scroll (${home} ${name(size)})`, async ({ page }) => {
      await openCockpit(page, size, home);
      await expect(page.locator("html")).not.toHaveAttribute("data-layout");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(size.width);
    });

    test(`touch targets are at least 44 px (${home} ${name(size)})`, async ({ page }) => {
      await openCockpit(page, size, home);
      const small = await page.locator("a, button").evaluateAll((elements) =>
        elements
          .filter((element) => element.checkVisibility({ visibilityProperty: true }))
          .map((element) => ({ text: element.textContent?.trim(), box: element.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 44 || box.height < 44)
          .map(({ text, box }) => `${text} ${Math.round(box.width)}x${Math.round(box.height)}`),
      );
      expect(small).toEqual([]);
    });
  }
}

for (const size of phones) {
  test(`phone shows four signs with mini gauges, then contact (${name(size)})`, async ({ page }) => {
    await openCockpit(page, size);
    await expect(asideGauge(page)).toBeHidden();
    let previous = 0;
    for (const id of roadSections) {
      const gauge = section(page, id).locator(".gauge-mini");
      await expect(gauge).toBeVisible();
      await expect(sign(page, id)).toBeVisible();
      await expect(gauge.locator(".gl")).toHaveText(labels[id] ?? "");
      const [dial, board] = [await box(gauge), await box(sign(page, id))];
      expect(dial.bottom).toBeLessThanOrEqual(board.top);
      expect(dial.top).toBeGreaterThan(previous);
      previous = board.bottom;
    }
    const contact = page.locator("footer #kontakt");
    await expect(contact).toBeVisible();
    expect((await box(contact)).top).toBeGreaterThan(previous);
  });

  test(`mini gauges start when they come into view (${name(size)})`, async ({ page }) => {
    await openCockpit(page, size);
    const last = section(page, "pomoc").locator(".gauge-mini");
    // Far below the first screen it still waits at zero.
    await expect(last.locator(".gv")).toHaveText("0");
    await last.scrollIntoViewIfNeeded();
    await expect(last.locator(".gv")).toHaveText("4");
    await expect(last.locator("[data-gauge-readout]")).toHaveText("4 obszary");
  });

  test(`two wheel keys: peaks and e-mail (${name(size)})`, async ({ page }) => {
    await openCockpit(page, size);
    await expect(phoneKeys(page)).toHaveCount(2);
    await expect(page.locator("[data-key]:visible")).toHaveCount(2);
    const peaks = page.locator(".road-car [data-key=peaks]");
    await peaks.click();
    await expect(page.locator("html")).toHaveAttribute("data-peaks", "true");
    await expect(peaks).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".road-car [data-peak] [data-label]:visible")).toHaveCount(4);
    await expect(page.locator("main > h1")).toBeVisible();
    await expect(page.locator("main > .lead")).toBeHidden();
    await expect(page.locator("main > .app-links")).toBeHidden();
    await expect(page.getByRole("status")).toHaveText("Widok z Podhala na Tatry");
    await page.keyboard.press("Escape");
    await expect(page.locator("main > .lead")).toBeVisible();

    await page.locator(".road-car [data-key=email]").click();
    await expect(page.getByRole("status")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("kontakt@jakubsoboczynski.pl");
  });

  test(`the dial in the hero can be read (${name(size)})`, async ({ page }) => {
    await openCockpit(page, size);
    const dial = page.locator(".road-car [data-gauge]");
    const readout = page.locator(`#${await dial.getAttribute("data-readout")}`);
    await expect(readout).toHaveText(/^\d+ (rok|lata|lat) zawodowo$/);
  });
}

for (const size of desks) {
  test(`sticky gauge changes with the section from 900 px (${name(size)})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCockpit(page, size);
    const gauge = asideGauge(page);
    await expect(gauge).toBeVisible();
    await expect(page.locator(".gauge-mini:visible")).toHaveCount(0);
    for (const id of roadSections) {
      await scrollToShare(sign(page, id), 0.3);
      await expect(gauge.locator(".gl")).toHaveText(labels[id] ?? "");
      await expect(gauge).toBeInViewport({ ratio: 0.9 });
      await expect(sign(page, id)).toBeInViewport();
    }
    // Back up again.
    await scrollToShare(sign(page, "wayfold"), 0.3);
    await expect(gauge.locator(".gl")).toHaveText(labels["wayfold"] ?? "");
  });
}

for (const colorScheme of ["dark", "light"] as const) {
  for (const size of [...phones, ...desks]) {
    test(`text on sky and road passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
      test.slow();
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openCockpit(page, size);
      await page.waitForLoadState("networkidle");

      const texts: { locator: Locator; minimum: number }[] = [
        ...(await page.locator("header a:visible").all()).map((locator) => ({ locator, minimum: 4.5 })),
        { locator: page.locator("main > h1"), minimum: 3 },
        { locator: page.locator("main > .lead"), minimum: 4.5 },
      ];
      for (const id of roadSections) {
        const board = sign(page, id);
        texts.push({ locator: board.locator("h2"), minimum: 3 });
        for (const locator of await board.locator("h3 > span, li p, :scope > div > p:not(.app-links):visible").all()) {
          texts.push({ locator, minimum: 4.5 });
        }
        texts.push(
          ...(await board.locator(".app-links a:not(.primary)").all()).map((l) => ({ locator: l, minimum: 4.5 })),
        );
        if (size.width < 900) texts.push({ locator: section(page, id).locator(".gauge-mini .gl"), minimum: 4.5 });
      }
      for (const { locator, minimum } of texts) {
        await locator.scrollIntoViewIfNeeded();
        const ratio = await contrastBehindText(page, locator);
        expect.soft(ratio, (await locator.textContent())?.trim()).toBeGreaterThanOrEqual(minimum);
      }
    });
  }
}

test("resizing keeps the section", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.locator("[data-tab=narzedzia]").click();
  for (const size of [{ width: 1000, height: 800 }, ...phones.slice(0, 1)]) {
    await page.setViewportSize(size);
    await expect(page.locator("html")).not.toHaveAttribute("data-layout");
    await expect(sign(page, "narzedzia")).toBeInViewport();
    await page.setViewportSize(desktop);
    await expect(page.locator("[data-tab=narzedzia]")).toHaveAttribute("aria-selected", "true");
  }

  // The section scrolled to on the road is the one the cockpit opens.
  await page.setViewportSize(desks[0] ?? desktop);
  // The road reveals the chosen section when its layout event fires; scrolling before that would be undone.
  await expect(sign(page, "narzedzia")).toBeInViewport();
  await scrollToShare(sign(page, "pomoc"), 0.3);
  await expect(section(page, "pomoc")).toHaveAttribute("data-active", "");
  await page.setViewportSize(desktop);
  await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
  await expect(page.locator("[data-tab=pomoc]")).toHaveAttribute("aria-selected", "true");
});

test("resizing during cruise stops it and keeps focus visible", async ({ page }) => {
  await openCockpit(page, desktop);
  const cruise = page.locator("[data-dashboard] [data-key=cruise]");
  await cruise.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-cruise");
  const current = await page.locator("[role=tab][aria-selected=true]").getAttribute("data-tab");

  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.locator("html")).not.toHaveAttribute("data-cruise");
  await expect(cruise).toHaveAttribute("aria-pressed", "false");
  const focused = page.locator(":focus");
  await expect(focused).toHaveText(await page.locator(`#${current}-heading`).innerText());
  await expect(focused).toBeInViewport();
  expect(await focused.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
});

test("focus on a key or a tab that disappears moves to the section heading", async ({ page }) => {
  // A tab, then the cockpit becomes the phone.
  await openCockpit(page, desktop);
  await page.locator("[data-tab=pomoc]").click();
  await page.locator("[data-tab=pomoc]").focus();
  await page.setViewportSize(phones[0] ?? desktop);
  await expect(page.locator(":focus")).toHaveAttribute("id", "pomoc-heading");
  await expect(page.locator(":focus")).toBeInViewport();

  // A phone key, then the window becomes wide.
  await page.locator(".road-car [data-key=email]").focus();
  // Focus scrolls smoothly to the key; a visitor resizes only after it is there.
  await expect(page.locator(".road-car [data-key=email]")).toBeInViewport();
  await page.setViewportSize(desks[0] ?? desktop);
  await expect(page.locator(":focus")).toBeVisible();
  await expect(page.locator(":focus")).toBeInViewport();
  await expect(page.locator(":focus")).toHaveAttribute("id", /-heading$/);
});

test("focus on a cockpit panel moves to its heading on the road", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.locator("[data-tab=pomoc]").click();
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveAttribute("id", "pomoc");
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.locator(":focus")).toHaveAttribute("id", "pomoc-heading");
  await expect(page.locator(":focus")).toBeInViewport();
});

test("focus on a sign keeps its section in the cockpit", async ({ page }) => {
  await openCockpit(page, { width: 1000, height: 800 });
  // The last link of a sign near the top of the window, while the road already reads the next section.
  const link = sign(page, "narzedzia").locator("a").last();
  await link.evaluate((element) =>
    scrollTo({ top: element.getBoundingClientRect().top + scrollY - 80, behavior: "instant" }),
  );
  await expect(section(page, "pomoc")).toHaveAttribute("data-active", "");
  await link.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
  await expect(link).toBeInViewport();
  await page.setViewportSize(desktop);
  await expect(page.locator("[data-tab=narzedzia]")).toHaveAttribute("aria-selected", "true");
  await expect(link).toBeFocused();
});

test("without JavaScript: all content, links and no dead keys", async ({ browser }) => {
  for (const viewport of [phones[0] ?? desktop, desks[0] ?? desktop]) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("main > h1")).toBeVisible();
    for (const id of sectionIds) await expect(section(page, id).locator("h2")).toBeVisible();
    for (const link of await page.locator("main [data-section] a, footer #kontakt a").all()) {
      await expect(link).toBeVisible();
    }
    // The menu is a native popover and works without a script, so its button is the one that stays.
    await expect(page.locator("button:visible:not([popovertarget])")).toHaveCount(0);
    await expect(page.locator("[data-key]:visible")).toHaveCount(0);
    await context.close();
  }
});

const panoramas = [
  { size: desktop, file: "pano-wide" },
  { size: desks[0] ?? desktop, file: "pano-sub" },
  { size: phones[0] ?? desktop, file: "pano-phone" },
];
for (const colorScheme of ["dark", "light"] as const) {
  for (const { size, file } of panoramas) {
    test(`only the current panorama is fetched (${name(size)}, ${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openCockpit(page, size);
      await page.waitForLoadState("networkidle");
      const fetched = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .map(({ name }) => new URL(name).pathname)
          .filter((path) => /\/pano-/.test(path)),
      );
      expect(fetched).toHaveLength(1);
      expect(fetched[0]).toContain(`${file}-${colorScheme}`);
      // The head script asked for it before the style sheet did.
      const preload = page.locator('link[rel=preload][as=image][href*="pano-"]');
      await expect(preload).toHaveCount(1);
      expect(new URL((await preload.getAttribute("href")) ?? "", page.url()).pathname).toBe(fetched[0]);
    });
  }
}
