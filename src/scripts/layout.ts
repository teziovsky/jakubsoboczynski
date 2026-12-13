export type Layout = "cockpit" | "road";

/** 1280 x 700 px at the usual font size; em, so a larger default font switches to the road. */
export const COCKPIT_QUERY = "(min-width: 80em) and (min-height: 43.75em)";

/**
 * Below the cockpit: from here up the road has two columns, below it is the phone layout. In px, like the
 * container query of the aside gauge (gauge.astro) and the media queries in road.css.
 */
export const WIDE_QUERY = "(min-width: 900px)";

/** Sent to `window` by the inline script right after it has changed the layout. */
export const LAYOUT_EVENT = "layoutchange";

/** The layout itself is set on <html> by the inline script in src/lib/head-script.ts. */
export function getLayout(): Layout {
  return document.documentElement.dataset["layout"] === "cockpit" ? "cockpit" : "road";
}

/** Calls back after the window has crossed the threshold; `data-layout` is already up to date then. */
export function onLayoutChange(cb: (layout: Layout) => void): void {
  addEventListener(LAYOUT_EVENT, () => cb(getLayout()));
}
