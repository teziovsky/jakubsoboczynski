/** Dial geometry shared by every gauge size. Pure functions, browser-safe, no imports. */

/** The scale starts at 150 degrees (lower left, SVG angles) and sweeps 240 degrees clockwise to 30. */
export const SWEEP_START = 150;
export const SWEEP = 240;

const f1 = (v: number) => v.toFixed(1);

/** Point on a circle as "x y"; `position` runs 0..1 along the scale. */
export function gaugePoint(cx: number, cy: number, r: number, position: number): string {
  const rad = ((SWEEP_START + position * SWEEP) * Math.PI) / 180;
  return `${f1(cx + r * Math.cos(rad))} ${f1(cy + r * Math.sin(rad))}`;
}

/** The whole scale as one arc; drawn with `pathLength="100"` so a dash offset is a percentage. */
export function gaugeArc(cx: number, cy: number, r: number): string {
  return `M${gaugePoint(cx, cy, r, 0)}A${r} ${r} 0 1 1 ${gaugePoint(cx, cy, r, 1)}`;
}

export type TickOptions = {
  cx: number;
  cy: number;
  /** Radius of the outer end of every tick. */
  r: number;
  /** Number of labelled marks, so `labels - 1` major intervals. */
  labels: number;
  /** Intervals between two labelled marks. */
  minor: number;
  majorLength: number;
  minorLength: number;
};

/** Major (labelled) and minor ticks as two `d` strings, so a face needs only two paths. */
export function gaugeTicks(o: TickOptions): { major: string; minor: string } {
  const total = (o.labels - 1) * o.minor;
  let major = "";
  let minor = "";
  for (let j = 0; j <= total; j++) {
    const position = total === 0 ? 0 : j / total;
    const isMajor = j % o.minor === 0;
    const segment = `M${gaugePoint(o.cx, o.cy, o.r, position)}L${gaugePoint(o.cx, o.cy, o.r - (isMajor ? o.majorLength : o.minorLength), position)}`;
    if (isMajor) major += segment;
    else minor += segment;
  }
  return { major, minor };
}

/** Centres of the scale labels, evenly spread along the sweep. */
export function gaugeLabelPoints(count: number, cx: number, cy: number, r: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, j) => {
    const [x = 0, y = 0] = gaugePoint(cx, cy, r, count < 2 ? 0 : j / (count - 1))
      .split(" ")
      .map(Number);
    return { x, y };
  });
}
