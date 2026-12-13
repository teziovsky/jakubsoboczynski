import { describe, expect, it } from "vitest";

import { type WheelSample, createWheelGesture } from "@/scripts/wheel-sections";

const options = { threshold: 40, idle: 180, cooldown: 450 };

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

/** A trackpad swipe: a frame every 16 ms, quick at first and then dying away, for `duration` ms. */
function swipe(start: number, duration: number, sign = 1): WheelSample[] {
  const samples: WheelSample[] = [];
  for (let time = 0; time <= duration; time += 16) {
    const deltaY = Math.max(0.5, 60 * Math.exp(-time / 250));
    samples.push(sample(start + time, sign * deltaY));
  }
  return samples;
}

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
    // A sideways frame in the middle of an inertia tail does not open a new gesture.
    expect(moves([sample(0, 120), sample(170, 2), sample(340, 2, { deltaX: 5 }), sample(510, 60)])).toEqual(["next"]);
  });

  it("reads deltas in lines and pages as pixels", () => {
    expect(moves([sample(0, 3, { deltaMode: 1 })])).toEqual(["next"]);
    expect(moves([sample(0, -1, { deltaMode: 2 })])).toEqual(["prev"]);
    expect(moves([sample(0, 1, { deltaMode: 1 })])).toEqual([]);
  });

  it("treats a held gesture as used up until it ends", () => {
    const gesture = createWheelGesture(options);
    gesture.hold(0);
    expect(gesture.feed(sample(100, 120))).toBeNull();
    expect(gesture.feed(sample(400, 120))).toBe("next");
  });
});
