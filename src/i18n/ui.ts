export const languages = {
  pl: "Polski",
  en: "English",
} as const;

export type Languages = keyof typeof languages;

export const defaultLang: Languages = "pl";

export const ui = {
  pl: {
    // On the year sign of a job that goes on: "od 2024".
    "about.since": "od",

    "projects.extensions.aria-label": "Rozszerzenia",
    "projects.installs": "instalacji",
    "projects.smaller": "Mniejsze rzeczy",

    // Under the heading in the share image of the Wayfold page (../jakubsoboczynski-media/og-src/wayfold.html).
    "wayfold.share-note": "Teraz na iPhonie i Androidzie",

    "nav.aria-label": "Menu główne",
    "nav.wayfold": "Wayfold",
    "nav.projects": "Projekty",
    "nav.about": "O mnie",
    "nav.uses": "Uses",
    "nav.contact": "Napisz do mnie",
    "nav.menu": "Menu",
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
    "about.since": "since",

    "projects.extensions.aria-label": "Extensions",
    "projects.installs": "installs",
    "projects.smaller": "Smaller projects",

    "wayfold.share-note": "Now on iPhone and Android",

    "nav.aria-label": "Main menu",
    "nav.wayfold": "Wayfold",
    "nav.projects": "Projects",
    "nav.about": "About me",
    "nav.uses": "Uses",
    "nav.contact": "Get in touch",
    "nav.menu": "Menu",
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
