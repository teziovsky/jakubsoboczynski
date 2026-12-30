import { type Locator, type Page, expect, test } from "@playwright/test";

import { contrastBehindText } from "./helpers/contrast";

type Size = { width: number; height: number };

const phone = { width: 390, height: 844 };
const small = { width: 360, height: 640 };
const desk = { width: 1024, height: 768 };
const desktop = { width: 1440, height: 900 };
const name = ({ width, height }: Size) => `${width}x${height}`;

/** An address the site does not have, so the server answers with the 404 page. */
const missing = "/nie-ma-takiej-strony/";

/** What the header, the menu and the language link say in each language. */
const words = {
  pl: {
    menu: ["Wayfold", "Kontakt", "Projekty", "O mnie", "Uses"],
    write: "Napisz do mnie",
    contact: "Kontakt",
    other: { code: "en", name: "English" },
  },
  en: {
    menu: ["Wayfold", "Contact", "Projects", "About me", "Uses"],
    write: "Get in touch",
    contact: "Contact",
    other: { code: "pl", name: "Polski" },
  },
};

/**
 * Every page on <SubpageLayout>. The tests in "every subpage" run for each; a new page only adds its entry.
 * `current` is its name in the header (none for the 404 page), `other` the address its language link leads to.
 * The 404 pages lead to the homepage of the other language. `astro preview` serves the English 404 page at its
 * own address; on Cloudflare every missing English address gets it (deployed.spec.ts).
 */
const subpages: { path: string; lang: keyof typeof words; current?: string; other: string }[] = [
  { path: "/wayfold/", lang: "pl", current: "Wayfold", other: "/en/wayfold/" },
  { path: "/projekty/", lang: "pl", current: "Projekty", other: "/en/projekty/" },
  { path: "/o-mnie/", lang: "pl", current: "O mnie", other: "/en/o-mnie/" },
  { path: "/uses/", lang: "pl", current: "Uses", other: "/en/uses/" },
  { path: missing, lang: "pl", other: "/en/" },
  { path: "/en/wayfold/", lang: "en", current: "Wayfold", other: "/wayfold/" },
  { path: "/en/projekty/", lang: "en", current: "Projects", other: "/projekty/" },
  { path: "/en/o-mnie/", lang: "en", current: "About me", other: "/o-mnie/" },
  { path: "/en/uses/", lang: "en", current: "Uses", other: "/uses/" },
  { path: "/en/404/", lang: "en", other: "/" },
];

async function open(page: Page, path: string, size: Size) {
  await page.setViewportSize(size);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

const box = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
const gauge = (page: Page) => page.locator(".road-aside [data-gauge]");

/** Puts the top of an element at the given share of the window height, without smooth scrolling. */
async function scrollToShare(locator: Locator, share: number) {
  await locator.evaluate((element, at) => {
    const top = element.getBoundingClientRect().top + scrollY - innerHeight * at;
    scrollTo({ top, behavior: "instant" });
  }, share);
}

/** Whether the middle of an element is painted by the element itself and not by something on top of it. */
const uncovered = (locator: Locator) =>
  locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    return top === element || element.contains(top);
  });

test.describe("Wayfold page", () => {
  test("headings come in the order of the story", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    await expect(page.locator("main :is(h1, h2)")).toHaveText([
      "Od pierwszego szkicu do App Store w niecałe 11 tygodni",
      "W skrócie",
      "Skąd się wziął",
      "Zaznaczasz tylko miasta",
      "Droga do App Store",
      "Problemy, które musiałem rozwiązać",
      "Co zmieniłem po drodze",
      "Jak pracuję z AI",
      "Co dalej",
    ]);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page).toHaveTitle("Jak powstał Wayfold, mapa podróży na iPhone’a i Androida");
  });

  test("buttons lead to the demo, both stores and Wayfold", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    const main = page.locator("main");
    await expect(main.getByRole("link", { name: "Wypróbuj demo" })).toHaveAttribute(
      "href",
      "https://app.wayfold.pl/?demo=1&lang=pl",
    );
    await expect(main.getByRole("link", { name: "Pobierz z App Store" })).toHaveAttribute(
      "href",
      "https://apps.apple.com/app/id6838489780",
    );
    await expect(main.getByRole("link", { name: "Pobierz z Google Play" })).toHaveAttribute(
      "href",
      "https://play.google.com/store/apps/details?id=com.teziovsky.wayfold",
    );
    await expect(main.getByRole("link", { name: "Otwórz Wayfold" })).toHaveAttribute("href", "https://wayfold.pl");
    await expect(main.getByRole("link", { name: "mapa odwiedzonych krajów" })).toHaveAttribute(
      "href",
      "https://wayfold.pl/mapa-odwiedzonych-krajow/",
    );
    // The contact is only in the footer.
    await expect(main.getByRole("link", { name: "Napisz do mnie" })).toHaveCount(0);
  });

  test("the English page tells the same story in English, with English links and shots", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/en/wayfold/", desktop);
    await expect(page.locator("main :is(h1, h2)")).toHaveText([
      "From first sketch to the App Store in under 11 weeks",
      "At a glance",
      "How it started",
      "You only mark cities",
      "The road to the App Store",
      "Problems I had to solve",
      "What I changed along the way",
      "How I work with AI",
      "What’s next",
    ]);
    const main = page.locator("main");
    await expect(main.getByRole("link", { name: "Try the demo" })).toHaveAttribute(
      "href",
      "https://app.wayfold.pl/?demo=1&lang=en",
    );
    await expect(main.getByRole("link", { name: "Open Wayfold" })).toHaveAttribute("href", "https://wayfold.pl/en/");
    await expect(main.getByRole("link", { name: "countries visited map" })).toHaveAttribute(
      "href",
      "https://wayfold.pl/en/countries-visited-map/",
    );
    const shots = main.locator("picture img");
    await expect(shots).toHaveCount(2);
    for (const shot of await shots.all()) await expect(shot).toHaveAttribute("src", /wayfold-(map|stats)-en/);
    await scrollToShare(page.getByRole("heading", { name: "Importing from photos without uploading photos" }), 0.35);
    await expect(gauge(page).locator(".gv")).toHaveText("1.4");
    await expect(gauge(page).locator(".gl")).toHaveText("seconds instead of 13");
  });

  test("the shots of the app are optimised pictures", async ({ page }) => {
    await open(page, "/wayfold/", desktop);
    const pictures = page.locator("main picture");
    await expect(pictures).toHaveCount(2);
    for (const picture of await pictures.all()) {
      await expect(picture.locator('source[type="image/avif"]')).toHaveCount(1);
      await expect(picture.locator("img")).toHaveAttribute("alt", /Wayfold/);
      await expect(picture.locator("img")).toHaveAttribute("loading", "lazy");
    }
  });

  for (const size of [phone, desktop]) {
    test(`the gauge follows the story (${name(size)})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/wayfold/", size);
      await expect(gauge(page).locator(".gv")).toHaveText("74");
      await expect(gauge(page).locator(".gl")).toHaveText("dni do App Store");

      await scrollToShare(page.locator("li", { hasText: /\b8 grudnia/ }), 0.48);
      await expect(gauge(page).locator(".gl")).toHaveText("dzień drogi");
      await expect(gauge(page).locator(".gv")).toHaveText("74");
      await expect(page.locator("li", { hasText: /\b8 grudnia/ })).toHaveAttribute("data-reading", "");

      await scrollToShare(page.locator("li", { hasText: "18 grudnia" }), 0.35);
      await expect(gauge(page).locator(".gv")).toHaveText("84");
      await expect(page.locator("li", { hasText: "18 grudnia" })).toHaveAttribute("data-reading", "");

      await scrollToShare(page.locator("main h2", { hasText: "Zaznaczasz tylko miasta" }), 0.35);
      await expect(gauge(page).locator(".gv")).toHaveText("270");
      await expect(gauge(page).locator(".gl")).toHaveText("tysięcy miejsc");

      await scrollToShare(page.getByRole("heading", { name: "Import ze zdjęć bez wysyłania zdjęć" }), 0.35);
      await expect(gauge(page).locator(".gv")).toHaveText("1,4");
      await expect(gauge(page).locator(".gl")).toHaveText("sekundy zamiast 13");
      // The same reading for screen readers.
      await expect(gauge(page).locator("[data-gauge-readout]")).toHaveText("1,4 sekundy zamiast 13");
    });
  }

  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`with ${reducedMotion} motion the value is ${reducedMotion === "reduce" ? "there at once" : "counted"}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await open(page, "/wayfold/", desktop);
      // The value at the frame the label changes to the new face.
      const first = page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const label = document.querySelector(".road-aside .gl");
            const value = document.querySelector(".road-aside .gv");
            const check = () => {
              if (label?.textContent === "sekundy zamiast 13") resolve(value?.textContent ?? "");
              else requestAnimationFrame(check);
            };
            check();
          }),
      );
      await scrollToShare(page.getByRole("heading", { name: "Import ze zdjęć bez wysyłania zdjęć" }), 0.35);
      if (reducedMotion === "reduce") expect(await first).toBe("1,4");
      else expect(await first).not.toBe("1,4");
      await expect(gauge(page).locator(".gv")).toHaveText("1,4");
    });
  }

  for (const size of [phone, small]) {
    test(`the bar on a phone covers no section heading (${name(size)})`, async ({ page }) => {
      await open(page, "/wayfold/", size);
      const bar = gauge(page);
      await expect(bar).toBeVisible();
      for (const section of await page.locator(".road-content > section").all()) {
        await section.evaluate((element) => element.scrollIntoView({ behavior: "instant" }));
        const heading = section.locator("h2");
        const [barBox, headingBox] = await Promise.all([box(bar), box(heading)]);
        expect(headingBox.top, (await heading.textContent()) ?? "").toBeGreaterThanOrEqual(barBox.bottom);
        expect(await uncovered(heading), (await heading.textContent()) ?? "").toBe(true);
      }
    });

    test(`an address with a section shows its heading below the bar (${name(size)})`, async ({ page }) => {
      await open(page, "/wayfold/#droga-do-app-store", size);
      const heading = page.locator("#droga-do-app-store h2");
      await expect(heading).toBeInViewport();
      expect((await box(heading)).top).toBeGreaterThanOrEqual((await box(gauge(page))).bottom);
    });
  }

  test("from 900 px the gauge stands beside the text, below it is a bar", async ({ page }) => {
    await open(page, "/wayfold/", desk);
    const [aside, content] = await Promise.all([box(page.locator(".road-aside")), box(page.locator(".road-content"))]);
    expect(aside.right).toBeLessThan(content.left);
    expect((await box(gauge(page).locator("svg"))).width).toBe(320);
    await page.setViewportSize(phone);
    expect((await box(gauge(page).locator("svg"))).width).toBe(76);
  });

  test("a classic scrollbar does not turn the wide gauge into a bar", async ({ page }) => {
    // A 15 px scrollbar narrows the page, not the window the media queries measure.
    await open(page, "/wayfold/", { width: 905, height: 800 });
    await page.addStyleTag({ content: "html { padding-inline-end: 15px }" });
    expect(await page.evaluate(() => document.querySelector(".road-page")?.clientWidth)).toBeLessThan(900);
    const [aside, content] = await Promise.all([box(page.locator(".road-aside")), box(page.locator(".road-content"))]);
    expect(aside.right).toBeLessThan(content.left);
    expect((await box(gauge(page).locator("svg"))).width).toBe(320);
  });

  for (const colorScheme of ["dark", "light"] as const) {
    for (const size of [phone, desktop]) {
      test(`the step the gauge shows passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, "/wayfold/", size);
        await page.waitForLoadState("networkidle");
        // A step in the middle and the last one.
        for (const text of ["3 października", "18 grudnia"]) {
          await scrollToShare(page.locator("li", { hasText: text }), 0.45);
          const step = page.locator("li[data-reading] h3");
          await expect(step).toContainText(text);
          expect.soft(await contrastBehindText(page, step), text).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});

test.describe("Projects page", () => {
  const extensions = (page: Page) => page.locator(".road-content [data-tabs]");
  const tab = (page: Page, name: string) => extensions(page).getByRole("tab", { name, exact: true });
  const installs = (page: Page) => extensions(page).locator(".gauge");
  const names = ["Raydocs", "Meta Music", "inFakt"];
  /** The number beside the name: it comes from the Raycast Store at build time, so no test can know it. */
  const installsBeside = async (page: Page, name: string) => {
    const text = await extensions(page).locator(".extension", { hasText: name }).locator("small").textContent();
    const number = /^ponad (\d[\d\s]*\d)( instalacji)?$/.exec(text ?? "")?.[1];
    if (!number) throw new Error(`No installs beside ${name}: "${text}"`);
    return number;
  };

  test("projects come in the order of the page", async ({ page }) => {
    await open(page, "/projekty/", desktop);
    await expect(page.locator("main :is(h1, h2)")).toHaveText([
      "Projekty",
      "Wayfold",
      "Deskhand",
      "Mediafold",
      "Rozszerzenia do Raycasta",
      "Mniejsze rzeczy",
    ]);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("#mniejsze-rzeczy h3")).toHaveText(["One Hunter dla edytora Zed", "VPS"]);
    // Each section is named by its heading; the Raycast one takes it from the page's MDX.
    for (const [id, heading] of [
      ["wayfold", "Wayfold"],
      ["deskhand", "Deskhand"],
      ["mediafold", "Mediafold"],
      ["rozszerzenia-raycast", "Rozszerzenia do Raycasta"],
      ["mniejsze-rzeczy", "Mniejsze rzeczy"],
    ] as const) {
      await expect(page.locator(`section#${id}`)).toHaveAccessibleName(heading);
    }
    await expect(page).toHaveTitle("Projekty | Jakub Soboczyński");
  });

  test("Vehicle Service Book is not in the page", async ({ page }) => {
    const html = await (await page.request.get("/projekty/")).text();
    expect(html).toContain("Mediafold");
    expect(html).not.toMatch(/vehicle.service.book/i);
  });

  test("links lead where the plan says", async ({ page }) => {
    await open(page, "/projekty/", desktop);
    const main = page.locator("main");
    const hrefs: Record<string, [string, string][]> = {
      wayfold: [
        ["Zobacz, jak powstał", "/wayfold/"],
        ["Demo", "https://app.wayfold.pl/?demo=1&lang=pl"],
        ["Mapa podróży", "https://wayfold.pl/"],
        ["App Store", "https://apps.apple.com/app/id6838489780"],
        ["Google Play", "https://play.google.com/store/apps/details?id=com.teziovsky.wayfold"],
      ],
      "rozszerzenia-raycast": [
        ["Zobacz w sklepie Raycasta", "https://www.raycast.com/teziovsky"],
        ["Kod na GitHubie", "https://github.com/teziovsky/raycast-extensions"],
        ["Przeczytaj w Raycast Community Stories", "https://www.raycast.com/community-stories/jakub-soboczynski"],
      ],
      deskhand: [
        ["napisz do mnie", "mailto:kontakt@jakubsoboczynski.pl"],
        ["Wypróbuj demo", "https://deskhand.jakubsoboczynski.pl/pl/"],
        ["Kod na GitHubie", "https://github.com/teziovsky/deskhand"],
      ],
      mediafold: [
        ["Wypróbuj demo", "https://mediafold.jakubsoboczynski.pl/pl/"],
        ["Kod na GitHubie", "https://github.com/teziovsky/mac-mediafold"],
      ],
      "mniejsze-rzeczy": [
        ["One Hunter dla edytora Zed", "https://github.com/teziovsky/zed-one-hunter-theme"],
        ["VPS", "https://github.com/teziovsky/vps"],
      ],
    };
    for (const [id, links] of Object.entries(hrefs)) {
      const section = main.locator(`section#${id}`);
      await expect(section.locator("a"), id).toHaveCount(links.length);
      for (const [label, href] of links) {
        const link = section.getByRole("link", { name: label, exact: true });
        await expect(link, label).toHaveAttribute("href", href);
        if (href.startsWith("https://")) await expect(link, label).toHaveAttribute("target", "_blank");
      }
    }
    // A link inside a sentence keeps the full stop next to it.
    await expect(main.locator("section#deskhand")).toContainText("pytań napisz do mnie.");
  });

  test("a project without a shot has no frame for one", async ({ page }) => {
    await open(page, "/projekty/", desktop);
    await expect(page.locator("section#mniejsze-rzeczy :is(img, picture, .shot)")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("Tu trafi");
    // The old screenshot of Meta Music must never come back.
    expect(await (await page.request.get("/projekty/")).text()).not.toMatch(/meta.music\.(webp|png|jpe?g|avif)/i);
  });

  for (const [lang, path] of [
    ["pl", "/projekty/"],
    ["en", "/en/projekty/"],
  ] as const) {
    test(`the shots of the macOS apps show them in the language of the page (${lang})`, async ({ page }) => {
      await page.goto(path);
      for (const id of ["deskhand", "mediafold"]) {
        await expect(page.locator(`#${id} .shot`)).toHaveAttribute("src", new RegExp(`${id}-${lang}\\.`));
      }
    });
  }

  test("the shots are optimised pictures", async ({ page }) => {
    await open(page, "/projekty/", desktop);
    const shots = page.locator("main picture");
    // Wayfold in the browser and on the iPhone, Deskhand, Mediafold and the three extensions.
    await expect(shots).toHaveCount(7);
    for (const picture of await shots.all()) {
      await expect(picture.locator('source[type="image/avif"]')).toHaveCount(1);
      await expect(picture.locator("img")).toHaveAttribute("alt", /\S/);
    }
  });

  test.describe("on a Retina screen", () => {
    test.use({ deviceScaleFactor: 2 });

    for (const size of [phone, desk, desktop, { width: 1920, height: 950 }, { width: 2560, height: 1300 }]) {
      test(`the shot of Wayfold has a pixel for every pixel of the screen (${name(size)})`, async ({ page }) => {
        await open(page, "/projekty/", size);
        const image = page.locator(".app-screen .web");
        await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && !!img.currentSrc)).toBe(true);
        const { file, shown, largest } = await image.evaluate((img: HTMLImageElement) => {
          const files = [...(img.closest("picture")?.querySelectorAll("source, img") ?? [])]
            .flatMap((element) => (element.getAttribute("srcset") ?? "").split(", "))
            .map((candidate) => candidate.trim().split(" "))
            .map(([url = "", width = ""]) => ({ url: new URL(url, location.href).href, width: parseInt(width) }));
          const { width, height } = img.getBoundingClientRect();
          return {
            file: files.find(({ url }) => url === img.currentSrc)?.width ?? 0,
            largest: Math.max(...files.map(({ width }) => width).filter(Number.isFinite)),
            // The shot covers its box, so a tall box shows it wider than the box.
            shown: Math.max(width, (height * Number(img.getAttribute("width"))) / Number(img.getAttribute("height"))),
          };
        });
        // The shot is 2560 px wide, a little less than the widest windows could show.
        expect(largest).toBe(2560);
        expect(file).toBeGreaterThanOrEqual(Math.min(largest, Math.floor(shown * 2)));
      });
    }
  });

  /** The width of a picture on the page and the one its `sizes` promises to the browser. */
  const widths = (shot: Locator) =>
    shot.evaluate((img: HTMLImageElement) => {
      const size = img.sizes.split(/,\s*(?![^()]*\))/).map((part) => /^(\(.+?\))?\s*(.+)$/.exec(part.trim()));
      const match = size.find((part) => part && (!part[1] || matchMedia(part[1]).matches));
      const probe = document.createElement("div");
      probe.style.cssText = `position: absolute; width: ${match?.[2]}`;
      document.body.append(probe);
      return { drawn: img.getBoundingClientRect().width, declared: probe.getBoundingClientRect().width };
    });

  for (const width of [320, 390, 899, 1024, 1199, 1200, 1440, 1920, 2560]) {
    test(`the shots of extensions and apps declare the width they are drawn at (${width} px)`, async ({ page }) => {
      await open(page, "/projekty/", { width, height: 900 });
      await expect(extensions(page)).toHaveAttribute("data-tabs-ready", "");
      const shots = [
        extensions(page).locator(".shot:visible"),
        ...["deskhand", "mediafold"].map((id) => page.locator(`#${id} .shot`)),
      ];
      for (const shot of shots) {
        const { drawn, declared } = await widths(shot);
        expect(drawn).toBeGreaterThan(200);
        expect(Math.abs(declared - drawn)).toBeLessThan(6);
      }
    });
  }

  for (const width of [900, 1440, 2560]) {
    test(`the headings under the two app windows line up (${width} px)`, async ({ page }) => {
      await open(page, "/projekty/", { width, height: 900 });
      const [left, right] = await Promise.all([box(page.locator("#deskhand h2")), box(page.locator("#mediafold h2"))]);
      expect(Math.abs(left.top - right.top)).toBeLessThan(1);
    });
  }

  test("choosing inFakt shows its installs and its description", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/projekty/", desktop);
    await expect(extensions(page).getByRole("tablist")).toHaveAccessibleName("Rozszerzenia");
    await expect(extensions(page).getByRole("tab")).toHaveText(names);
    await expect(tab(page, "Raydocs")).toHaveAttribute("aria-selected", "true");
    await expect(installs(page).locator(".gv")).toHaveText(await installsBeside(page, "Raydocs"));
    await expect(installs(page).locator(".gl")).toHaveText("instalacji");

    await tab(page, "inFakt").click();
    await expect(tab(page, "inFakt")).toHaveAttribute("aria-selected", "true");
    await expect(tab(page, "Raydocs")).toHaveAttribute("aria-selected", "false");
    const number = await installsBeside(page, "inFakt");
    await expect(installs(page).locator(".gv")).toHaveText(number);
    await expect(installs(page).locator("[data-gauge-readout]")).toHaveText(`${number} instalacji`);
    const panel = extensions(page).getByRole("tabpanel");
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveAccessibleName("inFakt");
    await expect(panel).toContainText(
      "Wystawia faktury w polskim serwisie inFakt, wysyła je do KSeF i pobiera w PDF. Wyszukuje też faktury i klientów.",
    );
    await expect(panel.locator("h3")).toHaveText(/^inFakt\s*ponad \d+$/);
  });

  test("what I added to the extensions of others comes after my own", async ({ page }) => {
    await open(page, "/projekty/", desktop);
    const text = page.locator("#rozszerzenia-raycast .contributions");
    await expect(text).toContainText("Dokładam się też do cudzych rozszerzeń.");
    expect((await box(text)).top).toBeGreaterThan((await box(extensions(page))).bottom);
    // It keeps to its side of the road, off the centre line.
    expect((await box(text)).right).toBeLessThan(desktop.width / 2 - 20);
    await page.goto("/en/projekty/");
    await expect(text).toContainText("I also contribute to other people’s extensions.");
  });

  for (const width of [320, 390]) {
    test(`the tabs of the extensions stand in one row on a phone (${width} px)`, async ({ page }) => {
      await open(page, "/projekty/", { width, height: 800 });
      await expect(extensions(page)).toHaveAttribute("data-tabs-ready", "");
      const tabs = await Promise.all(names.map((name) => box(tab(page, name))));
      expect(new Set(tabs.map(({ top }) => top)).size).toBe(1);
      for (const name of names) {
        const lines = await tab(page, name).evaluate((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          return new Set([...range.getClientRects()].map(({ top }) => top)).size;
        });
        expect(lines, name).toBe(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  }

  for (const size of [phone, desktop]) {
    test(`arrows, Home and End change the extension (${name(size)})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/projekty/", size);
      await tab(page, "Raydocs").focus();
      const steps: [string, string][] = [
        ["ArrowRight", "Meta Music"],
        ["ArrowLeft", "Raydocs"],
        ["End", "inFakt"],
        ["ArrowRight", "Raydocs"],
        ["ArrowLeft", "inFakt"],
        ["Home", "Raydocs"],
        ["ArrowDown", "Meta Music"],
        ["ArrowUp", "Raydocs"],
        ["ArrowUp", "inFakt"],
      ];
      for (const [key, current] of steps) {
        await page.keyboard.press(key);
        await expect(tab(page, current), key).toBeFocused();
        await expect(tab(page, current), key).toHaveAttribute("aria-selected", "true");
        await expect(installs(page).locator(".gv"), key).toHaveText(await installsBeside(page, current));
        // One tab stop: the chosen tab.
        await expect(extensions(page).locator("[role=tab][tabindex='0']")).toHaveCount(1);
        await expect(extensions(page).locator("[role=tab][tabindex='-1']")).toHaveCount(2);
      }
      // A panel without links is the next tab stop itself.
      await page.keyboard.press("Tab");
      await expect(extensions(page).getByRole("tabpanel")).toBeFocused();
      await expect(extensions(page).getByRole("tabpanel")).toContainText("Wystawia faktury");
    });
  }

  test("without JavaScript all extensions are plain content", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: desktop });
    const page = await context.newPage();
    await page.goto("/projekty/");
    for (const text of [
      "Przeszukuje dokumentację Raycasta",
      "Edytuje tytuł, wykonawcę i inne tagi plików audio.",
      "Wystawia faktury",
    ]) {
      await expect(extensions(page).getByText(text)).toBeVisible();
    }
    await expect(extensions(page).locator("h3")).toHaveText(names.map((name) => new RegExp(`^${name}`)));
    await expect(extensions(page).locator("button:visible, [role=tab]")).toHaveCount(0);
    // A dial with one number would speak for only one of them.
    await expect(installs(page)).toBeHidden();
    await context.close();
  });

  for (const size of [phone, desktop]) {
    test(`a script that fails to load leaves the same plain content (${name(size)})`, async ({ page }) => {
      await page.route(/subpage-layout.*\.js$/, (route) => route.abort());
      await open(page, "/projekty/", size);
      await expect(extensions(page).locator(".extension:visible")).toHaveCount(names.length);
      await expect(extensions(page).locator("button:visible")).toHaveCount(0);
      await expect(installs(page)).toBeHidden();
    });
  }

  for (const size of [phone, desktop]) {
    test(`an address with a project lands on its heading (${name(size)})`, async ({ page }) => {
      await open(page, "/projekty/#deskhand", size);
      // The script folds the extensions below it into tabs; the heading has to stay in view.
      await expect(extensions(page)).toHaveAttribute("data-tabs-ready", "");
      const heading = page.locator("#deskhand h2");
      // The browser scrolls there smoothly, so the place counts once it is reached.
      await expect(async () => {
        await expect(heading).toBeInViewport({ ratio: 1, timeout: 100 });
        expect((await box(heading)).top).toBeLessThan(size.height / 2);
      }).toPass({ timeout: 5000 });
    });
  }

  for (const size of [desk, desktop, { width: 1920, height: 950 }, { width: 2560, height: 1300 }]) {
    test(`an address with a project leaves room above its window and shows its heading (${name(size)})`, async ({
      page,
    }) => {
      await open(page, "/projekty/#deskhand", size);
      await expect(extensions(page)).toHaveAttribute("data-tabs-ready", "");
      // Smooth scrolling, as above.
      await expect(async () => {
        await expect(page.locator("#deskhand h2")).toBeInViewport({ ratio: 1, timeout: 100 });
        const { top } = await box(page.locator("#deskhand .shot"));
        expect(top).toBeGreaterThanOrEqual(24);
        expect(top).toBeLessThanOrEqual(64);
      }).toPass({ timeout: 5000 });
    });
  }

  for (const colorScheme of ["dark", "light"] as const) {
    for (const size of [phone, desktop]) {
      test(`text on the screens passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
        test.slow();
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, "/projekty/", size);
        await page.waitForLoadState("networkidle");
        const screens = page.locator(".road-content .screen");
        await expect(screens).toHaveCount(2);
        // The screens are dark in both themes.
        for (const screen of await screens.all()) {
          expect(await screen.evaluate((element) => getComputedStyle(element).colorScheme)).toBe("dark");
        }
        await tab(page, "Meta Music").click();
        const visible = (locator: Locator) => locator.filter({ visible: true }).all();
        const headings = await visible(screens.locator(":is(h2, h3)"));
        const body = [
          ...(await visible(screens.locator(":is(p:not(.app-links), small, [role=tab], code)"))),
          ...(await installs(page).locator(":is(.gv, .gl)").all()),
          ...(await visible(page.locator(".road-content :is(.tech, .intro p:not(.app-links), .contributions)"))),
        ];
        const texts = [
          // Large text (24 px, or 18.66 px bold) needs 3:1, smaller headings 4.5:1 like any text.
          ...(await Promise.all(
            headings.map(async (locator) => ({
              locator,
              minimum: (await locator.evaluate((element) => {
                const { fontSize, fontWeight } = getComputedStyle(element);
                const px = parseFloat(fontSize);
                return px >= 24 || (px >= 18.66 && Number(fontWeight) >= 700);
              }))
                ? 3
                : 4.5,
            })),
          )),
          ...body.map((locator) => ({ locator, minimum: 4.5 })),
        ];
        expect(texts.length).toBeGreaterThan(12);
        for (const { locator, minimum } of texts) {
          await locator.scrollIntoViewIfNeeded();
          const ratio = await contrastBehindText(page, locator);
          expect.soft(ratio, (await locator.textContent())?.trim().slice(0, 40)).toBeGreaterThanOrEqual(minimum);
        }
      });
    }
  }

  test("the English page shows the same projects in English", async ({ page }) => {
    await open(page, "/en/projekty/", desktop);
    await expect(page.locator("h1")).toHaveText("Projects");
    await expect(page.locator("main h2")).toHaveText([
      "Wayfold",
      "Deskhand",
      "Mediafold",
      "Raycast extensions",
      "Smaller projects",
    ]);
    await expect(page.locator("main")).not.toContainText("Vehicle Service Book");
    await expect(page.locator("#wayfold").getByRole("link", { name: "Demo" })).toHaveAttribute(
      "href",
      "https://app.wayfold.pl/?demo=1&lang=en",
    );
    await expect(page.locator("#wayfold").getByRole("link", { name: "See how I built it" })).toHaveAttribute(
      "href",
      "/en/wayfold/",
    );
    await expect(page.locator("#wayfold img.web, #wayfold .web img").first()).toHaveAttribute("src", /wayfold-web-en/);
    await expect(page.locator("#deskhand").getByRole("link", { name: "email me" })).toHaveAttribute(
      "href",
      "mailto:kontakt@jakubsoboczynski.pl",
    );
  });
});

test.describe("About page", () => {
  const jobs = (page: Page) => page.locator("#doswiadczenie li[data-gauge]");
  /** The text of each child of an element, with non-breaking spaces turned into plain ones. */
  const pieces = (locator: Locator) =>
    locator.evaluate((element) =>
      [...element.children].map((child) => (child.textContent ?? "").replace(/\u00a0/g, " ").trim()),
    );

  test("headings, title and the intro", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    await expect(page.locator("main :is(h1, h2)")).toHaveText([
      "Lubię budować całe produkty",
      "Doświadczenie",
      "Wykształcenie",
      "Z czym pracuję",
    ]);
    await expect(page).toHaveTitle("O mnie | Jakub Soboczyński");
    const intro = page.locator(".road-intro");
    await expect(intro.locator("p").first()).toHaveText(/^Cześć, jestem Jakub\./);
    await expect(intro.getByRole("link", { name: "Wayfold" })).toHaveAttribute("href", "/wayfold/");
    await expect(page.locator("#doswiadczenie > p").first()).toHaveText("Programuję zawodowo od 2021 roku.");
  });

  test("jobs that go on come before the ended one, each with its years", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    await expect(jobs(page).locator(".company")).toHaveText(["Serio Studio", "IDcom Group", "Air Analytics Tech IoT"]);
    await expect(jobs(page).locator(".km")).toHaveText(["od 2024", "od 2021", "2022–2023"]);
    const lists = page.locator("#doswiadczenie ol.years");
    await expect(lists).toHaveCount(2);
    await expect(lists.nth(0)).toHaveAccessibleName("Obecnie");
    await expect(lists.nth(0).locator(".company")).toHaveText(["Serio Studio", "IDcom Group"]);
    await expect(lists.nth(1)).toHaveAccessibleName("Wcześniej");
    await expect(lists.nth(1).locator(".company")).toHaveText(["Air Analytics Tech IoT"]);
    await expect(jobs(page).locator("h4").first()).toHaveText("Frontend Developer, Serio Studio");
  });

  test("the English page groups the jobs the same way", async ({ page }) => {
    await open(page, "/en/o-mnie/", desktop);
    await expect(page.locator("#doswiadczenie h3")).toHaveText(["Now", "Earlier"]);
    await expect(jobs(page).locator(".km")).toHaveText(["since 2024", "since 2021", "2022–2023"]);
  });

  test("the years of a job stay clear of its text and of the gauge", async ({ page }) => {
    for (const path of ["/o-mnie/", "/en/o-mnie/"]) {
      for (const width of [900, 1279, 1280, 1440]) {
        await open(page, path, { width, height: 900 });
        const aside = await box(page.locator(".road-aside .gauge"));
        for (const job of await jobs(page).all()) {
          const [sign, title] = await Promise.all([box(job.locator(".km")), box(job.locator("h4"))]);
          expect(sign.left, `${path} ${width}`).toBeGreaterThanOrEqual(aside.right);
          // On the middle line in a wide window, above the title in a narrower one.
          if (width >= 1280) expect(sign.right, `${path} ${width}`).toBeLessThanOrEqual(title.left - 4);
          else expect(sign.bottom, `${path} ${width}`).toBeLessThanOrEqual(title.top);
        }
      }
    }
  });

  test("Serio Studio shows only its role, period, approved description and technologies", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    const job = jobs(page).first();
    const texts = await pieces(job);
    expect(texts.toSpliced(4, 1)).toEqual([
      "od 2024",
      "Frontend Developer, Serio Studio",
      "kwiecień 2024 do dziś",
      "Rozwijam frontend czterech aplikacji w Vue 3 i TypeScripcie.",
      "Vue 3, TypeScript, Pinia, PrimeVue, Auth0",
    ]);
    await expect(job.locator("li")).toHaveText([
      "Przebudowałem czat z agentami AI i dodaję do niego nowe funkcje.",
      "Tworzę rozbudowane formularze, tabele i widoki do porównywania danych.",
      "Przygotowałem aplikacje do działania w wielu językach.",
      "Zajmuję się logowaniem i sesjami użytkowników, monitoringiem błędów oraz szybkością budowania aplikacji.",
    ]);
    await expect(job.locator("img, picture, a")).toHaveCount(0);
  });

  test("education, the stack and the LinkedIn link", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    const degrees = page.locator("#wyksztalcenie li[data-gauge]");
    await expect(degrees).toHaveCount(2);
    expect(await pieces(degrees.nth(0))).toEqual([
      "2021–2022",
      "Informatyka, magister inżynier, Uniwersytet WSB Merito Poznań",
      "Specjalizacja: Internet Rzeczy",
    ]);
    expect(await pieces(degrees.nth(1))).toEqual([
      "2017–2021",
      "Informatyka, inżynier, Uniwersytet WSB Merito Poznań",
      "Specjalizacja: e-commerce",
    ]);
    await expect(page.locator("#z-czym-pracuje dt")).toHaveText(["Frontend", "Mobile i macOS", "Backend", "Wdrożenia"]);
    await expect(page.locator("#z-czym-pracuje dd").first()).toHaveText(
      "Vue, Nuxt, React, TanStack, Astro, TypeScript, Tailwind CSS",
    );
    const linkedin = page.locator("main").getByRole("link", { name: "Zobacz profil na LinkedIn" });
    await expect(linkedin).toHaveAttribute("href", "https://linkedin.com/in/jakubsoboczynski/");
    await expect(linkedin).toHaveAttribute("target", "_blank");
    // The contact is only in the footer.
    await expect(page.locator("main").getByRole("link", { name: "Napisz do mnie" })).toHaveCount(0);
  });

  test("without a photo neither the headline nor the intro has an image", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    await expect(page.locator(".road-intro p").first()).toBeVisible();
    await expect(page.locator("main > :not(.road-page) :is(img, picture)")).toHaveCount(0);
    await expect(page.locator(".road-intro :is(img, picture, .photo)")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("Tu trafi");
  });

  // The test clock, not the day the site was built or the tests run, decides the years.
  for (const { at, years, label } of [
    { at: "2026-12-15T12:00:00+01:00", years: "5", label: "lat" },
    { at: "2027-12-15T12:00:00+01:00", years: "6", label: "lat" },
  ]) {
    test(`the gauge at IDcom Group shows ${years} on ${at.slice(0, 10)}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(at));
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/o-mnie/", desktop);
      await scrollToShare(jobs(page).nth(1), 0.3);
      await expect(jobs(page).nth(1)).toHaveAttribute("data-reading", "");
      await expect(gauge(page).locator(".gv")).toHaveText(years);
      await expect(gauge(page).locator(".gl")).toHaveText(label);
      await expect(gauge(page).locator("[data-gauge-readout]")).toHaveText(`${years} ${label}`);
    });
  }

  for (const size of [phone, desktop]) {
    test(`the gauge follows the jobs (${name(size)})`, async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-15T12:00:00+01:00"));
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/o-mnie/", size);
      const steps: [Locator, string, string][] = [
        [jobs(page).nth(0), "2", "lata"],
        [jobs(page).nth(2), "6", "miesięcy"],
        [page.locator("#wyksztalcenie li[data-gauge]").nth(0), "5", "lat studiów"],
        [page.locator("#wyksztalcenie li[data-gauge]").nth(1), "5", "lat studiów"],
        [page.locator("#z-czym-pracuje"), "5", "lat zawodowo"],
      ];
      for (const [target, value, label] of steps) {
        await scrollToShare(target, 0.3);
        await expect(gauge(page).locator(".gl"), label).toHaveText(label);
        await expect(gauge(page).locator(".gv"), label).toHaveText(value);
      }
    });
  }

  test("on a phone the intro comes before the gauge bar", async ({ page }) => {
    await open(page, "/o-mnie/", phone);
    const [intro, bar, heading] = await Promise.all([
      box(page.locator(".road-intro")),
      box(gauge(page)),
      box(page.locator("#doswiadczenie h2")),
    ]);
    expect(bar.top).toBeGreaterThanOrEqual(intro.bottom);
    expect(heading.top).toBeGreaterThanOrEqual(bar.bottom);
  });

  // Without the photo the greeting takes its place, just under the foot of the mountains, with no empty ground above it.
  for (const size of [small, phone, { width: 768, height: 1024 }]) {
    test(`below 900 px the intro without a photo starts up the panorama (${name(size)})`, async ({ page }) => {
      await open(page, "/o-mnie/", size);
      const [heading, hero, greeting] = await Promise.all([
        box(page.locator("main > h1")),
        box(page.locator(".road-hero")),
        box(page.locator(".road-intro p").first()),
      ]);
      expect(greeting.top).toBeLessThanOrEqual(hero.bottom - 150);
      expect(greeting.top).toBeGreaterThanOrEqual(heading.bottom + 120);
    });
  }

  for (const colorScheme of ["dark", "light"] as const) {
    test(`on a phone the intro on the panorama passes contrast (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await open(page, "/o-mnie/", phone);
      const hero = await box(page.locator(".road-hero"));
      const paragraphs = page.locator(".road-intro p");
      let measured = 0;
      for (let index = 0; index < (await paragraphs.count()); index++) {
        const paragraph = paragraphs.nth(index);
        if ((await box(paragraph)).top >= hero.bottom) break;
        await paragraph.scrollIntoViewIfNeeded();
        expect.soft(await contrastBehindText(page, paragraph), `paragraph ${index + 1}`).toBeGreaterThanOrEqual(4.5);
        measured++;
      }
      expect(measured).toBeGreaterThan(0);
    });
  }

  test("from 900 px the intro is in the text column, the gauge below it beside the jobs", async ({ page }) => {
    await open(page, "/o-mnie/", desktop);
    const [intro, aside, content] = await Promise.all([
      box(page.locator(".road-intro > *").last()),
      box(page.locator(".road-aside")),
      box(page.locator(".road-content")),
    ]);
    expect(intro.left).toBe(content.left);
    expect(aside.right).toBeLessThan(content.left);
    expect(aside.top).toBeGreaterThanOrEqual(intro.bottom);
    expect(content.top).toBeGreaterThanOrEqual(intro.bottom);
  });

  for (const colorScheme of ["dark", "light"] as const) {
    test(`the years pass contrast, also the one being read (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await open(page, "/o-mnie/", desktop);
      await scrollToShare(jobs(page).nth(1), 0.3);
      const year = page.locator("li[data-reading] > .km");
      await expect(year).toHaveText("od 2021");
      expect(await contrastBehindText(page, year)).toBeGreaterThanOrEqual(4.5);
      // And one that is not being read, in its light colours.
      const other = page.locator("#doswiadczenie li[data-gauge]:not([data-reading]) > .km").last();
      await expect(other).toHaveText("2022–2023");
      expect(await contrastBehindText(page, other)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe("Uses page", () => {
  const tall = { width: 1920, height: 950 };
  const categories = [
    { id: "sprzet", heading: "Sprzęt", items: 6 },
    { id: "programowanie", heading: "Programowanie", items: 8 },
    { id: "codzienna-praca", heading: "Codzienna praca", items: 11 },
    { id: "pliki-zdjecia-i-filmy", heading: "Pliki, zdjęcia i filmy", items: 7 },
  ];
  const knob = (page: Page) => page.locator(".road-aside .knob");
  const contents = (page: Page) => knob(page).getByRole("navigation", { name: "Na tej stronie" });
  const credit =
    "Panorama: dane wysokościowe Copernicus EU-DEM i USGS SRTM, udostępnione przez Mapzen. Szczyty: Wikidata.";
  /** Text with non-breaking spaces turned into plain ones. */
  const plain = (locator: Locator) =>
    locator.evaluate((element) => (element.textContent ?? "").replace(/ /g, " ").trim());

  test("four categories with their items, named in the knob", async ({ page }) => {
    await open(page, "/uses/", desktop);
    await expect(page).toHaveTitle("Uses, mój sprzęt i narzędzia | Jakub Soboczyński");
    await expect(page.locator("main :is(h1, h2)")).toHaveText(["Uses", ...categories.map(({ heading }) => heading)]);
    for (const { id, heading, items } of categories) {
      const section = page.locator(`section#${id}`);
      await expect(section).toHaveAccessibleName(heading);
      await expect(section.locator("li"), heading).toHaveCount(items);
    }
    const links = contents(page).getByRole("link");
    await expect(links).toHaveText(categories.map(({ heading }) => heading));
    for (const [index, { id }] of categories.entries()) {
      await expect(links.nth(index)).toHaveAttribute("href", `#${id}`);
    }
  });

  test("an item reads as in the text, with the comma after its name", async ({ page }) => {
    await open(page, "/uses/", desktop);
    const first = page.locator("#sprzet li").first();
    expect(await plain(first)).toBe('MacBook Pro 14" M4 Pro, 48 GB RAM, 512 GB SSD');
    expect(await plain(page.locator("#sprzet li").nth(4))).toBe("Baseus Inspire XH1, słuchawki z redukcją szumów");
    // From 900 px the name and the description stand in two columns, so the comma is only there for readers.
    const comma = first.locator(".comma");
    expect((await box(comma)).width).toBeLessThanOrEqual(1);
    // Hidden from view, not from screen readers.
    await expect(comma).not.toHaveCSS("display", "none");
    const [name, description] = await Promise.all([box(first.locator("strong")), box(first.locator(".desc"))]);
    expect(description.left).toBeGreaterThan(name.right);
    // On a phone the description goes under the name and the comma shows.
    await page.setViewportSize(phone);
    expect((await box(comma)).width).toBeGreaterThan(1);
  });

  test("links lead to uses.tech, the Raycast story and the projects", async ({ page }) => {
    await open(page, "/uses/", desktop);
    const main = page.locator("main");
    for (const [name, href] of [
      ["uses.tech", "https://uses.tech/"],
      ["Tutaj opowiadam o tym więcej", "https://www.raycast.com/community-stories/jakub-soboczynski"],
    ] as const) {
      const link = main.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
    }
    await expect(main.getByRole("link", { name: "Deskhand", exact: true })).toHaveAttribute(
      "href",
      "/projekty/#deskhand",
    );
    await expect(main.getByRole("link", { name: "Mediafold", exact: true })).toHaveAttribute(
      "href",
      "/projekty/#mediafold",
    );
  });

  test("every name in the lists links to its official page", async ({ page }) => {
    await open(page, "/uses/", desktop);
    const names = page.locator(".road-content li > .name > strong");
    await expect(names).toHaveCount(categories.reduce((sum, { items }) => sum + items, 0));
    for (const name of await names.all()) {
      const text = await plain(name);
      const links = name.locator("a");
      expect(await links.count(), text).toBeGreaterThan(0);
      for (const link of await links.all()) {
        const href = (await link.getAttribute("href")) ?? "";
        if (href.startsWith("/projekty/#")) continue;
        expect(href, text).toMatch(/^https:\/\//);
        await expect(link, text).toHaveAttribute("target", "_blank");
        await expect(link, text).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
    // Two products in one name get a link each.
    await expect(
      page.locator(".road-content li > .name > strong", { hasText: "Carbon Copy Cloner" }).locator("a"),
    ).toHaveText(["Carbon Copy Cloner", "Dropbox"]);
  });

  for (const size of [{ width: 1024, height: 768 }, desktop]) {
    test(`two products in one name: no lone letter at a line end, a whole target each (${size.width}x${size.height})`, async ({
      page,
    }) => {
      await open(page, "/uses/", size);
      for (const product of ["ASUS ProArt PA278CGV", "Carbon Copy Cloner"]) {
        const name = page.locator(".road-content li > .name > strong", { hasText: product });
        await name.scrollIntoViewIfNeeded();
        const probe = await name.evaluate((strong) => {
          const [first, second] = [...strong.querySelectorAll("a")];
          if (!first || !second) throw new Error("Expected two links");
          const textBox = (node: Node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect();
          };
          // The "i" between the links stays on the line of the second product.
          const between = first.nextSibling;
          if (!between?.textContent) throw new Error("Expected text between the links");
          const letter = document.createRange();
          const at = between.textContent.indexOf("i");
          letter.setStart(between, at);
          letter.setEnd(between, at + 1);
          const hit = (x: number, y: number) => document.elementFromPoint(x, y)?.closest("a") ?? null;
          const targets = [first, second].map((link) => {
            const { left, right, top, bottom, height } = link.getBoundingClientRect();
            const x = (left + right) / 2;
            // The whole box answers to this link: neither the other one nor a neighbour covers it.
            return { height, whole: [top + 1, (top + bottom) / 2, bottom - 1].every((y) => hit(x, y) === link) };
          });
          // The lines are a few px apart: the foot of the first name and the head of the second keep their links.
          const firstText = textBox(first);
          const secondText = textBox(second);
          return {
            letterTop: letter.getBoundingClientRect().top,
            secondTop: secondText.top,
            targets,
            edges:
              hit((firstText.left + firstText.right) / 2, firstText.bottom - 2) === first &&
              hit((secondText.left + secondText.right) / 2, secondText.top + 2) === second,
          };
        });
        expect(Math.abs(probe.letterTop - probe.secondTop), product).toBeLessThan(2);
        for (const { height, whole } of probe.targets) {
          expect(height, product).toBeGreaterThanOrEqual(44);
          expect(whole, product).toBe(true);
        }
        expect(probe.edges, product).toBe(true);
      }
    });
  }

  /*
   * A phone at the default font and with text at 200 %, and a 1440 px window zoomed to 200 % (720 px of CSS).
   * Every link of the lists is a whole target: no other link covers any part of its box.
   */
  for (const { size, font } of [
    { size: phone, font: 16 },
    { size: phone, font: 32 },
    { size: { width: 720, height: 390 }, font: 16 },
    { size: desk, font: 32 },
  ]) {
    test(`links of the lists keep whole targets (${name(size)}, ${font} px font)`, async ({ page, browserName }) => {
      // Only Chromium lets a test change the default font size.
      test.skip(font !== 16 && browserName !== "chromium", "needs the Chrome DevTools Protocol");
      if (font !== 16) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Page.setFontSizes", { fontSizes: { standard: font } });
      }
      await open(page, "/uses/", size);
      const links = page.locator(".road-content li a");
      expect(await links.count()).toBeGreaterThan(20);
      const broken: string[] = [];
      for (const link of await links.all()) {
        await link.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
        broken.push(
          ...(await link.evaluate((element) => {
            const hit = (x: number, y: number) => document.elementFromPoint(x, y)?.closest("a") ?? null;
            const name = element.textContent?.trim();
            const problems: string[] = [];
            for (const { left, right, top, bottom, height } of element.getClientRects()) {
              if (height < 44) problems.push(`${name}: ${Math.round(height)} px high`);
              const x = (left + right) / 2;
              for (const y of [top + 1, (top + bottom) / 2, bottom - 1]) {
                const other = hit(x, y);
                if (other !== element)
                  problems.push(`${name}: ${other?.textContent?.trim() ?? "nothing"} at ${y - top}`);
              }
            }
            return problems;
          })),
        );
      }
      expect(broken).toEqual([]);
    });
  }

  for (const size of [phone, desktop]) {
    for (const [name, id] of [
      ["Deskhand", "deskhand"],
      ["Mediafold", "mediafold"],
    ] as const) {
      test(`${name} leads to its visible heading on the projects page (${size.width}x${size.height})`, async ({
        page,
      }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, "/uses/", size);
        await page.locator("main").getByRole("link", { name, exact: true }).click();
        await expect(page).toHaveURL(`/projekty/#${id}`);
        const heading = page.locator(`#${id} h2`);
        await expect(heading).toBeInViewport({ ratio: 1 });
        expect(await uncovered(heading)).toBe(true);
      });
    }
  }

  for (const size of [phone, desktop, tall]) {
    test(`a category in the knob scrolls to it and becomes current (${size.width}x${size.height})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "/uses/", size);
      const links = contents(page).getByRole("link");
      for (const [index, { id, heading }] of [...categories.entries()].reverse()) {
        await links.nth(index).click();
        await expect(page).toHaveURL(new RegExp(`#${id}$`));
        await expect(page.locator(`#${id} h2`), heading).toBeInViewport({ ratio: 1 });
        await expect(links.nth(index), heading).toHaveAttribute("aria-current", "true");
        await expect(contents(page).locator("[aria-current]"), heading).toHaveCount(1);
        await expect(knob(page).locator("[data-tick].on"), heading).toHaveAttribute("data-tick", String(index));
      }
    });
  }

  test("scrolling makes each category current, the last one too (1920x950)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/uses/", tall);
    const links = contents(page).getByRole("link");
    await expect(links.first()).toHaveAttribute("aria-current", "true");
    for (const [index, { id, heading }] of categories.entries()) {
      await scrollToShare(page.locator(`#${id} h2`), 0.3);
      await expect(links.nth(index), heading).toHaveAttribute("aria-current", "true");
      await expect(contents(page).locator("[aria-current]"), heading).toHaveCount(1);
    }
    // The pointer of the knob turns to the last name.
    const turn = await knob(page)
      .locator(".pointer")
      .evaluate((element) => getComputedStyle(element).getPropertyValue("--turn").trim());
    expect(turn).toBe(await links.last().getAttribute("data-turn"));
  });

  test("from 900 px the knob stays in view beside the list, on a phone the bar does", async ({ page }) => {
    await open(page, "/uses/", desktop);
    const [aside, content] = await Promise.all([box(knob(page)), box(page.locator(".road-content"))]);
    expect(aside.right).toBeLessThan(content.left);
    for (const id of ["codzienna-praca", "pliki-zdjecia-i-filmy"]) {
      await scrollToShare(page.locator(`#${id} h2`), 0.2);
      const { top, bottom } = await box(knob(page));
      expect(top, id).toBeGreaterThanOrEqual(0);
      expect(bottom, id).toBeLessThanOrEqual(desktop.height);
    }
    await page.setViewportSize(phone);
    await scrollToShare(page.locator("#codzienna-praca h2"), 0.5);
    const bar = await box(page.locator(".road-aside"));
    expect(bar.top).toBe(10);
    // Anchors land below the bar (scroll-padding-top in road.css).
    expect(bar.bottom).toBeLessThanOrEqual(120);
    // Every name in the bar is a target for a finger.
    for (const link of await contents(page).getByRole("link").all()) {
      expect((await box(link)).height).toBeGreaterThanOrEqual(44);
    }
  });

  test("the data behind the panorama is credited", async ({ page }) => {
    await open(page, "/uses/", desktop);
    const line = page.locator(".road-content").getByText(credit);
    await expect(line).toBeVisible();
    expect(parseFloat(await line.evaluate((element) => getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14);
  });

  for (const colorScheme of ["dark", "light"] as const) {
    for (const size of [phone, desktop]) {
      test(`the knob, the items and the credit pass contrast (${size.width}x${size.height}, ${colorScheme})`, async ({
        page,
      }) => {
        test.slow();
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await open(page, "/uses/", size);
        await page.waitForLoadState("networkidle");
        const items = page.locator(".road-content li");
        const texts = [
          ...(await contents(page).getByRole("link").all()),
          ...[items.first(), items.last()].flatMap((item) => [item.locator("strong"), item.locator(".desc")]),
          page.locator(".road-content").getByText(credit),
        ];
        for (const locator of texts) {
          await locator.scrollIntoViewIfNeeded();
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          const ratio = await contrastBehindText(page, locator);
          expect.soft(ratio, (await locator.textContent())?.trim().slice(0, 40)).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  test("the English page links to the English pages of the makers and of the site", async ({ page }) => {
    await open(page, "/en/uses/", desktop);
    await expect(page.locator("h1")).toHaveText("Uses");
    await expect(page.locator(".road-content h2")).toHaveText([
      "Hardware",
      "Coding",
      "Everyday work",
      "Files, photos and videos",
    ]);
    await expect(page.locator(".road-aside nav")).toHaveAccessibleName("On this page");
    const main = page.locator("main");
    await expect(main.getByRole("link", { name: 'MacBook Pro 14" M4 Pro' })).toHaveAttribute(
      "href",
      "https://www.apple.com/macbook-pro/",
    );
    await expect(main.getByRole("link", { name: "Deskhand" })).toHaveAttribute("href", "/en/projekty/#deskhand");
    await expect(main.getByRole("link", { name: "Mediafold" })).toHaveAttribute("href", "/en/projekty/#mediafold");
    // Only the two makers without an English address the author gave keep their Polish one.
    const polish = await main
      .locator("a[href^='http']")
      .evaluateAll((links) =>
        links.map((link) => link.getAttribute("href") ?? "").filter((href) => /\/pl[/-]|pl\.|\.pl\//.test(href)),
      );
    expect(polish).toEqual([
      "https://nuphy.pl/products/nuphy-node-75",
      "https://pl.baseus.com/products/inspire-xh1-s-uchawki-bezprzewodowe-nauszne-anc-dolby-audi",
    ]);
  });
});

test.describe("Not found page", () => {
  test("an unknown address answers 404 with two ways out", async ({ page }) => {
    await page.setViewportSize(desktop);
    const response = await page.goto(missing);
    expect(response?.status()).toBe(404);
    await expect(page.locator("main h1")).toHaveText("Tej strony tu nie ma");
    await expect(page.locator("main .lead")).toHaveText(
      "Adres mógł się zmienić po przebudowie portfolio. Zacznij od strony głównej albo zobacz projekty.",
    );
    const links = page.locator("main a");
    await expect(links).toHaveText(["Strona główna", "Projekty"]);
    await expect(links.nth(0)).toHaveAttribute("href", "/");
    await expect(links.nth(1)).toHaveAttribute("href", "/projekty/");
    await links.nth(1).click();
    await expect(page).toHaveURL("/projekty/");
  });

  for (const size of [phone, desktop]) {
    test(`the road ends at a barrier under the headline (${size.width}x${size.height})`, async ({ page }) => {
      await open(page, missing, size);
      const scene = page.locator(".road-hero .scene").filter({ visible: true });
      await expect(scene).toBeVisible();
      await expect(page.locator(".road-page")).toHaveCount(0);
      // The barrier lies below the buttons, the footer below the barrier.
      const [buttons, barrier, footer] = await Promise.all([
        box(page.locator("main .app-links")),
        box(scene.locator(".barrier").filter({ visible: true })),
        box(page.locator("footer")),
      ]);
      expect(barrier.top).toBeGreaterThan(buttons.bottom);
      expect(footer.top).toBeGreaterThan(barrier.bottom);
    });
  }
});

for (const { path, lang, current, other } of subpages) {
  const { menu, write, contact, other: language } = words[lang];
  test.describe(`every subpage: ${path}`, () => {
    const menuButton = (page: Page) => page.locator("header > .menu-button");
    const visor = (page: Page) => page.locator("#visor-menu");

    async function expectContactHeadingReached(page: Page) {
      const heading = page.locator("footer #kontakt h2");
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect.poll(async () => (await box(heading)).top > 0).toBe(true);
      expect(await uncovered(heading)).toBe(true);
    }

    for (const size of [phone, small]) {
      test(`no horizontal scroll (${name(size)})`, async ({ page }) => {
        await open(page, path, size);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
        expect(await page.evaluate(() => document.body.scrollWidth)).toBe(size.width);
      });
    }

    for (const size of [phone, desk]) {
      test(`touch targets are at least 44 px (${name(size)})`, async ({ page }) => {
        await open(page, path, size);
        const tiny = await page.locator("a, button").evaluateAll((elements) =>
          elements
            .filter((element) => element.checkVisibility({ visibilityProperty: true }))
            .map((element) => ({ text: element.textContent?.trim(), box: element.getBoundingClientRect() }))
            .filter(({ box }) => box.width < 44 || box.height < 44)
            .map(({ text, box }) => `${text} ${Math.round(box.width)}x${Math.round(box.height)}`),
        );
        expect(tiny).toEqual([]);
      });
    }

    for (const colorScheme of ["dark", "light"] as const) {
      for (const size of [phone, desk, desktop]) {
        test(`text passes contrast (${name(size)}, ${colorScheme})`, async ({ page }) => {
          test.slow();
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          await open(page, path, size);
          await page.waitForLoadState("networkidle");
          const main = page.locator("main");
          // The content column and, where a page has one, the intro above it.
          const content = main.locator(":is(.road-content, .road-intro)");
          // The first and the last of each kind of list item, where the page has them.
          const ends = async (selector: string) => {
            const all = await content.locator(selector).all();
            return [...new Set([all.at(0), all.at(-1)])].filter((locator) => locator !== undefined);
          };
          const texts = [
            { locator: main.locator("h1"), minimum: 3 },
            ...(await main.locator(".lead").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(await main.locator(".app-links a").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(await content.locator("h2").all()).map((locator) => ({ locator, minimum: 3 })),
            ...(await content.locator("dt, dd").all()).map((locator) => ({ locator, minimum: 4.5 })),
            ...(
              await content.locator(":is(section:not([data-tab-panel]), .road-intro > *) > p:not(.app-links)").all()
            ).map((locator) => ({
              locator,
              minimum: 4.5,
            })),
            ...[
              ...(await ends("li h3")),
              ...(await ends("li h4")),
              ...(await ends("h3.group")),
              ...(await ends("li p")),
              ...(await ends(".item h3")),
              ...(await ends(".item p")),
              ...(await ends("li > .km")),
            ].map((locator) => ({ locator, minimum: 4.5 })),
            ...(await main.locator(".road-aside :is(.gv, .gl)").all()).map((locator) => ({ locator, minimum: 4.5 })),
          ];
          for (const { locator, minimum } of texts) {
            await locator.scrollIntoViewIfNeeded();
            // Scrolling may change what the gauge marks as read (a year sign turns blue): let it settle first.
            await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
            const ratio = await contrastBehindText(page, locator);
            expect.soft(ratio, (await locator.textContent())?.trim().slice(0, 40)).toBeGreaterThanOrEqual(minimum);
          }
        });
      }
    }

    for (const colorScheme of ["dark", "light"] as const) {
      for (const { size, file } of [
        { size: phone, file: "pano-phone" },
        { size: desk, file: "pano-sub" },
        { size: desktop, file: "pano-sub" },
      ]) {
        test(`only one panorama is fetched (${name(size)}, ${colorScheme})`, async ({ page }) => {
          await page.emulateMedia({ colorScheme });
          await open(page, path, size);
          await page.waitForLoadState("networkidle");
          // The footer comes into view too: it must not ask for another one.
          await page.locator("footer").scrollIntoViewIfNeeded();
          await page.waitForLoadState("networkidle");
          const fetched = await page.evaluate(() =>
            performance
              .getEntriesByType("resource")
              .map(({ name }) => new URL(name).pathname)
              .filter((path) => /\/pano-/.test(path)),
          );
          expect(fetched).toHaveLength(1);
          expect(fetched[0]).toContain(`${file}-${colorScheme}`);
          const preload = page.locator('link[rel=preload][as=image][href*="pano-"]');
          await expect(preload).toHaveCount(1);
          expect(new URL((await preload.getAttribute("href")) ?? "", page.url()).pathname).toBe(fetched[0]);
        });
      }
    }

    test(`${current ? "the current page is" : "no page is"} marked in the header`, async ({ page }) => {
      await open(page, path, desk);
      if (current) await expect(page.locator("header > nav [aria-current=page]")).toHaveText(current);
      await expect(page.locator("header > nav [aria-current]")).toHaveCount(current ? 1 : 0);
    });

    test(`${current ? "the current page is" : "no page is"} marked in the menu of a phone`, async ({ page }) => {
      await open(page, path, phone);
      await menuButton(page).click();
      if (current) await expect(visor(page).locator("[aria-current=page]")).toHaveText(current);
      await expect(visor(page).locator("[aria-current]")).toHaveCount(current ? 1 : 0);
      await expect(visor(page).locator("nav a")).toHaveText(menu);
      await expect(visor(page).locator("[hreflang]")).toHaveCount(0);
    });

    test(`${current ? "the current page is" : "no page is"} marked in the footer`, async ({ page }) => {
      await open(page, path, desk);
      const marked = page.locator("footer nav [aria-current]");
      await expect(marked).toHaveCount(current ? 1 : 0);
      if (!current) return;
      await expect(marked).toHaveAttribute("aria-current", "page");
      await expect(marked).toHaveText(current);

      // On a phone its sign points the other way than the rest.
      await page.setViewportSize(phone);
      const turned = await page
        .locator("footer .board")
        .evaluateAll((boards) => boards.map((board) => new DOMMatrix(getComputedStyle(board).transform).a));
      expect(turned.filter((scale) => scale === -1)).toHaveLength(1);
      await expect(marked.locator(".board")).toHaveCSS("transform", "matrix(-1, 0, 0, 1, 0, 0)");
      for (const colorScheme of ["dark", "light"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await marked.scrollIntoViewIfNeeded();
        expect(await contrastBehindText(page, marked.locator(".label")), colorScheme).toBeGreaterThanOrEqual(4.5);
      }
    });

    test("the language link points to the same page in the other language", async ({ page }) => {
      await open(page, path, desk);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const link = page.locator("header").getByRole("link", { name: language.name });
      await expect(link).toHaveAttribute("href", other);
      await expect(link).toHaveAttribute("hreflang", language.code);
      await expect(link).toHaveAttribute("lang", language.code);
      // The globe in the header is the only language link: none in the menu, none in the footer.
      await expect(page.locator("[hreflang]:not(link)")).toHaveCount(1);
    });

    test(`${write} lands on the visible contact heading`, async ({ page }) => {
      await open(page, path, desk);
      await page.locator("header").getByRole("link", { name: write }).click();
      await expectContactHeadingReached(page);
    });

    test(`${contact} in the menu lands on the visible contact heading`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, path, phone);
      await menuButton(page).click();
      await visor(page).getByRole("link", { name: contact, exact: true }).click();
      await expect(visor(page)).toBeHidden();
      await expectContactHeadingReached(page);
    });
  });
}

test("the language key in the header is a globe shaped like the theme key next to it", async ({ page }) => {
  // The light theme, where the theme key is not held down, like the language key on a Polish page.
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "/uses/", desktop);
  const key = page.locator("header > a[hreflang]");
  const theme = page.locator("header [data-theme-toggle]");
  await expect(key).toHaveText("");
  await expect(key.locator("svg")).toBeVisible();
  await expect(key).not.toHaveAttribute("data-on");
  const look = (locator: Locator) =>
    locator.evaluate((element) => {
      const { width, height, top, bottom } = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        width,
        height,
        middle: (top + bottom) / 2,
        radius: style.borderRadius,
        background: style.backgroundColor,
        // No underline: the globe draws nothing after itself, unlike the words of the nav.
        underline: getComputedStyle(element, "::after").content,
      };
    });
  const [ours, theirs] = await Promise.all([look(key), look(theme)]);
  expect(ours.width).toBe(theirs.width);
  expect(ours.height).toBe(theirs.height);
  expect(Math.abs(ours.middle - theirs.middle)).toBeLessThan(1);
  expect(ours.radius).toBe("50%");
  expect(ours.background).toBe(theirs.background);
  expect(ours.underline).toBe("none");
});

for (const { path } of subpages.filter(({ lang }) => lang === "en")) {
  test(`on ${path} the globe in the header is held down like the pressed theme key`, async ({ page }) => {
    // The dark theme, where the theme key is held down, as the language key is on an English page.
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await open(page, path, desktop);
    await page.mouse.move(0, 0);
    const key = page.locator("header > a[hreflang]");
    const theme = page.locator("header [data-theme-toggle]");
    await expect(key).toHaveAttribute("data-on", "");
    await expect(theme).toHaveAttribute("aria-pressed", "true");
    const look = (locator: Locator) =>
      locator.evaluate(async (element) => {
        await Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished));
        const style = getComputedStyle(element);
        const icon = getComputedStyle(element.querySelector("svg") as SVGSVGElement);
        return { background: style.backgroundColor, color: style.color, icon: icon.color, radius: style.borderRadius };
      });
    expect(await look(key)).toEqual(await look(theme));
  });
}

/** A phone subpage: the globe stands right before the theme key, the same size and on the same line. */
for (const path of ["/uses/", "/en/wayfold/", missing]) {
  for (const size of [{ width: 320, height: 640 }, small, phone, { width: 430, height: 932 }]) {
    test(`on a phone the globe stands right before the theme key (${path} ${name(size)})`, async ({ page }) => {
      await open(page, path, size);
      const key = page.locator("header > a[hreflang]");
      const theme = page.locator("header [data-theme-toggle]");
      await expect(key).toBeVisible();
      await expect(theme).toBeVisible();
      expect(await key.evaluate((element) => element.nextElementSibling?.matches("[data-theme-toggle]") ?? false)).toBe(
        true,
      );
      const [ours, theirs, menu, header] = await Promise.all([
        box(key),
        box(theme),
        box(page.locator("header > .menu-button")),
        box(page.locator("header")),
      ]);
      expect(ours.width).toBe(theirs.width);
      expect(ours.height).toBe(theirs.height);
      expect(Math.abs(ours.top + ours.height / 2 - (theirs.top + theirs.height / 2))).toBeLessThan(1);
      expect(ours.right).toBeLessThanOrEqual(theirs.left);
      // The whole row fits: the menu button stays inside the window.
      expect(menu.right).toBeLessThanOrEqual(size.width);
      expect(menu.top).toBeLessThan(header.top + 30);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);
    });
  }
}

for (const path of ["/uses/", "/en/uses/"]) {
  for (const width of [360, 370, 390]) {
    test(`a phone header keeps the name on one line beside three buttons (${path}, ${width} px)`, async ({ page }) => {
      await open(page, path, { width, height: 780 });
      const name = page.locator("header > .brand span");
      const { height, fontSize } = await name.evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        fontSize: parseFloat(getComputedStyle(element).fontSize),
      }));
      expect(height).toBeLessThan(fontSize * 2);
      expect(fontSize).toBeGreaterThanOrEqual(15);
      // From 385 px the name has its designed size.
      if (width >= 385) expect(fontSize).toBe(18);
      const boxes = await Promise.all(
        ["header > a[hreflang]", "header [data-theme-toggle]", "header > .menu-button"].map((selector) =>
          box(page.locator(selector)),
        ),
      );
      for (const [index, current] of boxes.entries()) {
        const next = boxes[index + 1];
        if (next) expect(next.left - current.right).toBeGreaterThanOrEqual(4);
      }
    });
  }
}

test("the round buttons of the header keep 4 px between them on narrow phones and from 900 px", async ({ page }) => {
  for (const width of [320, 900, 960, 1200]) {
    await open(page, "/en/uses/", { width, height: 780 });
    const selectors = ["header > a[hreflang]", "header [data-theme-toggle]"];
    if (width < 900) selectors.push("header > .menu-button");
    const boxes = await Promise.all(selectors.map((selector) => box(page.locator(selector))));
    for (const [index, current] of boxes.entries()) {
      const next = boxes[index + 1];
      if (next) expect(next.left - current.right, `${width} px`).toBeGreaterThanOrEqual(4);
    }
  }
});

test.describe("header with a larger default font", () => {
  for (const path of ["/", "/en/", ...subpages.map(({ path }) => path)]) {
    for (const width of [900, 960, 1000, 1010]) {
      test(`one row that stays inside the page (${path}, ${width} px, 20 px font)`, async ({ page, browserName }) => {
        // Only Chromium lets a test change the default font size, which the em media queries depend on.
        test.skip(browserName !== "chromium", "needs the Chrome DevTools Protocol");
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Page.setFontSizes", { fontSizes: { standard: 20 } });
        await open(page, path, { width, height: 800 });
        // A classic scrollbar leaves even less room.
        await page.addStyleTag({ content: "html { padding-inline-end: 15px }" });
        const room = await page.locator("header").evaluate((header) => {
          const { right } = header.getBoundingClientRect();
          const end = right - parseFloat(getComputedStyle(header).paddingRight);
          const shown = [...header.children].filter((child) => child.checkVisibility());
          return {
            // Items of one row start within a few px of each other.
            spread:
              Math.max(...shown.map((child) => child.getBoundingClientRect().top)) -
              Math.min(...shown.map((child) => child.getBoundingClientRect().top)),
            overflow: Math.max(...shown.map((child) => child.getBoundingClientRect().right)) - end,
            font: getComputedStyle(document.documentElement).fontSize,
          };
        });
        expect(room.font).toBe("21.25px");
        expect(room.spread).toBeLessThan(10);
        expect(room.overflow).toBeLessThan(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });
    }
  }
});

test.describe("theme across pages", () => {
  const toggle = (page: Page) => page.locator("header").getByRole("button", { name: "Tryb ciemny" });
  const theme = (page: Page) => page.locator("html");

  test("a theme chosen on the Wayfold page holds on the homepage, also after Back", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/wayfold/", desk);
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "light");

    await page.locator("header > .brand").click();
    await expect(page).toHaveURL("/");
    await expect(theme(page)).toHaveAttribute("data-theme", "light");
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");

    await page.goBack();
    await expect(page).toHaveURL("/wayfold/");
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });

  test("a theme chosen on the Wayfold page holds when Back returns to the homepage", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/", desk);
    await page.goto("/wayfold/");
    await toggle(page).click();
    await expect(theme(page)).toHaveAttribute("data-theme", "light");

    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(theme(page)).toHaveAttribute("data-theme", "light");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  });

  test("a second tab on the Wayfold page follows the choice", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/", desk);
    const other = await context.newPage();
    await other.emulateMedia({ colorScheme: "dark" });
    await open(other, "/wayfold/", desk);
    await toggle(page).click();
    await expect(theme(other)).toHaveAttribute("data-theme", "light");
    await expect(toggle(other)).toHaveAttribute("aria-pressed", "false");
  });
});
