import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { describe, expect, test } from "vitest";

import SiteHeader from "@/components/site/site-header.astro";
import { getLocalizedPath, languageLinkName } from "@/i18n/utils";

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
    const languages = anchors(html).filter(({ attrs }) => "hreflang" in attrs);
    expect(languages).toHaveLength(2);
    for (const { attrs } of languages) {
      expect(attrs["href"]).toBe("/en/projekty/");
      expect(attrs["hreflang"]).toBe("en");
      expect(attrs["lang"]).toBe("en");
    }
    // The header shows a globe, so it is named by the language; the menu shows "EN" first, then the name.
    const [header, menuLink] = languages;
    expect(header?.attrs["aria-label"]).toBe("English");
    expect(menuLink?.attrs["aria-label"]).toBe("EN, English");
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
      ["EN", "/en/uses/"],
    ]);
    expect(targets(headerNav(html))).toEqual([
      ["Wayfold", "/wayfold/"],
      ["Projekty", "/projekty/"],
      ["O mnie", "/o-mnie/"],
      ["Uses", "/uses/"],
      ["", "/en/uses/"],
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
      ["EN", "/en/"],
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
      ["", "/en/"],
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

describe("language key in the header", () => {
  test("a globe, held down only while the page is in English", async () => {
    const polish = anchors(headerNav(await render("/uses/", { variant: "subpage" }))).find(
      ({ attrs }) => "hreflang" in attrs,
    );
    expect(polish?.attrs["class"]).toContain("language");
    expect(polish?.attrs).not.toHaveProperty("data-on");
    // The home variant: the subpage one needs the English contact, which comes with the English version.
    const english = await render("/en/uses/", { lang: "en" });
    const key = anchors(part(english, /<nav aria-label=(?:"Main menu"|Main menu)[\s>]/)).find(
      ({ attrs }) => "hreflang" in attrs,
    );
    expect(key?.attrs).toHaveProperty("data-on");
    expect(key?.attrs["aria-label"]).toBe("Polski");
    expect(key?.attrs["href"]).toBe("/uses/");
  });
});

test("the language link is named by what it shows first, then by the language", () => {
  expect(languageLinkName("pl")).toBe("EN, English");
  expect(languageLinkName("en")).toBe("PL, Polski");
});
