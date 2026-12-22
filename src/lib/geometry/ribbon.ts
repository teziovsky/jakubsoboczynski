/** The "J" mark: two ribbon pieces, drawn in this order (stem first, hook over it). */
export const RIBBON = {
  viewBox: "0 0 48 64",
  stem: "M30 0H48V28C48 40 40 48 28 48H26A4 4 0 0 0 30 44z",
  hook: "M14 48H28C40 48 48 40 48 28V40A24 24 0 0 1 24 64H0z",
} as const;

export type Palette = readonly [light: string, mid: string, shade: string];

/** Gradient axis (user space) and stops per piece; stop colors index into a palette. */
export const RIBBON_GRADIENTS = {
  stem: {
    axis: { x1: 39, y1: 0, x2: 39, y2: 48 },
    stops: [
      [0, 0],
      [0.42, 1],
      [1, 2],
    ],
  },
  hook: {
    axis: { x1: 0, y1: 0, x2: 48, y2: 0 },
    stops: [
      [0, 0],
      [0.55, 0],
      [1, 1],
    ],
  },
} as const;

/** Fixed colors of the mark on the steering wheel. */
export const RIBBON_SILVER: Palette = ["#eef0f4", "#b9bec8", "#4d535e"];

/** Palette read from the place where the mark stands (see tokens.css). */
export const RIBBON_VARS: Palette = ["var(--lga)", "var(--lgb)", "var(--lgc)"];
