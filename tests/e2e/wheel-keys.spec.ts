import { type Locator, type Page, expect, test } from "@playwright/test";

import { cockpitWindows, openCockpit, sectionIds } from "./helpers/cockpit";

const desktop = { width: 1440, height: 900 };
const ADDRESS = "kontakt@jakubsoboczynski.pl";

const key = (page: Page, id: string) => page.locator(`[data-dashboard] [data-key="${id}"]`);
const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`);
const status = (page: Page) => page.getByRole("status");
const hint = (page: Page) => page.locator("[data-dashboard] [data-hud-hint]");
const hud = (page: Page) => page.locator("[data-dashboard] [data-hud]");
const expectSection = (page: Page, id: string) => expect(tab(page, id)).toHaveAttribute("aria-selected", "true");
const expectCruise = (page: Page, on: boolean) =>
  expect(key(page, "cruise")).toHaveAttribute("aria-pressed", String(on));
const box = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);

/** The bar of the active tab, which times the cruise: how long it takes in seconds, and whether it runs. */
const bar = (page: Page) =>
  page.evaluate(() => {
    const animation = document.getAnimations().find((a) => (a as CSSAnimation).animationName === "cruise");
    if (!animation) return null;
    const effect = animation.effect as KeyframeEffect;
    return {
      tab: (effect.target as HTMLElement).dataset["tab"],
      seconds: Number(effect.getTiming().duration) / 1000,
      state: animation.playState,
    };
  });
/** Playwright's clock does not move CSS animations, so the bar is sent to its end instead. */
const finishBar = (page: Page) =>
  page.evaluate(() => {
    document
      .getAnimations()
      .find((a) => (a as CSSAnimation).animationName === "cruise")
      ?.finish();
  });

/** Replaces both ways to the clipboard and keeps what was copied in `window.copied`. */
async function stubClipboard(page: Page, works: { modern: boolean; legacy: boolean }) {
  await page.addInitScript(({ modern, legacy }) => {
    const scope = window as unknown as { copied: string[] };
    scope.copied = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (!modern) throw new DOMException("denied", "NotAllowedError");
          scope.copied.push(text);
        },
      },
    });
    document.execCommand = () => {
      if (legacy)
        scope.copied.push(getSelection()?.toString() || (document.activeElement as HTMLTextAreaElement).value);
      return legacy;
    };
  }, works);
}
const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied: string[] }).copied);

/** Records clicks on links instead of following them. */
async function catchLinks(page: Page) {
  await page.evaluate(() => {
    const scope = window as unknown as { opened: string[] };
    scope.opened = [];
    document.addEventListener("click", (event) => {
      const link = (event.target as Element).closest("a");
      if (!link) return;
      event.preventDefault();
      scope.opened.push(link.href);
    });
  });
}
const opened = (page: Page) => page.evaluate(() => (window as unknown as { opened: string[] }).opened);

for (const size of cockpitWindows) {
  test(`six keys sit on the arms of the wheel (${size.width}x${size.height})`, async ({ page }) => {
    await openCockpit(page, size);
    const keys = page.locator("[data-key]:visible");
    await expect(keys).toHaveCount(6);
    const boxes = await keys.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON() as DOMRect),
    );
    const unit = Math.min(1.35, Math.max(0.85, Math.min(size.width / 1440, size.height / 900)));
    for (const [index, { left, right, width, height }] of boxes.entries()) {
      expect(width).toBeGreaterThanOrEqual(43.99);
      expect(height).toBeGreaterThanOrEqual(43.99);
      const next = boxes[index + 1];
      if (next) expect(right).toBeLessThanOrEqual(next.left + 0.01);
      // The pads between the rim and the hub: 60..234 units from the left edge and their mirror image.
      expect(left).toBeGreaterThanOrEqual((index < 3 ? 60 : 366) * unit);
      expect(right).toBeLessThanOrEqual((index < 3 ? 234 : 540) * unit);
    }
  });
}

test("keys come before the theme button and the tabs", async ({ page }) => {
  await openCockpit(page, desktop);
  const order = await page
    .locator("[data-dashboard] button, [data-tab]")
    .evaluateAll((elements) =>
      elements.map(({ dataset }) => dataset["key"] ?? dataset["tab"] ?? dataset["themeToggle"]),
    );
  expect(order).toEqual(["up", "down", "ok", "cruise", "peaks", "email", "dash", ...sectionIds]);
});

test("no keys on the road", async ({ page }) => {
  await openCockpit(page, { width: 1000, height: 800 });
  await expect(page.locator("[data-key]:visible")).toHaveCount(0);
});

test("without its script a key is not shown", async ({ page }) => {
  await page.route(/home-view.*\.js$/, (route) => route.abort());
  await openCockpit(page, desktop);
  await expect(page.locator("[data-key]:visible")).toHaveCount(0);
  // Before the script names it after the section, the OK key is named by its letters.
  await expect(key(page, "ok")).toHaveAttribute("aria-label", "OK");
});

test("up and down wrap around and say where they went", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "up").click();
  await expectSection(page, "kontakt");
  await expect(status(page)).toHaveText("Kontakt");
  await key(page, "down").click();
  await expectSection(page, "wayfold");
  await expect(status(page)).toHaveText("Wayfold");
  await key(page, "down").click();
  await expectSection(page, "doswiadczenie");
  await expect(status(page)).toHaveText("Doświadczenie");
});

test("OK opens the main link, or Contact", async ({ page }) => {
  await openCockpit(page, desktop);
  await catchLinks(page);
  const ok = key(page, "ok");
  // The name starts with the letters on the key.
  await expect(ok).toHaveAccessibleName("OK: otwórz Zobacz, jak powstał");
  await ok.click();
  expect(await opened(page)).toEqual([expect.stringMatching(/\/wayfold\/$/)]);
  await expect(status(page)).toHaveText("Otwieram: Zobacz, jak powstał");

  // The name follows the section however it was chosen.
  await tab(page, "pomoc").click();
  await expect(ok).toHaveAccessibleName("OK: przejdź do kontaktu");
  await ok.click();
  await expectSection(page, "kontakt");
  await expect(status(page)).toHaveText("Kontakt");
  await expect(ok).toHaveAccessibleName("OK: otwórz Napisz do mnie");
  await ok.click();
  expect((await opened(page)).at(-1)).toBe(`mailto:${ADDRESS}`);
});

test("OK follows a link to a subpage in the same tab", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "ok").click();
  await expect(page).toHaveURL(/\/wayfold\/$/);
});

test("OK opens an outside link in a new tab, like the link itself", async ({ page, context, browserName }) => {
  test.skip(
    browserName === "webkit",
    "Playwright does not report this tab in WebKit, not even for a click on the link",
  );
  await context.route(/apple\.com/, (route) => route.fulfill({ body: "store", contentType: "text/html" }));
  await openCockpit(page, desktop);
  // No section has an outside main link now, so the link to the store takes that place.
  await page.locator("#wayfold .app-links").evaluate((links) => {
    links.querySelector("[data-primary]")?.removeAttribute("data-primary");
    links.querySelector('[href*="apps.apple.com"]')?.setAttribute("data-primary", "");
  });
  const popup = context.waitForEvent("page");
  await key(page, "ok").click();
  expect((await popup).url()).toContain("apps.apple.com");
  expect(new URL(page.url()).pathname).toBe("/");
});

test("envelope copies and confirms", async ({ page }) => {
  await stubClipboard(page, { modern: true, legacy: false });
  await openCockpit(page, desktop);
  await key(page, "email").click();
  await expect(status(page)).toHaveText(`Skopiowano: ${ADDRESS}`);
  expect(await copied(page)).toEqual([ADDRESS]);
  await expect(key(page, "email")).toHaveAttribute("data-done");
  await expect(key(page, "email")).not.toHaveAttribute("data-done", { timeout: 4000 });
  await expect(status(page)).toBeEmpty();
});

test("envelope falls back to the older way of copying", async ({ page }) => {
  await stubClipboard(page, { modern: false, legacy: true });
  await openCockpit(page, desktop);
  await key(page, "email").focus();
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(`Skopiowano: ${ADDRESS}`);
  expect(await copied(page)).toEqual([ADDRESS]);
  await expect(key(page, "email")).toBeFocused();
  await expect(page.locator("textarea")).toHaveCount(0);
});

test("envelope without clipboard shows the address only", async ({ page }) => {
  await stubClipboard(page, { modern: false, legacy: false });
  await openCockpit(page, desktop);
  await key(page, "email").focus();
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(ADDRESS);
  await expect(key(page, "email")).not.toHaveAttribute("data-done");
  await expect(key(page, "email")).toBeFocused();

  // Long enough to write it down or to select it, also when the mouse crosses other keys on its way.
  await key(page, "peaks").hover();
  await page.waitForTimeout(3500);
  await expect(status(page)).toHaveText(ADDRESS);
  await status(page).click();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(ADDRESS);
});

test("key names are announced and shown on focus", async ({ page, browserName }) => {
  await openCockpit(page, desktop);
  const names = {
    up: "Poprzednia sekcja",
    down: "Następna sekcja",
    ok: "OK: otwórz Zobacz, jak powstał",
    cruise: "Tempomat: pokaż wszystkie sekcje po kolei",
    peaks: "Nazwy szczytów",
    email: "Kopiuj adres e-mail",
  };
  await key(page, "up").focus();
  for (const [id, name] of Object.entries(names)) {
    await expect(key(page, id)).toBeFocused();
    await expect(key(page, id)).toHaveAccessibleName(name);
    await expect(hint(page)).toHaveText(name);
    await expect(hud(page)).toHaveCSS("opacity", "1");
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  }
  await expect(hud(page)).toHaveCSS("opacity", "0");
  // The button already has its name, so the hint is only for the eyes.
  await expect(hint(page)).toHaveAttribute("aria-hidden", "true");
  await expect(status(page)).toBeEmpty();
});

test("key names are shown under the mouse", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "down").hover();
  await expect(hint(page)).toHaveText("Następna sekcja");
  await expect(hud(page)).toHaveCSS("opacity", "1");
  await page.mouse.move(800, 300);
  await expect(hud(page)).toHaveCSS("opacity", "0");
});

const headline = (page: Page) => page.locator("main > h1, main > .lead, main > .app-links a");

test("peaks hide the headline, Escape brings it back", async ({ page }) => {
  await openCockpit(page, desktop);
  const peaks = key(page, "peaks");
  const list = page.locator("[data-dashboard] [data-peak]");
  const expectPeaks = async (on: boolean) => {
    await expect(peaks).toHaveAttribute("aria-pressed", String(on));
    for (const element of await headline(page).all()) await expect(element).toBeVisible({ visible: !on });
    await expect(list.first().locator("[data-label]")).toBeVisible({ visible: on });
  };
  await expect(list).toHaveText([
    "Gerlach 2655 m",
    "Wysoka 2559 m",
    "Rysy 2501 m",
    "Mięguszowiecki Szczyt 2438 m",
    "Koszysta 2193 m",
    "Granaty 2240 m",
    "Świnica 2302 m",
    "Kasprowy Wierch 1987 m",
  ]);
  await expectPeaks(false);
  await peaks.click();
  await expectPeaks(true);
  await expect(status(page)).toHaveText("Widok z Podhala na Tatry");
  await page.keyboard.press("Escape");
  await expectPeaks(false);
  await expect(status(page)).toHaveText("Nazwy szczytów ukryte");
  await peaks.click();
  await expectPeaks(true);
  await peaks.click();
  await expectPeaks(false);
});

for (const width of [1440, 2560]) {
  test(`peak labels sit on the panorama (${width})`, async ({ page }) => {
    await openCockpit(page, { width, height: width === 1440 ? 900 : 1300 });
    await key(page, "peaks").click();
    const panorama = await box(page.locator("[data-panorama]"));
    const summit = await box(
      page.locator("[data-dashboard] [data-peak]", { hasText: "Świnica" }).locator("[data-summit]"),
    );
    expect((summit.x + summit.width / 2 - panorama.x) / panorama.width).toBeCloseTo(0.7042, 3);
    // The dot is drawn 5 units above the summit, so it does not cover it.
    const height = (summit.y + summit.height / 2 - panorama.y) / panorama.height;
    expect(height).toBeCloseTo(0.4369 - 5 / 640, 2);
  });
}

/** Besides the usual windows: low and wide, where the mountains reach the menu, and tall, where they outgrow the window. */
const peakWindows = [
  ...cockpitWindows,
  { width: 1920, height: 720 },
  { width: 1600, height: 700 },
  { width: 2560, height: 700 },
  { width: 2560, height: 800 },
  { width: 1280, height: 1100 },
  { width: 1440, height: 2000 },
];
for (const size of peakWindows) {
  test(`peak labels are whole and apart (${size.width}x${size.height})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCockpit(page, size);
    await key(page, "peaks").click();
    const { labels, obstacles, glass } = await page.evaluate(() => {
      const rect = (element: Element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        return { left, top, right, bottom };
      };
      const unit = Number(document.documentElement.style.getPropertyValue("--k"));
      const shown = [...document.querySelectorAll("[data-dashboard] [data-peak]")].filter(
        (e) => Number(getComputedStyle(e).opacity) > 0,
      );
      return {
        labels: shown.map((peak) => ({
          name: peak.textContent,
          line: rect(peak),
          text: rect(peak.querySelector("[data-label]") as Element),
        })),
        obstacles: [...document.querySelectorAll("header a, [data-mirror]")]
          .filter((element) => element.checkVisibility())
          .map(rect),
        // Inner edges of the pillars where they are widest at the height of the labels.
        glass: { left: 40 * unit, right: innerWidth - 40 * unit },
      };
    });
    const common = size.width / size.height > 1.3;
    if (common) expect(labels).toHaveLength(8);
    else expect(labels.length).toBeGreaterThanOrEqual(3);
    const apart = (a: (typeof obstacles)[0], b: (typeof obstacles)[0], gap: number) =>
      a.right + gap <= b.left || b.right + gap <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    for (const { name, text, line } of labels) {
      expect(text.left, name ?? "").toBeGreaterThanOrEqual(glass.left);
      expect(text.right, name ?? "").toBeLessThanOrEqual(glass.right);
      expect(text.top, name ?? "").toBeGreaterThanOrEqual(0);
      expect(line.bottom, name ?? "").toBeGreaterThan(text.bottom);
      for (const obstacle of obstacles) expect(apart(text, obstacle, 0), `${name} and the header or mirror`).toBe(true);
      for (const other of labels) {
        if (other.name === name) continue;
        expect(apart(text, other.text, 5), `${name} and ${other.name}`).toBe(true);
        expect(apart(text, other.line, 5), `${name} and the line of ${other.name}`).toBe(true);
      }
    }
  });
}

test("cruise visits all sections and stops on Contact", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "cruise").click();
  await expectCruise(page, true);
  await expect(status(page)).toHaveText("Tempomat: pokazuję sekcje po kolei");
  await page.mouse.move(800, 300);
  for (const id of sectionIds) {
    await expectSection(page, id);
    await expect.poll(async () => (await bar(page))?.tab).toBe(id);
    const words = await page
      .locator(`[data-section="${id}"]`)
      .evaluate((element: HTMLElement) => element.innerText.trim().split(/\s+/).length);
    expect((await bar(page))?.seconds).toBeCloseTo(Math.max(5, 1.5 + 0.22 * words), 1);
    await finishBar(page);
  }
  await expectCruise(page, false);
  await expect(status(page)).toHaveText("Koniec trasy");
  await expectSection(page, "kontakt");
  expect(await bar(page)).toBeNull();

  // From the end it starts over.
  await key(page, "cruise").click();
  await expectSection(page, "wayfold");
  await expectCruise(page, true);
});

test("cruise moves on by itself", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "cruise").click();
  await page.mouse.move(800, 300);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.playbackRate = 20;
  });
  await expectSection(page, "doswiadczenie");
});

test("cruise pauses while content is hovered or focused", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "cruise").click();
  const state = async () => (await bar(page))?.state;
  const panel = page.locator('[data-section="wayfold"]');
  await page.mouse.move(800, 300);
  await expect.poll(state).toBe("running");
  await panel.hover({ position: { x: 30, y: 250 } });
  await expect.poll(state).toBe("paused");
  await page.mouse.move(800, 300);
  await expect.poll(state).toBe("running");
  await panel.locator("a").first().focus();
  await expect.poll(state).toBe("paused");
  await expectCruise(page, true);
  await key(page, "cruise").focus();
  await expect.poll(state).toBe("running");

  // The last section lives in the footer.
  for (let i = 0; i < 4; i++) await finishBar(page).then(() => page.waitForTimeout(50));
  await expectSection(page, "kontakt");
  await page.locator('[data-section="kontakt"]').hover({ position: { x: 300, y: 250 } });
  await expect.poll(state).toBe("paused");
});

test("cruise waits while the page is in the background", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "cruise").click();
  await page.mouse.move(800, 300);
  const setVisibility = (value: string) =>
    page.evaluate((state) => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  await setVisibility("hidden");
  await expect.poll(async () => (await bar(page))?.state).toBe("paused");
  await setVisibility("visible");
  await expect.poll(async () => (await bar(page))?.state).toBe("running");
  await expectCruise(page, true);
});

test("manual choice, up, down and Escape stop the cruise", async ({ page }) => {
  await openCockpit(page, desktop);
  const ways: [string, () => Promise<unknown>, string][] = [
    ["tab", () => tab(page, "narzedzia").click(), "narzedzia"],
    ["the same tab", () => tab(page, "narzedzia").click(), "narzedzia"],
    ["arrow", () => tab(page, "narzedzia").press("ArrowDown"), "pomoc"],
    ["up", () => key(page, "up").click(), "narzedzia"],
    ["down", () => key(page, "down").click(), "pomoc"],
    ["address", () => page.evaluate(() => void (location.hash = "#wayfold")), "wayfold"],
    ["Escape", () => page.keyboard.press("Escape"), "wayfold"],
    ["the key again", () => key(page, "cruise").click(), "wayfold"],
  ];
  for (const [name, choose, section] of ways) {
    await test.step(name, async () => {
      await key(page, "cruise").click();
      await expectCruise(page, true);
      await choose();
      await expectCruise(page, false);
      await expect(status(page)).toHaveText("Tempomat wyłączony");
      await expectSection(page, section);
      expect(await bar(page)).toBeNull();
    });
  }
});

/** The path of the center dashes in a few moments, so a moving road gives different ones. */
async function dashes(page: Page) {
  const path = page.locator("[data-world] .road-dashes");
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    seen.add((await path.getAttribute("d")) ?? "");
    await page.waitForTimeout(80);
  }
  return seen.size;
}

test("the road moves only during the cruise", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.evaluate(() => {
    const scope = window as unknown as { frames: number };
    scope.frames = 0;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      scope.frames++;
      return request(callback);
    };
  });
  const frames = () => page.evaluate(() => (window as unknown as { frames: number }).frames);
  await page.waitForTimeout(1200);
  expect(await dashes(page)).toBe(1);
  await key(page, "cruise").click();
  await page.waitForTimeout(200);
  expect(await dashes(page)).toBeGreaterThan(2);
  await key(page, "cruise").click();
  // It slows down first, then nothing runs any more.
  await page.waitForTimeout(2500);
  expect(await dashes(page)).toBe(1);
  const before = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBe(before);
});

test("reduced motion: cruise runs, road stands still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCockpit(page, desktop);
  await key(page, "cruise").click();
  await page.mouse.move(800, 300);
  expect((await bar(page))?.seconds).toBeGreaterThanOrEqual(5);
  expect(await dashes(page)).toBe(1);
  await finishBar(page);
  await expectSection(page, "doswiadczenie");
  await expectCruise(page, true);
});

test("the road layout stops the cruise and brings the headline back", async ({ page }) => {
  await openCockpit(page, desktop);
  await key(page, "peaks").click();
  await key(page, "cruise").click();
  await page.setViewportSize({ width: 1000, height: 800 });
  for (const element of await headline(page).all()) await expect(element).toBeVisible();
  await expect(key(page, "cruise")).toHaveAttribute("aria-pressed", "false");
  await expect(key(page, "peaks")).toHaveAttribute("aria-pressed", "false");
  await page.setViewportSize(desktop);
  expect(await bar(page)).toBeNull();
  await expectSection(page, "wayfold");
});

/**
 * Every text the HUD can show on this page: the names of the keys (OK with the main link of each card) and what
 * they say when used. Each one is put on the HUD in turn and must stay inside the window, clear of the screen.
 */
const hudFits = (page: Page, root: string) =>
  page.evaluate((selector) => {
    const scope = document.querySelector(selector) as HTMLElement;
    const display = scope.querySelector("[data-hud]") as HTMLElement;
    const hintText = display.querySelector("[data-hud-hint]") as HTMLElement;
    const keys = [...scope.querySelectorAll<HTMLElement>("[data-key]")];
    const links = [...document.querySelectorAll("[data-section] [data-primary]")].map((link) => link.textContent ?? "");
    const address = keys.find((key) => key.dataset["address"])?.dataset["address"] ?? "";
    const texts = keys.flatMap((key) => {
      const words = ["open", "contact", "opening", "on", "off", "end", "copied"].flatMap(
        (name) => key.dataset[name] ?? [],
      );
      return [key.getAttribute("aria-label") ?? "", ...words].flatMap((text) =>
        text.includes("{}") ? [...links, address].map((part) => text.replace("{}", part.trim())) : [text],
      );
    });
    const screen = scope.querySelector(".screen")?.getBoundingClientRect();
    display.toggleAttribute("data-on", true);
    const bad = texts.filter((text) => {
      hintText.textContent = text;
      const { left, right, top, bottom } = display.getBoundingClientRect();
      const onScreen =
        screen && left < screen.right && screen.left < right && top < screen.bottom && screen.top < bottom;
      return left < 0 || right > innerWidth || top < 0 || bottom > innerHeight || onScreen;
    });
    return { count: texts.length, bad };
  }, root);

for (const home of ["/", "/en/"]) {
  test(`every HUD text fits on the windscreen (${home}, cockpit and phone)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCockpit(page, { width: 1280, height: 700 }, home);
    const cockpit = await hudFits(page, "[data-dashboard]");
    expect(cockpit.count).toBeGreaterThan(10);
    expect(cockpit.bad).toEqual([]);

    await openCockpit(page, { width: 390, height: 844 }, home);
    const phone = await hudFits(page, ".road-car");
    expect(phone.count).toBeGreaterThan(3);
    expect(phone.bad).toEqual([]);
  });
}
