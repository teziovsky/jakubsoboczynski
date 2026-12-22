import { type Page, expect, test } from "@playwright/test";

import { cockpitWindows, openCockpit, sectionIds } from "./helpers/cockpit";

const desktop = { width: 1440, height: 900 };
const languageKey = (page: Page) => page.locator("[data-dashboard] a[hreflang]");
const headerLanguage = (page: Page) => page.locator("header > a[hreflang]");

/** Besides the usual windows: the design size and the low ones, where the dashboard rises the most. */
const windows = [
  ...cockpitWindows,
  desktop,
  { width: 1600, height: 700 },
  { width: 1728, height: 700 },
  { width: 1920, height: 720 },
];

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

/** Where the two round keys and their neighbours are, and where the wheel is, in px. */
const layout = (page: Page) =>
  page.evaluate(() => {
    const box = (element: Element): Box => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    };
    const one = (selector: string) => document.querySelector(selector) as Element;
    const keys = [one("[data-dashboard] [data-theme-toggle]"), one("[data-dashboard] a[hreflang]")];
    // The wheel is drawn around (300, 845) in a 620x375 box that starts at y 560; its rim ends at radius 275.
    const wheel = box(one("[data-dashboard] .wheel"));
    const unit = wheel.width / 620;
    const centre = { x: wheel.left + 300 * unit, y: wheel.top + 285 * unit };
    // Points around each key that lie outside the face of the dashboard, i.e. on the windscreen.
    const hump = one("[data-dash-hump]") as SVGPathElement;
    const toHump = (hump.getScreenCTM() as DOMMatrix).inverse();
    const offDashboard = keys.map((key) => {
      const { left, top, width } = key.getBoundingClientRect();
      const radius = width / 2;
      let outside = 0;
      for (let step = 0; step < 72; step++) {
        const angle = (step / 72) * 2 * Math.PI;
        const point = new DOMPoint(left + radius + radius * Math.cos(angle), top + radius + radius * Math.sin(angle));
        if (!hump.isPointInFill(point.matrixTransform(toHump))) outside++;
      }
      return outside;
    });
    return {
      keys: keys.map(box),
      offDashboard,
      unit,
      centre,
      rim: 275 * unit,
      screen: box(one("[data-dashboard] .screen")),
      wheelKeys: [...document.querySelectorAll("[data-dashboard] [data-key]")].map(box),
      window: { width: innerWidth, height: innerHeight },
    };
  });

for (const size of windows) {
  test(`the language key mirrors the theme key about the wheel (${size.width}x${size.height})`, async ({ page }) => {
    await openCockpit(page, size);
    await expect(languageKey(page)).toBeVisible();
    const { keys, offDashboard, unit, centre, rim, screen, wheelKeys, window } = await layout(page);
    const [theme, language] = keys as [Box, Box];

    // The same size and height, at the same distance on either side of the wheel's axis.
    expect(language.width).toBeCloseTo(theme.width, 1);
    expect(language.top).toBeCloseTo(theme.top, 1);
    expect(theme.left + language.right).toBeCloseTo(2 * centre.x, 0);

    for (const [index, key] of keys.entries()) {
      const name = index === 0 ? "theme key" : "language key";
      expect(key.width, name).toBeGreaterThanOrEqual(44);
      expect(key.height, name).toBeGreaterThanOrEqual(44);
      // Inside the window, on the face of the dashboard, and clearly apart from the rim.
      expect(key.left, name).toBeGreaterThanOrEqual(8 * unit);
      expect(key.bottom, name).toBeLessThanOrEqual(window.height);
      expect(offDashboard[index], name).toBe(0);
      const distance = Math.hypot(key.left + key.width / 2 - centre.x, key.top + key.height / 2 - centre.y);
      expect(distance - key.width / 2 - rim, name).toBeGreaterThanOrEqual(12 * unit);
      const overlaps = wheelKeys.filter(
        (other) => key.left < other.right && other.left < key.right && key.top < other.bottom && other.top < key.bottom,
      );
      expect(overlaps, name).toEqual([]);
    }
    // The screen's frame reaches 11.5 px beyond its box.
    expect(language.right + 11.5 + 8 * unit).toBeLessThanOrEqual(screen.left);
  });
}

test("the key replaces the language link of the header", async ({ page }) => {
  await openCockpit(page, desktop);
  const key = languageKey(page);
  await expect(key).toHaveAccessibleName("English");
  await expect(key.locator("svg")).toBeVisible();
  // The lamp is lit only while the page is in English.
  await expect(key).not.toHaveAttribute("data-on");
  await expect(key).toHaveAttribute("hreflang", "en");
  await expect(key).toHaveAttribute("lang", "en");
  await expect(key).toHaveAttribute("href", (await headerLanguage(page).getAttribute("href")) ?? "");
  await expect(key).toHaveAttribute("href", "/en/");
  await expect(headerLanguage(page)).toBeHidden();
  for (const id of sectionIds) {
    await page.locator(`[data-tab="${id}"]`).click();
    await expect(page.locator('a[hreflang="en"]:visible'), id).toHaveCount(1);
  }
});

test("the language links lead to the section in sight, the first one without a hash", async ({ page }) => {
  await openCockpit(page, desktop);
  const links = page.locator("a[hreflang]");
  await page.locator('[data-tab="doswiadczenie"]').click();
  for (const link of await links.all()) await expect(link).toHaveAttribute("href", "/en/#doswiadczenie");
  await page.locator('[data-tab="kontakt"]').click();
  await expect(languageKey(page)).toHaveAttribute("href", "/en/#kontakt");
  await page.locator(`[data-tab="${sectionIds[0]}"]`).click();
  for (const link of await links.all()) await expect(link).toHaveAttribute("href", "/en/");

  // The English cockpit opens on that section.
  await page.locator('[data-tab="narzedzia"]').click();
  await languageKey(page).click();
  await expect(page).toHaveURL(/\/en\/#narzedzia$/);
  await expect(page.locator('[data-section="narzedzia"]')).toHaveAttribute("data-active", "");
  await expect(page.locator('[data-tab="narzedzia"]')).toHaveAttribute("aria-selected", "true");
});

test("on the road the language links follow the section scrolled to", async ({ page }) => {
  await openCockpit(page, { width: 1024, height: 768 });
  await page.evaluate(() => document.getElementById("doswiadczenie")?.scrollIntoView({ block: "center" }));
  await expect(headerLanguage(page)).toHaveAttribute("href", "/en/#doswiadczenie");
});

test("on the road the header keeps the language link", async ({ page }) => {
  await openCockpit(page, { width: 1024, height: 768 });
  await expect(languageKey(page)).toBeHidden();
  await expect(headerLanguage(page)).toBeVisible();
  await expect(headerLanguage(page)).toHaveAttribute("href", "/en/");
});

test("Tab goes from the theme key to the language key and on to the tabs", async ({ page, browserName }) => {
  await openCockpit(page, desktop);
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.locator("[data-dashboard] [data-theme-toggle]").focus();
  await page.keyboard.press(tab);
  await expect(languageKey(page)).toBeFocused();
  await page.keyboard.press(tab);
  await expect(page.locator('[data-tab][aria-selected="true"]')).toBeFocused();
});

test("the globe and the lamp look like the moon and the lamp of the theme key", async ({ page }) => {
  // In the light theme the theme key is up and its lamp off, as the language key is on a Polish page.
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await openCockpit(page, desktop);
  const look = (selector: string) =>
    page.locator(selector).evaluate((key) => {
      const icon = key.querySelector("svg") as SVGSVGElement;
      const lamp = key.querySelector("i") as HTMLElement;
      const { width, height } = icon.getBoundingClientRect();
      return {
        icon: { color: getComputedStyle(icon).color, width, height },
        lamp: getComputedStyle(lamp).backgroundColor,
      };
    });
  expect(await look("[data-dashboard] a[hreflang]")).toEqual(await look("[data-dashboard] [data-theme-toggle]"));
});

test("on the English page the language key is held down and lit like the pressed theme key", async ({ page }) => {
  // In the dark theme the theme key is down and its lamp lit, as the language key is on an English page.
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openCockpit(page, desktop, "/en/");
  await page.mouse.move(0, 0);
  const key = languageKey(page);
  await expect(key).toHaveAttribute("data-on", "");
  await expect(key).toHaveAccessibleName("Polski");
  await expect(key).toHaveAttribute("href", "/");
  await expect(page.locator("[data-dashboard] [data-theme-toggle]")).toHaveAttribute("aria-pressed", "true");
  const look = (selector: string) =>
    page.locator(selector).evaluate(async (element) => {
      // The cap goes down and the lamp lights with a transition: read them once it has ended.
      await Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished));
      const cap = element.querySelector(".cap") as HTMLElement;
      const icon = element.querySelector("svg") as SVGSVGElement;
      const lamp = element.querySelector("i") as HTMLElement;
      // Rounded: the two keys stand at different sub-pixel offsets.
      const { width, height } = icon.getBoundingClientRect();
      const size = { width: Math.round(width * 100) / 100, height: Math.round(height * 100) / 100 };
      const style = (part: Element) => getComputedStyle(part);
      return {
        cap: {
          transform: style(cap).transform,
          color: style(cap).color,
          background: style(cap).backgroundImage,
          shadow: style(cap).boxShadow,
        },
        icon: { color: style(icon).color, filter: style(icon).filter, ...size },
        lamp: { background: style(lamp).backgroundColor, shadow: style(lamp).boxShadow },
      };
    });
  expect(await look("[data-dashboard] a[hreflang]")).toEqual(await look("[data-dashboard] [data-theme-toggle]"));
});

/** The phone homepage: portrait phones and the phones on their side that the road layout of a phone covers. */
const phoneWindows = [
  { width: 320, height: 640 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 640, height: 360 },
  { width: 667, height: 375 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
];
const phoneLanguageKey = (page: Page) => page.locator(".road-car a[hreflang]");
const phoneThemeKey = (page: Page) => page.locator(".road-car [data-theme-toggle]");

/** The two round keys of the phone dashboard, the centre of its wheel, and how they stand to the rim and the face. */
const phoneLayout = (page: Page) =>
  page.evaluate(() => {
    const one = (selector: string) => document.querySelector(selector) as Element;
    const keys = [one(".road-car [data-theme-toggle]"), one(".road-car a[hreflang]")].map((key) => {
      const { left, top, right, bottom, width, height } = key.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    });
    // The wheel is drawn around (300, 845) and scaled into the drawing of the phone.
    const wheel = one(".road-car .wheel") as SVGGElement;
    const toScreen = wheel.getScreenCTM() as DOMMatrix;
    const centre = new DOMPoint(300, 845).matrixTransform(toScreen);
    const rim = wheel.querySelector("path[fill-rule='evenodd']:not([filter])") as SVGPathElement;
    const toRim = (rim.getScreenCTM() as DOMMatrix).inverse();
    const face = one("[data-phone-dash]") as SVGPathElement;
    const toFace = (face.getScreenCTM() as DOMMatrix).inverse();
    // A key is 60 units across: points on a circle 4 units wider than the key must miss the rim, and the points
    // of the key's own edge must lie on the face of the dashboard.
    const unit = (keys[0]?.width ?? 0) / 60;
    const around = keys.map(({ left, top, width }) => {
      let onRim = 0;
      let offFace = 0;
      for (let step = 0; step < 72; step++) {
        const angle = (step / 72) * 2 * Math.PI;
        const point = (radius: number) =>
          new DOMPoint(left + width / 2 + radius * Math.cos(angle), top + width / 2 + radius * Math.sin(angle));
        if (rim.isPointInFill(point(width / 2 + 4 * unit).matrixTransform(toRim))) onRim++;
        if (!face.isPointInFill(point(width / 2).matrixTransform(toFace))) offFace++;
      }
      return { onRim, offFace };
    });
    const wheelKeys = [...document.querySelectorAll(".road-car [data-key]")].map((key) => {
      const { left, top, right, bottom } = key.getBoundingClientRect();
      return { left, top, right, bottom };
    });
    return { keys, centre: { x: centre.x, y: centre.y }, around, wheelKeys, width: innerWidth };
  });

for (const size of phoneWindows) {
  test(`on a phone the language key mirrors the theme key about the wheel (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await openCockpit(page, size);
    await expect(phoneLanguageKey(page)).toBeVisible();
    await expect(headerLanguage(page)).toBeHidden();
    const { keys, centre, around, wheelKeys, width } = await phoneLayout(page);
    const [theme, language] = keys as [Box, Box];

    // The wheel stands in the middle of the window, the keys level on either side of it.
    expect(Math.abs(centre.x - width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(language.width - theme.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(language.top - theme.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(theme.left + language.right - 2 * centre.x)).toBeLessThanOrEqual(1);

    for (const [index, key] of keys.entries()) {
      const name = index === 0 ? "theme key" : "language key";
      expect(key.width, name).toBeGreaterThanOrEqual(44);
      expect(key.left, name).toBeGreaterThanOrEqual(0);
      expect(key.right, name).toBeLessThanOrEqual(width);
      expect(around[index], name).toEqual({ onRim: 0, offFace: 0 });
      const overlaps = wheelKeys.filter(
        (other) => key.left < other.right && other.left < key.right && key.top < other.bottom && other.top < key.bottom,
      );
      expect(overlaps, name).toEqual([]);
    }
  });
}

test("on a phone the language key leads to the other language and is held down on English pages", async ({ page }) => {
  await openCockpit(page, { width: 390, height: 844 });
  const key = phoneLanguageKey(page);
  await expect(key).toHaveAccessibleName("English");
  await expect(key).toHaveAttribute("href", "/en/");
  await expect(key).toHaveAttribute("hreflang", "en");
  await expect(key).toHaveAttribute("lang", "en");
  await expect(key).not.toHaveAttribute("data-on");

  await openCockpit(page, { width: 390, height: 844 }, "/en/");
  await expect(key).toHaveAccessibleName("Polski");
  await expect(key).toHaveAttribute("href", "/");
  await expect(key).toHaveAttribute("data-on", "");
});

test("on a phone the language key follows the section scrolled to", async ({ page }) => {
  await openCockpit(page, { width: 390, height: 844 });
  await page.evaluate(() => document.getElementById("narzedzia")?.scrollIntoView({ block: "center" }));
  await expect(phoneLanguageKey(page)).toHaveAttribute("href", "/en/#narzedzia");
  await expect(headerLanguage(page)).toHaveAttribute("href", "/en/#narzedzia");
});

test("on a phone Tab goes from the theme key to the language key", async ({ page, browserName }) => {
  await openCockpit(page, { width: 390, height: 844 });
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await phoneThemeKey(page).focus();
  await page.keyboard.press(tab);
  await expect(phoneLanguageKey(page)).toBeFocused();
});
