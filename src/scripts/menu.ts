import { WIDE_QUERY } from "@/scripts/layout";

/**
 * Only what a native popover does not do itself (see visor-menu.astro): keeps `aria-expanded` of the buttons
 * true to the state, closes the visor when the window grows past the phone layout, and on a link to a place on
 * the same page closes it and brings focus to the heading there. The page already scrolls to the target.
 */
const visor = document.querySelector<HTMLElement>("#visor-menu");

if (visor) {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[popovertarget='visor-menu']");
  const expose = (open: boolean) => {
    for (const button of buttons) button.setAttribute("aria-expanded", String(open));
  };

  visor.addEventListener("toggle", (event) => expose((event as ToggleEvent).newState === "open"));
  expose(visor.matches(":popover-open"));

  // A visor left open in a hidden state would keep focus in a place nobody can see.
  matchMedia(WIDE_QUERY).addEventListener("change", ({ matches }) => {
    if (matches) visor.hidePopover();
  });
}

document.addEventListener("click", ({ target }) => {
  const link = target instanceof Element ? target.closest<HTMLAnchorElement>("header a[href*='#']") : null;
  if (!link || link.pathname !== location.pathname || link.host !== location.host) return;

  // Closing first: it gives focus back to the button, and the heading takes it from there.
  if (visor?.matches(":popover-open")) visor.hidePopover();

  const heading = document.getElementById(link.hash.slice(1))?.querySelector<HTMLElement>("h1, h2");
  if (!heading) return;
  heading.tabIndex = -1;
  // After the jump: going to a place that cannot take focus itself makes the browser drop the focus. Firefox
  // jumps in a task after this click, sometimes even after the next frame; `hashchange` always comes after it,
  // but only when the address changes.
  const focus = () => heading.focus({ preventScroll: true });
  requestAnimationFrame(focus);
  if (link.hash !== location.hash)
    addEventListener("hashchange", () => location.hash === link.hash && focus(), { once: true });
});
