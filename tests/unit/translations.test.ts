import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ui } from "@/i18n/ui";

describe("ui strings", () => {
  it("English has every Polish key, and none of them is empty", () => {
    const english: Record<string, string> = ui.en;
    expect(Object.keys(ui.en).sort()).toEqual(Object.keys(ui.pl).sort());
    expect(Object.keys(english).filter((key) => !english[key]?.trim())).toEqual([]);
  });
});

/** The collections of the new pages; their file names are anchors and ids, so both languages share them. */
const collections = ["page", "home-section", "wayfold-section", "app", "extension", "job", "uses-category"];

const data = new URL("../../src/data/", import.meta.url);
const files = (collection: string, lang: string) => readdirSync(new URL(`${collection}/${lang}/`, data)).sort();
/** Every `id:` in the frontmatter: the id of a section and the ids of its gauge faces. */
const ids = (collection: string, lang: string, file: string) =>
  [...readFileSync(new URL(`${collection}/${lang}/${file}`, data), "utf8").matchAll(/^\s*-?\s*id: (.+)$/gm)].map(
    ([, id]) => id?.trim(),
  );

describe.each(collections)("collection %s", (collection) => {
  it("has the same files in Polish and in English", () => {
    expect(files(collection, "en")).toEqual(files(collection, "pl"));
  });

  it("keeps the ids of sections and gauge faces in English", () => {
    for (const file of files(collection, "pl")) {
      expect(ids(collection, "en", file), file).toEqual(ids(collection, "pl", file));
    }
  });
});
