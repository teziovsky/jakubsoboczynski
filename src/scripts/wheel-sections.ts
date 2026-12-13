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
 * What the momentum of a trackpad looks like: never bigger than `RISE` times its smallest frame among the last
 * `TAIL` in its direction, not even with frames merged into one event by a busy page. A fresh push is at least
 * `RISE_MIN` px and stays above that for two frames in a row.
 */
const RISE = 3;
const RISE_MIN = 4;
const TAIL = 5;

/**
 * Turns wheel events into card moves. Deltas add up until `threshold` px; a line or a page is one notch of a
 * mouse and always enough. After a move the gesture is locked, so that the momentum of a trackpad never moves
 * a second card. It opens `cooldown` ms after the move at the earliest, with the first sign of new input:
 * a turn the other way, a pause of `idle` ms or a fresh push. Each opening is a trial: a frame back the old way,
 * or one the size of the tail, locks it again before it can move.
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
  let state: "free" | "locked" | "trial" = "free";
  let sum = 0;
  let last = -Infinity;
  let movedAt = -Infinity;
  let moved = 0;
  // The last frames in the direction of the move, and how many of them in a row stood well above the others.
  let tail: number[] = [];
  let rising = 0;
  let risingSum = 0;
  // In a trial: the only way it may go, and the size of the tail it has to outgrow.
  let way = 0;
  let floorAtStart = 0;

  const pixels = (delta: number, mode: number) =>
    mode === 0 ? delta : Math.sign(delta) * Math.max(threshold, Math.abs(delta * (mode === 1 ? LINE : PAGE)));

  function startTrial(direction: number, floor: number, sumSoFar: number) {
    state = "trial";
    way = direction;
    floorAtStart = floor;
    sum = sumSoFar;
  }

  return {
    feed({ deltaY, deltaX, deltaMode, ctrlKey, time }) {
      const gap = time - last;
      last = time;
      // Pinch zoom comes with ctrlKey. Both keep the gesture going but do not move it.
      if (ctrlKey || Math.abs(deltaX) > Math.abs(deltaY) || deltaY === 0) return null;
      const px = pixels(deltaY, deltaMode);
      const size = Math.abs(px);
      const sign = Math.sign(px);

      // A long pause leaves no tail behind.
      if (gap >= cooldown) tail = [];
      const floor = tail.length > 0 ? Math.min(...tail) : 0;
      // A stray frame the other way is no part of the momentum.
      if (moved === 0 || sign === moved) tail = [...tail, size].slice(-TAIL);
      const up = sign === moved && size >= RISE_MIN && size > RISE * floor;
      rising = up ? rising + 1 : 0;
      risingSum = up ? risingSum + px : 0;

      if (state === "trial" && (gap >= idle || sign !== way || size <= RISE * floorAtStart)) {
        // Still the tail of the last move, unless this frame opens a new trial right below.
        state = "locked";
        sum = 0;
      }
      if (state === "locked") {
        if (time - movedAt < cooldown) return null;
        // The momentum never turns back.
        if (sign !== moved) startTrial(sign, 0, 0);
        else if (gap >= idle) startTrial(sign, floor, 0);
        else if (rising >= 2) startTrial(sign, floor, risingSum - px);
        else return null;
      } else if (state === "free" && (gap >= idle || sign !== Math.sign(sum))) sum = 0;

      sum += px;
      if (Math.abs(sum) < threshold) return null;
      state = "locked";
      movedAt = time;
      moved = Math.sign(sum);
      tail = [];
      rising = 0;
      risingSum = 0;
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
 * stops it for good. A sideways scroll moves no card.
 */
export function bindWheelSections({
  sections,
  choose,
  sideways,
}: {
  sections: Sections;
  choose: WheelKeys["choose"];
  /** Also gets every event, so that the page keeps one wheel listener; it takes the sideways ones. */
  sideways?: ((event: WheelEvent) => void) | undefined;
}): () => void {
  let gesture = createWheelGesture(GESTURE);

  function onWheel(event: WheelEvent) {
    sideways?.(event);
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
