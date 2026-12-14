import { createGauge } from "@/scripts/gauge";
import { createScrollSpy } from "@/scripts/scroll-spy";
import { createTabs } from "@/scripts/tabs";

/**
 * Subpages: the sticky gauge in the aside follows the reading. Elements of the content with
 * `data-gauge="<face id>"` choose its face; the one being read also gets `data-reading`. A gauge root itself
 * (`.gauge`) carries an empty `data-gauge`, so it is never a target.
 */
const root = document.querySelector<HTMLElement>(".road-aside .gauge");
const targets = [...document.querySelectorAll<HTMLElement>(".road-content [data-gauge]:not(.gauge)")];

if (root && targets.length > 0) {
  const gauge = createGauge(root);
  createScrollSpy(targets, (current) => {
    for (const target of targets) target.toggleAttribute("data-reading", target === current);
    gauge.show(current.dataset["gauge"] ?? "");
  });
}

// The knob of contents (src/components/shared/knob.astro) turns to the section being read and marks its name.
const knob = document.querySelector<HTMLElement>(".road-aside .knob");
const pointer = knob?.querySelector<SVGElement>(".pointer");
const names = knob ? [...knob.querySelectorAll<HTMLAnchorElement>("nav a")] : [];
const sections = names.map((name) => document.getElementById(name.hash.slice(1)));

if (knob && pointer && names.length > 0 && !sections.includes(null)) {
  const ticks = [...knob.querySelectorAll<SVGElement>("[data-tick]")];
  createScrollSpy(sections as HTMLElement[], (current) => {
    const index = sections.indexOf(current);
    names.forEach((name, i) =>
      i === index ? name.setAttribute("aria-current", "true") : name.removeAttribute("aria-current"),
    );
    ticks.forEach((tick, i) => tick.classList.toggle("on", i === index));
    pointer.style.setProperty("--turn", names[index]?.dataset["turn"] ?? "0deg");
  });
}

// Tabs in the content (src/scripts/tabs.ts); a gauge among them shows the face of the chosen tab.
const tabLists = [...document.querySelectorAll<HTMLElement>(".road-content [data-tabs]")];
for (const tabs of tabLists) {
  const dial = tabs.querySelector<HTMLElement>(".gauge");
  const gauge = dial ? createGauge(dial) : undefined;
  createTabs(tabs, (id) => gauge?.show(id));
}

// The browser has already scrolled to the place in the address; tabs above it changed the height of the page.
const target = (() => {
  try {
    return location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  } catch {
    // A malformed address (e.g. "#%E0") points at nothing.
    return null;
  }
})();
if (target && tabLists.some((tabs) => tabs.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) {
  target.scrollIntoView({ behavior: "instant" });
}
