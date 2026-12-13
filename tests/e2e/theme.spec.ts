import { type Page, expect, test } from "@playwright/test";

const toggle = (page: Page) => page.getByRole("button", { name: "Tryb ciemny" });
const theme = (page: Page) => page.locator("html");

test("first visit follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/404");
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/404");
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
});

test("choice survives reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/404");
  await toggle(page).click();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");

  await page.reload();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
});

test("second tab follows the choice", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/404");
  const other = await context.newPage();
  await other.emulateMedia({ colorScheme: "dark" });
  await other.goto("/404");
  await expect(theme(other)).toHaveAttribute("data-theme", "dark");

  await toggle(page).click();

  await expect(theme(other)).toHaveAttribute("data-theme", "light");
  await expect(toggle(other)).toHaveAttribute("aria-pressed", "false");
});

test("theme is set before first paint", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    const seen: { theme: string | undefined; bodyExisted: boolean; readyState: string }[] = [];
    (window as unknown as { __themeSeen: typeof seen }).__themeSeen = seen;
    new MutationObserver(() => {
      if (seen.length === 0 && document.documentElement.dataset["theme"]) {
        seen.push({
          theme: document.documentElement.dataset["theme"],
          bodyExisted: document.body !== null,
          readyState: document.readyState,
        });
      }
    }).observe(document, { attributes: true, subtree: true });
  });
  await page.goto("/404");

  const seen = await page.evaluate(
    () =>
      (window as unknown as { __themeSeen: { theme: string; bodyExisted: boolean; readyState: string }[] }).__themeSeen,
  );
  expect(seen).toEqual([{ theme: "light", bodyExisted: false, readyState: "loading" }]);
});

test("works when localStorage throws", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
  });
  await page.goto("/404");
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");

  await toggle(page).click();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
  await toggle(page).click();
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
  expect(errors).toEqual([]);
});

test("the cockpit stays dark in the light theme while the world follows", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/404");

  const probe = await page.evaluate(() => {
    const outside = document.createElement("div");
    outside.style.cssText = "color: var(--tx); background: var(--sky)";
    const inside = document.createElement("div");
    inside.className = "car";
    inside.style.cssText = "color: var(--tx); background: var(--sky)";
    document.body.append(outside, inside);
    const read = (element: HTMLElement) => {
      const { color, backgroundColor } = getComputedStyle(element);
      return { color, backgroundColor };
    };
    return { outside: read(outside), inside: read(inside) };
  });

  // --tx is a page color: light outside, pinned to dark inside `.car`.
  expect(probe.outside.color).toBe("rgb(47, 55, 63)");
  expect(probe.inside.color).toBe("rgb(207, 211, 220)");
  // --sky is a world color: it follows the theme everywhere.
  expect(probe.outside.backgroundColor).toBe("rgb(115, 162, 206)");
  expect(probe.inside.backgroundColor).toBe("rgb(115, 162, 206)");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const [scheme, background] of [
    ["dark", "rgb(10, 11, 13)"],
    ["light", "rgb(208, 209, 207)"],
  ] as const) {
    test(`follows the system (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/404");
      // The root carries the page color; on road pages the body only adds the ground texture over it.
      await expect(page.locator("html")).toHaveCSS("background-color", background);
    });
  }

  for (const path of ["/", "/404"]) {
    test(`shows no theme button, because it could not work (${path})`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("[data-theme-toggle]").first()).toBeAttached();
      await expect(page.locator("[data-theme-toggle]:visible")).toHaveCount(0);
    });
  }
});

/**
 * Records, in the page, the durations in ms of the animations of the root's view-transition pseudo-elements:
 * `window.rootFades()` is defined before any script of the page runs.
 */
const defineRootFades = () => {
  (window as unknown as { rootFades: () => number[] }).rootFades = () =>
    document
      .getAnimations()
      .filter(({ effect }) =>
        /::view-transition-(old|new)\(root\)/.test((effect as KeyframeEffect | null)?.pseudoElement ?? ""),
      )
      .map(({ effect }) => Number(effect?.getComputedTiming().duration));
};
type Seen = { durations: number[]; marked: boolean; after?: boolean };
type Faded = Window & { rootFades: () => number[]; seen?: Seen; fades?: number[] | "none" | "skipped" };

test("a theme change fades slowly and leaves no trace on the page", async ({ page, browserName }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(defineRootFades);
  // Read the transition the theme starts in the page itself, as it runs: a round trip could miss the fade.
  await page.addInitScript(() => {
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((update?: ViewTransitionUpdateCallback) => {
      const transition = start(update);
      const store = window as unknown as Faded;
      transition.ready.then(() => {
        const seen: Seen = {
          durations: store.rootFades(),
          marked: document.documentElement.classList.contains("theme-fade"),
        };
        store.seen = seen;
        transition.finished.then(() =>
          setTimeout(() => (seen.after = document.documentElement.classList.contains("theme-fade"))),
        );
      });
      return transition;
    }) as typeof document.startViewTransition;
  });
  await page.goto("/o-mnie/");
  test.skip(!(await page.evaluate(() => "startViewTransition" in document)), `${browserName} has no view transitions`);
  await page.locator("header").getByRole("button", { name: "Tryb ciemny" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Faded).seen?.after)).toBeDefined();
  const seen = (await page.evaluate(() => (window as unknown as Faded).seen)) as Seen;
  expect(seen.marked).toBe(true);
  expect(seen.durations.length).toBeGreaterThan(0);
  expect(seen.durations.every((duration) => duration === 550)).toBe(true);
  expect(seen.after).toBe(false);
});

test("a page change fades at the browser's own pace, not the theme's", async ({ page, browserName }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(defineRootFades);
  await page.addInitScript(() => {
    addEventListener("pagereveal", (event) => {
      const store = window as unknown as Faded;
      const transition = (event as Event & { viewTransition: ViewTransition | null }).viewTransition;
      if (!transition) store.fades = "none";
      else
        transition.ready.then(
          () => (store.fades = store.rootFades()),
          () => (store.fades = "skipped"),
        );
    });
  });
  await page.goto("/o-mnie/");
  await page.locator("header > nav").getByRole("link", { name: "Uses", exact: true }).click();
  await expect(page).toHaveURL("/uses/");
  await expect.poll(() => page.evaluate(() => (window as unknown as Faded).fades)).toBeDefined();
  const fades = await page.evaluate(() => (window as unknown as Faded).fades ?? "none");
  test.skip(fades === "none", `${browserName} runs no view transition between pages`);
  test.skip(fades === "skipped", `${browserName} skipped the view transition between pages`);
  const durations = typeof fades === "string" ? [] : fades;
  expect(durations.length).toBeGreaterThan(0);
  expect(durations.every((duration) => duration !== 550)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.classList.contains("theme-fade"))).toBe(false);
});
