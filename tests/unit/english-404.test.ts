import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

import config from "../../astro.config.mjs";

type Hook = (options: { dir: URL }) => Promise<void>;
type Integration = { name: string; hooks: Record<string, unknown> };

const moveStep = (config.integrations?.flat() as (Integration | false | null | undefined)[])
  .filter((integration): integration is Integration => !!integration)
  .find(({ name }) => name === "english-404-page")?.hooks["astro:build:done"] as Hook | undefined;

describe("the English 404 move step of the build", () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it("says which file it misses when Astro wrote the page somewhere else", async () => {
    expect(moveStep).toBeTypeOf("function");
    dir = await mkdtemp(join(tmpdir(), "dist-"));
    await expect(moveStep!({ dir: pathToFileURL(`${dir}/`) })).rejects.toThrow(
      /^The English 404 page .*en\/404\/index\.html/,
    );
  });
});
