import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/*
 * What the built site publishes (dist, from `pnpm run build`): no analytics, no placeholders of the drafts and
 * nothing left of the old site.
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

  const files = existsSync(dist) ? walk(dist) : [];

  it.each(forbidden)("has no %s in its files or file names", (text) => {
    const found = files.filter(
      (file) =>
        file.includes(text) || (textTypes.has(extname(file)) && readFileSync(join(dist, file), "utf8").includes(text)),
    );
    expect(found).toEqual([]);
  });

  it("has no pictures of the old project pages", () => {
    expect(files.filter((file) => file.startsWith("images/"))).toEqual([]);
  });
});
