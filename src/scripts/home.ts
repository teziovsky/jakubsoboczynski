import type { RoadParams } from "@/lib/geometry/road";
import { createCruise } from "@/scripts/cruise";
import { createGauge } from "@/scripts/gauge";
import { createHud } from "@/scripts/hud";
import { getLayout, onLayoutChange } from "@/scripts/layout";
import { createRoadMotion } from "@/scripts/road-motion";
import { createSections } from "@/scripts/sections";
import { bindWheelKeys } from "@/scripts/wheel-keys";

const sections = createSections(document.body);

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

const display = document.querySelector<HTMLElement>("[data-hud]");
if (display) {
  const hud = createHud(display);
  const cruise = createCruise(sections, hud);
  bindWheelKeys({ sections, hud, cruise });

  const dashes = document.querySelector<SVGPathElement>("[data-world] [data-road]");
  if (dashes) {
    const road = createRoadMotion(dashes, JSON.parse(dashes.dataset["road"] ?? "") as RoadParams);
    cruise.onChange((running) => road.run(running));
  }
}
