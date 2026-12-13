import { describe, expect, it } from "vitest";

import { type SteerSample, createSteering } from "@/scripts/steer";

const sample = (time: number, deltaX: number, extra: Partial<SteerSample> = {}): SteerSample => ({
  deltaX,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  time,
  ...extra,
});

/** Feeds the samples on time and reads the angle every frame of 16 ms until `end`. */
function drive(samples: SteerSample[], end = 1500) {
  const steering = createSteering();
  const frames: { time: number; angle: number; resting: boolean }[] = [];
  const queue = [...samples];
  for (let time = 0; time <= end; time += 16) {
    while (queue[0] && queue[0].time <= time) steering.feed(queue.shift() as SteerSample);
    frames.push({ time, angle: steering.angleAt(time), resting: steering.resting });
  }
  return frames;
}

const angles = (frames: { angle: number }[]) => frames.map((frame) => frame.angle);

/** A sideways swipe of `delta` px every 16 ms for `duration` ms. */
const swipe = (duration: number, delta: number) =>
  Array.from({ length: Math.floor(duration / 16) + 1 }, (_, index) => sample(index * 16, delta));

describe("createSteering", () => {
  it("stands still until it gets input", () => {
    const steering = createSteering();
    expect(steering.resting).toBe(true);
    expect(steering.angleAt(0)).toBe(0);
    expect(steering.angleAt(500)).toBe(0);
  });

  it("turns clockwise for a scroll to the right and the other way for one to the left", () => {
    expect(Math.max(...angles(drive([sample(0, 120)])))).toBeGreaterThan(5);
    expect(Math.min(...angles(drive([sample(0, 120)])))).toBeGreaterThan(-2);
    expect(Math.min(...angles(drive([sample(0, -120)])))).toBeLessThan(-5);
    expect(Math.max(...angles(drive([sample(0, -120)])))).toBeLessThan(2);
  });

  it("follows a longer gesture further, up to 25 degrees", () => {
    const one = Math.max(...angles(drive([sample(0, 120)])));
    const long = angles(drive(swipe(1000, 60)));
    expect(Math.max(...long)).toBeGreaterThan(one);
    expect(Math.max(...long)).toBeGreaterThan(20);
    expect(Math.max(...long)).toBeLessThanOrEqual(25);
    expect(Math.min(...angles(drive(swipe(1000, -200))))).toBeGreaterThanOrEqual(-25);
  });

  it("springs back to 0 in about half a second after the input stops, with only a slight settle", () => {
    // The last input comes at 592 ms.
    const frames = drive(swipe(600, 60), 2000);
    const after = frames.filter((frame) => frame.time > 592);
    expect(frames.find((frame) => frame.time === 608)?.angle).toBeGreaterThan(15);
    // Within a degree of the middle 400 to 600 ms after the last input, at rest within a second.
    const back = after.find((frame) => Math.abs(frame.angle) < 1);
    expect(back?.time).toBeGreaterThanOrEqual(592 + 400);
    expect(back?.time).toBeLessThanOrEqual(592 + 600);
    const still = after.find((frame) => frame.resting);
    expect(still?.time).toBeLessThanOrEqual(592 + 1000);
    expect(still?.angle).toBe(0);
    expect(Math.min(...angles(after))).toBeGreaterThan(-1);
    expect(after.filter((frame) => frame.time >= 592 + 1000).every((frame) => frame.angle === 0)).toBe(true);
  });

  it("comes back from a single notch within a second", () => {
    const frames = drive([sample(0, 120)]);
    expect(frames.find((frame) => frame.resting && frame.time > 0)?.time).toBeLessThanOrEqual(1000);
  });

  it("takes a diagonal gesture by its main direction", () => {
    expect(Math.max(...angles(drive([sample(0, 100, { deltaY: 40 })])))).toBeGreaterThan(5);
    expect(angles(drive([sample(0, 40, { deltaY: 100 })])).every((angle) => angle === 0)).toBe(true);
  });

  it("ignores pinch zoom, vertical and empty input", () => {
    const steering = createSteering();
    for (const ignored of [
      sample(0, 120, { ctrlKey: true }),
      sample(0, 60, { deltaY: 100 }),
      sample(0, 80, { deltaY: -80 }),
      sample(0, 0),
    ]) {
      expect(steering.feed(ignored)).toBe(false);
      expect(steering.angleAt(100)).toBe(0);
      expect(steering.resting).toBe(true);
    }
    expect(steering.feed(sample(200, 60))).toBe(true);
  });

  it("takes lines and pages as a whole notch", () => {
    expect(Math.max(...angles(drive([sample(0, 3, { deltaMode: 1 })])))).toBeGreaterThan(5);
    expect(Math.min(...angles(drive([sample(0, -1, { deltaMode: 2 })])))).toBeLessThanOrEqual(-5);
  });
});
