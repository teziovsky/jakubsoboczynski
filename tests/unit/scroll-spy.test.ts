import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createScrollSpy } from "@/scripts/scroll-spy";

/** A page 3000 px tall in a window 800 px high, with sections at fixed places in the page. */
function page(tops: number[]) {
  const listeners = new Map<string, Set<() => void>>();
  const view = { y: 0, height: 800 };
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("addEventListener", (type: string, cb: () => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)?.add(cb);
  });
  vi.stubGlobal("removeEventListener", (type: string, cb: () => void) => listeners.get(type)?.delete(cb));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => frames.splice(0));
  vi.stubGlobal("document", { documentElement: { scrollHeight: 3000 } });
  Object.defineProperty(globalThis, "innerHeight", { get: () => view.height, configurable: true });
  Object.defineProperty(globalThis, "scrollY", { get: () => view.y, configurable: true });

  const targets = tops.map(
    (top, index) =>
      ({ id: `s${index}`, getBoundingClientRect: () => ({ top: top - view.y }) }) as unknown as HTMLElement,
  );
  return {
    targets,
    count: (type: string) => listeners.get(type)?.size ?? 0,
    scroll(y: number) {
      view.y = y;
      for (const cb of listeners.get("scroll") ?? []) cb();
      for (const frame of frames.splice(0)) frame(0);
    },
  };
}

describe("createScrollSpy", () => {
  let seen: string[];
  const spy = (el: HTMLElement) => seen.push(el.id);

  beforeEach(() => (seen = []));
  afterEach(() => vi.unstubAllGlobals());

  it("reports the first target at once, also when none has reached the line yet", () => {
    const { targets } = page([900, 1600, 2400]);
    createScrollSpy(targets, spy);
    expect(seen).toEqual(["s0"]);
  });

  it("reports the last target whose top is above the middle of the window, once per change", () => {
    const { targets, scroll } = page([300, 1200, 2000]);
    createScrollSpy(targets, spy);
    scroll(100);
    scroll(799); // s1 at 401, still below the middle
    scroll(801); // s1 at 399
    scroll(900);
    scroll(500);
    expect(seen).toEqual(["s0", "s1", "s0"]);
  });

  it("takes another line when asked", () => {
    const { targets, scroll } = page([300, 1200, 2000]);
    createScrollSpy(targets, spy, 0.25);
    scroll(1000); // s1 at 200, below 800 * 0.25
    scroll(1001);
    expect(seen).toEqual(["s0", "s1"]);
  });

  it("reports the last target at the end of the page, even below the line", () => {
    const { targets, scroll } = page([300, 1200, 2700]);
    createScrollSpy(targets, spy);
    scroll(2200); // the end: s2 at 500, below the middle
    expect(seen).toEqual(["s0", "s2"]);
  });

  it("stops listening when disposed", () => {
    const { targets, scroll, count } = page([300, 1200, 2000]);
    const stop = createScrollSpy(targets, spy);
    expect(count("scroll")).toBe(1);
    stop();
    expect(count("scroll")).toBe(0);
    expect(count("resize")).toBe(0);
    scroll(1500);
    expect(seen).toEqual(["s0"]);
  });
});
