import type { Languages } from "@/i18n/ui";

const SITE = "https://jakubsoboczynski.pl/";
const WEBSITE_ID = `${SITE}#website`;
const PERSON_ID = `${SITE}#person`;

/** The job title in the data for search engines; a language without its own uses the Polish one. */
const JOB_TITLE: { pl: string } & Partial<Record<Languages, string>> = {
  pl: "Programista aplikacji webowych i mobilnych",
};

export type PageFacts = {
  lang: Languages;
  /** The canonical address of the page. */
  url: string;
  title: string;
  description: string;
};

/** The schema.org graph of a page: the site, its author and the page itself, for <script type="application/ld+json">. */
export function structuredData({ lang, url, title, description }: PageFacts): object {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE,
        name: "Jakub Soboczyński",
        inLanguage: ["pl", "en"],
        publisher: { "@id": PERSON_ID },
      },
      {
        "@type": "Person",
        "@id": PERSON_ID,
        name: "Jakub Soboczyński",
        url: SITE,
        email: "kontakt@jakubsoboczynski.pl",
        jobTitle: JOB_TITLE[lang] ?? JOB_TITLE.pl,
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
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": PERSON_ID },
        inLanguage: lang,
      },
    ],
  };
}
