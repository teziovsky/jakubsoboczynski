import { type Page, type Response, expect, test } from "@playwright/test";
import { gzipSync } from "node:zlib";

const KB = 1024;

type Fetched = { url: string; type: string; bytes: number };

/** Text travels compressed, so it is counted as gzip; images and fonts as they are. */
const textual = (type: string) => /^(text\/|application\/(javascript|json|xml|manifest)|image\/svg)/.test(type);

/**
 * Opens a page and collects every file it fetches: up to the network going quiet, then after a scroll to the
 * bottom until every image has loaded and nothing new has arrived for half a second, as images further down
 * load late.
 */
async function load(page: Page, path: string, size: { width: number; height: number }) {
  const pending: Promise<Fetched | null>[] = [];
  let lastResponse = Date.now();
  page.on("response", (response: Response) => {
    lastResponse = Date.now();
    pending.push(
      (async () => {
        if (response.status() >= 300) return null;
        const type = (response.headers()["content-type"] ?? "").split(";")[0] ?? "";
        const body = await response.body().catch(() => null);
        if (!body) return null;
        return { url: response.url(), type, bytes: textual(type) ? gzipSync(body, { level: 9 }).length : body.length };
      })(),
    );
  });
  await page.setViewportSize(size);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => [...document.images].every((image) => image.complete))) &&
        Date.now() - lastResponse >= 500,
      { intervals: [100], timeout: 10_000 },
    )
    .toBe(true);
  const fetched = (await Promise.all(pending)).filter((file): file is Fetched => file !== null);
  // The inline scripts of the page itself, counted with the files of the site; analytics do not count.
  const inline = await page.evaluate(() =>
    [...document.querySelectorAll("script:not([src])")]
      .filter((script) => !script.getAttribute("type") || script.getAttribute("type") === "module")
      .map((script) => script.textContent ?? "")
      .filter((code) => !/partytown/i.test(code))
      .join("\n"),
  );
  return { fetched, inline: gzipSync(Buffer.from(inline), { level: 9 }).length };
}

const sum = (files: Fetched[]) => files.reduce((total, { bytes }) => total + bytes, 0);
const list = (files: Fetched[]) => files.map(({ url, bytes }) => `${new URL(url).pathname} ${(bytes / KB).toFixed(1)}`);

const cases = [
  { name: "computer", size: { width: 1440, height: 780 }, pano: 200, file: "pano-wide" },
  { name: "phone", size: { width: 390, height: 844 }, pano: 120, file: "pano-phone" },
] as const;

for (const home of ["/", "/en/"]) {
  for (const colorScheme of ["light", "dark"] as const) {
    for (const { name, size, pano, file } of cases) {
      test(`the homepage stays in its budget (${home}, ${name}, ${colorScheme})`, async ({ page, baseURL }) => {
        await page.emulateMedia({ colorScheme });
        const { fetched, inline } = await load(page, home, size);
        const own = fetched.filter(({ url }) => url.startsWith(baseURL ?? ""));

        expect(sum(fetched), list(fetched).join("\n")).toBeLessThanOrEqual(600 * KB);

        // One panorama, the one of this window and theme.
        const panoramas = own.filter(({ url }) => /\/pano-[^/]*\.(avif|webp)$/.test(url));
        expect(list(panoramas)).toHaveLength(1);
        expect(panoramas[0]?.url).toContain(`${file}-${colorScheme}`);
        expect(sum(panoramas)).toBeLessThanOrEqual(pano * KB);

        // Analytics (Partytown and what it loads) do not count towards the site's own code.
        const scripts = own.filter(({ url, type }) => /javascript/.test(type) && !/partytown/i.test(url));
        expect(sum(scripts) + inline, list(scripts).join("\n")).toBeLessThanOrEqual(15 * KB);
      });
    }
  }
}
