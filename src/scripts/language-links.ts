import type { Sections } from "@/scripts/sections";

/**
 * The language links of the homepage lead to the section in sight: the ids are the same in both languages, so
 * "/en/#doswiadczenie" opens Experience in the English cockpit and scrolls to it on the road. The first section
 * needs no hash.
 */
export function keepSectionInLanguageLinks(sections: Sections, links: Iterable<HTMLAnchorElement>) {
  const targets = [...links].map((link) => ({ link, base: (link.getAttribute("href") ?? "").split("#")[0] ?? "" }));
  const update = () => {
    const id = sections.current();
    for (const { link, base } of targets) link.setAttribute("href", id === sections.ids[0] ? base : `${base}#${id}`);
  };
  sections.onChange(update);
  update();
}
