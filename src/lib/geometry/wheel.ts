export type WheelOptions = {
  cx: number;
  cy: number;
  /** Outer radius of the rim at its thinnest. */
  outer: number;
  /** Inner radius of the rim at its thinnest. */
  inner: number;
  /** Half-angle (degrees from 12 o'clock) where the rim ends; the rim is open at the bottom. */
  end?: number;
  /** Angle of the thickest part of the grip. */
  b?: number;
  /** Width of the grip bulge. */
  w?: number;
  /** Depth of the grip on the inner side. */
  k?: number;
  /** Perforated panel spans from g0 to g1 degrees, on both sides. */
  g0?: number;
  g1?: number;
  /** Half-angle of the top center marker. */
  mk?: number;
};

type Stop = readonly [offset: number, token: string];
type VignetteStop = readonly [offset: number, color: string, opacity: number];

export type WheelPaths = {
  /** Scale of details, 1 at a 44 px thick rim. */
  scale: number;
  /** Radius shared by the user-space radial gradients, centered on the wheel. */
  gradientRadius: number;
  rimStops: Stop[];
  vignetteStops: VignetteStop[];
  ring: string;
  /** Vertical shift of the rim shadow. */
  shadowOffset: number;
  highlights: { x: number; y: number; rx: number; ry: number; angle: number }[];
  panels: string;
  dots: string;
  dotWidth: number;
  /** Width of the light copy of the dots, drawn 0.8 below them. */
  dotLightWidth: number;
  marker: string;
  seams: string;
  seamWidth: number;
  stitch: string;
  stitchWidth: number;
  stitchDash: [number, number];
  sheen: string;
  sheenWidth: number;
};

const f1 = (v: number) => v.toFixed(1);

export function wheelPaths(o: WheelOptions): WheelPaths {
  const { cx, cy, outer: ro, inner: ri } = o;
  const th = ro - ri;
  const s = th / 44;
  const end = o.end ?? 104;
  const B = o.b ?? 57;
  const W = o.w ?? 1;
  const K = o.k ?? 1;
  const G0 = o.g0 ?? 39;
  const G1 = o.g1 ?? 92;
  const mk = o.mk ?? 1.9;

  const bump = (t: number, c: number, w: number) => Math.exp(-(((Math.abs(t) - c) / w) ** 2));
  const R = (t: number) => ro + 4 * s * bump(t, B, 13 * W);
  const r = (t: number) => ri - 15 * K * s * bump(t, B, 10.5 * W) + 4 * K * s * bump(t, B + 21 * W, 10 * W);
  const point = (t: number, q: number): [number, number] => {
    const a = ((t - 90) * Math.PI) / 180;
    return [cx + q * Math.cos(a), cy + q * Math.sin(a)];
  };
  const P = (t: number, q: number) => point(t, q).map(f1).join(" ");
  const arc = (a: number, b: number, fn: (t: number) => number, step = 2) => {
    const pts: string[] = [];
    for (let t = a; t <= b + 0.01; t += step) pts.push(P(Math.min(t, b), fn(Math.min(t, b))));
    return pts;
  };
  const seg = (a: number, b: number, step = 2) =>
    `M${arc(a, b, R, step).join("L")}L${arc(a, b, r, step).reverse().join("L")}z`;

  const dotScale = Math.max(s, 0.62);
  const pit = 5.6 * dotScale;
  const rows = Math.max(5, Math.round((th * 1.25) / pit));
  let dots = "";
  for (const side of [-1, 1]) {
    for (let k = 0; k < rows; k++) {
      const u = -1 + (2 * (k + 0.5)) / rows;
      const da = ((pit / ((ro + ri) / 2)) * 180) / Math.PI;
      for (let t = G0 + 2.4 + (k % 2) * (da / 2); t < G1 - 1.6; t += da) {
        const a = R(t);
        const b = r(t);
        const q = (a + b) / 2 + ((a - b) / 2) * Math.sin((u * Math.PI) / 2) * 0.9;
        if (q - b < 9 * s) continue;
        dots += `M${P(side * t, q)}h0`;
      }
    }
  }

  const sewing = (a: number, b: number) => `M${arc(a, b, (t) => r(t) + 6 * s).join("L")}`;
  const seam = (t: number) => `M${P(t, r(t) + 1)}L${P(t, R(t) - 1)}`;
  const e = (p: number) => (ri + th * p) / (ro + 5 * s);

  return {
    scale: s,
    gradientRadius: ro + 5 * s,
    rimStops: [
      [e(-0.35), "w1"],
      [e(0), "w0"],
      [e(0.28), "w1"],
      [e(0.62), "w2"],
      [e(0.84), "w1"],
      [1, "w0"],
    ],
    vignetteStops: [
      [e(0), "#000", 0.62],
      [e(0.3), "#000", 0.2],
      [e(0.62), "#fff", 0.2],
      [e(0.86), "#000", 0.16],
      [1, "#000", 0.6],
    ],
    ring: `M${arc(-end, end, R).join("L")}L${arc(-end, end, r).reverse().join("L")}z`,
    shadowOffset: 7 * s,
    highlights: [-1, 1].map((side) => {
      const [x, y] = point(side * B, r(B) + 14 * s);
      return { x: +f1(x), y: +f1(y), rx: 32 * s, ry: 13 * s, angle: side * B };
    }),
    panels: `${seg(-G1, -G0)}${seg(G0, G1)}`,
    dots,
    dotWidth: 2.3 * dotScale,
    dotLightWidth: 2.5 * dotScale,
    marker: seg(-mk, mk, 0.6),
    seams: [-G1, -G0, G0, G1]
      .filter((t) => Math.abs(t) < end)
      .map(seam)
      .join(""),
    seamWidth: 2.2 * s,
    stitch: sewing(-end, end),
    stitchWidth: Math.max(1, 1.5 * s),
    stitchDash: [5.2 * s, 3.4 * s],
    sheen: `M${arc(-62, 62, (t) => R(t) - 3 * s).join("L")}`,
    sheenWidth: 1.6 * s,
  };
}
