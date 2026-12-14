import type { Languages } from "@/i18n/ui";
import { fixOrphans } from "@/lib/typography";

// The language comes from the folder of the entry: src/data/<collection>/<lang>/.
const contentPath = /[\\/]src[\\/]data[\\/][^\\/]+[\\/](pl|en)[\\/]/;

type Node = { type: string; value?: string; children?: Node[] };

function walk(node: Node, lang: Languages, followed = false) {
  if (node.type === "text" && node.value) node.value = fixOrphans(node.value, lang, { followed });
  if (node.type === "code" || node.type === "inlineCode") return;
  node.children?.forEach((child, index, children) => walk(child, lang, index < children.length - 1));
}

/** Glues single-letter words to the next word in MDX bodies. The language comes from the file path. */
export function remarkFixOrphans() {
  return (tree: Node, file: { path?: string }) => {
    const lang = contentPath.exec(file.path ?? "")?.[1] as Languages | undefined;
    if (lang) walk(tree, lang);
  };
}
