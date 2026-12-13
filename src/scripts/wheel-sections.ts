import { getLayout, onLayoutChange } from "@/scripts/layout";
import type { Sections } from "@/scripts/sections";
import type { WheelKeys } from "@/scripts/wheel-keys";

export type WheelSample = { deltaY: number; deltaX: number; deltaMode: number; ctrlKey: boolean; time: number };
export type WheelMove = "next" | "prev";

export type WheelGesture = {
  /** Gives a move when the gesture has gone far enough, once per gesture. */
  feed(sample: WheelSample): WheelMove | null;
  /** Counts the gesture going on at `time` as used up, as if it had moved a card. */
  hold(time: number): void;
};

/** Pixels in a line and in a page of `WheelEvent.deltaMode`. */
const LINE = 16;
const PAGE = 800;

/**
 * Turns wheel events into card moves. Deltas add up until `threshold` px, so one notch of a mouse is enough.
 * After a move the gesture is used up until it ends: no event for `idle` ms and `cooldown` ms since the move,
 * so the inertia of a trackpad never moves a second card.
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

  /** Starts a new gesture after a pause, unless the last move was too recent. */
  function touch(time: number) {
    if (time - last >= idle) {
      sum = 0;
      if (time - movedAt >= cooldown) used = false;
    }
    last = time;
  }

  return {
    feed({ deltaY, deltaX, deltaMode, ctrlKey, time }) {
      touch(time);
      // Pinch zoom comes with ctrlKey. Both keep the gesture going but do not move it.
      if (ctrlKey || Math.abs(deltaX) > Math.abs(deltaY) || used) return null;
      sum += deltaY * (deltaMode === 1 ? LINE : deltaMode === 2 ? PAGE : 1);
      if (Math.abs(sum) < threshold) return null;
      const move = sum > 0 ? "next" : "prev";
      used = true;
      movedAt = time;
      sum = 0;
      return move;
    },
    hold(time) {
      touch(time);
      used = true;
    },
  };
}

/** One notch of a mouse is about 100 px; trackpad frames are much smaller. */
const GESTURE = { threshold: 40, idle: 180, cooldown: 450 };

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
 * No wrap-around: at the ends it does nothing. `choose` is the one of the wheel keys, which stops the cruise
 * and says where it went. Listens only in the cockpit; returns a function that stops it for good.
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
    if (document.documentElement.scrollHeight > innerHeight + 1) return;
    if (document.activeElement?.matches(field) || scrollsItself(event.target, deltaY > 0)) return gesture.hold(time);
    const move = gesture.feed({ deltaY, deltaX, deltaMode, ctrlKey, time });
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
