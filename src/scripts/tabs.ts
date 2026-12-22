export type TabListener = (id: string) => void;

/**
 * Tabs that are plain content until this runs. `[data-tabs]` holds a hidden `[data-tab-list]` of buttons
 * `[data-tab-button="<id>"]` and the panels `[data-tab-panel="<id>"]`, all of them shown. This reveals the list,
 * adds the tab roles and shows one panel at a time; the first one is chosen. The keys are those of the cockpit's
 * section tabs (src/scripts/sections.ts): arrows in a loop, Home and End, one tab stop.
 */
export function createTabs(root: HTMLElement, onSelect: TabListener) {
  const list = root.querySelector<HTMLElement>("[data-tab-list]");
  const items = [...root.querySelectorAll<HTMLElement>("[data-tab-button]")].flatMap((tab) => {
    const id = tab.dataset["tabButton"] ?? "";
    const panel = root.querySelector<HTMLElement>(`[data-tab-panel="${id}"]`);
    return panel ? [{ id, tab, panel }] : [];
  });
  const first = items[0];
  if (!list || !first) return;
  let active = first;

  list.hidden = false;
  list.setAttribute("role", "tablist");
  for (const { tab, panel } of items) {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    // Only a panel with nothing to focus needs its own tab stop.
    if (!panel.querySelector("a[href], button")) panel.tabIndex = 0;
  }

  const render = () => {
    for (const item of items) {
      const selected = item === active;
      item.tab.setAttribute("aria-selected", String(selected));
      item.tab.tabIndex = selected ? 0 : -1;
      item.panel.hidden = !selected;
    }
  };

  const choose = (item: typeof active) => {
    active = item;
    render();
    onSelect(item.id);
  };

  /** The item `steps` away from the active one, in a loop. */
  const beside = (steps: number) => items[(items.indexOf(active) + steps + items.length) % items.length] ?? active;

  for (const item of items) item.tab.addEventListener("click", () => choose(item));

  list.addEventListener("keydown", (event) => {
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
    choose(target);
    target.tab.focus();
  });

  render();
  // From here on the panels follow the `hidden` attributes, not the CSS that hid them before the first paint.
  root.toggleAttribute("data-tabs-ready", true);
}
