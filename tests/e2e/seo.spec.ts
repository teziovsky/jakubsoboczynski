import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const site = "https://jakubsoboczynski.pl";

/** An address the site does not have, so the server answers with the 404 page. */
const missing = "/nie-ma-takiej-strony/";

/** The title and description a page renders: the frontmatter of its file in src/data/page/pl. */
function pageMeta(file: string) {
  const source = readFileSync(new URL(`../../src/data/page/pl/${file}.mdx`, import.meta.url), "utf8");
  const field = (name: string) => {
    const value = source.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1];
    if (!value) throw new Error(`${file}.mdx has no ${name}`);
    return value;
  };
  return { title: field("title"), description: field("description") };
}

/** The Polish pages on the new layout, with their data file and share image. */
const pages = [
  { path: "/", file: "index", image: "/og/pl/default.png" },
  { path: "/wayfold/", file: "wayfold", image: "/og/pl/wayfold.png" },
  { path: "/projekty/", file: "projekty", image: "/og/pl/default.png" },
  { path: "/o-mnie/", file: "o-mnie", image: "/og/pl/default.png" },
  { path: "/uses/", file: "uses", image: "/og/pl/default.png" },
];

const meta = (page: Page, selector: string) => page.locator(selector).getAttribute("content");

/** Width and height from the IHDR chunk, which every PNG starts with. */
async function pngSize(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  expect(response.status(), path).toBe(200);
  const bytes = await response.body();
  expect(bytes.subarray(1, 4).toString(), `${path} is a PNG`).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test.describe("page metadata", () => {
  for (const { path, file, image } of pages) {
    test(`${path} has its title, description, links and share image`, async ({ page, request }) => {
      const { title, description } = pageMeta(file);
      await page.goto(path);

      await expect(page).toHaveTitle(title);
      expect(await meta(page, 'meta[name="description"]')).toBe(description);
      expect(await meta(page, 'meta[property="og:title"]')).toBe(title);
      expect(await meta(page, 'meta[property="og:description"]')).toBe(description);

      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${site}${path}`);
      const english = path === "/" ? "/en/" : `/en${path}`;
      const alternates = await page
        .locator('link[rel="alternate"][hreflang]')
        .evaluateAll((links) => links.map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")]));
      expect(alternates).toEqual([
        ["pl", `${site}${path}`],
        ["en", `${site}${english}`],
        ["x-default", `${site}${path}`],
      ]);

      expect(await meta(page, 'meta[property="og:image"]')).toBe(`${site}${image}`);
      expect(await meta(page, 'meta[name="twitter:image"]')).toBe(`${site}${image}`);
      expect(await meta(page, 'meta[property="og:image:width"]')).toBe("1200");
      expect(await meta(page, 'meta[property="og:image:height"]')).toBe("630");
      expect(await pngSize(request, image)).toEqual({ width: 1200, height: 630 });
    });
  }

  test("the 404 page has its title, description and the general share image", async ({ page }) => {
    const { title, description } = pageMeta("404");
    await page.goto(missing);
    await expect(page).toHaveTitle(title);
    expect(await meta(page, 'meta[name="description"]')).toBe(description);
    expect(await meta(page, 'meta[property="og:image"]')).toBe(`${site}/og/pl/default.png`);
  });

  test("structured data names the person and the page", async ({ page }) => {
    for (const { path, file } of pages) {
      await page.goto(path);
      const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(scripts, path).toHaveLength(1);
      const graph = (JSON.parse(scripts[0]!) as { "@graph": Record<string, unknown>[] })["@graph"];
      const person = graph.find((node) => node["@type"] === "Person");
      expect(person?.["jobTitle"], path).toBe("Programista aplikacji webowych i mobilnych");
      expect(person?.["name"]).toBe("Jakub Soboczyński");
      const webPage = graph.find((node) => node["@type"] === "WebPage");
      expect(webPage).toMatchObject({ url: `${site}${path}`, name: pageMeta(file).title, inLanguage: "pl" });
    }
  });

  test("icons: one SVG for both themes, a 32 px PNG and a home screen icon", async ({ page }) => {
    await page.goto("/");
    const icons = await page
      .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
      .evaluateAll((links) =>
        links.map((link) => [link.getAttribute("rel"), link.getAttribute("href"), link.getAttribute("sizes")]),
      );
    expect(icons).toEqual([
      ["icon", "/favicon-32.png", "32x32"],
      ["icon", "/favicon.svg", null],
      ["apple-touch-icon", "/apple-touch-icon.png", null],
    ]);
  });
});

// Plain files: the same in every browser, so one is enough.
test.describe("files for search engines and AI chats", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "browser-independent");

  test("the favicon picks its colours from the system theme", async ({ page }) => {
    // The mark is dark on a light tab bar and light on a dark one, like the logo on the page (tokens.css --lg*).
    const stops = { light: ["#10151b", "#252d37", "#5f6a76"], dark: ["#ffffff", "#cfd5df", "#6b7482"] };
    for (const [colorScheme, [a, b, c]] of Object.entries(stops)) {
      await page.emulateMedia({ colorScheme: colorScheme as "light" | "dark" });
      expect((await page.goto("/favicon.svg"))?.status()).toBe(200);
      const colours = await page.locator("stop").evaluateAll((elements) =>
        elements.map((stop) => {
          const rgb = getComputedStyle(stop).stopColor.match(/\d+/g)!.slice(0, 3).map(Number);
          return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
        }),
      );
      // Stem: top, middle, bottom; hook: left, middle, right.
      expect(colours, colorScheme).toEqual([a, b, c, a, a, b]);
    }
  });

  test("the PNG icons have their sizes", async ({ request }) => {
    expect(await pngSize(request, "/favicon-32.png")).toEqual({ width: 32, height: 32 });
    expect(await pngSize(request, "/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
  });

  test("the sitemap lists the new pages and not the 404 page", async ({ request }) => {
    const index = await (await request.get("/sitemap-index.xml")).text();
    const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url!).pathname);
    const urls = (await Promise.all(maps.map(async (map) => (await request.get(map)).text())))
      .flatMap((xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)])
      .map(([, url]) => url);
    expect(urls).toContain(`${site}/wayfold/`);
    expect(urls).toContain(`${site}/o-mnie/`);
    expect(urls.filter((url) => url!.includes("404"))).toEqual([]);
  });

  test("llms.txt lists every Polish page, and each of its addresses on the site answers", async ({ request }) => {
    const text = await (await request.get("/llms.txt")).text();
    expect(text).toContain("> Programista, który buduje aplikacje webowe i mobilne od pierwszego ekranu po wdrożenie.");
    const paths = [...text.matchAll(/\]\((https:\/\/jakubsoboczynski\.pl[^)\s]*)\)/g)].map(
      ([, url]) => new URL(url!).pathname,
    );
    for (const { path } of pages) expect(paths).toContain(path);
    for (const path of paths) expect((await request.get(path)).status(), path).toBe(200);
  });
});
