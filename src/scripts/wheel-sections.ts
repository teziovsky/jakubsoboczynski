import { getLayout, onLayoutChange } from "@/scripts/layout";
import type { Sections } from "@/scripts/sections";
import type { WheelKeys } from "@/scripts/wheel-keys";

export type WheelSample = { deltaY: number; deltaX: number; deltaMode: number; ctrlKey: boolean; time: number };
export type WheelMove = "next" | "prev";

export type WheelGesture = {
  /** Gives a move when the gesture has gone far enough, once per gesture. */
  feed(sample: WheelSample): WheelMove | null;
};

/** Pixels in a line and in a page of `WheelEvent.deltaMode`. */
const LINE = 16;
const PAGE = 800;
/**
 * A fresh push on a trackpad while the momentum of the last one still runs: a frame this many times bigger than
 * the smallest one since the move, and at least `RISE_MIN` px. The momentum only fades, and even three of its
 * frames merged into one event stay below 3x.
 */
const RISE = 3;
const RISE_MIN = 4;

/**
 * Turns wheel events into card moves. Deltas add up until `threshold` px; a line or a page is one notch of a
 * mouse and always enough. After a move the gesture is used up, so that the momentum of a trackpad never moves
 * a second card. It ends `cooldown` ms after the move at the earliest, and then with the first sign of new
 * input: a pause of `idle` ms, a turn the other way or a fresh push.
 */
export function createWheelGesture({
  threshold,
  idle,
  cooldown,
}: {
  threshold: number;
  idle: number;
  cooldown: number;
}): WheelGesture {
  let sum = 0;
  let last = -Infinity;
  let used = false;
  let movedAt = -Infinity;
  let moved = 0;
  // The smallest frame since the move: where the momentum has faded to.
  let floor = Infinity;

  const pixels = (delta: number, mode: number) =>
    mode === 0 ? delta : Math.sign(delta) * Math.max(threshold, Math.abs(delta * (mode === 1 ? LINE : PAGE)));

  return {
    feed({ deltaY, deltaX, deltaMode, ctrlKey, time }) {
      const gap = time - last;
      last = time;
      // Pinch zoom comes with ctrlKey. Both keep the gesture going but do not move it.
      if (ctrlKey || Math.abs(deltaX) > Math.abs(deltaY) || deltaY === 0) return null;
      const px = pixels(deltaY, deltaMode);
      const size = Math.abs(px);
      if (used) {
        const fresh = gap >= idle || Math.sign(px) !== moved || (size >= RISE_MIN && size > RISE * floor);
        if (time - movedAt < cooldown || !fresh) {
          floor = Math.min(floor, size);
          return null;
        }
        used = false;
        sum = 0;
      } else if (gap >= idle || Math.sign(px) !== Math.sign(sum)) sum = 0;
      sum += px;
      if (Math.abs(sum) < threshold) return null;
      used = true;
      movedAt = time;
      moved = Math.sign(sum);
      floor = Infinity;
      sum = 0;
      return moved > 0 ? "next" : "prev";
    },
  };
}

/**
 * One notch of a mouse is about 100 px on most systems; trackpad frames are much smaller. Momentum frames come
 * every 8 to 16 ms, notches of a wheel turned on and on about 100 to 150 ms apart.
 */
const GESTURE = { threshold: 40, idle: 90, cooldown: 450 };

const field = "input, textarea, select, [contenteditable]:not([contenteditable=false])";

/** Whether something between the target and the page scrolls itself in that direction. */
function scrollsItself(target: EventTarget | null, down: boolean): boolean {
  for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
    if (element === document.body || element === document.documentElement) return false;
    const { overflowY } = getComputedStyle(element);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    const room = down ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
    if (room > 1) return true;
  }
  return false;
}

/**
 * In the cockpit the page does not scroll, so the wheel moves through the cards, down to the next one.
 * No wrap-around: at the ends it does nothing. `choose` is the one of the wheel keys: it says where the wheel
 * went, and the choice, made as "user", stops the cruise. Listens only in the cockpit; returns a function that
 * stops it for good.
 */
export function bindWheelSections({
  sections,
  choose,
}: {
  sections: Sections;
  choose: WheelKeys["choose"];
}): () => void {
  let gesture = createWheelGesture(GESTURE);

  function onWheel(event: WheelEvent) {
    const { deltaY, deltaX, deltaMode, ctrlKey, timeStamp: time } = event;
    const move = gesture.feed({ deltaY, deltaX, deltaMode, ctrlKey, time });
    // Only a gesture that would move pays for the checks. One that something else takes is used up all the same.
    if (
      !move ||
      (visualViewport?.scale ?? 1) > 1.01 ||
      document.documentElement.scrollHeight > innerHeight + 1 ||
      document.activeElement?.matches(field) ||
      scrollsItself(event.target, deltaY > 0)
    )
      return;
    const index = sections.ids.indexOf(sections.current());
    if (move === "next" && index < sections.ids.length - 1) choose(() => sections.next());
    if (move === "prev" && index > 0) choose(() => sections.prev());
  }

  let listening = false;
  let stopped = false;
  function follow() {
    const cockpit = !stopped && getLayout() === "cockpit";
    if (cockpit === listening) return;
    listening = cockpit;
    if (cockpit) {
      gesture = createWheelGesture(GESTURE);
      addEventListener("wheel", onWheel, { passive: true });
    } else removeEventListener("wheel", onWheel);
  }

  onLayoutChange(follow);
  follow();
  return () => {
    stopped = true;
    follow();
  };
}
