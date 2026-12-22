import { type Page, expect, test } from "@playwright/test";

import { openCockpit } from "./helpers/cockpit";

const desktop = { width: 1440, height: 900 };
const road = { width: 1024, height: 768 };

type Motion = {
  angle: number;
  shift: number;
  maxAngle: number;
  minAngle: number;
  maxShift: number;
  minShift: number;
  /** The largest difference seen between the angle of the wheel and that of its keys. */
  skew: number;
  /** Frames seen since the recorder started. */
  frames: number;
  /** ms from the first frame that moved to the first one back at rest. */
  movedFor: number;
};

/**
 * Watches the wheel, its keys and the world on every frame: the angle of the wheel in degrees from its computed
 * transform, and how far the worlds are moved sideways (the larger of the two, by sign).
 */
async function record(page: Page) {
  await page.evaluate(() => {
    const matrix = (element: Element) => {
      const { transform } = getComputedStyle(element);
      return transform === "none" ? new DOMMatrix() : new DOMMatrix(transform);
    };
    const angle = (element: Element) => {
      const { a, b } = matrix(element);
      return (Math.atan2(b, a) * 180) / Math.PI;
    };
    const wheel = document.querySelector("[data-dashboard] svg[data-steer]") as Element;
    const keys = document.querySelector("[data-dashboard] .keys[data-steer]") as Element;
    const worlds = [...document.querySelectorAll("[data-dashboard] [data-world]")];
    const motion = {
      angle: 0,
      shift: 0,
      maxAngle: 0,
      minAngle: 0,
      maxShift: 0,
      minShift: 0,
      skew: 0,
      frames: 0,
      movedFor: 0,
    };
    let movedAt = 0;
    const frame = (time: number) => {
      motion.angle = angle(wheel);
      motion.skew = Math.max(motion.skew, Math.abs(motion.angle - angle(keys)));
      const shifts = worlds.map((world) => matrix(world).e);
      motion.shift = shifts.reduce((far, shift) => (Math.abs(shift) > Math.abs(far) ? shift : far), 0);
      motion.maxAngle = Math.max(motion.maxAngle, motion.angle);
      motion.minAngle = Math.min(motion.minAngle, motion.angle);
      motion.maxShift = Math.max(motion.maxShift, ...shifts);
      motion.minShift = Math.min(motion.minShift, ...shifts);
      const moving = motion.angle !== 0 || shifts.some((shift) => shift !== 0);
      if (moving && !movedAt) movedAt = time;
      if (!moving && movedAt && !motion.movedFor) motion.movedFor = time - movedAt;
      motion.frames++;
      requestAnimationFrame(frame);
    };
    (window as unknown as { motion: Motion }).motion = motion;
    requestAnimationFrame(frame);
  });
}

const motion = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { motion: Motion }).motion }));

/** The inline transforms left on the wheel, its keys and the worlds; at rest there are none. */
const inlineTransforms = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement | SVGElement>("[data-steer], [data-world]")]
      .map((element) => element.style.transform)
      .filter((transform) => transform !== ""),
  );

/** A swipe of 60 px every 16 ms for `ms`, over the windscreen. */
const swipe = (page: Page, ms: number) =>
  page.evaluate(
    (duration) =>
      new Promise<void>((resolve) => {
        const target = document.elementFromPoint(720, 300) ?? document.body;
        const start = performance.now();
        const push = () => {
          target.dispatchEvent(new WheelEvent("wheel", { deltaX: 60, bubbles: true }));
          if (performance.now() - start < duration) setTimeout(push, 16);
          else resolve();
        };
        push();
      }),
    ms,
  );

/** Waits until the recorder has seen `count` more frames: long enough for any turn to show. */
async function frames(page: Page, count: number) {
  const start = (await motion(page)).frames;
  await expect.poll(async () => (await motion(page)).frames - start).toBeGreaterThanOrEqual(count);
}

/** Scrolls over the windscreen, away from the keys and the tabs. */
async function scroll(page: Page, deltaX: number, deltaY = 0) {
  await page.mouse.move(720, 300);
  await page.mouse.wheel(deltaX, deltaY);
}

const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`);
const expectSection = (page: Page, id: string) => expect(tab(page, id)).toHaveAttribute("aria-selected", "true");

test("a sideways scroll turns the wheel and the world a little, and both come back", async ({ page }) => {
  await openCockpit(page, desktop);
  expect(await page.locator("[data-dashboard] :is([data-steer], [data-world])").count()).toBeGreaterThanOrEqual(3);
  expect(await inlineTransforms(page)).toEqual([]);
  await record(page);
  await scroll(page, 120);
  await expect.poll(async () => (await motion(page)).movedFor, { timeout: 3000 }).toBeGreaterThan(0);
  const result = await motion(page);
  // To the right, clockwise, the keys with the wheel, and the scenery slides left by a few px.
  expect(result.maxAngle).toBeGreaterThan(3);
  expect(result.minAngle).toBeGreaterThan(-1);
  expect(result.skew).toBeLessThan(0.01);
  expect(result.minShift).toBeLessThan(-0.5);
  expect(result.minShift).toBeGreaterThanOrEqual(-12);
  expect(result.maxShift).toBeLessThan(0.5);
  // Back within a second, and straight.
  expect(result.movedFor).toBeLessThan(1100);
  expect(result.angle).toBe(0);
  expect(result.shift).toBe(0);
  // Nothing left on the elements once still.
  expect(await inlineTransforms(page)).toEqual([]);
  // Decorative: the card, the HUD and the focus stay as they were.
  await expectSection(page, "wayfold");
  for (const text of await page.locator("[role=status]").allTextContents()) expect(text).toBe("");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

/** What the browser is told to keep ready for the wheel and its keys. */
const layers = (page: Page) =>
  page
    .locator("[data-dashboard] [data-steer]")
    .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).willChange));

test("the wheel and its keys get a layer of their own only while they turn", async ({ page }) => {
  await openCockpit(page, desktop);
  expect(await layers(page)).toEqual(["auto", "auto"]);
  await record(page);
  const swiping = swipe(page, 300);
  await expect.poll(() => layers(page)).toEqual(["transform", "transform"]);
  await swiping;
  await expect.poll(async () => (await motion(page)).movedFor, { timeout: 3000 }).toBeGreaterThan(0);
  expect(await layers(page)).toEqual(["auto", "auto"]);
});

test("a scroll to the left turns the other way", async ({ page }) => {
  await openCockpit(page, desktop);
  await record(page);
  await scroll(page, -120);
  await expect.poll(async () => (await motion(page)).movedFor, { timeout: 3000 }).toBeGreaterThan(0);
  const result = await motion(page);
  expect(result.minAngle).toBeLessThan(-3);
  expect(result.maxAngle).toBeLessThan(1);
  expect(result.skew).toBeLessThan(0.01);
  expect(result.maxShift).toBeGreaterThan(0.5);
});

/** The centre of a box. */
type Point = { x: number; y: number };

/** Where the OK key is, and the angle of the keys from their computed transform. */
const okKey = (page: Page) =>
  page.evaluate(() => {
    const { left, top, width, height } = (
      document.querySelector('[data-dashboard] [data-key="ok"]') as Element
    ).getBoundingClientRect();
    const { transform } = getComputedStyle(document.querySelector("[data-dashboard] .keys") as Element);
    const { a, b } = transform === "none" ? new DOMMatrix() : new DOMMatrix(transform);
    return { centre: { x: left + width / 2, y: top + height / 2 }, angle: (Math.atan2(b, a) * 180) / Math.PI };
  });

test("a long sideways scroll turns 25 degrees at most, the keys with the wheel, and nothing else", async ({ page }) => {
  await openCockpit(page, desktop);
  await record(page);
  const watched = [
    "[data-dashboard] [data-hud]",
    '[data-tab="wayfold"]',
    ".screen",
    "h1",
    ".theme-key",
    ".language-key",
  ];
  const boxes = () =>
    page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const { x, y, width, height } = (document.querySelector(selector) as Element).getBoundingClientRect();
          return { selector, x, y, width, height };
        }),
      watched,
    );
  const still = await boxes();
  // The centre of the wheel: (300, 845) in its viewBox of 620 x 375 units that starts at y 560.
  const hub = await page.evaluate(() => {
    const { left, top, width } = (
      document.querySelector("[data-dashboard] svg[data-steer]") as Element
    ).getBoundingClientRect();
    return { x: left + (300 * width) / 620, y: top + (285 * width) / 620 };
  });
  const ok = (await okKey(page)).centre;
  await swipe(page, 600);
  const turned = await motion(page);
  expect(turned.angle).toBeGreaterThan(15);
  expect(turned.maxAngle).toBeLessThanOrEqual(25);
  expect(turned.minShift).toBeGreaterThanOrEqual(-12);
  expect(turned.skew).toBeLessThan(0.01);
  // The OK key went round the centre of the wheel by the angle of the turn.
  const now = await okKey(page);
  expect(now.angle).toBeGreaterThan(15);
  const radians = (now.angle * Math.PI) / 180;
  const expected: Point = {
    x: hub.x + (ok.x - hub.x) * Math.cos(radians) - (ok.y - hub.y) * Math.sin(radians),
    y: hub.y + (ok.x - hub.x) * Math.sin(radians) + (ok.y - hub.y) * Math.cos(radians),
  };
  expect(Math.hypot(now.centre.x - expected.x, now.centre.y - expected.y)).toBeLessThan(1.5);
  const moved = await boxes();
  for (const [index, box] of still.entries()) expect.soft(moved[index], box.selector).toEqual(box);
  await expectSection(page, "wayfold");
  await expect.poll(async () => (await motion(page)).movedFor, { timeout: 3000 }).toBeGreaterThan(0);
  expect((await motion(page)).angle).toBe(0);
  expect(await inlineTransforms(page)).toEqual([]);
});

test("over something that scrolls sideways itself, the wheel stays", async ({ page }) => {
  await openCockpit(page, desktop);
  // A strip wider than its box over the windscreen, as a row of pictures would be.
  await page.evaluate(() => {
    const strip = document.createElement("div");
    strip.id = "strip";
    strip.style.cssText = "position:fixed;left:600px;top:250px;width:240px;height:100px;overflow-x:auto;z-index:9";
    strip.innerHTML = '<div style="width:900px;height:80px"></div>';
    document.body.append(strip);
  });
  await record(page);
  await scroll(page, 120);
  await expect.poll(() => page.evaluate(() => document.getElementById("strip")?.scrollLeft)).toBe(120);
  await frames(page, 30);
  const result = await motion(page);
  expect([result.maxAngle, result.minAngle, result.maxShift, result.minShift, result.skew]).toEqual([0, 0, 0, 0, 0]);
});

test("with reduced motion nothing turns", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCockpit(page, desktop);
  await record(page);
  await scroll(page, 120);
  await scroll(page, 120);
  await frames(page, 30);
  const result = await motion(page);
  expect([result.maxAngle, result.minAngle, result.maxShift, result.minShift, result.skew]).toEqual([0, 0, 0, 0, 0]);
});

test("an upward or downward scroll still moves one card and does not turn the wheel", async ({ page }) => {
  await openCockpit(page, desktop);
  await record(page);
  // Diagonal, but mostly down: a card, no turn.
  await scroll(page, 40, 120);
  await expectSection(page, "doswiadczenie");
  await frames(page, 30);
  let result = await motion(page);
  expect([result.maxAngle, result.minAngle, result.maxShift, result.minShift, result.skew]).toEqual([0, 0, 0, 0, 0]);
  // Diagonal, but mostly sideways: a turn, no card.
  await scroll(page, 120, 40);
  await expect.poll(async () => (await motion(page)).maxAngle).toBeGreaterThan(3);
  await expectSection(page, "doswiadczenie");
  await expect.poll(async () => (await motion(page)).movedFor, { timeout: 3000 }).toBeGreaterThan(0);
  result = await motion(page);
  expect(result.angle).toBe(0);
});

const overscrollX = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorX);

test("a sideways swipe does not go back a page in the cockpit, elsewhere it still does", async ({ page }) => {
  await openCockpit(page, desktop);
  expect(await overscrollX(page)).toBe("none");
  await openCockpit(page, road);
  expect(await overscrollX(page)).toBe("auto");
  await openCockpit(page, desktop, "/o-mnie/");
  expect(await overscrollX(page)).toBe("auto");
});

test("a window made narrower than 80em in the middle of a turn leaves nothing turned", async ({ page }) => {
  await openCockpit(page, desktop);
  // Sideways scrolling goes on until the window has changed, so the wheel cannot have sprung back by itself.
  await page.evaluate(() => {
    const target = document.elementFromPoint(720, 300) ?? document.body;
    const push = () => target.dispatchEvent(new WheelEvent("wheel", { deltaX: 60, bubbles: true }));
    (window as unknown as { steering: ReturnType<typeof setInterval> }).steering = setInterval(push, 16);
  });
  await expect.poll(() => inlineTransforms(page)).not.toEqual([]);
  // The road layout: the cockpit and its wheel are gone, and nothing may stay turned for when they come back.
  await page.setViewportSize(road);
  await page.evaluate(() =>
    clearInterval((window as unknown as { steering: ReturnType<typeof setInterval> }).steering),
  );
  await expect.poll(() => inlineTransforms(page), { timeout: 300 }).toEqual([]);
  await page.setViewportSize(desktop);
  await expect.poll(() => inlineTransforms(page)).toEqual([]);
});
