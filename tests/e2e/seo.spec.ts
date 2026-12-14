import { type APIRequestContext, type Page, expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const site = "https://jakubsoboczynski.pl";

/** An address the site does not have, so the server answers with the 404 page. */
const missing = "/nie-ma-takiej-strony/";

type Lang = "pl" | "en";

/** The title and description a page renders: the frontmatter of its file in src/data/page/{lang}. */
function pageMeta(lang: Lang, file: string) {
  const source = readFileSync(new URL(`../../src/data/page/${lang}/${file}.mdx`, import.meta.url), "utf8");
  const field = (name: string) => {
    const value = source.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1]?.replace(/^"(.*)"$/, "$1");
    if (!value) throw new Error(`${lang}/${file}.mdx has no ${name}`);
    return value;
  };
  return { title: field("title"), description: field("description") };
}

/** The pages on the new layout in both languages, with their data file and share image. */
const pages: { path: string; lang: Lang; file: string; image: string }[] = (["pl", "en"] as const).flatMap((lang) => {
  const prefix = lang === "pl" ? "" : "/en";
  return [
    { path: `${prefix}/`, lang, file: "index", image: `/og/${lang}/default.png` },
    { path: `${prefix}/wayfold/`, lang, file: "wayfold", image: `/og/${lang}/wayfold.png` },
    { path: `${prefix}/projekty/`, lang, file: "projekty", image: `/og/${lang}/default.png` },
    { path: `${prefix}/o-mnie/`, lang, file: "o-mnie", image: `/og/${lang}/default.png` },
    { path: `${prefix}/uses/`, lang, file: "uses", image: `/og/${lang}/default.png` },
  ];
});

/** The same page in the other language: Polish without a prefix, English under /en/. */
const polishPath = (path: string) => path.replace(/^\/en\//, "/");
const englishPath = (path: string) => `/en${polishPath(path)}`;

/** The job title in the structured data, from the approved copy of each language. */
const jobTitles = { pl: "Programista aplikacji webowych i mobilnych", en: "Web and mobile app developer" };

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
  for (const { path, lang, file, image } of pages) {
    test(`${path} has its title, description, links and share image`, async ({ page, request }) => {
      const { title, description } = pageMeta(lang, file);
      await page.goto(path);

      await expect(page).toHaveTitle(title);
      expect(await meta(page, 'meta[name="description"]')).toBe(description);
      expect(await meta(page, 'meta[property="og:title"]')).toBe(title);
      expect(await meta(page, 'meta[property="og:description"]')).toBe(description);

      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${site}${path}`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const alternates = await page
        .locator('link[rel="alternate"][hreflang]')
        .evaluateAll((links) => links.map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")]));
      expect(alternates).toEqual([
        ["pl", `${site}${polishPath(path)}`],
        ["en", `${site}${englishPath(path)}`],
        ["x-default", `${site}${polishPath(path)}`],
      ]);
      // Every alternate is a page of the site.
      for (const [, href] of alternates) {
        const local = new URL(href ?? "").pathname;
        expect((await request.get(local)).status(), local).toBe(200);
      }

      expect(await meta(page, 'meta[property="og:image"]')).toBe(`${site}${image}`);
      expect(await meta(page, 'meta[name="twitter:image"]')).toBe(`${site}${image}`);
      expect(await meta(page, 'meta[property="og:image:width"]')).toBe("1200");
      expect(await meta(page, 'meta[property="og:image:height"]')).toBe("630");
      expect(await pngSize(request, image)).toEqual({ width: 1200, height: 630 });
    });
  }

  // The English 404 page is served from /en/ by Cloudflare (deployed.spec.ts); `astro preview` serves it here.
  for (const { lang, path } of [
    { lang: "pl", path: missing },
    { lang: "en", path: "/en/404/" },
  ] as const) {
    test(`the ${lang} 404 page has its title, description and the general share image`, async ({ page, request }) => {
      const { title, description } = pageMeta(lang, "404");
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page).toHaveTitle(title);
      expect(await meta(page, 'meta[name="description"]')).toBe(description);
      expect(await meta(page, 'meta[property="og:image"]')).toBe(`${site}/og/${lang}/default.png`);
      // Its alternates are the 404 pages themselves, which the server answers with 200 at their own address.
      const alternates = await page
        .locator('link[rel="alternate"][hreflang]')
        .evaluateAll((links) => links.map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")]));
      expect(alternates.map(([hreflang]) => hreflang)).toEqual(["pl", "en", "x-default"]);
      for (const [hreflang, href] of alternates) {
        const response = await request.get(new URL(href ?? "").pathname);
        expect(response.status(), href ?? "").toBe(200);
        expect(await response.text(), href ?? "").toMatch(
          new RegExp(`<html lang="?${hreflang === "en" ? "en" : "pl"}\\b`),
        );
      }
    });
  }

  test("structured data names the person and the page", async ({ page }) => {
    for (const { path, lang, file } of pages) {
      await page.goto(path);
      const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(scripts, path).toHaveLength(1);
      const graph = (JSON.parse(scripts[0]!) as { "@graph": Record<string, unknown>[] })["@graph"];
      const person = graph.find((node) => node["@type"] === "Person");
      expect(person?.["jobTitle"], path).toBe(jobTitles[lang]);
      expect(person?.["name"]).toBe("Jakub Soboczyński");
      const webPage = graph.find((node) => node["@type"] === "WebPage");
      expect(webPage).toMatchObject({ url: `${site}${path}`, name: pageMeta(lang, file).title, inLanguage: lang });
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

  test("the sitemap lists every page in both languages and not the 404 page", async ({ request }) => {
    const index = await (await request.get("/sitemap-index.xml")).text();
    const maps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url!).pathname);
    const paths = (await Promise.all(maps.map(async (map) => (await request.get(map)).text())))
      .flatMap((xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)])
      .map(([, url]) => new URL(url!).pathname);
    expect([...paths].sort()).toEqual(pages.map(({ path }) => path).sort());
    // Each Polish page has its English one and the other way round.
    for (const path of paths) {
      expect(paths, path).toContain(path.startsWith("/en/") ? polishPath(path) : englishPath(path));
    }
    expect(paths.filter((path) => path.includes("404"))).toEqual([]);
  });

  test("llms.txt lists every page in both languages, and each of its addresses on the site answers", async ({
    request,
  }) => {
    const text = await (await request.get("/llms.txt")).text();
    expect(text).toContain("> Programista, który buduje aplikacje webowe i mobilne od pierwszego ekranu po wdrożenie.");
    expect(text).toContain("A developer who builds web and mobile apps from the first screen to launch.");
    expect(text).toContain("\n## Optional\n");
    const paths = [...text.matchAll(/\]\((https:\/\/jakubsoboczynski\.pl[^)\s]*)\)/g)].map(
      ([, url]) => new URL(url!).pathname,
    );
    for (const { path } of pages) expect(paths).toContain(path);
    for (const path of paths) expect((await request.get(path)).status(), path).toBe(200);
  });
});
