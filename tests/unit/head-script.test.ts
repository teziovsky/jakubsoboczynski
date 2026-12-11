import { describe, expect, it } from "vitest";

import { headScript } from "@/lib/head-script";

type Storage = { getItem: (key: string) => string | null };

function run({ stored, systemLight, storage }: { stored?: string | null; systemLight: boolean; storage?: Storage }) {
  const documentElement = { dataset: {} as Record<string, string> };
  const localStorage = storage ?? { getItem: () => stored ?? null };
  const matchMedia = (query: string) => ({ matches: query.includes("light") && systemLight });
  new Function("document", "localStorage", "matchMedia", headScript)({ documentElement }, localStorage, matchMedia);
  return documentElement.dataset["theme"];
}

describe("headScript", () => {
  it("follows the system when nothing is stored", () => {
    expect(run({ systemLight: true })).toBe("light");
    expect(run({ systemLight: false })).toBe("dark");
  });

  it("prefers the stored choice over the system", () => {
    expect(run({ stored: "dark", systemLight: true })).toBe("dark");
    expect(run({ stored: "light", systemLight: false })).toBe("light");
  });

  it("ignores an unknown stored value", () => {
    expect(run({ stored: "sepia", systemLight: true })).toBe("light");
  });

  it("falls back to the system when storage throws", () => {
    const storage = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(run({ storage, systemLight: true })).toBe("light");
  });
});
