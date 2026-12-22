import { describe, expect, it } from "vitest";

import { RIBBON, RIBBON_GRADIENTS } from "@/lib/geometry/ribbon";
import { type RoadParams, roadDashes, roadPaths } from "@/lib/geometry/road";
import { wheelPaths } from "@/lib/geometry/wheel";

const cockpit: RoadParams = { horizon: 472, bottom: 735, spread: 2.35, centerX: 655, bend: -70, bendLength: 34 };
const phone: RoadParams = { horizon: 502, bottom: 640, spread: 2.5, centerX: 196, bend: -22, bendLength: 20 };

type Point = [number, number];

function at<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`no item at ${index}`);
  return item;
}

/** Dashes as polygons, nearest to the viewer first, each as a list of [x, y] points. */
function dashPolygons(d: string) {
  return d
    .split("M")
    .filter(Boolean)
    .map((poly) =>
      poly
        .replace("z", "")
        .split("L")
        .map((pt) => pt.split(" ").map(Number) as Point),
    )
    .sort((a, b) => at(b, 0)[1] - at(a, 0)[1]);
}

describe("roadPaths", () => {
  it("starts the bed and the edge lines at the horizon, like the cockpit mockup", () => {
    const paths = roadPaths(cockpit);
    expect(paths.bed).toMatch(/^M584\.5 473\.5L584\.1 474\.5L583\.6 475\.5/);
    expect(paths.left).toMatch(/^M584\.7 473\.5L584\.4 474\.5/);
    expect(paths.right).toMatch(/^M\d+\.\d 473\.5L/);
    expect(paths.bed.endsWith("z")).toBe(true);
  });

  it("starts the dashes with the one nearest to the viewer", () => {
    expect(roadPaths(cockpit).dashes).toMatch(/^M648\.4 702\.1L647\.8 725\.1L647\.6 735\.0L662\.4 735\.0/);
  });

  it("reaches the bottom edge and no further", () => {
    const ys = [...roadPaths(phone).bed.matchAll(/ (\d+\.\d)(?=[Lz])/g)].map((m) => Number(m[1]));
    expect(Math.max(...ys)).toBe(phone.bottom);
  });
});

describe("roadDashes", () => {
  it("phase 0 is the static dashes", () => {
    expect(roadDashes(cockpit, 0)).toBe(roadPaths(cockpit).dashes);
    expect(roadDashes(cockpit)).toBe(roadPaths(cockpit).dashes);
  });

  it("moves with the phase", () => {
    expect(roadDashes(cockpit, 0.5)).not.toBe(roadDashes(cockpit, 0));
  });

  it("phase 1 looks like phase 0, so a loop has no jump", () => {
    for (const p of [cockpit, phone]) {
      const a = dashPolygons(roadDashes(p, 0)).slice(0, 3);
      const b = dashPolygons(roadDashes(p, 1)).slice(0, 3);
      expect(b).toHaveLength(3);
      a.forEach((poly, i) =>
        poly.forEach((pt, j) => {
          const other = at(at(b, i), j);
          expect(Math.abs(pt[0] - other[0])).toBeLessThan(0.1);
          expect(Math.abs(pt[1] - other[1])).toBeLessThan(0.1);
        }),
      );
    }
  });

  it("slides the dashes towards the viewer as the phase grows", () => {
    const front = (phase: number) => at(at(dashPolygons(roadDashes(cockpit, phase)), 0), 0)[1];
    expect(front(0.2)).toBeGreaterThan(front(0));
    expect(front(0.2)).toBeLessThan(cockpit.bottom + 1);
  });
});

describe("wheelPaths", () => {
  const options = { cx: 300, cy: 845, outer: 275, inner: 234, end: 120, b: 58, k: 0.55, g0: 46, g1: 106, mk: 0.01 };

  it("draws the rim between the outer and inner radius, open at the bottom", () => {
    const w = wheelPaths(options);
    expect(w.ring).toMatch(/^M\d+\.\d \d+\.\d(L\d+\.\d \d+\.\d)+z$/);
    const points = [...w.ring.matchAll(/(\d+\.\d) (\d+\.\d)/g)].map((m): Point => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...points.map((p) => p[1]))).toBeGreaterThan(845 - 285);
    // the rim stops 30 degrees below the horizontal, so nothing reaches the bottom of the circle
    expect(Math.max(...points.map((p) => p[1]))).toBeLessThan(845 + 275 * Math.sin(Math.PI / 6) + 6);
    for (const [x, y] of points) expect(Math.hypot(x - 300, y - 845)).toBeLessThanOrEqual(285);
  });

  it("puts a seam on each panel edge that lies on the rim", () => {
    expect(wheelPaths(options).seams.match(/M/g)).toHaveLength(4);
    expect(wheelPaths({ ...options, end: 80 }).seams.match(/M/g)).toHaveLength(2);
  });

  it("puts the grip highlights symmetrically", () => {
    const highlights = wheelPaths(options).highlights;
    const l = at(highlights, 0);
    const r = at(highlights, 1);
    expect(l.x + r.x).toBeCloseTo(600, 0);
    expect(l.y).toBeCloseTo(r.y, 5);
    expect(l.angle).toBe(-r.angle);
  });

  it("keeps gradient stops sorted", () => {
    const w = wheelPaths(options);
    for (const stops of [w.rimStops, w.vignetteStops]) {
      const offsets = stops.map((s) => s[0]);
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
      expect(offsets.at(-1)).toBe(1);
    }
  });

  it("is deterministic", () => {
    expect(wheelPaths(options)).toEqual(wheelPaths(options));
  });
});

describe("RIBBON", () => {
  it("has a 48 by 64 box and one gradient per piece", () => {
    expect(RIBBON.viewBox).toBe("0 0 48 64");
    expect(RIBBON.stem).toMatch(/^M30 0H48/);
    expect(RIBBON.hook).toMatch(/^M14 48H28/);
    expect(Object.keys(RIBBON_GRADIENTS)).toEqual(["stem", "hook"]);
  });
});
