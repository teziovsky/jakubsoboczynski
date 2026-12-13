import { experimental_AstroContainer as AstroContainer } from "astro/container";

import { describe, expect, test } from "vitest";

// Any picture from the repo stands in for the portrait, which is not there yet.
import fixture from "@/assets/shots/raycast-infakt.jpg";
import AboutIntro from "@/pages/_components/about-intro.astro";

async function render(props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return container.renderToString(AboutIntro, {
    props,
    slots: { default: "<p>Cześć, jestem Jakub.</p>" },
  });
}

describe("about intro", () => {
  test("without a photo it is the text alone", async () => {
    const html = await render({});
    expect(html).toContain("<p>Cześć, jestem Jakub.</p>");
    expect(html).not.toMatch(/<(img|picture)\b/);
    expect(html).not.toMatch(/class="[^"]*\bphoto\b/);
  });

  test("a photo goes beside the text, in the side track", async () => {
    const html = await render({ photo: { src: fixture, alt: "Jakub Soboczyński" } });
    const photo = html.indexOf('class="photo');
    expect(photo).toBeGreaterThanOrEqual(0);
    expect(photo).toBeLessThan(html.indexOf("Cześć, jestem Jakub."));
    expect(html).toMatch(/class="[^"]*\bside\b/);
    expect(html).toMatch(/<picture\b/);
    expect(html).toMatch(/<source[^>]*type="image\/avif"/);
    expect(html).toMatch(/<img[^>]*alt="Jakub Soboczyński"/);
  });
});
