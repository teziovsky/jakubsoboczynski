export const languages = {
  pl: "Polski",
  en: "English",
} as const;

export type Languages = keyof typeof languages;

export const defaultLang: Languages = "pl";

export const ui = {
  pl: {
    "sidebar.homepage": "Strona główna",
    "sidebar.about-me": "O mnie",
    "sidebar.projects": "Projekty",
    "sidebar.uses": "Uses",

    "footer.i18n.aria-label": "Otwórz bieżącą stronę w języku",

    "about-me.seo.title": "Cześć!",
    "about-me.seo.description":
      "Kilka zdań o mnie, moim doświadczeniu, pasji, zainteresowaniach oraz aktualnych ścieżkach rozwoju!",

    "projects.seo.title": "Projekty",
    "projects.seo.description": "Lista moich dotychczasowych projektów i realizacji!",
    "projects.title": "Projekty",
    "projects.github.aria-label": "Przejdź do plików źródłowych projektu",
    "projects.demo.aria-label": "Przejdź do strony głównej projekstu",
    "projects.technologies.title": "Technologie",
    "projects.store.aria-label": "Pobierz aplikację z",
    "projects.store.soon": "Wkrótce",
    "projects.extensions.aria-label": "Rozszerzenia",
    "projects.installs": "instalacji",
    "projects.smaller": "Mniejsze rzeczy",

    "uses.seo.title": "Sprzęt i narzędzia",
    "uses.seo.description": "Aktualna lista sprzętu, oprogramowania oraz narzędzi, z których regularnie korzystam!",
    "uses.title": "Uses",
    "uses.last-update.title": "Ostatnia aktualizacja",

    "404.seo.title": "Nie znaleziono strony",
    "404.seo.description":
      "Szukana strona nie została znaleziona. Wróć do strony głównej i dowiedz się więcej na mój temat!",
    "404.title": "404",
    "404.go-back-button": "Zabierz mnie stąd",

    "nav.aria-label": "Menu główne",
    "nav.wayfold": "Wayfold",
    "nav.projects": "Projekty",
    "nav.about": "O mnie",
    "nav.uses": "Uses",
    "nav.contact": "Napisz do mnie",
    "nav.menu": "Menu",
    "nav.language": "EN",
    "nav.language-name": "English",
    "nav.on-this-page": "Na tej stronie",

    "theme.toggle": "Tryb ciemny",

    "home.tabs.aria-label": "Sekcje strony głównej",

    // Keys on the steering wheel and what they say on the windscreen; {} is the name of a button or the address.
    // The name of the OK key starts with its letters, so it can be called by what it shows.
    "keys.up": "Poprzednia sekcja",
    "keys.down": "Następna sekcja",
    "keys.ok": "OK",
    "keys.ok.open": "OK: otwórz {}",
    "keys.ok.contact": "OK: przejdź do kontaktu",
    "keys.cruise": "Tempomat: pokaż wszystkie sekcje po kolei",
    "keys.peaks": "Nazwy szczytów",
    "keys.email": "Kopiuj adres e-mail",
    "hud.opening": "Otwieram: {}",
    "hud.cruise-on": "Tempomat: pokazuję sekcje po kolei",
    "hud.cruise-off": "Tempomat wyłączony",
    "hud.cruise-end": "Koniec trasy",
    "hud.peaks-on": "Widok z Podhala na Tatry",
    "hud.peaks-off": "Nazwy szczytów ukryte",
    "hud.copied": "Skopiowano: {}",

    "footer.nav.aria-label": "Strony",
  },
  en: {
    "sidebar.homepage": "Homepage",
    "sidebar.about-me": "About me",
    "sidebar.projects": "Projects",
    "sidebar.uses": "Uses",

    "footer.i18n.aria-label": "Open the current page in the language",

    "about-me.seo.title": "Hello!",
    "about-me.seo.description":
      "A few words about me, my experience, passion, interests and current development paths!",

    "projects.seo.title": "Projects",
    "projects.seo.description": "List of my previous projects and implementations!",
    "projects.title": "Projects",
    "projects.github.aria-label": "Go to the project source",
    "projects.demo.aria-label": "Go to the project home page",
    "projects.technologies.title": "Technologies",
    "projects.store.aria-label": "Get the app from",
    "projects.store.soon": "Coming soon",
    "projects.extensions.aria-label": "Extensions",
    "projects.installs": "installs",
    "projects.smaller": "Smaller projects",

    "uses.seo.title": "Uses",
    "uses.seo.description": "A current list of hardware, software and tools that I use regularly!",
    "uses.title": "Uses",
    "uses.last-update.title": "Last update",

    "404.seo.title": "Page not found",
    "404.seo.description":
      "The page you were looking for was not found. Return to the home page and learn more about me!",
    "404.title": "404",
    "404.go-back-button": "Take me away from here",

    "nav.aria-label": "Main menu",
    "nav.wayfold": "Wayfold",
    "nav.projects": "Projects",
    "nav.about": "About me",
    "nav.uses": "Uses",
    "nav.contact": "Get in touch",
    "nav.menu": "Menu",
    "nav.language": "PL",
    "nav.language-name": "Polski",
    "nav.on-this-page": "On this page",

    "theme.toggle": "Dark mode",

    "home.tabs.aria-label": "Homepage sections",

    "keys.up": "Previous section",
    "keys.down": "Next section",
    "keys.ok": "OK",
    "keys.ok.open": "OK: open {}",
    "keys.ok.contact": "OK: go to contact",
    "keys.cruise": "Cruise control: show all sections in turn",
    "keys.peaks": "Peak names",
    "keys.email": "Copy email address",
    "hud.opening": "Opening: {}",
    "hud.cruise-on": "Cruise control: sections in turn",
    "hud.cruise-off": "Cruise control off",
    "hud.cruise-end": "End of route",
    "hud.peaks-on": "The Tatras from Podhale",
    "hud.peaks-off": "Peak names hidden",
    "hud.copied": "Copied: {}",

    "footer.nav.aria-label": "Pages",
  },
} as const;

export const routes = {
  pl: {
    projekty: "projekty",
  },
  en: {
    projekty: "projects",
  },
} as const;
