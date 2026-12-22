import { onLayoutChange } from "@/scripts/layout";

export type SteerSample = { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; time: number };

export type Steering = {
  /** Takes a sideways sample; says whether it was one. */
  feed(sample: SteerSample): boolean;
  /** The angle of the wheel in degrees at `time`, clockwise positive. Call it on every frame. */
  angleAt(time: number): number;
  /** True while the wheel stands straight and nothing moves it. */
  readonly resting: boolean;
};

/** The furthest the wheel turns, in degrees. */
export const MAX_ANGLE = 25;
/** Degrees per pixel of input; a notch of a mouse is about 100 px. */
const GAIN = 0.15;
/** A line or a page of `WheelEvent.deltaMode` is a notch at least. */
const LINE = 16;
const PAGE = 800;
const NOTCH = 100;
/** Input stops when nothing comes for this long, and the wheel springs back. */
const RELEASE = 120;
/** Even while input goes on, the turn it asks for fades with this time constant, so momentum dies away. */
const FADE = 0.25;
/** The spring that moves the wheel: about half a second back to the middle, with a slight settle. */
const OMEGA = 10;
const DAMPING = 0.8;

/** The angle of the steering wheel driven by sideways scrolling. Pure: time comes from the caller. */
export function createSteering(): Steering {
  let target = 0;
  let angle = 0;
  let speed = 0;
  let input = -Infinity;
  let last = 0;
  let resting = true;

  const pixels = (delta: number, mode: number) =>
    mode === 0 ? delta : Math.sign(delta) * Math.max(NOTCH, Math.abs(delta * (mode === 1 ? LINE : PAGE)));

  return {
    feed({ deltaX, deltaY, deltaMode, ctrlKey, time }) {
      // The opposite of what moves the cards, so that no event counts for both.
      if (ctrlKey || deltaX === 0 || Math.abs(deltaX) <= Math.abs(deltaY)) return false;
      if (resting) last = time;
      resting = false;
      input = time;
      target = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, target + pixels(deltaX, deltaMode) * GAIN));
      return true;
    },

    angleAt(time) {
      if (resting) return 0;
      // After a break (a hidden page, a slow frame) it goes on from where it was instead of jumping.
      let left = Math.min(0.05, Math.max(0, time - last) / 1000);
      last = time;
      const released = time - input >= RELEASE;
      if (released) target = 0;
      while (left > 0) {
        const step = Math.min(left, 0.004);
        left -= step;
        target *= Math.exp(-step / FADE);
        speed += (OMEGA * OMEGA * (target - angle) - 2 * DAMPING * OMEGA * speed) * step;
        angle += speed * step;
      }
      if (released && Math.abs(angle) < 0.1 && Math.abs(speed) < 1) {
        angle = speed = target = 0;
        resting = true;
      }
      angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle));
      return angle;
    },

    get resting() {
      return resting;
    },
  };
}

/** How far the world moves sideways at full turn, in units of the design: under 1 % of its width. */
const WORLD_SHIFT = 12;
/** The world slides against the turn: turning right, the view goes right and the scenery slides left. */
const WORLD_SIGN = -1;

/** Whether something between the target and the page can scroll sideways itself. */
function scrollsSideways(target: EventTarget | null): boolean {
  for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
    if (element === document.body || element === document.documentElement) return false;
    const { overflowX } = getComputedStyle(element);
    if ((overflowX === "auto" || overflowX === "scroll") && element.scrollWidth > element.clientWidth + 1) return true;
  }
  return false;
}

/**
 * Turns the steering wheel of the cockpit with a sideways scroll, its keys with it, and the world behind the
 * windscreen a few pixels the other way. Decorative only: no focus, no announcement, and nothing at all with reduced motion.
 * `feed` takes every wheel event of the cockpit.
 */
export function createSteer(dashboard: HTMLElement): { feed(event: WheelEvent): void } {
  // The wheel and the keys on its spokes.
  const turning = [...dashboard.querySelectorAll<HTMLElement | SVGElement>("[data-steer]")];
  const worlds = [...dashboard.querySelectorAll<HTMLElement>("[data-world]")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let steering = createSteering();
  let frame = 0;
  let scale = 1;
  let over: EventTarget | null = null;
  let blocked = false;

  function show(angle: number) {
    const turn = angle ? `rotate(${angle.toFixed(2)}deg)` : "";
    for (const element of turning) element.style.transform = turn;
    const shift = ((WORLD_SIGN * angle) / MAX_ANGLE) * WORLD_SHIFT * scale;
    for (const world of worlds) world.style.transform = angle ? `translateX(${shift.toFixed(2)}px)` : "";
  }

  /*
   * A layer of their own only while they turn: kept for good, it holds memory for nothing at rest. The text on
   * the keys looks the same either way.
   */
  function layer(on: boolean) {
    for (const element of turning) element.style.willChange = on ? "transform" : "";
  }

  function tick(time: number) {
    show(steering.angleAt(time));
    frame = steering.resting ? 0 : requestAnimationFrame(tick);
    if (!frame) layer(false);
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    steering = createSteering();
    show(0);
    layer(false);
  }

  onLayoutChange(reset);
  calm.addEventListener("change", reset);

  return {
    feed(event) {
      if (calm.matches || (visualViewport?.scale ?? 1) > 1.01) return;
      const { deltaX, deltaY, deltaMode, ctrlKey, timeStamp: time } = event;
      // Cheap checks first; the walk up the tree only when the pointer is over something new.
      if (ctrlKey || Math.abs(deltaX) <= Math.abs(deltaY)) return;
      if (event.target !== over) {
        over = event.target;
        blocked = scrollsSideways(over);
      }
      if (blocked) return;
      if (steering.resting) {
        scale = parseFloat(document.documentElement.style.getPropertyValue("--k")) || 1;
        layer(true);
      }
      steering.feed({ deltaX, deltaY, deltaMode, ctrlKey, time });
      if (!frame) frame = requestAnimationFrame(tick);
    },
  };
}
