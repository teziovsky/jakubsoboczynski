import { describe, expect, it } from "vitest";

import { analyticsScript, backScript, headScript, homeHeadScript, panoramaPreload } from "@/lib/head-script";
import { COCKPIT_QUERY, LAYOUT_EVENT, WIDE_QUERY } from "@/scripts/layout";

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

describe("backScript", () => {
  /** The types the script adds to the transition of a page reached by the given navigation. */
  function reveal(navigation: unknown, withTypes = true) {
    const types = new Set<string>();
    let listener: ((event: unknown) => void) | undefined;
    new Function("addEventListener", "globalThis", backScript)(
      (_: string, added: (event: unknown) => void) => (listener = added),
      { navigation },
    );
    listener?.({ viewTransition: withTypes ? { types } : {} });
    listener?.({ viewTransition: null });
    return [...types];
  }
  const to = (navigationType: string, from: number, index: number) => ({
    activation: { navigationType, from: { index: from }, entry: { index } },
  });

  it("marks only a step back in the history", () => {
    expect(reveal(to("traverse", 2, 1))).toEqual(["back"]);
    expect(reveal(to("traverse", 1, 2))).toEqual([]);
    expect(reveal(to("push", 1, 2))).toEqual([]);
  });

  it("does nothing where the browser lacks a part of it", () => {
    expect(reveal(undefined)).toEqual([]);
    expect(reveal({ activation: null })).toEqual([]);
    expect(reveal({ activation: { ...to("traverse", 2, 1).activation, from: null } })).toEqual([]);
    expect(reveal(to("traverse", 2, 1), false)).toEqual([]);
  });
});

describe("homeHeadScript", () => {
  /** Runs the script in a fake window; `resize` changes the window and reports it like a browser does. */
  function open(width: number, height: number, defaultFont = 16, hash = "") {
    const props = new Map<string, string>();
    const style = {
      fontSize: "",
      setProperty: (name: string, value: unknown) => void props.set(name, String(value)),
      removeProperty: (name: string) => void props.delete(name),
    };
    const documentElement = { dataset: {} as Record<string, string>, style };
    const size = { width, height };
    const listeners: (() => void)[] = [];
    const matchMedia = (query: string) => ({
      get matches() {
        return query === COCKPIT_QUERY && size.width >= 80 * defaultFont && size.height >= 43.75 * defaultFont;
      },
      addEventListener: (_: string, listener: () => void) => void listeners.push(listener),
    });
    const reported: (string | undefined)[] = [];
    const scope = {
      dispatchEvent: ({ type }: Event) =>
        void (type === LAYOUT_EVENT && reported.push(documentElement.dataset["layout"] ?? "road")),
      document: { documentElement },
      localStorage: { getItem: () => null },
      matchMedia,
      location: { hash },
      addEventListener: (_: string, listener: () => void) => void listeners.push(listener),
      // `medium` is the visitor's default; a page style sheet would say something else.
      getComputedStyle: () => ({ fontSize: style.fontSize === "medium" ? `${defaultFont}px` : "17px" }),
    };
    const windowSize = {
      get innerWidth() {
        return size.width;
      },
      get innerHeight() {
        return size.height;
      },
    };
    new Function("scope", "size", `with (scope) with (size) {${homeHeadScript}}`)(scope, windowSize);
    const read = () => ({
      layout: documentElement.dataset["layout"],
      k: props.has("--k") ? Number(props.get("--k")) : undefined,
      ks: props.has("--ks") ? Number(props.get("--ks")) : undefined,
    });
    const resize = (w: number, h: number) => {
      Object.assign(size, { width: w, height: h });
      for (const listener of listeners) listener();
      return read();
    };
    return {
      ...read(),
      theme: documentElement.dataset["theme"],
      leftover: style.fontSize,
      fromHash: "fromHash" in documentElement.dataset,
      reported,
      resize,
    };
  }

  it("sets the theme and, from the threshold up, the cockpit with both scales", () => {
    expect(open(1440, 900)).toMatchObject({ theme: "dark", layout: "cockpit", k: 1, ks: 1, leftover: "" });
    expect(open(1279, 900)).toMatchObject({ theme: "dark", layout: undefined, k: undefined });
  });

  it("keeps the interior between 0.85 and 1.35 and never shrinks text", () => {
    expect(open(1280, 700)).toMatchObject({ k: 0.85, ks: 1 });
    expect(open(1920, 950).k).toBeCloseTo(950 / 900);
    expect(open(1920, 950).ks).toBeCloseTo(950 / 900);
    expect(open(3840, 2100)).toMatchObject({ k: 1.35, ks: 1.35 });
  });

  it("treats a larger default font like a zoomed page", () => {
    expect(open(1600, 875, 20)).toMatchObject({ layout: "cockpit", k: 0.85 * 1.25, ks: 1.25 });
    expect(open(1440, 780, 20).layout).toBeUndefined();
  });

  it("marks an address that names a section", () => {
    expect(open(1440, 900, 16, "#kontakt").fromHash).toBe(true);
    expect(open(1440, 900, 16, "#elsewhere").fromHash).toBe(false);
    expect(open(1440, 900).fromHash).toBe(false);
  });

  it("follows the window", () => {
    const page = open(1440, 900);
    expect(page.resize(1000, 900)).toEqual({ layout: undefined, k: undefined, ks: undefined });
    expect(page.resize(1728, 1080)).toEqual({ layout: "cockpit", k: 1.2, ks: 1.2 });
  });

  it("reports every crossing of the threshold once, with the layout already changed", () => {
    const page = open(1440, 900);
    page.resize(1600, 900);
    expect(page.reported).toEqual([]);
    page.resize(1000, 900);
    page.resize(900, 900);
    page.resize(1440, 900);
    expect(page.reported).toEqual(["road", "cockpit"]);
  });
});

describe("panoramaPreload", () => {
  const sources = [
    { query: COCKPIT_QUERY, dark: "/wide-dark.avif", light: "/wide-light.avif" },
    { query: WIDE_QUERY, dark: "/sub-dark.avif", light: "/sub-light.avif" },
    { dark: "/phone-dark.avif", light: "/phone-light.avif" },
  ];

  /** Runs the script in a fake page with the given theme and the media queries that match. */
  function preload(theme: string, matching: string[]) {
    const links: Record<string, string>[] = [];
    const scope = {
      document: {
        documentElement: { dataset: { theme } },
        createElement: () => ({}) as Record<string, string>,
        head: { append: (link: Record<string, string>) => void links.push(link) },
      },
      matchMedia: (query: string) => ({ matches: matching.includes(query) }),
    };
    new Function("scope", `with (scope) {${panoramaPreload(sources)}}`)(scope);
    return links;
  }

  it("asks for the AVIF panorama of the first layout that matches, in the current theme", () => {
    expect(preload("dark", [COCKPIT_QUERY, WIDE_QUERY])).toEqual([
      { rel: "preload", as: "image", type: "image/avif", fetchPriority: "high", href: "/wide-dark.avif" },
    ]);
    expect(preload("light", [WIDE_QUERY])[0]?.["href"]).toBe("/sub-light.avif");
    expect(preload("dark", [])[0]?.["href"]).toBe("/phone-dark.avif");
  });

  it("asks for exactly one", () => {
    expect(preload("light", [COCKPIT_QUERY, WIDE_QUERY])).toHaveLength(1);
  });
});

describe("analyticsScript", () => {
  /** Runs the script at a host name and returns the scripts it added to <head>. */
  function load(hostname: string) {
    const added: { type: string; src: string; dataset: Record<string, string> }[] = [];
    const document = {
      createElement: () => ({ type: "", src: "", dataset: {} }),
      head: { append: (element: (typeof added)[number]) => void added.push(element) },
    };
    new Function("document", "location", analyticsScript)(document, { hostname });
    return added;
  }

  it("loads the Cloudflare beacon on the published site", () => {
    const [beacon, ...rest] = load("jakubsoboczynski.pl");
    expect(rest).toEqual([]);
    expect(beacon?.type).toBe("module");
    expect(beacon?.src).toBe("https://static.cloudflareinsights.com/beacon.min.js");
    expect(JSON.parse(beacon?.dataset["cfBeacon"] ?? "")).toEqual({ token: "63c96f525bd5458a89f924bbb63ea708" });
  });

  it("sends nothing from local builds, tests and previews", () => {
    for (const hostname of ["localhost", "127.0.0.1", "192.168.1.101", "jakubsoboczynski.workers.dev"]) {
      expect(load(hostname), hostname).toEqual([]);
    }
  });
});
