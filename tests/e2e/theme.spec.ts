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
