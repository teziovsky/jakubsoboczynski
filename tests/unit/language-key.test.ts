import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { expect, test } from "vitest";

import LanguageKey from "@/components/cockpit/language-key.astro";
import type { Languages } from "@/i18n/ui";

async function render(lang: Languages, path: string) {
  const container = await AstroContainer.create();
  return container.renderToString(LanguageKey, {
    props: { lang },
    request: new Request(`http://localhost${path}`),
  });
}

/** The attributes of the one link in the markup (no DOM in the unit tests). */
function link(html: string) {
  const [, attributes = "", inner = ""] = /<a\b([^>]*)>([\s\S]*?)<\/a>/.exec(html) ?? [];
  const attrs = Object.fromEntries(
    [...attributes.matchAll(/([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map(([, name = "", ...value]) => [
      name,
      value.find((part) => part !== undefined) ?? "",
    ]),
  );
  return { attrs, inner };
}

const cases = [
  { lang: "en", path: "/en/", href: "/", name: "Polski", other: "pl", on: true },
  { lang: "en", path: "/en/uses/", href: "/uses/", name: "Polski", other: "pl", on: true },
  { lang: "pl", path: "/", href: "/en/", name: "English", other: "en", on: false },
  { lang: "pl", path: "/uses/", href: "/en/uses/", name: "English", other: "en", on: false },
] as const;

for (const { lang, path, href, name, other, on } of cases) {
  test(`the key on ${path} leads to the other language`, async () => {
    const { attrs, inner } = link(await render(lang, path));
    expect(attrs["href"]).toBe(href);
    expect(attrs["hreflang"]).toBe(other);
    expect(attrs["lang"]).toBe(other);
    // Named after the language it leads to, in that language; the face is a picture, not text.
    expect(attrs["aria-label"]).toBe(name);
    expect(inner).toContain("<svg");
    expect(inner.replace(/<[^>]*>/g, "").trim()).toBe("");
    // The lamp is lit while the page is in English.
    expect("data-on" in attrs).toBe(on);
  });
}
