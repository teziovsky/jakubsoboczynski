import type { SectionId } from "@/lib/content-schema";
import { getLayout, onLayoutChange } from "@/scripts/layout";

export type SelectedBy = "user" | "cruise";
export type SectionListener = (id: SectionId, by: SelectedBy) => void;

export type Sections = {
  /** All sections in their order; the last one is the contact. */
  readonly ids: readonly SectionId[];
  current(): SectionId;
  select(id: SectionId, by: SelectedBy): void;
  next(): void;
  prev(): void;
  /** Called after every choice, also when the same section is chosen again. */
  onChange(cb: SectionListener): void;
};

/** Sets the attributes, `null` removes one. */
function setAttributes(element: Element, values: Record<string, string | null>) {
  for (const [name, value] of Object.entries(values)) {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }
}

/**
 * The five homepage sections and their tabs. The chosen one carries `data-active` (the server marks the
 * first), CSS hides the others in the cockpit. Tab roles exist only in the cockpit: on the road all
 * sections are ordinary parts of the page.
 */
export function createSections(root: HTMLElement): Sections {
  const tabList = root.querySelector<HTMLElement>("[data-section-tabs]");
  const items = [...root.querySelectorAll<HTMLElement>("[data-tab]")].flatMap((tab) => {
    const id = tab.dataset["tab"] as SectionId;
    const panel = root.querySelector<HTMLElement>(`[data-section="${id}"]`);
    return panel ? [{ id, tab, panel, label: panel.getAttribute("aria-labelledby") }] : [];
  });
  const first = items.find(({ panel }) => "active" in panel.dataset) ?? items[0];
  if (!tabList || !first) throw new Error("The homepage has no section tabs");

  const listeners: SectionListener[] = [];
  let active = first;

  const find = (id: string) => items.find((item) => item.id === id);
  const fromHash = (hash: string) => find(hash.slice(1));

  const render = () => {
    const cockpit = getLayout() === "cockpit";
    setAttributes(tabList, {
      hidden: cockpit ? null : "",
      role: cockpit ? "tablist" : null,
      "aria-orientation": cockpit ? "vertical" : null,
    });
    for (const item of items) {
      const { id, tab, panel, label } = item;
      const selected = item === active;
      setAttributes(tab, {
        id: cockpit ? `tab-${id}` : null,
        role: cockpit ? "tab" : null,
        "aria-selected": cockpit ? String(selected) : null,
        "aria-controls": cockpit ? panel.id : null,
        tabindex: cockpit ? (selected ? "0" : "-1") : null,
      });
      setAttributes(panel, {
        "data-active": selected ? "" : null,
        role: cockpit ? "tabpanel" : null,
        "aria-labelledby": cockpit ? `tab-${id}` : label,
        // Only a panel with nothing to focus needs its own tab stop.
        tabindex: cockpit && !panel.querySelector("a[href], button") ? "0" : null,
      });
    }
  };

  function choose(item: typeof active, by: SelectedBy) {
    // Focus in the panel that is about to be hidden would be lost; the keys and the tabs keep their own.
    const stranded = item !== active && active.panel.contains(document.activeElement);
    active = item;
    render();
    if (stranded && getLayout() === "cockpit") item.tab.focus({ preventScroll: true });
    for (const listener of listeners) listener(item.id, by);
  }

  /** The item `steps` away from the active one, in a loop. */
  const beside = (steps: number) => {
    const index = (items.indexOf(active) + steps + items.length) % items.length;
    return items[index] ?? active;
  };

  for (const item of items) item.tab.addEventListener("click", () => choose(item, "user"));

  tabList.addEventListener("keydown", (event) => {
    const targets: Record<string, () => typeof active | undefined> = {
      ArrowDown: () => beside(1),
      ArrowRight: () => beside(1),
      ArrowUp: () => beside(-1),
      ArrowLeft: () => beside(-1),
      Home: () => items[0],
      End: () => items.at(-1),
    };
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = targets[event.key]?.();
    if (!target) return;
    event.preventDefault();
    choose(target, "user");
    target.tab.focus();
  });

  addEventListener("hashchange", () => {
    const item = fromHash(location.hash);
    if (item) choose(item, "user");
  });

  // `hashchange` stays silent when the address already ends with the same section.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href*='#']") : null;
    if (!link || link.hash !== location.hash || link.pathname !== location.pathname || link.host !== location.host)
      return;
    const item = fromHash(link.hash);
    if (item) choose(item, "user");
  });

  onLayoutChange(render);
  active = fromHash(location.hash) ?? active;
  render();
  // Until now the section from the address was shown by CSS alone, see src/lib/head-script.ts.
  delete document.documentElement.dataset["fromHash"];

  return {
    ids: items.map(({ id }) => id),
    current: () => active.id,
    select(id, by) {
      const item = find(id);
      if (item) choose(item, by);
    },
    next: () => choose(beside(1), "user"),
    prev: () => choose(beside(-1), "user"),
    onChange: (cb) => void listeners.push(cb),
  };
}
