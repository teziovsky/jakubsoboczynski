export type Theme = "light" | "dark";

const KEY = "theme";
/** The round key on the dashboard goes down first, the world changes after that. */
const KEY_TRAVEL = 190;
const root = document.documentElement;

const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";

function readStored(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return isTheme(value) ? value : null;
  } catch {
    // Storage blocked (private mode, cookies disabled): the choice then lasts for this visit only.
    return null;
  }
}

const systemTheme = (): Theme => (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

export function getTheme(): Theme {
  const current = root.dataset["theme"];
  return isTheme(current) ? current : (readStored() ?? systemTheme());
}

function syncButtons(theme: Theme) {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]")) {
    button.setAttribute("aria-pressed", String(theme === "dark"));
  }
}

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let pending: ReturnType<typeof setTimeout> | undefined;
let fading: ViewTransition | undefined;

function apply(theme: Theme, animate: boolean) {
  clearTimeout(pending);
  const update = () => {
    root.dataset["theme"] = theme;
    syncButtons(theme);
  };
  if (animate && theme !== getTheme() && document.startViewTransition && !isCalm()) {
    // The slower fade of a theme change (site.css); a page change keeps the browser's own.
    // A second change during the fade skips the first; only the latest one takes the class away.
    root.classList.add("theme-fade");
    const transition = document.startViewTransition(update);
    fading = transition;
    transition.finished
      .finally(() => {
        if (fading === transition) root.classList.remove("theme-fade");
      })
      .catch(() => {});
  } else {
    update();
  }
}

/** `delay` in ms: the buttons switch at once, the page follows. Reduced motion skips the wait. */
export function setTheme(theme: Theme, delay = 0): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // See readStored.
  }
  if (delay === 0 || isCalm()) {
    apply(theme, true);
    return;
  }
  clearTimeout(pending);
  syncButtons(theme);
  pending = setTimeout(() => apply(theme, true), delay);
}

export function bindThemeButtons(): void {
  syncButtons(getTheme());

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]")) {
    button.addEventListener("click", () => {
      // The button, not the page, knows the latest choice: the page may still wait for the key to go down.
      const next: Theme = button.getAttribute("aria-pressed") === "true" ? "light" : "dark";
      setTheme(next, button.dataset["themeToggle"] === "dash" ? KEY_TRAVEL : 0);
    });
  }

  // Another tab changed the choice.
  addEventListener("storage", (event) => {
    if (event.key === KEY && isTheme(event.newValue)) apply(event.newValue, false);
  });

  // A page restored from the back/forward cache may carry a stale theme.
  addEventListener("pageshow", (event) => {
    const stored = event.persisted ? readStored() : null;
    if (stored && stored !== getTheme()) apply(stored, false);
  });
}

bindThemeButtons();
