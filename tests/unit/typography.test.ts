import { describe, expect, it } from "vitest";

import { remarkFixOrphans } from "@/lib/remark-fix-orphans";
import { fixOrphans } from "@/lib/typography";

describe("fixOrphans", () => {
  it("glues single-letter Polish words to the next word", () => {
    expect(fixOrphans("Specjalizuję się w Vue i Nuxt", "pl")).toBe("Specjalizuję się w Vue i Nuxt");
  });

  it("handles a capital letter at the start and consecutive single letters", () => {
    expect(fixOrphans("W domu i w z lasu", "pl")).toBe("W domu i w z lasu");
  });

  it("leaves longer words and a trailing single letter alone", () => {
    expect(fixOrphans("Dom na wsi, a", "pl")).toBe("Dom na wsi, a");
  });

  it("glues the English single-letter words I and a, and no others", () => {
    expect(fixOrphans("a map of places I visit", "en")).toBe("a\u00a0map of places I\u00a0visit");
    expect(fixOrphans("Plan o z", "en")).toBe("Plan o z");
  });
});

describe("remarkFixOrphans", () => {
  const file = { path: "/site/src/data/uses-category/pl/hardware.mdx" };
  const link = (text: string) => ({ type: "link", children: [{ type: "text", value: text }] });

  it("glues a single letter that ends a text node to the link after it", () => {
    // **[ASUS ProArt PA278CGV](…) i [PA278CGRV](…)**
    const between = { type: "text", value: " i " };
    const tree = { type: "root", children: [{ type: "strong", children: [link("ASUS"), between, link("PA278CGRV")] }] };
    remarkFixOrphans()(tree, file);
    expect(between.value).toBe(" i\u00a0");
  });

  it("leaves a single letter at the very end of a paragraph alone", () => {
    const last = { type: "text", value: "Dom na wsi, a " };
    const tree = { type: "root", children: [{ type: "paragraph", children: [link("x"), last] }] };
    remarkFixOrphans()(tree, file);
    expect(last.value).toBe("Dom na wsi, a ");
  });

  it("glues an English I that ends a text node to the link after it", () => {
    // for everything I can do from the keyboard. I [talk about it more here](…).
    const before = { type: "text", value: "from the keyboard. I " };
    const tree = { type: "root", children: [{ type: "paragraph", children: [before, link("talk about it")] }] };
    remarkFixOrphans()(tree, { path: "/site/src/data/uses-category/en/daily.mdx" });
    expect(before.value).toBe("from the keyboard. I\u00a0");
  });
});
