import type { Languages } from "@/i18n/ui";
import { SWEEP, SWEEP_START } from "@/lib/geometry/gauge";

export type PluralLabel = Record<"one" | "few" | "many" | "other", string>;

/**
 * One reading of the gauge. Plain JSON on purpose (`| undefined` on optionals matches what a zod
 * schema infers), so it can live in content files and travel in a data attribute.
 */
export type GaugeFace = {
  id: string;
  /** Scale labels, the first one is zero. */
  scale: string[];
  /** Intervals between two scale labels. */
  minor: number;
  max: number;
  /** A number, full years since an ISO date (counted in Poland), or the local time of day. */
  value: number | { since: string } | "clock";
  /** Shown instead of the number, e.g. "1–7". */
  text?: string | undefined;
  /** Where the count starts when the face is shown, e.g. 13 for 1,4. */
  from?: number | undefined;
  label: string | PluralLabel;
};

export type GaugeState = {
  /** Needle position, 0..1. */
  position: number;
  /** What the dial shows as the value. */
  text: string;
  label: string;
  /** The number behind `text`, what the counter animates to. */
  value: number;
};

export const TIME_ZONE = "Europe/Warsaw";

/** Needle angle in degrees for a position on the scale. */
export function needleAngle(position: number): number {
  return SWEEP_START + SWEEP * position;
}

function warsawParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/** Full years between an ISO date (YYYY-MM-DD) and today in Poland. */
function yearsSince(since: string, now: Date): number {
  const [y = 0, m = 1, d = 1] = since.split("-").map(Number);
  const today = warsawParts(now);
  const beforeAnniversary = today.month < m || (today.month === m && today.day < d);
  return Math.max(0, today.year - y - (beforeAnniversary ? 1 : 0));
}

function pickLabel(label: GaugeFace["label"], value: number, lang: Languages): string {
  if (typeof label === "string") return label;
  const category = new Intl.PluralRules(lang).select(value);
  return (category in label ? label[category as keyof PluralLabel] : undefined) ?? label.other;
}

export function gaugeState(face: GaugeFace, now: Date, lang: Languages): GaugeState {
  let value: number;
  let text: string | undefined = face.text;
  if (face.value === "clock") {
    const t = warsawParts(now);
    value = t.hour + t.minute / 60;
    text ??= `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
  } else if (typeof face.value === "number") {
    value = face.value;
  } else {
    value = yearsSince(face.value.since, now);
  }
  const digits = Number.isInteger(value) ? 0 : 1;
  text ??= new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  return {
    position: Math.min(1, Math.max(0, value / face.max)),
    text,
    label: pickLabel(face.label, value, lang),
    value,
  };
}

/** Readings of the home page cockpit screen, in the order of its sections. */
export const wayfoldFace: GaugeFace = {
  id: "wayfold",
  scale: ["0", "20", "40", "60", "80", "100"],
  minor: 5,
  max: 100,
  value: 74,
  label: "dni do App Store",
};
export const careerFace: GaugeFace = {
  id: "career",
  scale: ["0", "2", "4", "6", "8", "10"],
  minor: 4,
  max: 10,
  value: { since: "2021-01-01" },
  label: { one: "rok zawodowo", few: "lata zawodowo", many: "lat zawodowo", other: "lat zawodowo" },
};
export const toolsFace: GaugeFace = {
  id: "tools",
  scale: ["0", "2000", "4000", "6000", "8000"],
  minor: 5,
  max: 8000,
  value: 5500,
  label: "instalacji",
};
export const areasFace: GaugeFace = {
  id: "areas",
  scale: ["Web", "Mobilne", "Backend", "Wdrożenie"],
  minor: 1,
  max: 4,
  value: 4,
  label: "obszary",
};
export const clockFace: GaugeFace = {
  id: "clock",
  scale: ["0", "6", "12", "18", "24"],
  minor: 6,
  max: 24,
  value: "clock",
  label: "u mnie teraz",
};
export const homeFaces: GaugeFace[] = [wayfoldFace, careerFace, toolsFace, areasFace, clockFace];
