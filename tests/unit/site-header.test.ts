import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { describe, expect, test } from "vitest";

import SiteHeader from "@/components/site/site-header.astro";
import { getLocalizedPath, sitePages } from "@/i18n/utils";

type Props = { lang?: "pl" | "en"; variant?: "home" | "subpage"; current?: "wayfold" | "projects" | "about" | "uses" };
type Anchor = { text: string; attrs: Record<string, string> };

async function render(path: string, props: Props = {}) {
  const container = await AstroContainer.create();
  return container.renderToString(SiteHeader, {
    props: { lang: "pl", ...props },
    request: new Request(`http://localhost${path}`),
  });
}

/** The links in a piece of markup, in order: the text and the attributes (no DOM in the unit tests). */
function anchors(html: string): Anchor[] {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes = "", inner = ""]) => ({
    text: inner.replace(/<[^>]*>/g, "").trim(),
    attrs: Object.fromEntries(
      [...attributes.matchAll(/([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map(([, name = "", ...value]) => [
        name,
        value.find((part) => part !== undefined) ?? "",
      ]),
    ),
  }));
}

const targets = (html: string) => anchors(html).map(({ text, attrs }) => [text, attrs["href"]]);
/** From the first occurrence of `start` up to the next `</nav>`. */
const part = (html: string, start: RegExp) => {
  const from = html.search(start);
  expect(from, `${start} is in the markup`).toBeGreaterThanOrEqual(0);
  return html.slice(from, html.indexOf("</nav>", from));
};
const menu = (html: string) => part(html, /<nav aria-label=(?:"Menu"|Menu)[\s>]/);
const headerNav = (html: string) => part(html, /<nav aria-label=(?:"Menu główne"|Menu główne)[\s>]/);

describe("subpage header", () => {
  test("current page is marked", async () => {
    const html = await render("/projekty/", { variant: "subpage", current: "projects" });
    const marked = anchors(html).filter(({ attrs }) => "aria-current" in attrs);
    // Once in the header, once in the menu.
    expect(marked.map(({ text }) => text)).toEqual(["Projekty", "Projekty"]);
    expect(marked.every(({ attrs }) => attrs["aria-current"] === "page")).toBe(true);
  });

  test("language link keeps the page", async () => {
    const html = await render("/projekty/", { variant: "subpage", current: "projects" });
    // Only the globe in the header: the menu has no language link.
    const languages = anchors(html).filter(({ attrs }) => "hreflang" in attrs);
    expect(languages).toHaveLength(1);
    const [globe] = languages;
    expect(globe?.attrs["href"]).toBe("/en/projekty/");
    expect(globe?.attrs["hreflang"]).toBe("en");
    expect(globe?.attrs["lang"]).toBe("en");
    // The globe shows no text, so it is named by the language.
    expect(globe?.attrs["aria-label"]).toBe("English");
    expect(getLocalizedPath("/en/projekty/", "pl")).toBe("/projekty/");
  });

  test("the menu has Wayfold, the contact and the pages; the header has the pages", async () => {
    const html = await render("/uses/", { variant: "subpage", current: "uses" });
    expect(targets(menu(html))).toEqual([
      ["Wayfold", "/wayfold/"],
      ["Kontakt", "#kontakt"],
      ["Projekty", "/projekty/"],
      ["O mnie", "/o-mnie/"],
      ["Uses", "/uses/"],
    ]);
    expect(targets(headerNav(html))).toEqual([
      ["Wayfold", "/wayfold/"],
      ["Projekty", "/projekty/"],
      ["O mnie", "/o-mnie/"],
      ["Uses", "/uses/"],
    ]);
    expect(html).toMatch(/data-variant="?subpage"?/);
  });
});

describe("home header", () => {
  test("the menu lists the five sections, then the pages", async () => {
    const html = await render("/");
    expect(targets(menu(html))).toEqual([
      ["Wayfold", "#wayfold"],
      ["Doświadczenie", "#doswiadczenie"],
      ["Narzędzia", "#narzedzia"],
      ["W czym mogę pomóc", "#pomoc"],
      ["Kontakt", "#kontakt"],
      ["Projekty", "/projekty/"],
      ["O mnie", "/o-mnie/"],
      ["Uses", "/uses/"],
    ]);
    expect(html).not.toContain("aria-current");
  });

  test("the header lists the same pages as on a subpage; the cockpit leaves out only the button", async () => {
    const html = await render("/");
    expect(targets(headerNav(html))).toEqual([
      ["Wayfold", "/wayfold/"],
      ["Projekty", "/projekty/"],
      ["O mnie", "/o-mnie/"],
      ["Uses", "/uses/"],
    ]);
    expect(anchors(headerNav(html)).filter(({ attrs }) => attrs["class"]?.includes("road-only"))).toEqual([]);
    expect(
      anchors(html).find(({ attrs }) => attrs["href"] === "#kontakt" && attrs["class"]?.includes("write")),
    ).toBeTruthy();
    expect(html).toMatch(/class="?write road-only"?/);
  });

  test("the menu is a native popover that two buttons control", async () => {
    const html = await render("/");
    expect(html).toMatch(/<div id="?visor-menu"?[^>]*\bpopover\b/);
    const controls = [...html.matchAll(/<button\b[^>]*popovertarget="?visor-menu"?[^>]*>/g)].map(([tag = ""]) => tag);
    expect(controls).toHaveLength(2);
    expect(controls.filter((tag) => /popovertargetaction="?hide"?/.test(tag))).toHaveLength(1);
  });
});

/** The globe: the link with `hreflang`, which must stand right before the theme button, outside the nav. */
function globe(html: string) {
  const at = html.search(/<a\b[^>]*\bhreflang=/);
  expect(at, "the globe is in the markup").toBeGreaterThanOrEqual(0);
  const end = html.indexOf("</a>", at) + "</a>".length;
  const [key] = anchors(html.slice(at, end));
  return { key, before: html.slice(0, at), after: html.slice(end) };
}

describe("language key in the header", () => {
  for (const variant of ["home", "subpage"] as const) {
    test(`a globe right before the theme button, outside the nav (${variant})`, async () => {
      const html = await render("/uses/", { variant });
      const { key, before, after } = globe(html);
      expect(key?.attrs["class"]).toContain("language");
      expect(key?.text).toBe("");
      // The nav of the header is closed before it, and the next element is the theme button.
      expect(before.lastIndexOf("</nav>")).toBeGreaterThan(before.lastIndexOf("<nav"));
      expect(after.trimStart()).toMatch(/^<button\b[^>]*\bdata-theme-toggle=/);
    });
  }

  test("held down only while the page is in English", async () => {
    const polish = globe(await render("/uses/", { variant: "subpage" })).key;
    expect(polish?.attrs).not.toHaveProperty("data-on");
    // The home variant: the subpage one needs the English contact, which comes with the English version.
    const english = globe(await render("/en/uses/", { lang: "en" })).key;
    expect(english?.attrs).toHaveProperty("data-on");
    expect(english?.attrs["aria-label"]).toBe("Polski");
    expect(english?.attrs["href"]).toBe("/uses/");
  });
});

describe("the pages of the site", () => {
  // The footer lists the same pages (navigation.spec.ts checks the built footer).
  for (const [lang, path, nav] of [
    ["pl", "/uses/", /<nav aria-label=(?:"Menu główne"|Menu główne)[\s>]/],
    ["en", "/en/uses/", /<nav aria-label=(?:"Main menu"|Main menu)[\s>]/],
  ] as const) {
    test(`the header lists them in their order (${lang})`, async () => {
      const html = await render(path, { lang });
      expect(targets(part(html, nav))).toEqual(sitePages(lang).map(({ label, href }) => [label, href]));
    });
  }

  test("Wayfold, then the projects, the about page and the uses, in both languages", () => {
    expect(sitePages("pl").map(({ id, href, label }) => [id, href, label])).toEqual([
      ["wayfold", "/wayfold/", "Wayfold"],
      ["projects", "/projekty/", "Projekty"],
      ["about", "/o-mnie/", "O mnie"],
      ["uses", "/uses/", "Uses"],
    ]);
    expect(sitePages("en").map(({ id, href, label }) => [id, href, label])).toEqual([
      ["wayfold", "/en/wayfold/", "Wayfold"],
      ["projects", "/en/projekty/", "Projects"],
      ["about", "/en/o-mnie/", "About me"],
      ["uses", "/en/uses/", "Uses"],
    ]);
  });
});
