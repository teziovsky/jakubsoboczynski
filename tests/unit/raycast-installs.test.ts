import { describe, expect, it, vi } from "vitest";

import stored from "@/data/raycast-installs.json";
import { fillInstalls, installsFace, loadInstalls, roundInstalls, totalInstalls } from "@/lib/raycast-installs";

/** A store that answers every extension with `answer(name)`. */
const store = (answer: (name: string) => Response | Promise<Response>) =>
  vi.fn(async (url: string | URL | Request) => answer(String(url).split("/").at(-1) ?? ""));
const count = (download_count: unknown) => Response.json({ download_count });

describe("loadInstalls", () => {
  it("takes the numbers of the store, one request per extension", async () => {
    const warn = vi.fn();
    const fetch = store((name) => count(name === "raydocs" ? 3999 : 5000));
    const installs = await loadInstalls({ fetch, warn });
    expect(installs).toEqual({
      raydocs: 3999,
      "meta-music": 5000,
      infakt: 5000,
      "css-calculations": 5000,
      height: 5000,
    });
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://backend.raycast.com/api/v1/extensions/teziovsky/raydocs");
    expect(warn).not.toHaveBeenCalled();
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ["no connection", () => Promise.reject(new TypeError("fetch failed"))],
    ["an error page", () => new Response("<h1>Not found</h1>", { status: 404 })],
    ["an error with a number in it", () => Response.json({ download_count: 99_999 }, { status: 500 })],
    ["something that is not JSON", () => new Response("<h1>Hello</h1>")],
    ["null", () => Response.json(null)],
    ["no number", () => count(undefined)],
    ["a number as text", () => count("99999")],
    ["a fraction", () => count(99_999.5)],
    ["fewer installs than before", () => count(0)],
  ])("keeps the stored number and warns on %s", async (_, answer) => {
    const warn = vi.fn();
    const fetch = store((name) => (name === "raydocs" ? answer() : count(5000)));
    const installs = await loadInstalls({ fetch, warn });
    expect(installs.raydocs).toBe(stored.raydocs);
    // The other extensions are not affected.
    expect(installs.infakt).toBe(5000);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("raydocs");
  });

  it("does not wait for a store that never answers", async () => {
    const warn = vi.fn();
    const fetch = vi.fn(
      (_: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    expect(await loadInstalls({ fetch, warn, timeout: 20 })).toEqual(stored);
    expect(warn).toHaveBeenCalledTimes(5);
  });
});

describe("the numbers on the page", () => {
  it.each([
    [0, 0],
    [7, 7],
    [66, 60],
    [99, 90],
    [100, 100],
    [423, 400],
    [3181, 3100],
    [5570, 5500],
  ])("puts %i as over %i", (installs, rounded) => {
    expect(roundInstalls(installs)).toBe(rounded);
  });

  it("adds up every extension before rounding", () => {
    expect(totalInstalls(stored)).toBe(5570);
  });

  it("writes the number the way the language does", () => {
    expect(fillInstalls("ponad {installs} instalacji", 5570, "pl")).toBe("ponad 5500 instalacji");
    expect(fillInstalls("over {installs} installs", 5570, "en")).toBe("over 5,500 installs");
    expect(fillInstalls("ponad {installs}", 12_345, "pl")).toBe("ponad 12 300");
  });
});

describe("installsFace", () => {
  const face = { id: "raydocs", minor: 5, label: "instalacji" };

  it("shows the rounded number on the scale of the design", () => {
    expect(installsFace(face, 3181)).toEqual({
      ...face,
      value: 3100,
      max: 4000,
      scale: ["0", "1000", "2000", "3000", "4000"],
    });
    expect(installsFace(face, 5570)).toMatchObject({ value: 5500, max: 8000 });
  });

  it("gets a longer scale once the number outgrows it, instead of failing the build", () => {
    expect(installsFace(face, 4099)).toMatchObject({ value: 4000, max: 4000 });
    expect(installsFace(face, 4100)).toMatchObject({
      max: 8000,
      scale: ["0", "2000", "4000", "6000", "8000"],
    });
    expect(installsFace(face, 8100).max).toBe(16_000);
  });

  it("keeps the scale of the most installed extension for all of them", () => {
    expect(installsFace(face, 66, 4100)).toMatchObject({ value: 60, max: 8000 });
  });
});
