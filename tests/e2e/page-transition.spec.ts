import { type Page, expect, test } from "@playwright/test";

type Drive = { names: string[]; header: boolean } | "none" | "skipped";
type Watched = Window & { drive?: Drive | undefined };

/** Records what the transition to each page runs: the animations of the old page, and whether the header stays apart. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const store = window as unknown as Watched;
    if (!("onpagereveal" in window)) store.drive = "none";
    addEventListener("pagereveal", (event) => {
      const transition = (event as Event & { viewTransition: ViewTransition | null }).viewTransition;
      store.drive = transition ? undefined : "none";
      transition?.ready.then(
        () => {
          const running = document.getAnimations().map((animation) => ({
            name: (animation as CSSAnimation).animationName,
            part: (animation.effect as KeyframeEffect | null)?.pseudoElement ?? "",
          }));
          store.drive = {
            names: running.filter(({ part }) => part === "::view-transition-old(root)").map(({ name }) => name),
            header: running.some(({ part }) => part.endsWith("(header)")),
          };
        },
        () => (store.drive = "skipped"),
      );
    });
  });

const drive = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => (window as unknown as Watched).drive)).toBeDefined();
  return page.evaluate(() => (window as unknown as Watched).drive);
};

for (const size of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`a link drives ahead, Back drives back (${size.width}x${size.height})`, async ({ page, browserName }) => {
    await page.setViewportSize(size);
    await watch(page);
    await page.goto("/");
    // The link to Wayfold in its section: on both layouts, and a click that starts the transition.
    await page.locator("#wayfold a.primary").click();
    await expect(page).toHaveURL("/wayfold/");
    const ahead = await drive(page);
    // Only for Firefox: Chrome once ran none, because the rule was in a style sheet, and a skip would hide that.
    test.skip(browserName === "firefox" && ahead === "none", "this Firefox has no view transitions between pages");
    expect(ahead).toEqual({ names: ["page-ahead"], header: true });

    await page.goBack();
    await expect(page).toHaveURL("/");
    const back = await drive(page);
    expect(back).toMatchObject({ names: ["page-behind"] });

    await page.goForward();
    await expect(page).toHaveURL("/wayfold/");
    expect(await drive(page)).toMatchObject({ names: ["page-ahead"] });
  });
}

test("with reduced motion pages change at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watch(page);
  await page.goto("/o-mnie/");
  await page.locator("header > nav").getByRole("link", { name: "Uses", exact: true }).click();
  await expect(page).toHaveURL("/uses/");
  expect(await drive(page)).toBe("none");
});
