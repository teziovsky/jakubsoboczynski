import type { Languages } from "@/i18n/ui";
import { type GaugeFace, gaugeState, needleAngle } from "@/lib/gauge-state";

const DURATION = 800;
/** How often the clock and "since" faces are re-read while shown. */
const REFRESH = 15_000;

const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** A time or a range is not a number to count. */
const counts = (face: GaugeFace) => face.value !== "clock" && face.text === undefined;

/**
 * Drives a gauge drawn by `gauge.astro`: all scales are already in the HTML, this picks one,
 * turns the needle (CSS transition), fills the arc and counts the number.
 * Without it the server HTML shows the first face with its final value.
 */
export type Gauge = {
  show(faceId: string): void;
  /** Rests at zero, for a gauge that waits until it comes into view; the text for screen readers stays. */
  zero(): void;
};

export function createGauge(root: HTMLElement | SVGElement): Gauge {
  const faces: GaugeFace[] = JSON.parse(root.dataset["faces"] ?? "[]");
  const lang = (root.dataset["lang"] ?? "pl") as Languages;
  const groups = [...root.querySelectorAll<SVGElement>("[data-face]")];
  const needle = root.querySelector<SVGElement>(".nd2");
  const arc = root.querySelector<SVGElement>(".arc");
  const valueEl = root.querySelector(".gv");
  const labelEl = root.querySelector(".gl");
  const readout = root.dataset["readout"]
    ? document.getElementById(root.dataset["readout"])
    : root.querySelector("[data-gauge-readout]");

  // What the dial currently shows, so the next face counts on from there.
  let shown = 0;
  let started = false;
  let frame = 0;
  let refresh: ReturnType<typeof setInterval> | undefined;

  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearInterval(refresh);
    refresh = undefined;
  }

  function aim(position: number) {
    needle?.style.setProperty("transform", `rotate(${needleAngle(position)}deg)`);
    arc?.style.setProperty("stroke-dashoffset", String(100 - position * 100));
  }

  /** Jumps the needle and arc to zero without their transition, so the first face visibly starts there. */
  function rewind() {
    for (const el of [needle, arc]) el?.style.setProperty("transition", "none");
    aim(0);
    root.getBoundingClientRect(); // force a style flush while the transition is off
    for (const el of [needle, arc]) el?.style.removeProperty("transition");
  }

  function write(face: GaugeFace, animate: boolean) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    const state = gaugeState(face, new Date(), lang);
    aim(state.position);
    if (labelEl) labelEl.textContent = state.label;
    if (readout) readout.textContent = `${state.text} ${state.label}`;
    if (!valueEl) return;
    if (!animate || !counts(face)) {
      valueEl.textContent = state.text;
      // A time or a range is not a number to count on from.
      shown = counts(face) ? state.value : 0;
      return;
    }
    const start = face.from ?? shown;
    const digits = Number.isInteger(state.value) ? 0 : 1;
    const format = new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / DURATION));
      shown = start + (state.value - start) * easeOut(k);
      valueEl.textContent = k < 1 ? format.format(shown) : state.text;
      frame = k < 1 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  }

  return {
    zero() {
      const [face] = faces;
      if (started || reduced() || !face) return;
      stop();
      rewind();
      shown = 0;
      if (valueEl && counts(face)) valueEl.textContent = "0";
    },
    show(faceId) {
      const face = faces.find((f) => f.id === faceId);
      if (!face) return;
      stop();
      const calm = reduced();
      if (!started && !calm) rewind();
      started = true;
      for (const g of groups) g.classList.toggle("on", g.dataset["face"] === faceId);
      write(face, !calm);
      if (face.value === "clock" || typeof face.value === "object") {
        refresh = setInterval(() => write(face, false), REFRESH);
      }
    },
  };
}
