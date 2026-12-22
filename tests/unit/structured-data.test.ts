import { describe, expect, it } from "vitest";

import { jsonLd, structuredData } from "@/lib/structured-data";

type Node = Record<string, unknown>;

const graph = (data: object) => (data as { "@graph": Node[] })["@graph"];
const node = (data: object, type: string) => graph(data).find((item) => item["@type"] === type);

describe("structuredData", () => {
  const data = structuredData({
    lang: "pl",
    site: "https://jakubsoboczynski.pl/",
    url: "https://jakubsoboczynski.pl/wayfold/",
    title: "Tytuł strony",
    description: "Opis strony",
  });

  it("describes the site, the person and the page", () => {
    expect(data).toMatchObject({ "@context": "https://schema.org" });
    expect(graph(data).map((item) => item["@type"])).toEqual(["WebSite", "Person", "WebPage"]);
  });

  it("gives the person the job title from the approved copy", () => {
    expect(node(data, "Person")).toMatchObject({
      "@id": "https://jakubsoboczynski.pl/#person",
      name: "Jakub Soboczyński",
      jobTitle: "Programista aplikacji webowych i mobilnych",
    });
  });

  it("gives the job title in the language of the page", () => {
    const english = structuredData({
      lang: "en",
      site: "https://jakubsoboczynski.pl/",
      url: "https://jakubsoboczynski.pl/en/",
      title: "Title",
      description: "Description",
    });
    expect(node(english, "Person")).toMatchObject({ jobTitle: "Web and mobile app developer" });
    expect(node(english, "WebPage")).toMatchObject({ inLanguage: "en" });
  });

  it("names the page by its title, address and language", () => {
    expect(node(data, "WebPage")).toEqual({
      "@type": "WebPage",
      "@id": "https://jakubsoboczynski.pl/wayfold/#webpage",
      url: "https://jakubsoboczynski.pl/wayfold/",
      name: "Tytuł strony",
      description: "Opis strony",
      isPartOf: { "@id": "https://jakubsoboczynski.pl/#website" },
      about: { "@id": "https://jakubsoboczynski.pl/#person" },
      inLanguage: "pl",
    });
  });

  it("takes the address of the site from the caller", () => {
    const elsewhere = structuredData({
      lang: "pl",
      site: "https://example.org/",
      url: "https://example.org/uses/",
      title: "Tytuł",
      description: "Opis",
    });
    expect(node(elsewhere, "WebSite")).toMatchObject({
      "@id": "https://example.org/#website",
      url: "https://example.org/",
    });
    expect(node(elsewhere, "Person")).toMatchObject({
      "@id": "https://example.org/#person",
      url: "https://example.org/",
    });
    expect(node(elsewhere, "WebPage")).toMatchObject({
      isPartOf: { "@id": "https://example.org/#website" },
      about: { "@id": "https://example.org/#person" },
    });
  });
});

describe("jsonLd", () => {
  it("keeps a title with </script> inside the script element", () => {
    const title = "Tytuł </script><script>alert(1)</script>";
    const text = jsonLd(
      structuredData({
        lang: "pl",
        site: "https://jakubsoboczynski.pl/",
        url: "https://jakubsoboczynski.pl/",
        title,
        description: "<!-- opis",
      }),
    );
    const element = `<script type="application/ld+json">${text}</script>`;
    // The only end tag is the element's own, and nothing in the text can open a comment or a tag.
    expect(element.indexOf("</script")).toBe(element.length - "</script>".length);
    expect(text).not.toContain("<");
    expect(node(JSON.parse(text), "WebPage")).toMatchObject({ name: title, description: "<!-- opis" });
  });
});
