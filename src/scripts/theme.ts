export type Theme = "light" | "dark";

const KEY = "theme";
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

function apply(theme: Theme, animate: boolean) {
  const update = () => {
    root.dataset["theme"] = theme;
    syncButtons(theme);
  };
  if (animate && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(update);
  } else {
    update();
  }
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // See readStored.
  }
  apply(theme, true);
}

export function bindThemeButtons(): void {
  syncButtons(getTheme());

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]")) {
    button.addEventListener("click", () => setTheme(getTheme() === "dark" ? "light" : "dark"));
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
