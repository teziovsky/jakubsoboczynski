import { type APIRequestContext, expect, request as playwrightRequest, test } from "@playwright/test";
import { type ChildProcess, spawn } from "node:child_process";

/*
 * The built site served the way Cloudflare serves it (wrangler.jsonc, `not_found_handling: "404-page"`): a missing
 * address gets the nearest 404.html, so English addresses need dist/en/404.html. `astro preview` does not work
 * that way, so these tests start `wrangler dev` on the built files themselves.
 */
test.describe.configure({ mode: "serial" });
test.skip(({ browserName }) => browserName !== "chromium", "the server's answers are the same in every browser");

const port = 8012;
const origin = `http://127.0.0.1:${port}`;
let wrangler: ChildProcess | undefined;
let request: APIRequestContext;

test.beforeAll(async () => {
  test.setTimeout(60_000);
  wrangler = spawn("./node_modules/.bin/wrangler", ["dev", "--port", String(port), "--ip", "127.0.0.1"], {
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    // Its own process group, so that the runtime it starts stops with it.
    detached: true,
    stdio: "ignore",
  });
  request = await playwrightRequest.newContext({ baseURL: origin });
  await expect
    .poll(async () => (await request.get("/").catch(() => undefined))?.status(), { timeout: 45_000 })
    .toBe(200);
});

test.afterAll(async () => {
  await request?.dispose();
  if (wrangler?.pid) process.kill(-wrangler.pid, "SIGTERM");
});

const language = (html: string) => html.match(/<html lang="?(\w+)/)?.[1];

for (const { path, lang, heading } of [
  { path: "/nie-ma-takiej-strony/", lang: "pl", heading: "Tej strony tu nie ma" },
  { path: "/en/nie-ma/", lang: "en", heading: "This page isn’t here" },
  { path: "/en/no-such-page", lang: "en", heading: "This page isn’t here" },
]) {
  test(`a missing address answers 404 with the page in its language (${path})`, async () => {
    const response = await request.get(path);
    expect(response.status()).toBe(404);
    const html = await response.text();
    expect(language(html)).toBe(lang);
    expect(html).toContain(heading);
  });
}

test("the alternates of the 404 pages lead to the 404 page of their language", async () => {
  for (const path of ["/404", "/en/404"]) {
    const html = await (await request.get(path)).text();
    const alternates = [...html.matchAll(/<link\b[^>]*\brel="?alternate\b[^>]*>/g)].map(([tag]) => ({
      hreflang: tag.match(/hreflang="?([\w-]+)/)?.[1],
      href: tag.match(/href="?([^"\s>]+)/)?.[1],
    }));
    expect(
      alternates.map(({ hreflang }) => hreflang),
      path,
    ).toEqual(["pl", "en", "x-default"]);
    for (const { hreflang, href } of alternates) {
      // Cloudflare drops the trailing slash of a page kept as a file (307), then serves it.
      const response = await request.get(new URL(href ?? "").pathname);
      expect(response.status(), href).toBe(200);
      expect(language(await response.text()), href).toBe(hreflang === "en" ? "en" : "pl");
    }
  }
});
