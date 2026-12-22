import { type Page, chromium, expect, test } from "@playwright/test";
import sharp from "sharp";

import { cockpitWindows, openCockpit, sectionIds } from "./helpers/cockpit";

const desktop = { width: 1440, height: 900 };
/** The homepage in both languages: the English text must fit the same screens. */
const homes = ["/", "/en/"];
const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`);
const panel = (page: Page, id: string) => page.locator(`[data-section="${id}"]`);

/** The installs in the text of the tools; they come from the Raycast Store at build time, so no test can know them. */
async function allInstalls(page: Page) {
  const text = await panel(page, "narzedzia").textContent();
  const number = /ponad (\d[\d\s]*\d) instalacji/.exec(text ?? "")?.[1];
  if (!number) throw new Error("No installs in the text of the tools");
  return number;
}

/** Everything in the panel is fully visible: nothing scrolls, nothing sticks out of the screen. */
async function expectSectionsFit(page: Page) {
  for (const id of sectionIds) {
    await tab(page, id).click();
    const result = await panel(page, id).evaluate((element) => {
      const screen = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const bottom = screen.bottom - parseFloat(style.paddingBottom);
      const right = screen.right - parseFloat(style.paddingRight);
      const outside = [...element.querySelectorAll("h2, h3, p, a, img")].filter((child) => {
        const box = child.getBoundingClientRect();
        if (box.width === 0) return false;
        // The picture sits in the padding on purpose, text must stay inside it.
        const isImage = child.tagName === "IMG";
        return (
          box.top < screen.top ||
          box.left < screen.left ||
          box.bottom > (isImage ? screen.bottom : bottom) + 0.5 ||
          box.right > (isImage ? screen.right : right) + 0.5 ||
          child.scrollWidth > child.clientWidth + 1
        );
      });
      return {
        overflow: element.scrollHeight - element.clientHeight,
        outside: outside.map((child) => child.textContent || child.tagName),
        insideWindow: screen.bottom <= innerHeight && screen.right <= innerWidth && screen.top >= 0,
      };
    });
    expect(result, id).toEqual({ overflow: 0, outside: [], insideWindow: true });
  }
}

async function expectNoScrolling(page: Page, size: { width: number; height: number }) {
  const root = await page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    const outside = [...document.querySelectorAll("a, button, h1, h2, h3, p")].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.right > innerWidth || box.bottom > innerHeight || box.left < 0 || box.top < 0;
    });
    return { scrollWidth, scrollHeight, outside: outside.map((element) => element.textContent) };
  });
  expect(root).toEqual({ scrollWidth: size.width, scrollHeight: size.height, outside: [] });
}

async function expectHeroClear(page: Page) {
  const boxes = await page.evaluate(() => {
    const box = (selector: string) => {
      const { top, right, bottom, left } = (document.querySelector(selector) as Element).getBoundingClientRect();
      return { top, right, bottom, left };
    };
    const heading = document.createRange();
    heading.selectNodeContents(document.querySelector("h1") as Element);
    const lines = new Set([...heading.getClientRects()].map((rect) => Math.round(rect.top)));
    return {
      button: box("main > .app-links a"),
      hump: box("[data-dash-hump]"),
      mirror: box("[data-mirror]"),
      headingRight: heading.getBoundingClientRect().right,
      lines: lines.size,
    };
  });
  expect(boxes.button.bottom).toBeLessThan(boxes.hump.top - 24);
  expect(boxes.headingRight).toBeLessThan(boxes.mirror.left);
  expect(boxes.lines).toBe(2);
}

for (const home of homes) {
  for (const size of cockpitWindows) {
    test.describe(`${home} ${size.width}x${size.height}`, () => {
      test("fits without scrolling", async ({ page }) => {
        await openCockpit(page, size, home);
        await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
        await expectNoScrolling(page, size);
      });

      test("no section is clipped", async ({ page }) => {
        await openCockpit(page, size, home);
        await expectSectionsFit(page);
      });

      test("hero does not touch the dashboard or the mirror", async ({ page }) => {
        await openCockpit(page, size, home);
        await expectHeroClear(page);
      });

      test("text sizes", async ({ page }) => {
        await openCockpit(page, size, home);
        for (const id of sectionIds) {
          await tab(page, id).click();
          const small = await page.evaluate(() => {
            const found: string[] = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const parent = walker.currentNode.parentElement;
              const text = walker.currentNode.textContent?.trim();
              if (!text || !parent || parent.closest("script, style, .gauge-readout")) continue;
              if (!parent.checkVisibility({ opacityProperty: true })) continue;
              const scale = parent instanceof SVGGraphicsElement ? (parent.getScreenCTM()?.a ?? 1) : 1;
              const minimum = parent.closest(".scale") ? 11 : parent.closest(".gl") ? 14 : 16;
              const px = parseFloat(getComputedStyle(parent).fontSize) * scale;
              if (px < minimum - 0.01) found.push(`${text}: ${px}`);
            }
            return found;
          });
          expect(small, id).toEqual([]);
        }
      });

      test("every link and button is at least 44 px in both directions", async ({ page }) => {
        await openCockpit(page, size, home);
        for (const id of sectionIds) {
          await tab(page, id).click();
          const small = await page.locator("a:visible, button:visible").evaluateAll((elements) =>
            elements
              .map((element) => ({ element, box: element.getBoundingClientRect() }))
              .filter(({ box }) => box.width < 43.99 || box.height < 43.99)
              .map(({ element, box }) => `${element.textContent?.trim()}: ${box.width}x${box.height}`),
          );
          expect(small, id).toEqual([]);
        }
      });

      test("panorama spans the window and the road meets the dashboard", async ({ page }) => {
        await openCockpit(page, size, home);
        const world = await page.evaluate(() => {
          const box = (selector: string) => (document.querySelector(selector) as Element).getBoundingClientRect();
          const pano = box("[data-panorama]");
          const road = box("[data-world] .road path");
          const edge = box("[data-dash-edge]");
          return {
            left: pano.left,
            right: pano.right - innerWidth,
            ratio: pano.width / pano.height,
            horizonAboveDash: edge.top - road.top,
            roadBelowDashEdge: road.bottom - edge.top,
          };
        });
        expect(world.left).toBeLessThanOrEqual(0.5);
        expect(world.right).toBeGreaterThanOrEqual(-0.5);
        expect(world.ratio).toBeCloseTo(1440 / 640, 2);
        expect(world.horizonAboveDash).toBeGreaterThan(24);
        expect(world.roadBelowDashEdge).toBeGreaterThan(0);
      });
    });
  }
}

for (const home of homes) {
  test(`no section is clipped where the screen is narrowest (${home})`, async ({ page }) => {
    await openCockpit(page, { width: 1280, height: 800 }, home);
    await expectSectionsFit(page);
  });
}

test("a tall window is still covered by the panorama", async ({ page }) => {
  await openCockpit(page, { width: 1280, height: 1100 });
  const pano = await page.locator("[data-panorama]").evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(pano.left).toBeLessThanOrEqual(0);
  expect(pano.right).toBeGreaterThanOrEqual(1280);
  await expectSectionsFit(page);
});

test("tabs work with arrow keys", async ({ page }) => {
  await openCockpit(page, desktop);
  await expect(page.getByRole("tablist", { name: "Sekcje strony głównej" })).toHaveAttribute(
    "aria-orientation",
    "vertical",
  );
  const expectSelected = async (id: string) => {
    await expect(tab(page, id)).toBeFocused();
    await expect(page.locator("[role=tab][aria-selected=true]")).toHaveCount(1);
    await expect(tab(page, id)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[role=tab][tabindex='0']")).toHaveCount(1);
    await expect(tab(page, id)).toHaveAttribute("tabindex", "0");
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    await expect(page.getByRole("tabpanel")).toHaveAttribute("id", id);
  };
  await tab(page, "wayfold").focus();
  await page.keyboard.press("ArrowDown");
  await expectSelected("doswiadczenie");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expectSelected("kontakt");
  await page.keyboard.press("ArrowDown");
  await expectSelected("wayfold");
  await page.keyboard.press("End");
  await expectSelected("kontakt");
  await page.keyboard.press("Home");
  await expectSelected("wayfold");
  expect(new URL(page.url()).hash).toBe("");
});

test("each tab names its panel", async ({ page }) => {
  await openCockpit(page, desktop);
  for (const [id, name] of [
    ["doswiadczenie", "Doświadczenie"],
    ["pomoc", "W czym mogę pomóc"],
    ["kontakt", "Kontakt"],
  ] as const) {
    await page.getByRole("tab", { name }).click();
    await expect(page.getByRole("tabpanel", { name })).toHaveAttribute("id", id);
    await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-controls", id);
  }
});

test("a panel without links can be reached with Tab", async ({ page }) => {
  await openCockpit(page, desktop);
  await tab(page, "pomoc").click();
  await page.keyboard.press("Tab");
  await expect(panel(page, "pomoc")).toBeFocused();
});

test("gauge follows the section", async ({ page }) => {
  await openCockpit(page, desktop);
  const gauge = page.locator("[data-dashboard] [data-gauge]");
  await expect(gauge.locator(".gv")).toHaveText("74");
  await tab(page, "narzedzia").click();
  await expect(gauge.locator(".gv")).toHaveText(await allInstalls(page));
  await expect(gauge.locator(".gl")).toHaveText("instalacji");
  await expect(gauge.locator(".scale.on text").last()).toHaveText("8000");
  await tab(page, "kontakt").click();
  await expect(gauge.locator(".gv")).toHaveText(/^\d\d:\d\d$/);
});

test("opens section from the address", async ({ page }) => {
  await openCockpit(page, desktop, "/#kontakt");
  await expect(tab(page, "kontakt")).toHaveAttribute("aria-selected", "true");
  await expect(panel(page, "kontakt")).toBeVisible();
  await expect(panel(page, "wayfold")).toBeHidden();
  await expect(page.locator("[data-dashboard] [data-gauge] .gl")).toHaveText("u mnie teraz");
});

test("the section from the address shows before the script runs", async ({ page }) => {
  await page.route(/home-view.*\.js$/, (route) => route.abort());
  await openCockpit(page, desktop, "/#kontakt");
  await expect(panel(page, "kontakt")).toBeVisible();
  await expect(panel(page, "wayfold")).toBeHidden();
  await openCockpit(page, desktop, "/404");
  await openCockpit(page, desktop, "/#elsewhere");
  await expect(panel(page, "wayfold")).toBeVisible();
});

test("after opening from the address the tabs take over", async ({ page }) => {
  await openCockpit(page, desktop, "/#kontakt");
  await tab(page, "narzedzia").click();
  await expect(panel(page, "narzedzia")).toBeVisible();
  await expect(panel(page, "kontakt")).toBeHidden();
});

test("a changed address and links to a section select it", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.evaluate(() => (location.hash = "#narzedzia"));
  await expect(tab(page, "narzedzia")).toHaveAttribute("aria-selected", "true");

  await page.evaluate(() => {
    const link = document.createElement("a");
    link.href = "#kontakt";
    link.textContent = "to contact";
    link.style.cssText = "position:fixed;left:40%;top:40%;z-index:9";
    document.body.append(link);
  });
  // Twice: the second time the address already ends with #kontakt, so nothing in it changes.
  for (let i = 0; i < 2; i++) {
    await page.getByRole("link", { name: "to contact" }).click();
    await expect(tab(page, "kontakt")).toHaveAttribute("aria-selected", "true");
    await tab(page, "wayfold").click();
    await expect(tab(page, "kontakt")).toHaveAttribute("aria-selected", "false");
  }
});

for (const home of ["/", "/en/"]) {
  test(`the lead stays on one line (${home})`, async ({ page }) => {
    for (const size of [...cockpitWindows, { width: 2560, height: 700 }]) {
      await openCockpit(page, size, home);
      const lines = await page.locator("main > .lead").evaluate((element) => {
        const { height } = element.getBoundingClientRect();
        return Math.round(height / parseFloat(getComputedStyle(element).lineHeight));
      });
      expect(lines, `${size.width}x${size.height}`).toBe(1);
    }
  });
}

test("contact tab works across the footer", async ({ page, browserName }) => {
  await openCockpit(page, desktop);
  const box = async (id: string) => {
    await tab(page, id).click();
    return panel(page, id).boundingBox();
  };
  const wayfold = await box("wayfold");
  expect(await box("kontakt")).toEqual(wayfold);
  await expect(tab(page, "kontakt")).toHaveAttribute("aria-controls", "kontakt");

  const visibleInFooter = page.locator("footer a:visible");
  await expect(visibleInFooter).toHaveText(["kontakt@jakubsoboczynski.pl", "Napisz do mnie", "LinkedIn", "GitHub"]);
  await tab(page, "kontakt").focus();
  // Safari on macOS reaches links with Option+Tab unless the visitor turned on Tab for them.
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.getByRole("link", { name: "kontakt@jakubsoboczynski.pl" })).toBeFocused();
});

test("the cockpit header lists the pages of a subpage header, without the keys of the dashboard", async ({ page }) => {
  await openCockpit(page, desktop);
  await expect(page.locator("header a:visible")).toHaveText([
    "Jakub Soboczyński",
    "Wayfold",
    "Projekty",
    "O mnie",
    "Uses",
  ]);
  await expect(page.getByRole("button", { name: "Tryb ciemny" })).toHaveCount(1);
  await expect(page.locator(".road-only:visible")).toHaveCount(0);
});

test("other pages never get the cockpit", async ({ page }) => {
  await openCockpit(page, desktop, "/404");
  await expect(page.locator("html")).not.toHaveAttribute("data-layout");
});

test("window 1279x800 and 1440x699 use the road", async ({ page }) => {
  for (const size of [
    { width: 1279, height: 800 },
    { width: 1440, height: 699 },
  ]) {
    await openCockpit(page, size);
    await expect(page.locator("html")).not.toHaveAttribute("data-layout");
    await expect(page.locator("[data-dashboard]")).toBeHidden();
    await expect(page.locator("[data-section-tabs]")).toBeHidden();
    await expect(page.locator("[data-section]:visible")).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
  }
});

test("changing the window size switches the layout and keeps the section", async ({ page }) => {
  await openCockpit(page, desktop);
  await tab(page, "narzedzia").click();
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.locator("html")).not.toHaveAttribute("data-layout");
  await expect(page.locator("[role=tab], [role=tabpanel], [role=tablist]")).toHaveCount(0);
  await expect(panel(page, "narzedzia")).toHaveAttribute("aria-labelledby", "narzedzia-heading");
  await page.setViewportSize({ width: 1920, height: 950 });
  await expect(tab(page, "narzedzia")).toHaveAttribute("aria-selected", "true");
  const scale = await page.evaluate(() => Number(document.documentElement.style.getPropertyValue("--k")));
  expect(scale).toBeCloseTo(950 / 900, 3);
});

test("a page opened as the road becomes a working cockpit when the window grows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCockpit(page, { width: 1000, height: 800 });
  await expect(page.locator("html")).not.toHaveAttribute("data-layout");
  await page.setViewportSize(desktop);
  await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
  await expectNoScrolling(page, desktop);
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "wayfold");
  await expect(page.locator("[data-dashboard] [data-gauge] .gv")).toHaveText("74");
  await tab(page, "narzedzia").click();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("id", "narzedzia");
  await expect(page.locator("[data-dashboard] [data-gauge] .gv")).toHaveText(await allInstalls(page));
});

test("a window that grows before the script runs still gets working tabs", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/home-view.*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("footer")).toBeAttached();
  await page.setViewportSize(desktop);
  await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
  release();
  await expect(tab(page, "wayfold")).toHaveAttribute("aria-selected", "true");
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.locator("[role=tab]")).toHaveCount(0);
});

test("layout is set before first paint", async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      const root = document.documentElement;
      if (!root?.dataset["layout"]) return;
      observer.disconnect();
      Object.assign(window, { __layout: { body: document.body !== null, k: root.style.getPropertyValue("--k") } });
    }).observe(document, { attributes: true, subtree: true });
  });
  await page.goto("/");
  expect(await page.evaluate(() => (window as unknown as { __layout: unknown }).__layout)).toEqual({
    body: false,
    k: "1",
  });
});

test("the car is the same in both themes, the world is not", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openCockpit(page, desktop);
  await page.waitForLoadState("networkidle");
  const parts = {
    wheelAndDial: { x: 110, y: 600, width: 460, height: 300 },
    screen: { x: 600, y: 610, width: 840, height: 290 },
    mirrorFrame: { x: 1011, y: 0, width: 4, height: 40 },
    pillar: { x: 0, y: 100, width: 30, height: 400 },
    sky: { x: 700, y: 60, width: 200, height: 40 },
    mirrorGlass: { x: 1030, y: 5, width: 200, height: 40 },
  };
  const shots = async () => {
    const taken: Record<string, Buffer> = {};
    for (const [name, clip] of Object.entries(parts)) {
      taken[name] = await sharp(await page.screenshot({ clip }))
        .removeAlpha()
        .raw()
        .toBuffer();
    }
    return taken;
  };
  /** The largest difference in any channel of any pixel, 0 to 255. */
  const difference = (a: Buffer, b: Buffer) =>
    a.reduce((most, value, index) => Math.max(most, Math.abs(value - (b[index] ?? 0))), 0);
  const dark = await shots();
  await page.getByRole("button", { name: "Tryb ciemny" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.mouse.move(700, 300);
  const light = await shots();
  // Once the theme key has moved, Chromium may draw the language key in this clip a step or two lighter or darker.
  expect(
    difference(light["wheelAndDial"] as Buffer, dark["wheelAndDial"] as Buffer),
    "wheel is unchanged",
  ).toBeLessThanOrEqual(3);
  for (const part of ["screen", "mirrorFrame", "pillar"]) {
    expect((light[part] as Buffer).equals(dark[part] as Buffer), `${part} is unchanged`).toBe(true);
  }
  for (const part of ["sky", "mirrorGlass"]) {
    expect(difference(light[part] as Buffer, dark[part] as Buffer), `${part} changes`).toBeGreaterThan(3);
  }
});

test("the round button is pressed first, then the world changes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openCockpit(page, desktop);
  const button = page.getByRole("button", { name: "Tryb ciemny" });
  const right = await button.evaluate((element: HTMLElement) => {
    element.click();
    return { pressed: element.getAttribute("aria-pressed"), theme: document.documentElement.dataset["theme"] };
  });
  expect(right).toEqual({ pressed: "false", theme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // Two quick presses cancel out.
  await button.evaluate((element: HTMLElement) => {
    element.click();
    element.click();
  });
  await page.waitForTimeout(400);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("reduced motion: the theme and the gauge change at once", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openCockpit(page, desktop);
  const after = await page.evaluate(() => {
    const click = (selector: string) => (document.querySelector(selector) as HTMLElement).click();
    click("[data-dashboard] [data-theme-toggle]");
    click("[data-tab=narzedzia]");
    return {
      theme: document.documentElement.dataset["theme"],
      value: document.querySelector("[data-dashboard] [data-gauge] .gv")?.textContent,
    };
  });
  expect(after).toEqual({ theme: "light", value: await allInstalls(page) });
});

test.describe("larger default font", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium lets a test change the default font");

  /** Changes the real browser setting, so em in media queries follows it (a CSS override would not do that). */
  async function withLargeFont(
    size: { width: number; height: number },
    baseURL: string,
    run: (p: Page) => Promise<void>,
    path = "/",
  ) {
    const browser = await chromium.launch({ args: ["--blink-settings=defaultFontSize=20"] });
    try {
      const page = await browser.newPage({ viewport: size, baseURL });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      await run(page);
    } finally {
      await browser.close();
    }
  }

  for (const home of homes) {
    test(`larger default font uses the road (${home})`, async ({ baseURL }) => {
      await withLargeFont(
        { width: 1440, height: 780 },
        baseURL ?? "",
        async (page) => {
          await expect(page.locator("html")).not.toHaveAttribute("data-layout");
          await expect(page.locator("[data-section]:visible")).toHaveCount(5);
        },
        home,
      );
    });
  }

  for (const home of homes) {
    for (const size of [
      { width: 1600, height: 875 },
      { width: 1920, height: 950 },
    ]) {
      test(`larger default font is not clipped (${home} ${size.width}x${size.height})`, async ({ baseURL }) => {
        await withLargeFont(
          size,
          baseURL ?? "",
          async (page) => {
            await expect(page.locator("html")).toHaveAttribute("data-layout", "cockpit");
            await expect(page.locator("#wayfold p").first()).toHaveCSS("font-size", "20px");
            await expectNoScrolling(page, size);
            await expectHeroClear(page);
            await expectSectionsFit(page);
          },
          home,
        );
      });
    }
  }
});
