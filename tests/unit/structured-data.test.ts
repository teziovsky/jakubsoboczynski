import { describe, expect, it } from "vitest";

import { structuredData } from "@/lib/structured-data";

type Node = Record<string, unknown>;

const graph = (data: object) => (data as { "@graph": Node[] })["@graph"];
const node = (data: object, type: string) => graph(data).find((item) => item["@type"] === type);

describe("structuredData", () => {
  const data = structuredData({
    lang: "pl",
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
});
