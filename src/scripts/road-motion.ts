import { type RoadParams, roadDashes } from "@/lib/geometry/road";

/** Dashes that pass per second at full speed. */
const DASHES_PER_SECOND = 2.1;

/** Slides the center dashes towards the viewer. It speeds up and slows down, and nothing runs while it stands. */
export function createRoadMotion(path: SVGPathElement, params: RoadParams): { run(on: boolean): void } {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false;
  let speed = 0;
  let phase = 0;
  let last = 0;
  let frame = 0;

  function tick(time: number) {
    // After a break (a hidden page, a slow frame) it goes on from where it was instead of jumping.
    const seconds = Math.min(0.05, Math.max(0, time - last) / 1000);
    last = time;
    const driving = on && !calm.matches;
    speed += ((driving ? 1 : 0) - speed) * Math.min(1, seconds * (driving ? 1.6 : 2.6));
    phase = (phase + speed * seconds * DASHES_PER_SECOND) % 1;
    path.setAttribute("d", roadDashes(params, phase));
    if (driving || speed > 0.03) {
      frame = requestAnimationFrame(tick);
    } else {
      speed = 0;
      frame = 0;
    }
  }

  return {
    run(value) {
      on = value;
      if (!on || frame || calm.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
  };
}
