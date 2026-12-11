import { createGauge } from "@/scripts/gauge";
import { getLayout, onLayoutChange } from "@/scripts/layout";
import { createSections } from "@/scripts/sections";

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
