import { type Page, expect, test } from "@playwright/test";

import { openCockpit } from "./helpers/cockpit";

const desktop = { width: 1440, height: 900 };
const road = { width: 1024, height: 768 };

const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`);
const status = (page: Page) => page.getByRole("status");
const expectSection = (page: Page, id: string) => expect(tab(page, id)).toHaveAttribute("aria-selected", "true");
const cruiseKey = (page: Page) => page.locator('[data-dashboard] [data-key="cruise"]');

/** Keeps count of the wheel listeners on the page, in `window.wheelListeners()`. */
async function countWheelListeners(page: Page) {
  await page.addInitScript(() => {
    const live = new Set<unknown>();
    const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === "wheel") live.add(listener);
      add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (type === "wheel") live.delete(listener);
      remove.call(this, type, listener, options);
    };
    (window as unknown as { wheelListeners: () => number }).wheelListeners = () => live.size;
  });
}
const wheelListeners = (page: Page) =>
  page.evaluate(() => (window as unknown as { wheelListeners: () => number }).wheelListeners());

/** Turns the wheel over the windscreen, away from the keys and the tabs. */
async function wheel(page: Page, deltaY: number) {
  await page.mouse.move(720, 300);
  await page.mouse.wheel(0, deltaY);
}

/** Several notches in one go, faster than the cooldown, whatever the speed of the test. */
const burst = (page: Page, count: number) =>
  page.evaluate((count) => {
    const target = document.elementFromPoint(720, 300) ?? document.body;
    for (let index = 0; index < count; index++)
      target.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true }));
  }, count);

test("the wheel moves to the next card and says which", async ({ page }) => {
  await openCockpit(page, desktop);
  await expectSection(page, "wayfold");
  await wheel(page, 120);
  await expectSection(page, "doswiadczenie");
  await expect(status(page)).toHaveText("Doświadczenie");
  // A new gesture after a pause goes on, and up goes back.
  await page.waitForTimeout(700);
  await wheel(page, -120);
  await expectSection(page, "wayfold");
  await expect(status(page)).toHaveText("Wayfold");
});

test("quick notches move only one card", async ({ page }) => {
  await openCockpit(page, desktop);
  await burst(page, 6);
  await expectSection(page, "doswiadczenie");
  await page.waitForTimeout(300);
  await expectSection(page, "doswiadczenie");
});

/** Notches `every` ms apart for `duration` ms, as a wheel turned on and on, over the point (x, y). */
const turnOn = (page: Page, every: number, duration: number, x: number, y: number) =>
  page.evaluate(
    ({ every, duration, x, y }) =>
      new Promise<void>((resolve) => {
        const start = performance.now();
        const notch = () => {
          (document.elementFromPoint(x, y) ?? document.body).dispatchEvent(
            new WheelEvent("wheel", { deltaY: 100, bubbles: true }),
          );
          if (performance.now() - start < duration) setTimeout(notch, every);
          else resolve();
        };
        notch();
      }),
    { every, duration, x, y },
  );

/** The id of the chosen card. */
const chosen = (page: Page) =>
  page.locator("[data-tab][aria-selected=true]").evaluate((tab) => (tab as HTMLElement).dataset["tab"]);

for (const [where, point] of [
  ["over the windscreen", { x: 720, y: 300 }],
  ["over the screen", { x: 1100, y: 700 }],
] as const) {
  test(`the wheel keeps working while it keeps turning, ${where}`, async ({ page }) => {
    await openCockpit(page, desktop);
    // No pause and no click in between: every notch 120 ms after the last one for 1.3 s.
    await turnOn(page, 120, 1300, point.x, point.y);
    // A move at once and one per cooldown after it: two or three cards on.
    expect(["narzedzia", "pomoc"]).toContain(await chosen(page));
  });
}

test("focus in the card the wheel hides goes to the new tab", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.locator('[data-section="wayfold"] [data-primary]').focus();
  await wheel(page, 120);
  await expectSection(page, "doswiadczenie");
  await expect(tab(page, "doswiadczenie")).toBeFocused();
});

test("focus elsewhere stays where it is", async ({ page }) => {
  await openCockpit(page, desktop);
  await page.locator('[data-dashboard] [data-key="down"]').focus();
  await wheel(page, 120);
  await expectSection(page, "doswiadczenie");
  await expect(page.locator('[data-dashboard] [data-key="down"]')).toBeFocused();
});

test("a zoomed-in page pans instead of moving cards", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can set the pinch zoom from a test");
  await openCockpit(page, desktop);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await expect.poll(() => page.evaluate(() => visualViewport?.scale)).toBe(2);
  await burst(page, 1);
  await page.waitForTimeout(200);
  await expectSection(page, "wayfold");
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await expect.poll(() => page.evaluate(() => visualViewport?.scale)).toBe(1);
  await page.waitForTimeout(700);
  await burst(page, 1);
  await expectSection(page, "doswiadczenie");
});

test("the wheel stops at the first card", async ({ page }) => {
  await openCockpit(page, desktop);
  await wheel(page, -120);
  await page.waitForTimeout(200);
  await expectSection(page, "wayfold");
  await expect(status(page)).toHaveText("");
  // The wheel still works there, the other way.
  await page.waitForTimeout(700);
  await wheel(page, 120);
  await expectSection(page, "doswiadczenie");
});

test("the wheel stops at the last card", async ({ page }) => {
  await openCockpit(page, desktop, "/#kontakt");
  await expectSection(page, "kontakt");
  await wheel(page, 120);
  await page.waitForTimeout(200);
  await expectSection(page, "kontakt");
  await expect(status(page)).toHaveText("");
  await page.waitForTimeout(700);
  await wheel(page, -120);
  await expectSection(page, "pomoc");
});

test("the wheel stops the cruise like the keys do", async ({ page }) => {
  await openCockpit(page, desktop);
  await cruiseKey(page).click();
  await expect(cruiseKey(page)).toHaveAttribute("aria-pressed", "true");
  await wheel(page, 120);
  await expect(cruiseKey(page)).toHaveAttribute("aria-pressed", "false");
  await expectSection(page, "doswiadczenie");
  await expect(status(page)).toHaveText("Tempomat wyłączony");
});

test("on the road the wheel scrolls the page", async ({ page }) => {
  await countWheelListeners(page);
  // Too small for the cockpit, so this opens the road layout.
  await openCockpit(page, road);
  expect(await wheelListeners(page)).toBe(0);
  await expect(page.locator("[aria-selected=true]")).toHaveCount(0);
  await page.mouse.move(512, 400);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(page.locator("[aria-selected=true]")).toHaveCount(0);
  for (const text of await page.locator("[role=status]").allTextContents()) expect(text).toBe("");
});

test("the wheel follows the layout when the window changes", async ({ page }) => {
  await countWheelListeners(page);
  await openCockpit(page, desktop);
  expect(await wheelListeners(page)).toBe(1);
  await page.setViewportSize(road);
  await expect.poll(() => wheelListeners(page)).toBe(0);
  await page.setViewportSize(desktop);
  await expect.poll(() => wheelListeners(page)).toBe(1);
  await wheel(page, 120);
  await expectSection(page, "doswiadczenie");
});

test("on a subpage the wheel scrolls the page", async ({ page }) => {
  await countWheelListeners(page);
  await openCockpit(page, desktop, "/o-mnie/");
  expect(await wheelListeners(page)).toBe(0);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});
