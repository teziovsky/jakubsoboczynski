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

test("the share image and icons of the old site lead to the new ones", async () => {
  for (const [from, to] of <const>[
    ["/og_image.png", "/og/pl/default.png"],
    ["/favicon-dark.svg", "/favicon.svg"],
    ["/favicon-light.svg", "/favicon.svg"],
    ["/favicon-light.png", "/favicon-32.png"],
  ]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(301);
    expect(new URL(response.headers()["location"] ?? "", "http://x").pathname, from).toBe(to);
  }
});

test("the 404 pages at their own addresses stay out of search results", async () => {
  for (const path of ["/404", "/en/404"]) {
    const html = await (await request.get(path)).text();
    expect(html.match(/<meta\b[^>]*\bname="?robots\b[^>]*>/)?.[0], path).toMatch(/content="?noindex\b/);
    expect(html, path).not.toMatch(/<link\b[^>]*\brel="?(canonical|alternate)\b/);
    expect(html, path).not.toContain("application/ld+json");
  }
});
