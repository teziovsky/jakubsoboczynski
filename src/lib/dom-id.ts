const counters = new WeakMap<object, number>();

/**
 * Id for an inline SVG definition (gradient, filter). The counter belongs to one page render
 * (pass `Astro.request`), so ids are unique on a page and the same on every build.
 */
export function domId(page: object, prefix: string): string {
  const n = counters.get(page) ?? 0;
  counters.set(page, n + 1);
  return `${prefix}${n.toString(36)}`;
}
