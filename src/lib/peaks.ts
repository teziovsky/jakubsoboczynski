export type Peak = {
  name: string;
  /** Meters above sea level, as given by Wikidata. */
  elevation: number;
  /** Position of the summit, as a fraction of the width and height of its panorama. */
  x: number;
  y: number;
  /** The name stands to the left of its line instead of the right. */
  left?: boolean;
  /** The name may go to the upper row, see `--upper-row` in peaks.astro. */
  upper?: boolean;
};

/** Summits on the wide panorama, from left to right. */
export const widePeaks: Peak[] = [
  { name: "Gerlach", elevation: 2655, x: 0.0542, y: 0.4013 },
  { name: "Wysoka", elevation: 2559, x: 0.234, y: 0.4191, left: true },
  { name: "Rysy", elevation: 2501, x: 0.2681, y: 0.4203 },
  { name: "Mięguszowiecki Szczyt", elevation: 2438, x: 0.4069, y: 0.4432 },
  { name: "Koszysta", elevation: 2193, x: 0.5604, y: 0.4084, upper: true },
  { name: "Granaty", elevation: 2240, x: 0.6132, y: 0.422 },
  { name: "Świnica", elevation: 2302, x: 0.7042, y: 0.4369 },
  { name: "Kasprowy Wierch", elevation: 1987, x: 0.8681, y: 0.4796, left: true },
];
