export type RoadParams = {
  /** y of the horizon. */
  horizon: number;
  /** y where the road leaves the picture. */
  bottom: number;
  /** half-width growth per unit of distance below the horizon. */
  spread: number;
  /** x of the road axis at the bottom. */
  centerX: number;
  /** sideways offset of the axis at the horizon (negative bends left). */
  bend: number;
  /** how fast the bend dies out towards the viewer. */
  bendLength: number;
};

const f1 = (v: number) => v.toFixed(1);

/** Dash spacing in perspective units, and how many dashes fit between viewer and horizon. */
const DASH_STEP = 0.55;
const DASH_LENGTH = 0.2;
const DASH_COUNT = 60;
const DASH_HALF_WIDTH = 0.012;

function axisPoint(p: RoadParams, y: number, offset: number) {
  const s = y - p.horizon;
  const x = p.centerX + p.bend * Math.exp(-s / p.bendLength) + offset * s * p.spread;
  return `${f1(x)} ${f1(y)}`;
}

/** Strip between two lateral offsets (in units of the half-width) over the given rows. */
function strip(p: RoadParams, a: number, b: number, rows: number[]) {
  const left = rows.map((y) => axisPoint(p, y, a)).join("L");
  const right = [...rows]
    .reverse()
    .map((y) => axisPoint(p, y, b))
    .join("L");
  return `M${left}L${right}z`;
}

function bedRows(p: RoadParams) {
  const rows: number[] = [];
  for (let y = p.horizon + 1.5; y <= p.bottom; y += Math.max(1, (y - p.horizon) / 14)) rows.push(y);
  rows.push(p.bottom);
  return rows;
}

/**
 * Center dashes. `phase` in [0, 1) slides them towards the viewer; phase 1 looks like phase 0,
 * so a loop can run phase from 0 to 1 without a jump.
 */
export function roadDashes(p: RoadParams, phase = 0): string {
  const shift = ((phase % 1) + 1) % 1;
  const depth = (p.bottom - p.horizon) * 1.05;
  const farthest = 1 + (DASH_COUNT - 1) * DASH_STEP;
  let d = "";
  for (let n = 0; n <= DASH_COUNT; n++) {
    const z = 1 + (n - shift) * DASH_STEP;
    if (z > farthest + 1e-9) break;
    const near = p.horizon + depth / z;
    const far = p.horizon + depth / (z + DASH_LENGTH);
    if (far - p.horizon < 3) break;
    if (far >= p.bottom) continue;
    const rows = [far, (near + far) / 2, near].map((y) => Math.min(y, p.bottom));
    d += strip(p, -DASH_HALF_WIDTH, DASH_HALF_WIDTH, rows);
  }
  return d;
}

export function roadPaths(p: RoadParams): { bed: string; left: string; right: string; dashes: string } {
  const rows = bedRows(p);
  return {
    bed: strip(p, -1, 1, rows),
    left: strip(p, -0.94, -0.915, rows),
    right: strip(p, 0.915, 0.94, rows),
    dashes: roadDashes(p, 0),
  };
}
