import { type Page, expect, test } from "@playwright/test";

import { openCockpit } from "./helpers/cockpit";

/** Every built page, the 404 page through an address the site does not have. */
const routes = [
  "/",
  "/wayfold/",
  "/projekty/",
  "/o-mnie/",
  "/uses/",
  "/nie-ma-takiej-strony/",
  "/en/",
  "/en/wayfold/",
  "/en/projekty/",
  "/en/o-mnie/",
  "/en/uses/",
  "/en/404/",
];

for (const route of routes) {
  test(`every stylesheet of ${route} is in the head`, async ({ page }) => {
    // The served markup, not the live document: where the parser meets a stylesheet decides when it applies.
    const response = await page.request.get(route);
    expect(response.status()).toBe(route === "/nie-ma-takiej-strony/" ? 404 : 200);
    const html = await response.text();
    const { inBody, inHead } = await page.evaluate((markup) => {
      const parsed = new DOMParser().parseFromString(markup, "text/html");
      const sheets = "link[rel~='stylesheet'], style";
      return {
        inBody: [...parsed.body.querySelectorAll(sheets)].map(
          (element) => element.getAttribute("href") ?? element.outerHTML.slice(0, 80),
        ),
        inHead: parsed.head.querySelectorAll("link[rel~='stylesheet']").length,
      };
    }, html);
    expect(inBody).toEqual([]);
    expect(inHead).toBeGreaterThan(0);
  });
}

type KeyMotion = { count: number; started: string[]; running: string[] };

/**
 * Records which of the keys run a transition, and on what: every `transitionstart` from the first script on, and
 * those still running, once in the load handler and once more when the page has settled (the network quiet, two
 * more frames drawn), so a late stylesheet or script that changes their look is caught too.
 */
async function keysAtLoad(page: Page, selector: string, path: string) {
  await page.addInitScript((keys) => {
    const name = (target: EventTarget | null) => {
      const key = target instanceof Element ? target.closest(keys) : null;
      return key ? key.getAttribute("aria-label") : null;
    };
    const started: string[] = [];
    addEventListener(
      "transitionstart",
      (event: TransitionEvent) => {
        const key = name(event.target);
        if (key !== null) started.push(`${key}: ${event.propertyName}`);
      },
      true,
    );
    const snapshot = () => {
      const found = [...document.querySelectorAll(keys)];
      return {
        count: found.length,
        started: [...started],
        running: found.flatMap((key) =>
          key
            .getAnimations({ subtree: true })
            .map(
              (animation) =>
                `${key.getAttribute("aria-label")}: ${(animation as CSSTransition).transitionProperty ?? "animation"}`,
            ),
        ),
      };
    };
    const own = window as unknown as { keys: KeyMotion; snapshot: () => KeyMotion };
    own.snapshot = snapshot;
    addEventListener("load", () => (own.keys = snapshot()));
  }, selector);
  await openCockpit(page, { width: 1440, height: 900 }, path);
  const atLoad = await page.evaluate(() => (window as unknown as { keys: KeyMotion }).keys);
  await page.waitForLoadState("networkidle");
  const settled = await page.evaluate(
    () =>
      new Promise<KeyMotion>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => resolve((window as unknown as { snapshot: () => KeyMotion }).snapshot())),
        ),
      ),
  );
  return { atLoad, settled };
}

for (const colorScheme of ["light", "dark"] as const) {
  // A stylesheet that arrives after the first paint, or a key drawn in another state than the head script chose,
  // makes the keys ease into their look on every load.
  test(`the cockpit keys have their look when the page has loaded (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const { atLoad, settled } = await keysAtLoad(page, ".rk", "/");
    expect(atLoad.count).toBeGreaterThanOrEqual(2);
    for (const keys of [atLoad, settled]) {
      expect(keys.started).toEqual([]);
      expect(keys.running).toEqual([]);
    }
  });

  test(`the theme button of the header has its look when the page has loaded (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const { atLoad, settled } = await keysAtLoad(page, "header [data-theme-toggle]", "/o-mnie/");
    expect(atLoad.count).toBe(1);
    for (const keys of [atLoad, settled]) {
      expect(keys.started).toEqual([]);
      expect(keys.running).toEqual([]);
    }
  });
}
