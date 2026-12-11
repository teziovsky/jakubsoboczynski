import type { Languages } from "@/i18n/ui";
import { fixOrphans } from "@/lib/typography";

// Only the rebuilt collections; the old ones keep their text as written.
const contentPath =
  /[\\/]src[\\/]data[\\/](?:page|home-section|wayfold-section|app|extension|job|uses-category)[\\/](pl|en)[\\/]/;

type Node = { type: string; value?: string; children?: Node[] };

function walk(node: Node, lang: Languages) {
  if (node.type === "text" && node.value) node.value = fixOrphans(node.value, lang);
  if (node.type === "code" || node.type === "inlineCode") return;
  node.children?.forEach((child) => walk(child, lang));
}

/** Glues Polish single-letter words to the next word in MDX bodies. The language comes from the file path. */
export function remarkFixOrphans() {
  return (tree: Node, file: { path?: string }) => {
    const lang = contentPath.exec(file.path ?? "")?.[1] as Languages | undefined;
    if (lang) walk(tree, lang);
  };
}
