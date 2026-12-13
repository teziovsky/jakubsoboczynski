import { createGauge } from "@/scripts/gauge";
import { createScrollSpy } from "@/scripts/scroll-spy";

/**
 * Subpages: the sticky gauge in the aside follows the reading. Elements of the content with
 * `data-gauge="<face id>"` choose its face; the one being read also gets `data-reading`. The gauge root itself
 * carries an empty `data-gauge`, so both are looked up inside their own column.
 */
const root = document.querySelector<HTMLElement>(".road-aside [data-gauge]");
const targets = [...document.querySelectorAll<HTMLElement>(".road-content [data-gauge]")];

if (root && targets.length > 0) {
  const gauge = createGauge(root);
  createScrollSpy(targets, (current) => {
    for (const target of targets) target.toggleAttribute("data-reading", target === current);
    gauge.show(current.dataset["gauge"] ?? "");
  });
}
