import { expect, test } from "@playwright/test";

import { phonePeaks, widePeaks } from "../../src/lib/peaks";

/** The English pages; `astro preview` serves the English 404 page at its own address. */
const pages = ["/en/", "/en/wayfold/", "/en/projekty/", "/en/o-mnie/", "/en/uses/", "/en/404/"];

/** Names that keep their Polish letters in English: the author's and the peaks on the panorama. */
const names = ["Jakub Soboczyński", ...new Set([...widePeaks, ...phonePeaks].map(({ name }) => name))];
const polishLetter = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g;

// The served markup: the same in every browser.
test.skip(({ browserName }) => browserName !== "chromium", "browser-independent");

for (const path of pages) {
  test(`${path} has no Polish letters outside the names`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    let html = await response.text();
    expect(html).toMatch(/<html lang="?en\b/);
    for (const name of names) html = html.replaceAll(name, "");
    // Each Polish letter with some markup around it, to find where it came from.
    const found = [...html.matchAll(polishLetter)].map(({ index }) => html.slice(Math.max(0, index - 40), index + 20));
    expect(found).toEqual([]);
  });
}

test("the theme keys are named in English", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/");
  await expect(page.locator("[data-dashboard]").getByRole("button", { name: "Dark mode" })).toBeVisible();
  await page.goto("/en/uses/");
  await expect(page.locator("header").getByRole("button", { name: "Dark mode" })).toBeVisible();
});
