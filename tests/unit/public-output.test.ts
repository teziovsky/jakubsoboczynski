import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/*
 * What the built site publishes (dist, from `pnpm run build`): Cloudflare Web Analytics on every page, none of
 * the old analytics, no placeholders of the drafts and nothing left of the old site.
 */
const dist = fileURLToPath(new URL("../../dist/", import.meta.url));

/** Every file under `dir`, as paths relative to dist. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [relative(dist, path)];
  });
}

const textTypes = new Set([".html", ".xml", ".txt", ".js", ".mjs", ".css", ".json", ".svg", ""]);

/** Text found in the files or in their paths. */
const forbidden = [
  // Analytics of the old site.
  "googletagmanager",
  "partytown",
  // Placeholders of the drafts.
  "Tu trafi",
  "[UZUPEŁNIJ",
  "[POTWIERDŹ",
  // Icons and the share image of the old site.
  "favicon-dark",
  "favicon-light",
  "og_image",
  // Icon sets of the old site.
  "tabler:",
  "lucide:",
];

describe("the built site", () => {
  // Built first: a missing dist must fail, not pass with nothing to read.
  it("exists", () => {
    expect(existsSync(join(dist, "index.html")), "run `pnpm run build` first").toBe(true);
  });

  // _redirects names the old files on purpose: it sends their addresses to the new ones.
  const files = existsSync(dist) ? walk(dist).filter((file) => file !== "_redirects") : [];

  it.each(forbidden)("has no %s in its files or file names", (text) => {
    const found = files.filter(
      (file) =>
        file.includes(text) || (textTypes.has(extname(file)) && readFileSync(join(dist, file), "utf8").includes(text)),
    );
    expect(found).toEqual([]);
  });

  it("sends the old share image and icons to the new ones, and to files that exist", () => {
    const rules = readFileSync(join(dist, "_redirects"), "utf8")
      .split("\n")
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split(/\s+/));
    expect(rules.map(([from]) => from)).toEqual([
      "/og_image.png",
      "/favicon-dark.svg",
      "/favicon-light.svg",
      "/favicon-light.png",
    ]);
    for (const [, to, status] of rules) {
      expect(existsSync(join(dist, to ?? "")), to).toBe(true);
      expect(status).toBe("301");
    }
  });

  it("loads Cloudflare Web Analytics on every page", () => {
    const pages = files.filter((file) => file.endsWith(".html"));
    expect(pages.length).toBeGreaterThan(0);
    const without = pages.filter(
      (file) => !readFileSync(join(dist, file), "utf8").includes("static.cloudflareinsights.com/beacon.min.js"),
    );
    expect(without).toEqual([]);
  });

  it("has no pictures of the old project pages", () => {
    expect(files.filter((file) => file.startsWith("images/"))).toEqual([]);
  });
});
