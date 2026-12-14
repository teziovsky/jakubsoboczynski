import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

/**
 * The six pages in both languages; the Polish 404 page through an address the site does not have, the English one
 * at the address where `astro preview` serves it.
 */
const pages = [
  ...["/", "/wayfold/", "/projekty/", "/o-mnie/", "/uses/", "/nie-ma-takiej-strony/"],
  ...["/en/", "/en/wayfold/", "/en/projekty/", "/en/o-mnie/", "/en/uses/", "/en/404/"],
];

const windows = [
  { width: 390, height: 844 },
  { width: 1440, height: 780 },
];

async function open(page: Page, path: string, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

/** Each rule broken, with the elements that break it. */
async function axe(builder: AxeBuilder) {
  const { violations } = await builder.analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`);
}

type Stop = {
  /** Something a reader recognises: tag, name or text. */
  name: string;
  /** The element itself, or null when focus left the page. */
  key: string | null;
  visible: boolean;
  outline: boolean;
  /** The link of the name in the header: a plain link, which a browser that tabs only to fields would skip. */
  brand: boolean;
};

/**
 * What the element with focus looks like: whether its box is on screen, shown, and not under something else,
 * and whether it draws an outline. Focus inside a shadow root or an iframe is not followed.
 */
const focusStop = (page: Page) =>
  page.evaluate((): Stop => {
    const element = document.activeElement;
    if (!element || element === document.body || element === document.documentElement) {
      return { name: "body", key: null, visible: false, outline: false, brand: false };
    }
    const id = element.getAttribute("data-focus-walk") ?? String(Math.random());
    element.setAttribute("data-focus-walk", id);
    const label =
      element.getAttribute("aria-label") ?? element.textContent?.trim().replace(/\s+/g, " ").slice(0, 40) ?? "";
    const name = `${element.tagName.toLowerCase()} "${label}"`;
    const rects = [...element.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
    // Some part of the element lies in the window and is the topmost thing at its centre.
    const onTop = rects.some(({ left, top, right, bottom }) => {
      const x = Math.min(Math.max((left + right) / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max((top + bottom) / 2, 0), innerHeight - 1);
      if (right <= 0 || bottom <= 0 || left >= innerWidth || top >= innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return !!hit && (hit === element || element.contains(hit) || hit.contains(element));
    });
    const shown = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
    const outline =
      outlineStyle !== "none" && parseFloat(outlineWidth) >= 2 && !/rgba\([^)]*,\s*0\)|transparent/.test(outlineColor);
    return { name, key: id, visible: shown && onTop, outline, brand: element.matches("header > .brand") };
  });

for (const colorScheme of ["light", "dark"] as const) {
  for (const size of windows) {
    for (const path of pages) {
      const where = `${path}, ${size.width}x${size.height}, ${colorScheme}`;

      test(`axe finds nothing (${where})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await open(page, path, size);
        expect(await axe(new AxeBuilder({ page }))).toEqual([]);
      });

      test(`Tab reaches every control, each one shown and outlined (${where})`, async ({ page, browserName }) => {
        test.slow();
        // WebKit, like Safari by default, skips links on a plain Tab; Option+Tab reaches every control.
        const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, path, size);
        const stops: Stop[] = [];
        let done = false;
        for (let step = 0; step < 300 && !done; step++) {
          await page.keyboard.press(tab);
          const stop = await focusStop(page);
          // Focus went past the last control, or came round to the first one again.
          done = stop.key === null || stops.some(({ key }) => key === stop.key);
          if (!done) stops.push(stop);
        }
        expect(done, "the walk ends before the step limit").toBe(true);
        expect(
          stops.some(({ brand }) => brand),
          "links get focus too",
        ).toBe(true);
        expect(stops.filter(({ visible }) => !visible).map(({ name }) => name)).toEqual([]);
        expect(stops.filter(({ outline }) => !outline).map(({ name }) => name)).toEqual([]);
      });
    }
  }
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing in the open menu (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, "/o-mnie/", { width: 390, height: 844 });
    await page.locator("header > .menu-button").click();
    await expect(page.locator("#visor-menu")).toBeVisible();
    expect(await axe(new AxeBuilder({ page }).include("#visor-menu"))).toEqual([]);
  });
}
