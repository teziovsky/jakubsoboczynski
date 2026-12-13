import { type Locator, type Page, expect, test } from "@playwright/test";

import { contrastBehindText } from "./helpers/contrast";

type Size = { width: number; height: number };

const phone = { width: 390, height: 844 };
const small = { width: 360, height: 640 };
const desk = { width: 1024, height: 768 };
const desktop = { width: 1440, height: 900 };
const name = ({ width, height }: Size) => `${width}x${height}`;

/**
 * Every page on <SubpageLayout>. The tests in "every subpage" run for each; a new page only adds its entry.
 * `current` is its name in the header, `english` the address of its English version.
 */
const subpages = [{ path: "/wayfold/", current: "Wayfold", english: "/en/wayfold/" }];

async function open(page: Page, path: string, size: Size) {
  await page.setViewportSize(size);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

const box = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
const gauge = (page: Page) => page.locator(".road-aside [data-gauge]");

/** Puts the top of an element at the given share of the window height, without smooth scrolling. */
async function scrollToShare(locator: Locator, share: number) {
  await locator.evaluate((element, at) => {
    const top = element.getBoundingClientRect().top + scrollY - innerHeight * at;
    scrollTo({ top, behavior: "instant" });
  }, share);
}

/** Whether the middle of an element is painted by the element itself and not by something on top of it. */
const uncovered = (locator: Locator) =>
  locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return top === element || element.contains(top);
  });

test.describe("Wayfold page", () => {
  test("headings come in the order of the story", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    await expect(page.locator("main :is(h1, h2)")).toHaveText([
      "Od pierwszego szkicu do App Store w niecałe 11 tygodni",
      "W skrócie",
      "Skąd się wziął",
      "Jedna decyzja, z której wynika reszta",
      "Droga do App Store",
      "Trzy problemy, które musiałem rozwiązać",
      "Co zmieniłem po drodze",
      "Jak pracuję z AI",
      "Co dalej",
    ]);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page).toHaveTitle("Jak powstał Wayfold, mapa podróży w App Store");
  });

  test("buttons lead to the demo, the App Store and Wayfold", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    const main = page.locator("main");
    await expect(main.getByRole("link", { name: "Wypróbuj demo" })).toHaveAttribute(
      "href",
      "https://app.wayfold.pl/?demo=1&lang=pl",
    );
    await expect(main.getByRole("link", { name: "Pobierz z App Store" })).toHaveAttribute(
      "href",
      "https://apps.apple.com/app/id6838489780",
    );
    await expect(main.getByRole("link", { name: "Otwórz Wayfold" })).toHaveAttribute("href", "https://wayfold.pl");
    // The contact is only in the footer.
    await expect(main.getByRole("link", { name: "Napisz do mnie" })).toHaveCount(0);
  });

  test("the shots of the app are optimised pictures", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    const pictures = page.locator("main picture");
    await expect(pictures).toHaveCount(2);
    for (const picture of await pictures.all()) {
      await expect(picture.locator('source[type="image/avif"]')).toHaveCount(1);
      await expect(picture.locator("img")).toHaveAttribute("alt", /Wayfold/);
      await expect(picture.locator("img")).toHaveAttribute("loading", "lazy");
    }
  });

  for (const size of [phone, desktop]) {
    test(`the gauge follows the story (${name(size)})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/wayfold/", size);
      await expect(gauge(page).locator(".gv")).toHaveText("74");
      await expect(gauge(page).locator(".gl")).toHaveText("dni do App Store");

      await scrollToShare(page.locator("li", { hasText: "8 grudnia" }), 0.35);
      await expect(gauge(page).locator(".gl")).toHaveText("dzień drogi");
      await expect(gauge(page).locator(".gv")).toHaveText("74");
      await expect(page.locator("li", { hasText: "8 grudnia" })).toHaveAttribute("data-reading", "");

      await scrollToShare(page.locator("main h2", { hasText: "Jedna decyzja" }), 0.35);
      await expect(gauge(page).locator(".gv")).toHaveText("270");
      await expect(gauge(page).locator(".gl")).toHaveText("tysięcy miejsc");

      await scrollToShare(page.getByRole("heading", { name: "Import ze zdjęć bez wysyłania zdjęć" }), 0.35);
      await expect(gauge(page).locator(".gv")).toHaveText("1,4");
      await expect(gauge(page).locator(".gl")).toHaveText("sekundy zamiast 13");
      // The same reading for screen readers.
      await expect(gauge(page).locator("[data-gauge-readout]")).toHaveText("1,4 sekundy zamiast 13");
    });
  }

  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`with ${reducedMotion} motion the value is ${reducedMotion === "reduce" ? "there at once" : "counted"}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await open(page, "/wayfold/", desktop);
      // The value at the frame the label changes to the new face.
      const first = page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const label = document.querySelector(".road-aside .gl");
            const value = document.querySelector(".road-aside .gv");
            const check = () => {
              if (label?.textContent === "sekundy zamiast 13") resolve(value?.textContent ?? "");
              else requestAnimationFrame(check);
            };
            check();
          }),
      );
      await scrollToShare(page.getByRole("heading", { name: "Import ze zdjęć bez wysyłania zdjęć" }), 0.35);
      if (reducedMotion === "reduce") expect(await first).toBe("1,4");
      else expect(await first).not.toBe("1,4");
      await expect(gauge(page).locator(".gv")).toHaveText("1,4");
    });
  }

  for (const size of [phone, small]) {
    test(`the bar on a phone covers no section heading (${name(size)})`, async ({ page }) => {
      await open(page, "/wayfold/", size);
      const bar = gauge(page);
      await expect(bar).toBeVisible();
      for (const section of await page.locator(".road-content > section").all()) {
        await section.evaluate((element) => element.scrollIntoView({ behavior: "instant" }));
        const heading = section.locator("h2");
        const [barBox, headingBox] = await Promise.all([box(bar), box(heading)]);
        expect(headingBox.top, (await heading.textContent()) ?? "").toBeGreaterThanOrEqual(barBox.bottom);
        expect(await uncovered(heading), (await heading.textContent()) ?? "").toBe(true);
      }
    });

    test(`an address with a section shows its heading below the bar (${name(size)})`, async ({ page }) => {
      await open(page, "/wayfold/#droga-do-app-store", size);
      const heading = page.locator("#droga-do-app-store h2");
      await expect(heading).toBeInViewport();
      expect((await box(heading)).top).toBeGreaterThanOrEqual((await box(gauge(page))).bottom);
    });
  }

  test("from 900 px the gauge stands beside the text, below it is a bar", async ({ page }) => {
    await open(page, "/wayfold/", desk);
    const [aside, content] = await Promise.all([box(page.locator(".road-aside")), box(page.locator(".road-content"))]);
    expect(aside.right).toBeLessThan(content.left);
    expect((await box(gauge(page).locator("svg"))).width).toBe(320);
    await page.setViewportSize(phone);
    expect((await box(gauge(page).locator("svg"))).width).toBe(76);
  });

  test("a classic scrollbar does not turn the wide gauge into a bar", async ({ page }) => {
    // A 15 px scrollbar narrows the page, not the window the media queries measure.
    await open(page, "/wayfold/", { width: 905, height: 800 });
    await page.addStyleTag({ content: "html { padding-inline-end: 15px }" });
    expect(await page.evaluate(() => document.querySelector(".road-page")?.clientWidth)).toBeLessThan(900);
    const [aside, content] = await Promise.all([box(page.locator(".road-aside")), box(page.locator(".road-content"))]);
    expect(aside.right).toBeLessThan(content.left);
    expect((await box(gauge(page).locator("svg"))).width).toBe(320);
  });

  for (const colorScheme of ["dark", "light"] as const) {
    for (const size of [phone, desktop]) {
      test(`the step the gauge shows passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, "/wayfold/", size);
        await page.waitForLoadState("networkidle");
        // A step in the middle and the last one.
        for (const text of ["3 października", "8 grudnia"]) {
          await scrollToShare(page.locator("li", { hasText: text }), 0.45);
          const step = page.locator("li[data-reading] h3");
          await expect(step).toContainText(text);
          expect.soft(await contrastBehindText(page, step), text).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});

for (const { path, current, english } of subpages) {
  test.describe(`every subpage: ${path}`, () => {
    const menuButton = (page: Page) => page.locator("header > .menu-button");
    const visor = (page: Page) => page.locator("#visor-menu");

    async function expectContactHeadingReached(page: Page) {
      const heading = page.locator("footer #kontakt h2");
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect.poll(async () => (await box(heading)).top > 0).toBe(true);
      expect(await uncovered(heading)).toBe(true);
    }

    for (const size of [phone, small]) {
      test(`no horizontal scroll (${name(size)})`, async ({ page }) => {
        await open(page, path, size);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
        expect(await page.evaluate(() => document.body.scrollWidth)).toBe(size.width);
      });
    }

    for (const size of [phone, desk]) {
      test(`touch targets are at least 44 px (${name(size)})`, async ({ page }) => {
        await open(page, path, size);
        const tiny = await page.locator("a, button").evaluateAll((elements) =>
          elements
            .filter((element) => element.checkVisibility({ visibilityProperty: true }))
            .map((element) => ({ text: element.textContent?.trim(), box: element.getBoundingClientRect() }))
            .filter(({ box }) => box.width < 44 || box.height < 44)
            .map(({ text, box }) => `${text} ${Math.round(box.width)}x${Math.round(box.height)}`),
        );
        expect(tiny).toEqual([]);
      });
    }

    for (const colorScheme of ["dark", "light"] as const) {
      for (const size of [phone, desk, desktop]) {
        test(`text passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
          test.slow();
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          await open(page, path, size);
          await page.waitForLoadState("networkidle");
          const main = page.locator("main");
          const content = main.locator(".road-content");
          // The first and the last of each kind of list item, where the page has them.
          const ends = async (selector: string) => {
            const all = await content.locator(selector).all();
            return [...new Set([all.at(0), all.at(-1)])].filter((locator) => locator !== undefined);
          };
          const texts = [
            { locator: main.locator("h1"), minimum: 3 },
            ...(await main.locator(".lead").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(await main.locator(".app-links a").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(await content.locator("h2").all()).map((locator) => ({ locator, minimum: 3 })),
            ...(await content.locator("dt, dd").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(await content.locator("section > p:not(.app-links)").all()).map((locator) => ({
              locator,
              minimum: 4.5,
            })),
            ...[
              ...(await ends("li h3")),
              ...(await ends("li p")),
              ...(await ends(".item h3")),
              ...(await ends(".item p")),
            ].map((locator) => ({ locator, minimum: 4.5 })),
            ...(await main.locator(".road-aside :is(.gv, .gl)").all()).map((locator) => ({ locator, minimum: 4.5 })),
          ];
          for (const { locator, minimum } of texts) {
            await locator.scrollIntoViewIfNeeded();
            const ratio = await contrastBehindText(page, locator);
            expect.soft(ratio, (await locator.textContent())?.trim().slice(0, 40)).toBeGreaterThanOrEqual(minimum);
          }
        });
      }
    }

    for (const colorScheme of ["dark", "light"] as const) {
      for (const { size, file } of [
        { size: phone, file: "pano-phone" },
        { size: desk, file: "pano-sub" },
        { size: desktop, file: "pano-sub" },
      ]) {
        test(`only one panorama is fetched (${name(size)}, ${colorScheme})`, async ({ page }) => {
          await page.emulateMedia({ colorScheme });
          await open(page, path, size);
          await page.waitForLoadState("networkidle");
          // The footer comes into view too: it must not ask for another one.
          await page.locator("footer").scrollIntoViewIfNeeded();
          await page.waitForLoadState("networkidle");
          const fetched = await page.evaluate(() =>
            performance
              .getEntriesByType("resource")
              .map(({ name }) => new URL(name).pathname)
              .filter((path) => /\/pano-/.test(path)),
          );
          expect(fetched).toHaveLength(1);
          expect(fetched[0]).toContain(`${file}-${colorScheme}`);
          const preload = page.locator('link[rel=preload][as=image][href*="pano-"]');
          await expect(preload).toHaveCount(1);
          expect(new URL((await preload.getAttribute("href")) ?? "", page.url()).pathname).toBe(fetched[0]);
        });
      }
    }

    test("the current page is marked in the header", async ({ page }) => {
      await open(page, path, desk);
      await expect(page.locator("header > nav [aria-current=page]")).toHaveText(current);
      await expect(page.locator("header > nav [aria-current]")).toHaveCount(1);
    });

    test("the current page is marked in the menu of a phone", async ({ page }) => {
      await open(page, path, phone);
      await menuButton(page).click();
      await expect(visor(page).locator("[aria-current=page]")).toHaveText(current);
      await expect(visor(page).locator("nav a")).toHaveText(["Wayfold", "Kontakt", "Projekty", "O mnie", "Uses", "EN"]);
    });

    test("the language link points to the English page", async ({ page }) => {
      await open(page, path, desk);
      const language = page.locator("header > nav").getByRole("link", { name: "English" });
      await expect(language).toHaveAttribute("href", english);
      await expect(language).toHaveAttribute("hreflang", "en");
      await expect(language).toHaveAttribute("lang", "en");
      await expect(page.locator("footer nav").getByRole("link", { name: "English" })).toHaveAttribute("href", english);
    });

    test("Napisz do mnie lands on the visible contact heading", async ({ page }) => {
      await open(page, path, desk);
      await page.locator("header").getByRole("link", { name: "Napisz do mnie" }).click();
      await expectContactHeadingReached(page);
    });

    test("Kontakt in the menu lands on the visible contact heading", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, path, phone);
      await menuButton(page).click();
      await visor(page).getByRole("link", { name: "Kontakt", exact: true }).click();
      await expect(visor(page)).toBeHidden();
      await expectContactHeadingReached(page);
    });
  });
}

test.describe("header with a larger default font", () => {
  for (const path of ["/", ...subpages.map(({ path }) => path)]) {
    for (const width of [900, 960, 1000, 1010]) {
      test(`one row that stays inside the page (${path}, ${width} px, 20 px font)`, async ({ page, browserName }) => {
        // Only Chromium lets a test change the default font size, which the em media queries depend on.
        test.skip(browserName !== "chromium", "needs the Chrome DevTools Protocol");
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Page.setFontSizes", { fontSizes: { standard: 20 } });
        await open(page, path, { width, height: 800 });
        // A classic scrollbar leaves even less room.
        await page.addStyleTag({ content: "html { padding-inline-end: 15px }" });
        const room = await page.locator("header").evaluate((header) => {
          const { right } = header.getBoundingClientRect();
          const end = right - parseFloat(getComputedStyle(header).paddingRight);
          const shown = [...header.children].filter((child) => child.checkVisibility());
          return {
            // Items of one row start within a few px of each other.
            spread:
              Math.max(...shown.map((child) => child.getBoundingClientRect().top)) -
              Math.min(...shown.map((child) => child.getBoundingClientRect().top)),
            overflow: Math.max(...shown.map((child) => child.getBoundingClientRect().right)) - end,
            font: getComputedStyle(document.documentElement).fontSize,
          };
        });
        expect(room.font).toBe("21.25px");
        expect(room.spread).toBeLessThan(10);
        expect(room.overflow).toBeLessThan(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });
    }
  }
});

test.describe("theme across pages", () => {
  const toggle = (page: Page) => page.locator("header").getByRole("button", { name: "Tryb ciemny" });
  const theme = (page: Page) => page.locator("html");

  test("a theme chosen on the Wayfold page holds on the homepage, also after Back", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/wayfold/", desk);
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "light");

    await page.locator("header > .brand").click();
    await expect(page).toHaveURL("/");
    await expect(theme(page)).toHaveAttribute("data-theme", "light");
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");

    await page.goBack();
    await expect(page).toHaveURL("/wayfold/");
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });

  test("a theme chosen on the Wayfold page holds when Back returns to the homepage", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/", desk);
    await page.goto("/wayfold/");
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "light");

    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(theme(page)).toHaveAttribute("data-theme", "light");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  });

  test("a second tab on the Wayfold page follows the choice", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/", desk);
    const other = await context.newPage();
    await other.emulateMedia({ colorScheme: "dark" });
    await open(other, "/wayfold/", desk);
    await toggle(page).click();
    await expect(theme(other)).toHaveAttribute("data-theme", "light");
    await expect(toggle(other)).toHaveAttribute("aria-pressed", "false");
  });
});
