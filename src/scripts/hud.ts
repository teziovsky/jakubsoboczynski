/** How long a result stays, and how long one that the visitor has to read or copy by hand does. */
const STAY = 2600;
const STAY_LONG = 10_000;
/** The words go after the display has faded out, see hud.astro. */
const FADE = 250;

export type Hud = {
  /** The name of the key under the mouse or with focus, until `hideHint`. */
  hint(text: string): void;
  hideHint(): void;
  /** A result, also read out by screen readers. With `keep` it stays longer and hints do not replace it. */
  announce(text: string, options?: { keep?: boolean }): void;
};

export function createHud(root: HTMLElement): Hud {
  const hintText = root.querySelector("[data-hud-hint]");
  const statusText = root.querySelector("[role=status]");
  if (!hintText || !statusText) throw new Error("The HUD is incomplete");
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (hint: string, status: string, keep = false) => {
    clearTimeout(timer);
    hintText.textContent = hint;
    statusText.textContent = status;
    root.toggleAttribute("data-on", true);
    root.toggleAttribute("data-keep", keep);
  };

  const hide = () => {
    clearTimeout(timer);
    root.removeAttribute("data-on");
    root.removeAttribute("data-keep");
    timer = setTimeout(() => {
      hintText.textContent = "";
      statusText.textContent = "";
    }, FADE);
  };

  return {
    hint(text) {
      if (!root.hasAttribute("data-keep")) show(text, "");
    },
    hideHint() {
      if (!statusText.textContent) hide();
    },
    announce(text, { keep = false } = {}) {
      show("", text, keep);
      timer = setTimeout(hide, keep ? STAY_LONG : STAY);
    },
  };
}
