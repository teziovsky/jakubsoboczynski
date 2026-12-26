import { expect, test } from "@playwright/test";

// Content is checked in the road layout, where every section is visible; the cockpit has its own tests.
test.use({ viewport: { width: 1024, height: 768 } });

const headings = [
  "Wayfold to mapa Twoich podróży",
  "Doświadczenie",
  "Narzędzia, których mi brakowało",
  "W czym mogę pomóc",
  "Masz pomysł na aplikację albo miejsce w zespole?",
];
const normalize = (text: string) => text.replace(/ /g, " ").trim();

test("each copy block appears once", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Buduję aplikacje webowe i mobilne, od pierwszego ekranu po wdrożenie.");
  for (const heading of headings) {
    const all = await page.locator("h2").allTextContents();
    expect(all.filter((text) => normalize(text) === heading)).toHaveLength(1);
  }
  await expect(page.getByText("kontakt@jakubsoboczynski.pl")).toHaveCount(1);
  await expect(page.locator("[data-section]")).toHaveCount(5);
  await expect(page.locator("footer #kontakt[data-section]")).toHaveCount(1);
});

test("reading order is header, main, footer", async ({ page }) => {
  await page.goto("/");
  const order = await page.evaluate(() => {
    const tags = [...document.querySelectorAll("header, main, footer, h1, h2")];
    return tags.map((el) => el.tagName.toLowerCase());
  });
  expect(order).toEqual(["header", "main", "h1", "h2", "h2", "h2", "h2", "footer", "h2"]);
  const sections = await page.locator("[data-section]").evaluateAll((els) => els.map((el) => el.id));
  expect(sections).toEqual(["wayfold", "doswiadczenie", "narzedzia", "pomoc", "kontakt"]);
});

test("all targets match the design", async ({ page }) => {
  await page.goto("/");
  const href = async (name: string | RegExp, scope = page.locator("body")) =>
    scope
      .getByRole("link", { name, exact: typeof name === "string" })
      .first()
      .getAttribute("href");

  expect(await href("Wypróbuj demo Wayfold")).toBe("https://app.wayfold.pl/?demo=1&lang=pl");
  expect(await href("App Store")).toBe("https://apps.apple.com/app/id6838489780");
  expect(await href("Google Play")).toBe("https://play.google.com/store/apps/details?id=com.teziovsky.wayfold");
  expect(await href("Zobacz, jak powstał")).toBe("/wayfold/");
  expect(await href("stronę Wayfold")).toBe("https://wayfold.pl/");
  // The case study is the main link, the stores stand beside it.
  await expect(page.locator("#wayfold .app-links a")).toHaveText(["Zobacz, jak powstał", "App Store", "Google Play"]);
  await expect(page.locator("#wayfold a.primary")).toHaveText("Zobacz, jak powstał");
  expect(await href("Całe doświadczenie")).toBe("/o-mnie/");
  expect(await href("Wszystkie projekty")).toBe("/projekty/");
  const contact = page.locator("#kontakt");
  expect(await href("Napisz do mnie", contact)).toBe("mailto:kontakt@jakubsoboczynski.pl");
  await expect(contact.locator("a")).toHaveCount(4);
  expect(await href("LinkedIn", contact)).toBe("https://linkedin.com/in/jakubsoboczynski/");
  expect(await href("GitHub", contact)).toBe("https://github.com/teziovsky");

  const external = page.locator('a[href^="http"]');
  for (const link of await external.all()) {
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(page.locator("a.primary")).toHaveCount(5);
});

test("single-letter words are glued in frontmatter and in MDX bodies", async ({ page }) => {
  await page.goto("/");
  expect(await page.locator("h1").textContent()).toContain("i\u00a0mobilne");
  expect(await page.locator("#wayfold p").first().textContent()).toContain("a\u00a0region");
});

test("the two cockpit-omitted sentences are marked", async ({ page }) => {
  await page.goto("/");
  const marked = await page.locator("p.road-only").allTextContents();
  expect(marked.map(normalize)).toEqual([
    "Działa na iPhonie, Androidzie i w przeglądarce.",
    "Programuję zawodowo od 2021 roku.",
  ]);
});

test("the screenshot is an optimised picture with alt text", async ({ page }) => {
  await page.goto("/");
  const picture = page.locator("#wayfold picture");
  await expect(picture.locator("source[type='image/avif']")).toHaveCount(1);
  await expect(picture.locator("source[type='image/webp']")).toHaveCount(1);
  const img = picture.locator("img");
  await expect(img).toHaveAttribute("alt", "Mapa podróży w Wayfold, wersja w przeglądarce");
  await expect(img).toHaveAttribute("width", /\d+/);
  await expect(img).toHaveAttribute("height", /\d+/);
});

test("tab buttons exist but stay hidden without the cockpit", async ({ page }) => {
  await page.goto("/");
  const tabs = page.locator("[data-section-tabs]");
  await expect(tabs.locator("button")).toHaveCount(5);
  await expect(tabs).toBeHidden();
});

test("content is readable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  for (const heading of headings) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Napisz do mnie" }).last()).toBeVisible();
  await context.close();
});

test("404 takes its text from the content", async ({ page }) => {
  await page.goto("/404");
  await expect(page.locator("h1")).toHaveText("Tej strony tu nie ma");
  await expect(page).toHaveTitle("Tej strony tu nie ma | Jakub Soboczyński");
});

test("the English homepage has the English demo, screenshot and road-only sentences", async ({ page }) => {
  await page.goto("/en/");
  await expect(page.locator("h1")).toHaveText("I build web and mobile apps, from the first screen to launch.");
  await expect(page.locator("main > .app-links a")).toHaveAttribute("href", "https://app.wayfold.pl/?demo=1&lang=en");
  await expect(page.getByRole("link", { name: "Wayfold website" })).toHaveAttribute("href", "https://wayfold.pl/en/");
  const img = page.locator("#wayfold picture img");
  await expect(img).toHaveAttribute("src", /wayfold-web-en/);
  await expect(img).toHaveAttribute("alt", "The Wayfold travel map, web version");
  const marked = await page.locator("p.road-only").allTextContents();
  expect(marked.map(normalize)).toEqual([
    "It works on iPhone, Android and in the browser.",
    "I’ve been coding professionally since 2021.",
  ]);
  await expect(page.locator("#doswiadczenie").getByRole("link", { name: "Full work history" })).toHaveAttribute(
    "href",
    "/en/o-mnie/",
  );
});
