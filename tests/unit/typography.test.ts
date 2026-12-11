import { describe, expect, it } from "vitest";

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
