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

// Tabs in the content (src/scripts/tabs.ts); a gauge among them shows the face of the chosen tab.
for (const tabs of document.querySelectorAll<HTMLElement>(".road-content [data-tabs]")) {
  const dial = tabs.querySelector<HTMLElement>(".gauge");
  const gauge = dial ? createGauge(dial) : undefined;
  createTabs(tabs, (id) => gauge?.show(id));
}
