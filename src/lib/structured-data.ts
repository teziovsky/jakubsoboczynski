import type { Languages } from "@/i18n/ui";

/** The job title in the data for search engines, in the language of the page. */
const JOB_TITLE: Record<Languages, string> = {
  pl: "Programista aplikacji webowych i mobilnych",
  en: "Web and mobile app developer",
};

export type PageFacts = {
  lang: Languages;
  /** The address of the site's homepage, with its trailing slash (Astro.site). */
  site: string;
  /** The canonical address of the page. */
  url: string;
  title: string;
  description: string;
};

/** The schema.org graph of a page: the site, its author and the page itself, for <script type="application/ld+json">. */
export function structuredData({ lang, site, url, title, description }: PageFacts): object {
  const websiteId = `${site}#website`;
  const personId = `${site}#person`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: site,
        name: "Jakub Soboczyński",
        inLanguage: ["pl", "en"],
        publisher: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: "Jakub Soboczyński",
        url: site,
        email: "kontakt@jakubsoboczynski.pl",
        jobTitle: JOB_TITLE[lang],
        sameAs: [
          "https://github.com/teziovsky",
          "https://x.com/teziovsky/",
          "https://linkedin.com/in/jakubsoboczynski/",
        ],
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        inLanguage: lang,
      },
    ],
  };
}

/** The data as the text of a <script type="application/ld+json">: "<" escaped, so no text can end the element. */
export function jsonLd(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
