import type { SectionId } from "@/lib/content-schema";
import type { RoadParams } from "@/lib/geometry/road";
import { createCruise } from "@/scripts/cruise";
import { createGauge } from "@/scripts/gauge";
import { type Hud, createHud } from "@/scripts/hud";
import { keepSectionInLanguageLinks } from "@/scripts/language-links";
import { WIDE_QUERY, getLayout, onLayoutChange } from "@/scripts/layout";
import { createRoadMotion } from "@/scripts/road-motion";
import { createScrollSpy } from "@/scripts/scroll-spy";
import { createSections } from "@/scripts/sections";
import { createSteer } from "@/scripts/steer";
import { bindWheelKeys } from "@/scripts/wheel-keys";
import { bindWheelSections } from "@/scripts/wheel-sections";

const sections = createSections(document.body);
keepSectionInLanguageLinks(sections, document.querySelectorAll<HTMLAnchorElement>("a[hreflang]"));
const wide = matchMedia(WIDE_QUERY);

const dial = document.querySelector<SVGElement>("[data-dashboard] [data-gauge]");
if (dial) {
  const gauge = createGauge(dial);
  // Faces carry the id of their section, see dashboard.astro.
  const show = () => {
    if (getLayout() === "cockpit") gauge.show(sections.current());
  };
  sections.onChange(show);
  onLayoutChange(show);
  show();
}

// The cockpit and the phone have a HUD each; only the one in sight is shown and read out.
const displays = [...document.querySelectorAll<HTMLElement>("[data-hud]")].map(createHud);
if (displays.length > 0) {
  const hud: Hud = {
    hint: (text) => displays.forEach((display) => display.hint(text)),
    hideHint: () => displays.forEach((display) => display.hideHint()),
    announce: (text, options) => displays.forEach((display) => display.announce(text, options)),
  };
  const cruise = createCruise(sections, hud);
  const { choose } = bindWheelKeys({ sections, hud, cruise });
  const dashboard = document.querySelector<HTMLElement>("[data-dashboard]");
  const steer = dashboard ? createSteer(dashboard) : undefined;
  bindWheelSections({ sections, choose, sideways: steer?.feed });

  const dashes = document.querySelector<SVGPathElement>("[data-world] [data-road]");
  if (dashes) {
    const road = createRoadMotion(dashes, JSON.parse(dashes.dataset["road"] ?? "") as RoadParams);
    cruise.onChange((running) => road.run(running));
  }
}

// The small dials on the road, the one in the phone hero included, start once they are well in view.
const waiting = new Map(
  [...document.querySelectorAll<HTMLElement>(".section-gauge, .road-car [data-gauge]")].map((element) => [
    element as Element,
    createGauge(element),
  ]),
);
const starting = new IntersectionObserver(
  (entries) => {
    for (const { target, intersectionRatio } of entries) {
      const gauge = waiting.get(target);
      if (!gauge) continue;
      // The first report comes for every dial, also those still out of view.
      if (intersectionRatio < 0.75) {
        gauge.zero();
        continue;
      }
      starting.unobserve(target);
      waiting.delete(target);
      gauge.show(JSON.parse((target as HTMLElement).dataset["faces"] ?? "[]")[0]?.id ?? "");
    }
  },
  { threshold: 0.75 },
);
for (const element of waiting.keys()) starting.observe(element);

// On the road the section being read is the chosen one, so the cockpit opens it when the window grows.
const panels = sections.ids.flatMap((id) => document.querySelector<HTMLElement>(`[data-section="${id}"]`) ?? []);
const aside = document.querySelector<HTMLElement>(".road-aside [data-gauge]");
const asideGauge = aside ? createGauge(aside) : undefined;
let stopSpy: (() => void) | undefined;

function followScroll() {
  stopSpy?.();
  stopSpy = createScrollSpy(panels, (panel) => {
    const id = panel.dataset["section"] as SectionId;
    if (id !== sections.current()) sections.select(id, "user");
    if (wide.matches) asideGauge?.show(id);
  });
}

/**
 * Whether an element can still hold focus: shown, and focusable by nature or by a tabindex. A new layout can
 * hide a key or a tab, or take the tab stop away from a cockpit panel.
 */
const focusable = (element: HTMLElement) =>
  element.checkVisibility() &&
  (element.hasAttribute("tabindex") ||
    element.matches("a[href], button:not(:disabled), input:not(:disabled), select, textarea, [contenteditable]"));

// What had focus, as long as the visitor did not move it away; an element that stops being focusable loses it.
let focused: HTMLElement | undefined;
// Whether that element was in the window; the observer reports late, so after a layout change this still
// tells how it was on the road.
let focusSeen = false;
const watchFocus = new IntersectionObserver(([entry]) => (focusSeen = entry?.isIntersecting ?? false));
document.addEventListener("focusin", ({ target }) => {
  focused = target instanceof HTMLElement ? target : undefined;
  watchFocus.disconnect();
  focusSeen = false;
  if (focused) watchFocus.observe(focused);
});
document.addEventListener("focusout", ({ target, relatedTarget }) => {
  if (!relatedTarget && target === focused && focusable(focused)) focused = undefined;
});

/**
 * Focus that would be lost goes to the heading of the section being shown. A frame later,
 * so that the scroll spy has seen the new layout first; the heading is scrolled into view if needed.
 */
function keepFocus() {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (!focused || focusable(focused) || (active !== focused && active !== document.body)) return;
    // The contact in the footer has no heading id of its own.
    const id = sections.current();
    const heading = [
      document.getElementById(`${id}-heading`),
      ...document.querySelectorAll<HTMLElement>(`[data-section="${id}"] h2`),
    ].find((element) => element?.checkVisibility());
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  });
}

function reveal() {
  document.querySelector(`[data-section="${sections.current()}"]`)?.scrollIntoView({ behavior: "instant" });
}

onLayoutChange((layout) => {
  if (layout === "cockpit") {
    stopSpy?.();
    stopSpy = undefined;
    // Focus in view on a sign opens its section, so that it stays where the visitor was.
    const holder = focused?.closest<HTMLElement>("[data-section]")?.dataset["section"] as SectionId | undefined;
    if (focusSeen && holder && holder !== sections.current() && sections.ids.includes(holder))
      sections.select(holder, "user");
  } else {
    // First the chosen section comes into view, only then the scroll position may choose.
    reveal();
    followScroll();
  }
  keepFocus();
});

wide.addEventListener("change", () => {
  if (getLayout() === "cockpit") return;
  if (wide.matches) asideGauge?.show(sections.current());
  keepFocus();
});

if (getLayout() === "road") followScroll();
