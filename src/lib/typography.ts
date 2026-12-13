import type { Languages } from "@/i18n/ui";

const NBSP = " ";

// Polish single-letter words must not end a line: glue them to the next word.
const singleLetterWord = /(?<=^|[\s(„"])([aiouwzAIOUWZ]) (?=\S)/g;

// The same word at the very end of a text, before the space that leads into what follows it.
const trailingSingleLetterWord = /(?<=^|[\s(„"])([aiouwzAIOUWZ]) $/;

/**
 * `followed`: more text comes right after this one (in Markdown, a link or bold text after " i "), so a single
 * letter at its end is glued to that too.
 */
export function fixOrphans(text: string, lang: Languages, { followed = false } = {}): string {
  if (lang !== "pl") return text;
  const fixed = text.replace(singleLetterWord, `$1${NBSP}`);
  return followed ? fixed.replace(trailingSingleLetterWord, `$1${NBSP}`) : fixed;
}
