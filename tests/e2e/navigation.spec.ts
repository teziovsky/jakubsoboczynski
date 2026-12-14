import { type Locator, type Page, expect, test } from "@playwright/test";

import { openCockpit } from "./helpers/cockpit";
import { contrastBehindText } from "./helpers/contrast";

const phone = { width: 390, height: 844 };
const tablet = { width: 820, height: 1180 };
const desk = { width: 1024, height: 768 };

const menuButton = (page: Page) => page.locator("header > .menu-button");
const visor = (page: Page) => page.locator("#visor-menu");
const closeButton = (page: Page) => visor(page).locator("button");
const choice = (page: Page, name: string) => visor(page).getByRole("link", { name, exact: true });

async function openMenu(page: Page) {
  await menuButton(page).click();
  await expect(visor(page)).toBeVisible();
}

test.describe("visor menu on a phone", () => {
  // The visor swings open with some overshoot; positions are measured at rest.
  test.use({ viewport: phone, reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await openCockpit(page, phone);
  });

  test("menu opens, closes with X, Escape, outside click and choice", async ({ page }) => {
    await expect(visor(page)).toBeHidden();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");

    await openMenu(page);
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(visor(page).locator("nav").getByRole("link")).toHaveText([
      "Wayfold",
      "Doświadczenie",
      "Narzędzia",
      "W czym mogę pomóc",
      "Kontakt",
      "Projekty",
      "O mnie",
      "Uses",
    ]);
    await closeButton(page).click();
    await expect(visor(page)).toBeHidden();
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");

    await openMenu(page);
    await page.keyboard.press("Escape");
    await expect(visor(page)).toBeHidden();

    await openMenu(page);
    await page.mouse.click(195, 520);
    await expect(visor(page)).toBeHidden();

    await openMenu(page);
    await choice(page, "Narzędzia").click();
    await expect(visor(page)).toBeHidden();
  });

  test("the cross stands where the two bars are", async ({ page }) => {
    await crossOverBars(page);
  });

  test("the cross stands where the two bars are on a tablet", async ({ page }) => {
    await openCockpit(page, tablet);
    await crossOverBars(page);
  });

  async function crossOverBars(page: Page) {
    const bars = await menuButton(page).evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    await openMenu(page);
    const cross = await closeButton(page).evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    expect(Math.abs(cross.x - bars.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(cross.y - bars.y)).toBeLessThanOrEqual(1);
  }

  test("focus goes back to the menu button after Escape", async ({ page }) => {
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(visor(page)).toBeVisible();
    // The cross has the focus while the menu is open.
    await expect(closeButton(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(visor(page)).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
  });

  test("choosing a section closes the menu and focuses its heading", async ({ page }) => {
    await openMenu(page);
    await choice(page, "W czym mogę pomóc").click();
    await expect(visor(page)).toBeHidden();
    await expect(page).toHaveURL(/#pomoc$/);
    await expect(page.locator("#pomoc-heading")).toBeFocused();
    await expect(page.locator("#pomoc-heading")).toBeInViewport();
  });

  test("a choice on another page leaves the menu to the browser", async ({ page }) => {
    await openMenu(page);
    await expect(choice(page, "Projekty")).toHaveAttribute("href", "/projekty/");
    // The language is a key on the dashboard, not a choice in the menu.
    await expect(visor(page).locator("[hreflang]")).toHaveCount(0);
  });

  test("Kontakt lands on the visible contact heading", async ({ page }) => {
    await openMenu(page);
    await choice(page, "Kontakt").click();
    await expectContactHeadingReached(page);
  });

  test("the menu closes when the window grows past the phone layout", async ({ page }) => {
    await openMenu(page);
    await page.setViewportSize({ width: 1000, height: 700 });
    await expect(menuButton(page)).toBeHidden();
    // The visor is hidden by the style alone from 900 px; it is the script that closes it.
    await expect.poll(() => visor(page).evaluate((element) => element.matches(":popover-open"))).toBe(false);
    await page.setViewportSize(phone);
    await expect(menuButton(page)).toBeVisible();
    await expect(visor(page)).toBeHidden();
  });

  test("a low window scrolls the visor instead of cutting it off", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await openMenu(page);
    const { top, bottom } = await visor(page).evaluate(
      (element) => element.getBoundingClientRect().toJSON() as DOMRect,
    );
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(360);
  });

  test("the header is 76 px high, as the drawing under it counts on", async ({ page }) => {
    const { height } = await page.locator("header").evaluate((element) => element.getBoundingClientRect().toJSON());
    expect(height).toBe(76);
  });
});

test("menu works without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: phone });
  const page = await context.newPage();
  await page.goto("/");
  await expect(menuButton(page)).toBeVisible();
  await expect(visor(page)).toBeHidden();
  await menuButton(page).click();
  await expect(visor(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(visor(page)).toBeHidden();
  await menuButton(page).click();
  await closeButton(page).click();
  await expect(visor(page)).toBeHidden();
  await menuButton(page).click();
  await choice(page, "Narzędzia").click();
  await expect(page).toHaveURL(/#narzedzia$/);
  // Without a script nothing closes the visor, so it stays open on top of the page.
  await expect(visor(page)).toBeVisible();
  await closeButton(page).click();
  await expect(visor(page)).toBeHidden();
  const heading = page.locator("#narzedzia-heading");
  await expect(heading).toBeInViewport();
  const covered = await heading.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return !(top === element || element.contains(top));
  });
  expect(covered).toBe(false);
  await context.close();
});

test("the visor is dark and readable in both themes", async ({ browser }) => {
  for (const colorScheme of ["dark", "light"] as const) {
    const context = await browser.newContext({ viewport: phone, colorScheme, reducedMotion: "reduce" });
    const page = await context.newPage();
    await openCockpit(page, phone);
    await openMenu(page);
    for (const link of await visor(page).getByRole("link").all()) {
      expect
        .soft(await contrastBehindText(page, link), `${await link.textContent()} (${colorScheme})`)
        .toBeGreaterThan(4.5);
    }
    await context.close();
  }
});

/** The heading of the contact is where the page stopped, in the window, with nothing on top of it. */
async function expectContactHeadingReached(page: Page) {
  const heading = page.locator("footer #kontakt h2");
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  // Scrolling is smooth, so wait for the page to settle first.
  await expect
    .poll(async () => (await heading.evaluate((element) => element.getBoundingClientRect().top)) > 0)
    .toBe(true);
  const covered = await heading.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return !(top === element || element.contains(top));
  });
  expect(covered).toBe(false);
}

test.describe("header on the road", () => {
  test.use({ viewport: desk });

  test("Napisz do mnie lands on the visible contact heading", async ({ page }) => {
    await openCockpit(page, desk);
    await page.locator("header").getByRole("link", { name: "Napisz do mnie" }).click();
    await expectContactHeadingReached(page);
  });

  test("language link keeps the page", async ({ page }) => {
    await openCockpit(page, desk);
    const language = page.locator("header").getByRole("link", { name: "English" });
    await expect(language).toHaveAttribute("href", "/en/");
    await expect(language).toHaveAttribute("hreflang", "en");
    await expect(language).toHaveAttribute("lang", "en");
    await expect(page.locator("footer [hreflang]")).toHaveCount(0);
  });

  test("the menu button is hidden, the links stand in the header", async ({ page }) => {
    await openCockpit(page, desk);
    await expect(menuButton(page)).toBeHidden();
    await expect(page.locator("header > nav a:visible")).toHaveText(["Wayfold", "Projekty", "O mnie", "Uses"]);
    await expect(page.locator("header > a[hreflang] svg")).toBeVisible();
    await expect(page.locator("header [data-theme-toggle]")).toBeVisible();
  });

  test("on the homepage the theme and language keys are only on the dial of a phone", async ({ page }) => {
    await openCockpit(page, phone);
    await expect(page.locator("header [data-theme-toggle]")).toBeHidden();
    await expect(page.locator("header [hreflang]")).toBeHidden();
    await expect(page.locator(".road-car [data-theme-toggle]")).toBeVisible();
    await expect(page.locator(".road-car [hreflang]")).toBeVisible();
  });
});

const rect = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);

test("footer: mirror from 900 px, road signs below", async ({ page }) => {
  await openCockpit(page, desk);
  const footer = page.locator("footer");
  // The mirror: the frame holds the contact, the brand and the links are in a row under it.
  await expect(footer.locator(".view")).toBeVisible();
  await expect(footer.locator(".pole")).toBeHidden();
  const [mirror, contact, brand, nav] = await Promise.all([
    rect(footer.locator(".mirror")),
    rect(footer.locator("#kontakt")),
    rect(footer.locator(".brand")),
    rect(footer.locator(".bottom nav")),
  ]);
  expect(contact.top).toBeGreaterThanOrEqual(mirror.top);
  expect(contact.bottom).toBeLessThanOrEqual(mirror.bottom);
  expect(brand.top).toBeGreaterThanOrEqual(mirror.bottom);
  expect(Math.abs(brand.top + brand.height / 2 - (nav.top + nav.height / 2))).toBeLessThan(6);
  expect(brand.left).toBeLessThan(nav.left);

  await page.setViewportSize(phone);
  // The landscape: four signs on a pole, one under another, the brand is under them.
  await expect(footer.locator(".pole")).toBeVisible();
  const signs = await footer.locator("a.sign").all();
  expect(signs).toHaveLength(4);
  const boxes = await Promise.all(signs.map(rect));
  for (const [index, box] of boxes.entries()) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    if (index > 0) expect(box.top).toBeGreaterThan((boxes[index - 1] ?? box).top + 49);
  }
  for (const box of boxes) expect(box.left).toBe(boxes[0]?.left);
  expect((await rect(footer.locator(".brand"))).top).toBeGreaterThan(boxes[3]?.bottom ?? 0);
  expect((await rect(footer.locator("#kontakt"))).bottom).toBeLessThan(boxes[0]?.top ?? 0);
});

for (const home of ["/", "/en/"]) {
  for (const size of [phone, desk]) {
    test(`the footer lists the pages of the header (${home} ${size.width}x${size.height})`, async ({ page }) => {
      await openCockpit(page, size, home);
      const links = (scope: string) =>
        page
          // Hidden ones too: on a phone the pages of the header are in the menu.
          .locator(`${scope} a`)
          .evaluateAll((all) =>
            all.map((link) => [link.textContent?.trim(), link.getAttribute("href"), link.getAttribute("hreflang")]),
          );
      const pages = await links("header > nav");
      expect(pages.map(([text]) => text)).toEqual(
        home === "/" ? ["Wayfold", "Projekty", "O mnie", "Uses"] : ["Wayfold", "Projects", "About me", "Uses"],
      );
      expect(await links("footer nav")).toEqual(pages);
      await expect(page.locator("footer nav a:visible")).toHaveCount(4);
    });
  }
}

test("the contact is in the page once, on both footers", async ({ page }) => {
  for (const size of [phone, desk]) {
    await openCockpit(page, size);
    await expect(page.getByText("kontakt@jakubsoboczynski.pl")).toHaveCount(1);
    await expect(page.locator("footer h2")).toHaveCount(1);
    await expect(page.locator("footer #kontakt a")).toHaveCount(4);
    await expect(page.locator("footer nav")).toHaveCount(1);
  }
});

test("the footer drawings are hidden from assistive technology and the cockpit", async ({ page }) => {
  await openCockpit(page, desk);
  await expect(page.locator("footer .view")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("footer .board").first()).toHaveAttribute("aria-hidden", "true");
  await openCockpit(page, { width: 1440, height: 900 });
  await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
  await expect(page.locator("footer .view")).toBeHidden();
  await expect(page.locator("footer .bottom")).toBeHidden();
});

for (const colorScheme of ["dark", "light"] as const) {
  for (const size of [phone, { width: 820, height: 1180 }, desk, { width: 1366, height: 650 }]) {
    test(`footer text passes contrast in both themes (${size.width}x${size.height}, ${colorScheme})`, async ({
      page,
    }) => {
      test.slow();
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openCockpit(page, size);
      await page.waitForLoadState("networkidle");
      const footer = page.locator("footer");
      const texts = [
        { locator: footer.locator("#kontakt h2"), minimum: 3 },
        { locator: footer.locator("#kontakt p:not(.app-links):not(.email)"), minimum: 4.5 },
        { locator: footer.locator("#kontakt .email a"), minimum: 4.5 },
        ...(await footer.locator("#kontakt .app-links a").all()).map((locator) => ({ locator, minimum: 4.5 })),
        { locator: footer.locator(".brand span"), minimum: 4.5 },
        ...(await footer.locator(".bottom nav .label").all()).map((locator) => ({ locator, minimum: 4.5 })),
      ];
      for (const { locator, minimum } of texts) {
        await locator.scrollIntoViewIfNeeded();
        const ratio = await contrastBehindText(page, locator);
        expect.soft(ratio, (await locator.textContent())?.trim()).toBeGreaterThanOrEqual(minimum);
      }
    });
  }
}

test("the contact screen in the cockpit has the colours of the other screens", async ({ browser }) => {
  for (const colorScheme of ["dark", "light"] as const) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme });
    const page = await context.newPage();
    await openCockpit(page, { width: 1440, height: 900 });
    const colour = (selector: string) => page.locator(selector).evaluate((element) => getComputedStyle(element).color);
    const expected = await colour("#wayfold h2");
    expect(await colour("#kontakt h2"), colorScheme).toBe(expected);
    expect(await colour("#kontakt .email a"), colorScheme).toBe(expected);
    await context.close();
  }
});
