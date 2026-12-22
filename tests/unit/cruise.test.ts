import { describe, expect, it } from "vitest";

import { countWords, cruiseSeconds } from "@/scripts/cruise";

describe("cruiseSeconds", () => {
  it("gives a short section at least five seconds", () => {
    expect(cruiseSeconds(0)).toBe(5);
    expect(cruiseSeconds(5)).toBe(5);
  });

  it("grows with the number of words", () => {
    expect(cruiseSeconds(50)).toBeCloseTo(12.5);
  });
});

describe("countWords", () => {
  it("ignores the whitespace around and between words", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  Masz pomysł\n\n na aplikację? ")).toBe(4);
  });
});
