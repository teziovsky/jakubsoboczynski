import { describe, expect, it } from "vitest";

import { type WheelSample, createWheelGesture } from "@/scripts/wheel-sections";

const options = { threshold: 40, idle: 90, cooldown: 450 };

const sample = (time: number, deltaY: number, extra: Partial<WheelSample> = {}): WheelSample => ({
  deltaY,
  deltaX: 0,
  deltaMode: 0,
  ctrlKey: false,
  time,
  ...extra,
});

/** Feeds the samples in order and keeps only the moves. */
function moves(samples: WheelSample[]) {
  const gesture = createWheelGesture(options);
  return samples.map((s) => gesture.feed(s)).filter((move) => move !== null);
}

/** A trackpad swipe: a frame every `step` ms, quick at first and then dying away from `from` px to 1 px. */
function swipe(start: number, duration: number, sign = 1, step = 16, from = 60): WheelSample[] {
  const samples: WheelSample[] = [];
  const fade = duration / Math.log(from);
  for (let time = 0; time <= duration; time += step) {
    const deltaY = Math.max(1, from * Math.exp(-time / fade));
    samples.push(sample(start + time, sign * deltaY));
  }
  return samples;
}

/** `count` frames from `from` ms on delivered as one event, when the last of them is due. */
function merge(trace: WheelSample[], from: number, count: number): WheelSample[] {
  const index = trace.findIndex((s) => s.time >= from);
  const group = trace.slice(index, index + count);
  const deltaY = group.reduce((total, s) => total + s.deltaY, 0);
  return [...trace.slice(0, index), sample(group.at(-1)?.time ?? from, deltaY), ...trace.slice(index + count)];
}

/** A fling of 60 px fading over 1.5 s, a frame every 16 ms. */
const fling = swipe(0, 1500);

/** Traces from the review, to replay: each one moved two cards before. */
const traces = {
  /** A 48 ms task on the page: four frames arrive as one event. */
  coalesced: merge(fling, 608, 4),
  /** A 96 ms stall after 600 ms, and then the frames one by one again. */
  stall: fling.filter((s) => s.time <= 600 || s.time >= 696),
  /** The fingers push and slow down to 2 px before they lift, then the momentum starts at 20 px. */
  liftOff: [
    ...[10, 20, 30, 25, 8, 2].map((deltaY, index) => sample(index * 16, deltaY)),
    ...swipe(96, 1200, 1, 16, 20),
  ],
  /** One frame of -0.5 px in the middle of the momentum. */
  reversedJitter: [...fling.filter((s) => s.time < 520), sample(520, -0.5), ...fling.filter((s) => s.time > 520)],
};

/** Notches of a wheel turned on and on, `every` ms apart. */
const notches = (count: number, every: number, deltaY = 100) =>
  Array.from({ length: count }, (_, index) => sample(index * every, deltaY));

describe("createWheelGesture", () => {
  it("moves one card for one notch of a mouse wheel", () => {
    expect(moves([sample(0, 120)])).toEqual(["next"]);
    expect(moves([sample(0, -100)])).toEqual(["prev"]);
  });

  it("waits until small deltas add up to the threshold", () => {
    expect(moves([sample(0, 15), sample(16, 15)])).toEqual([]);
    expect(moves([sample(0, 15), sample(16, 15), sample(32, 15)])).toEqual(["next"]);
  });

  it("forgets small deltas after a pause", () => {
    expect(moves([sample(0, 30), sample(400, 30)])).toEqual([]);
  });

  it("moves once for a whole trackpad swipe with its inertia", () => {
    const samples = swipe(0, 1200);
    expect(samples.length).toBeGreaterThan(70);
    expect(moves(samples)).toEqual(["next"]);
    expect(moves(swipe(0, 1500, 1, 8))).toEqual(["next"]);
    expect(moves(swipe(0, 1500, -1, 10))).toEqual(["prev"]);
  });

  it("moves once for each trace from the review", () => {
    for (const [name, trace] of Object.entries(traces)) expect.soft(moves(trace), name).toEqual(["next"]);
  });

  it("cannot tell a stalled tail delivered as one event from a notch", () => {
    // A known limit: the 96 ms stall merged into one event of about 60 px after a pause looks like a notch.
    expect(moves(merge(fling, 616, 6))).toEqual(["next", "next"]);
  });

  it("moves once even when frames of the inertia arrive merged", () => {
    // Every third event carries three frames, as when the page is busy.
    const samples = swipe(0, 1500, 1, 10).map((s, index) => (index % 3 ? s : { ...s, deltaY: s.deltaY * 3 }));
    expect(moves(samples)).toEqual(["next"]);
  });

  it("keeps moving while the wheel keeps turning, once per cooldown at most", () => {
    // 0 to 900 ms: a move at 0, 450 and 900 ms.
    expect(moves(notches(7, 150))).toEqual(["next", "next", "next"]);
    // 0 to 1320 ms: a move at 0, 480 and 960 ms.
    expect(moves(notches(12, 120))).toEqual(["next", "next", "next"]);
  });

  it("turns back at once after the cooldown, within a stream", () => {
    const stream = [...swipe(0, 460, 1, 10), ...swipe(470, 300, -1, 10)];
    expect(moves(stream)).toEqual(["next", "prev"]);
  });

  it("moves again for a fresh swipe during the inertia of the last one", () => {
    // The first fling fades from 60 px to 1 px over 1.2 s; a new one starts at 700 ms, past the cooldown.
    const first = swipe(0, 1200, 1, 10).filter((s) => s.time < 700);
    const second = [15, 25, 40, 45, 40].map((deltaY, index) => sample(700 + index * 10, deltaY));
    const fade = swipe(750, 1200, 1, 10).map((s) => ({ ...s, deltaY: Math.min(s.deltaY, 40) }));
    expect(moves([...first, ...second, ...fade])).toEqual(["next", "next"]);
  });

  it("does not take a fresh swipe within the cooldown for a new gesture", () => {
    const first = swipe(0, 1200, 1, 10).filter((s) => s.time < 300);
    const second = [15, 25, 40, 45, 40].map((deltaY, index) => sample(300 + index * 10, deltaY));
    const fade = swipe(350, 1200, 1, 10).map((s) => ({ ...s, deltaY: Math.min(s.deltaY, 40) }));
    expect(moves([...first, ...second, ...fade])).toEqual(["next"]);
  });

  it("moves once for quick notches within the cooldown", () => {
    expect(moves([sample(0, 120), sample(60, 120), sample(130, 120), sample(200, 120), sample(400, 120)])).toEqual([
      "next",
    ]);
  });

  it("moves again for a second gesture after a pause and the cooldown", () => {
    expect(moves([sample(0, 120), sample(700, 120)])).toEqual(["next", "next"]);
    expect(moves([...swipe(0, 1200), ...swipe(1500, 1200, -1)])).toEqual(["next", "prev"]);
  });

  it("does not move again after a pause shorter than the cooldown", () => {
    expect(moves([sample(0, 120), sample(300, 120)])).toEqual(["next"]);
  });

  it("ignores pinch zoom and sideways gestures", () => {
    expect(moves([sample(0, 120, { ctrlKey: true })])).toEqual([]);
    expect(moves([sample(0, 60, { deltaX: 100 })])).toEqual([]);
    expect(moves([sample(0, 0)])).toEqual([]);
  });

  it("keeps a gesture going through ignored events", () => {
    // A small tail every 80 ms, then a sideways frame and a big one 80 ms after it.
    const before = [sample(0, 120), ...[80, 160, 240, 320, 400].map((time) => sample(time, 3))];
    const after = [sample(560, 60), sample(600, 3)];
    expect(moves([...before, sample(480, 2, { deltaX: 5 }), ...after])).toEqual(["next"]);
    // Without that frame there is a pause before the big one, which then counts as a notch.
    expect(moves([...before, ...after])).toEqual(["next", "next"]);
  });

  it("takes every event in lines or pages for a whole notch", () => {
    expect(moves([sample(0, 3, { deltaMode: 1 })])).toEqual(["next"]);
    expect(moves([sample(0, 1, { deltaMode: 1 })])).toEqual(["next"]);
    expect(moves([sample(0, -0.1, { deltaMode: 2 })])).toEqual(["prev"]);
    expect(moves([sample(0, 0, { deltaMode: 1 })])).toEqual([]);
  });
});
