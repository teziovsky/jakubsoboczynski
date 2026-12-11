import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type GaugeFace, gaugeState, needleAngle } from "@/lib/gauge-state";
import { gaugeArc, gaugeLabelPoints, gaugePoint, gaugeTicks } from "@/lib/geometry/gauge";
import { createGauge } from "@/scripts/gauge";

// Same shapes as the homepage frontmatter, kept here so the tests do not depend on content.
const wayfoldFace: GaugeFace = {
  id: "wayfold",
  scale: ["0", "20", "40", "60", "80", "100"],
  minor: 5,
  max: 100,
  value: 74,
  label: "dni do App Store",
};
const careerFace: GaugeFace = {
  id: "career",
  scale: ["0", "2", "4", "6", "8", "10"],
  minor: 4,
  max: 10,
  value: { since: "2021-01-01" },
  label: { one: "rok zawodowo", few: "lata zawodowo", many: "lat zawodowo", other: "lat zawodowo" },
};
const toolsFace: GaugeFace = {
  id: "tools",
  scale: ["0", "2000", "4000", "6000", "8000"],
  minor: 5,
  max: 8000,
  value: 5500,
  label: "instalacji",
};
const areasFace: GaugeFace = {
  id: "areas",
  scale: ["Web", "Mobilne", "Backend", "Wdrożenie"],
  minor: 1,
  max: 4,
  value: 4,
  label: "obszary",
};
const clockFace: GaugeFace = {
  id: "clock",
  scale: ["0", "6", "12", "18", "24"],
  minor: 6,
  max: 24,
  value: "clock",
  label: "u mnie teraz",
};
const homeFaces: GaugeFace[] = [wayfoldFace, careerFace, toolsFace, areasFace, clockFace];

const secondsFace: GaugeFace = {
  id: "seconds",
  scale: ["0", "3", "6", "9", "12", "15"],
  minor: 5,
  max: 15,
  value: 1.4,
  from: 13,
  label: "sekundy zamiast 13",
};
const now = new Date("2026-12-11T12:00:00Z");

describe("gaugeState", () => {
  const years = (iso: string) => gaugeState(careerFace, new Date(iso), "pl");

  it("counts full years since a date, in the Polish calendar", () => {
    expect(years("2026-12-11T12:00:00Z")).toMatchObject({ text: "5", label: "lat zawodowo", position: 0.5 });
    expect(years("2026-12-31T23:30:00Z").text).toBe("6"); // already 2027 in Poland
    expect(years("2026-12-31T22:30:00Z").text).toBe("5");
  });

  it("does not count a year before its anniversary", () => {
    expect(years("2026-01-01T00:30:00Z").text).toBe("5");
    expect(years("2025-12-31T12:00:00Z").text).toBe("4");
  });

  it("inflects the label for the number", () => {
    expect(years("2022-06-01T12:00:00Z").label).toBe("rok zawodowo");
    expect(years("2023-06-01T12:00:00Z").label).toBe("lata zawodowo");
    expect(years("2026-06-01T12:00:00Z").label).toBe("lat zawodowo");
  });

  it("keeps the needle on the scale", () => {
    expect(years("2035-06-01T12:00:00Z").position).toBe(1);
    expect(years("2035-06-01T12:00:00Z").text).toBe("14");
    expect(years("2020-06-01T12:00:00Z").position).toBe(0);
  });

  it("shows Polish time of day with daylight saving", () => {
    expect(gaugeState(clockFace, new Date("2026-07-01T10:30:00Z"), "pl").text).toBe("12:30");
    expect(gaugeState(clockFace, new Date("2026-12-01T10:30:00Z"), "pl").text).toBe("11:30");
    expect(gaugeState(clockFace, new Date("2026-12-01T10:30:00Z"), "pl").label).toBe("u mnie teraz");
  });

  it("places the clock needle by the time of day", () => {
    expect(gaugeState(clockFace, new Date("2026-12-01T11:00:00Z"), "pl").position).toBe(0.5); // 12:00
    expect(gaugeState(clockFace, new Date("2026-12-01T22:30:00Z"), "pl").text).toBe("23:30");
  });

  it("formats numbers for the language", () => {
    expect(gaugeState(secondsFace, now, "pl").text).toBe("1,4");
    expect(gaugeState(secondsFace, now, "en").text).toBe("1.4");
    expect(gaugeState(toolsFace, now, "pl")).toMatchObject({ text: "5500", position: 5500 / 8000 });
  });

  it("lets a face override the number with text", () => {
    const range: GaugeFace = { ...secondsFace, id: "range", value: 4, text: "1–7", from: undefined };
    expect(gaugeState(range, now, "pl")).toMatchObject({ text: "1–7", value: 4 });
  });

  it("describes the five home page readings", () => {
    expect(homeFaces.map((f) => f.id)).toEqual(["wayfold", "career", "tools", "areas", "clock"]);
    expect(gaugeState(areasFace, now, "pl")).toMatchObject({ text: "4", label: "obszary", position: 1 });
    expect(gaugeState(homeFaces[0] as GaugeFace, now, "pl")).toMatchObject({ text: "74", position: 0.74 });
  });
});

describe("needleAngle", () => {
  it("runs 240 degrees from 150", () => {
    expect(needleAngle(0)).toBe(150);
    expect(needleAngle(0.74)).toBeCloseTo(327.6);
    expect(needleAngle(1)).toBe(390);
  });
});

describe("gauge geometry", () => {
  it("puts the scale ends at 150 and 30 degrees", () => {
    expect(gaugePoint(0, 0, 10, 0)).toBe("-8.7 5.0");
    expect(gaugePoint(0, 0, 10, 1)).toBe("8.7 5.0");
  });

  it("draws the whole scale as one large arc", () => {
    expect(gaugeArc(0, 0, 10)).toBe("M-8.7 5.0A10 10 0 1 1 8.7 5.0");
  });

  it("splits ticks into labelled and minor ones", () => {
    const { major, minor } = gaugeTicks({ cx: 0, cy: 0, r: 100, labels: 3, minor: 2, majorLength: 10, minorLength: 5 });
    expect(major.match(/M/g)).toHaveLength(3);
    expect(minor.match(/M/g)).toHaveLength(2);
  });

  it("spreads labels evenly and copes with a single one", () => {
    const labels = gaugeLabelPoints(3, 0, 0, 10);
    expect(labels).toHaveLength(3);
    expect(labels[1]?.y).toBeCloseTo(-10); // middle of the sweep points straight up
    expect(gaugeLabelPoints(1, 0, 0, 10)).toHaveLength(1);
  });
});

/** Just enough DOM for createGauge: elements with style, text, dataset and class toggling. */
function el(dataset: Record<string, string> = {}) {
  const props = new Map<string, string>();
  const classes = new Set<string>();
  return {
    dataset,
    textContent: "",
    props,
    classes,
    style: {
      setProperty: (k: string, v: string) => void props.set(k, v),
      removeProperty: (k: string) => void props.delete(k),
    },
    classList: {
      toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)),
    },
  };
}

function fakeGauge(faces: GaugeFace[]) {
  const parts = {
    needle: el(),
    arc: el(),
    value: el(),
    label: el(),
    readout: el(),
    groups: faces.map((f) => el({ face: f.id })),
  };
  const select: Record<string, unknown> = {
    ".nd2": parts.needle,
    ".arc": parts.arc,
    ".gv": parts.value,
    ".gl": parts.label,
    "[data-gauge-readout]": parts.readout,
  };
  const root = {
    dataset: { faces: JSON.stringify(faces), lang: "pl" },
    querySelector: (s: string) => select[s] ?? null,
    querySelectorAll: () => parts.groups,
    getBoundingClientRect: () => ({}),
  };
  return { gauge: createGauge(root as unknown as HTMLElement), ...parts };
}

describe("createGauge", () => {
  let reduced = false;
  let rafs: Map<number, FrameRequestCallback>;
  let id = 0;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance", "Date"] });
    vi.setSystemTime(now);
    reduced = false;
    rafs = new Map();
    id = 0;
    vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafs.set(++id, cb);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => void rafs.delete(n));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Runs the pending animation frames at the current fake time. */
  const frame = () => {
    const pending = [...rafs.values()];
    rafs.clear();
    for (const cb of pending) cb(performance.now());
  };

  it("selects the face, turns the needle and fills the arc", () => {
    const g = fakeGauge([toolsFace, careerFace]);
    g.gauge.show("career");
    expect(g.groups.map((x) => x.classes.has("on"))).toEqual([false, true]);
    expect(g.needle.props.get("transform")).toBe("rotate(270deg)");
    expect(g.arc.props.get("stroke-dashoffset")).toBe("50");
    expect(g.label.textContent).toBe("lat zawodowo");
    expect(g.readout.textContent).toBe("5 lat zawodowo");
  });

  it("counts up from zero on the first face and ends exactly on the value", () => {
    const g = fakeGauge([toolsFace]);
    g.gauge.show("tools");
    frame();
    expect(Number(g.value.textContent)).toBeLessThan(5500);
    vi.advanceTimersByTime(400);
    frame();
    const mid = Number(g.value.textContent);
    expect(mid).toBeGreaterThan(2000);
    expect(mid).toBeLessThan(5500);
    vi.advanceTimersByTime(500);
    frame();
    expect(g.value.textContent).toBe("5500");
    expect(rafs.size).toBe(0);
  });

  it("counts on from the previous face, or from the face's own start", () => {
    const g = fakeGauge([toolsFace, secondsFace]);
    g.gauge.show("tools");
    vi.advanceTimersByTime(1000);
    frame();
    g.gauge.show("seconds");
    frame();
    expect(g.value.textContent).toBe("13,0"); // decimals stay constant while counting
  });

  it("never leaves two animations running when shown again mid-count", () => {
    const g = fakeGauge([toolsFace, careerFace]);
    g.gauge.show("tools");
    vi.advanceTimersByTime(300);
    frame();
    g.gauge.show("career");
    expect(rafs.size).toBe(1);
    vi.advanceTimersByTime(1000);
    frame();
    expect(g.value.textContent).toBe("5");
    expect(rafs.size).toBe(0);
  });

  it("shows the result at once with reduced motion", () => {
    reduced = true;
    const g = fakeGauge([toolsFace]);
    g.gauge.show("tools");
    expect(rafs.size).toBe(0);
    expect(g.value.textContent).toBe("5500");
    expect(g.needle.props.has("transition")).toBe(false);
  });

  it("re-reads the clock while it is shown and stops when another face is", () => {
    const g = fakeGauge([clockFace, toolsFace]);
    g.gauge.show("clock");
    expect(g.value.textContent).toBe("13:00");
    vi.setSystemTime(new Date("2026-12-11T12:20:00Z"));
    vi.advanceTimersByTime(15_000);
    expect(g.value.textContent).toBe("13:20");
    g.gauge.show("tools");
    vi.setSystemTime(new Date("2026-12-11T14:00:00Z"));
    vi.advanceTimersByTime(60_000);
    frame();
    expect(g.value.textContent).not.toMatch(":");
  });

  it("counts from zero after the clock, not from the hour", () => {
    const g = fakeGauge([clockFace, toolsFace]);
    g.gauge.show("clock");
    expect(g.value.textContent).toBe("13:00");
    g.gauge.show("tools");
    frame();
    expect(g.value.textContent).toBe("0");
  });

  it("ignores unknown faces", () => {
    const g = fakeGauge([toolsFace]);
    g.gauge.show("nope");
    expect(g.value.textContent).toBe("");
  });
});
