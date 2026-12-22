import type { Cruise } from "@/scripts/cruise";
import type { Hud } from "@/scripts/hud";
import { onLayoutChange } from "@/scripts/layout";
import type { Sections } from "@/scripts/sections";

/** How long the envelope shows its check mark, and the button opened with OK looks pressed. */
const DONE = 2200;
const PRESS = 260;

const root = document.documentElement;

/** Puts a name into a template from the key's data attributes, e.g. "OK: open {}". */
const fill = (template: string | undefined, name: string) => (template ?? "").replace("{}", () => name);

/** Shows a mark on an element for a moment. */
function flash(element: HTMLElement, attribute: string, time: number) {
  element.setAttribute(attribute, "");
  setTimeout(() => element.removeAttribute(attribute), time);
}

/** The older way to the clipboard, for pages without HTTPS and browsers that refuse the new one. */
function copyFromField(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

export type WheelKeys = {
  /**
   * Makes a choice the way the up and down keys do and says where it went. A choice made as "user" stops the
   * cruise, and then the HUD says that instead.
   */
  choose(select: () => void): void;
};

/** Binds the keys that are on the page, whichever they are, and shows them: without this script they would do nothing. */
export function bindWheelKeys({ sections, hud, cruise }: { sections: Sections; hud: Hud; cruise: Cruise }): WheelKeys {
  const keys = [...document.querySelectorAll<HTMLButtonElement>("[data-key]")];
  const find = (id: string) => keys.find((key) => key.dataset["key"] === id);
  const ok = find("ok");
  // The cockpit and the phone have one each.
  const peaksKeys = keys.filter((key) => key.dataset["key"] === "peaks");
  const peaks = peaksKeys[0];
  let hinted: HTMLButtonElement | undefined;

  const mainLink = () =>
    document.querySelector<HTMLAnchorElement>(`[data-section="${sections.current()}"] [data-primary]`);
  const nameOf = (element: HTMLElement) => element.textContent?.trim() ?? "";

  /**
   * Chooses a section and says which one, with the name of its tab. When that stops the cruise,
   * the HUD keeps saying so instead.
   */
  function choose(select: () => void) {
    const cruising = cruise.running();
    select();
    const tab = document.querySelector<HTMLElement>(`[data-tab="${sections.current()}"]`);
    if (tab && !cruising) hud.announce(nameOf(tab));
  }

  function nameOk() {
    if (!ok) return;
    const link = mainLink();
    ok.setAttribute("aria-label", link ? fill(ok.dataset["open"], nameOf(link)) : (ok.dataset["contact"] ?? ""));
    if (hinted === ok) hint(ok);
  }

  function hint(key: HTMLButtonElement) {
    hinted = key;
    hud.hint(key.getAttribute("aria-label") ?? "");
  }

  function hideHint() {
    hinted = undefined;
    hud.hideHint();
  }

  function openMainLink(key: HTMLButtonElement) {
    const link = mainLink();
    if (!link) {
      const contact = sections.ids.at(-1);
      if (contact) choose(() => sections.select(contact, "user"));
      return;
    }
    flash(link, "data-pressed", PRESS);
    hud.announce(fill(key.dataset["opening"], nameOf(link)));
    link.click();
  }

  const peaksShown = () => root.dataset["peaks"] === "true";
  function showPeaks(on: boolean) {
    root.dataset["peaks"] = String(on);
    for (const key of peaksKeys) key.setAttribute("aria-pressed", String(on));
  }
  function togglePeaks() {
    showPeaks(!peaksShown());
    hud.announce((peaksShown() ? peaks?.dataset["on"] : peaks?.dataset["off"]) ?? "");
  }

  async function copyAddress(key: HTMLButtonElement) {
    const address = key.dataset["address"] ?? "";
    let copied: boolean;
    try {
      await navigator.clipboard.writeText(address);
      copied = true;
    } catch {
      copied = copyFromField(address);
      key.focus({ preventScroll: true });
    }
    hud.announce(copied ? fill(key.dataset["copied"], address) : address, { keep: !copied });
    if (copied) flash(key, "data-done", DONE);
  }

  const actions: Record<string, (key: HTMLButtonElement) => void> = {
    up: () => choose(() => sections.prev()),
    down: () => choose(() => sections.next()),
    ok: openMainLink,
    cruise: () => cruise.toggle(),
    peaks: togglePeaks,
    email: (key) => void copyAddress(key),
  };

  for (const key of keys) {
    key.addEventListener("click", () => actions[key.dataset["key"] ?? ""]?.(key));
    key.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") hint(key);
    });
    key.addEventListener("pointerleave", hideHint);
    key.addEventListener("focus", () => {
      if (key.matches(":focus-visible")) hint(key);
    });
    key.addEventListener("blur", hideHint);
    key.hidden = false;
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && peaksShown()) togglePeaks();
  });
  onLayoutChange(() => showPeaks(false));
  sections.onChange(nameOk);
  nameOk();
  return { choose };
}
