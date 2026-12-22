import type { Hud } from "@/scripts/hud";
import { onLayoutChange } from "@/scripts/layout";
import type { Sections } from "@/scripts/sections";

export type Cruise = {
  toggle(): void;
  /** `reason` is shown on the HUD; does nothing when the cruise is off. */
  stop(reason?: string): void;
  running(): boolean;
  onChange(cb: (running: boolean) => void): void;
};

/** Time to read a section, in seconds. */
export const cruiseSeconds = (words: number): number => Math.max(5, 1.5 + 0.22 * words);

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/**
 * Shows the sections one after another, up to the last one. The time of a section is measured by the CSS
 * animation of the bar next to its tab (cockpit.css), so whatever pauses the bar pauses the cruise:
 * the mouse or focus on the content, and a page in the background.
 * The words for the HUD come from the key, see wheel-keys.astro.
 */
export function createCruise(sections: Sections, hud: Hud): Cruise {
  const root = document.documentElement;
  const tabList = document.querySelector<HTMLElement>("[data-section-tabs]");
  const key = document.querySelector<HTMLElement>('[data-key="cruise"]');
  const listeners: ((running: boolean) => void)[] = [];
  let on = false;

  function set(value: boolean) {
    on = value;
    key?.setAttribute("aria-pressed", String(on));
    root.toggleAttribute("data-cruise", on);
    for (const listener of listeners) listener(on);
  }

  /** Sets the time for the section that has just been shown. Hidden parts of it have no words in `innerText`. */
  function measure() {
    const panel = document.querySelector<HTMLElement>(`[data-section="${sections.current()}"]`);
    const seconds = cruiseSeconds(countWords(panel?.innerText ?? ""));
    tabList?.style.setProperty("--cruise-time", `${seconds.toFixed(1)}s`);
  }

  function show(id: Sections["ids"][number]) {
    sections.select(id, "cruise");
    measure();
  }

  function start() {
    const [first] = sections.ids;
    if (first && sections.current() === sections.ids.at(-1)) show(first);
    else measure();
    set(true);
    hud.announce(key?.dataset["on"] ?? "");
  }

  function stop(reason?: string) {
    if (!on) return;
    set(false);
    if (reason) hud.announce(reason);
  }

  const stopByHand = () => stop(key?.dataset["off"]);

  tabList?.addEventListener("animationend", (event) => {
    if (!on || event.animationName !== "cruise") return;
    const next = sections.ids[sections.ids.indexOf(sections.current()) + 1];
    if (next) show(next);
    else stop(key?.dataset["end"]);
  });

  // Only the visitor's own choice ends the cruise, not the steps it makes itself.
  sections.onChange((_, by) => {
    if (by === "user") stopByHand();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") stopByHand();
  });
  onLayoutChange(() => stop());

  // Browsers differ in what animations do on a hidden page. The time should not pass unseen.
  const followVisibility = () => {
    root.toggleAttribute("data-away", document.visibilityState === "hidden");
    // A hidden page may not update its styles until it comes back, which would be too late.
    const tab = tabList?.querySelector("[aria-selected=true]");
    if (tab) void getComputedStyle(tab, "::after").animationPlayState;
  };
  document.addEventListener("visibilitychange", followVisibility);

  return {
    toggle: () => (on ? stopByHand() : start()),
    stop,
    running: () => on,
    onChange: (cb) => void listeners.push(cb),
  };
}
