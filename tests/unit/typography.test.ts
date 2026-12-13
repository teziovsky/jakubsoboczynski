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

  it("leaves English text untouched", () => {
    expect(fixOrphans("a map of places", "en")).toBe("a map of places");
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

  it("leaves English files untouched", () => {
    const between = { type: "text", value: " a " };
    const tree = { type: "root", children: [{ type: "strong", children: [link("x"), between, link("y")] }] };
    remarkFixOrphans()(tree, { path: "/site/src/data/uses-category/en/hardware.mdx" });
    expect(between.value).toBe(" a ");
  });
});
