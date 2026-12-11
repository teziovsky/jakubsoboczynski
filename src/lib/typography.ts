import type { Languages } from "@/i18n/ui";

const NBSP = " ";

// Polish single-letter words must not end a line: glue them to the next word.
const singleLetterWord = /(?<=^|[\s(„"])([aiouwzAIOUWZ]) (?=\S)/g;

export function fixOrphans(text: string, lang: Languages): string {
  if (lang !== "pl") return text;
  return text.replace(singleLetterWord, `$1${NBSP}`);
}
