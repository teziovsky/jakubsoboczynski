import type { Languages } from "@/i18n/ui";

const NBSP = " ";

// Polish single-letter words must not end a line: glue them to the next word.
const singleLetterWord = /(?<=^|[\s(„"])([aiouwzAIOUWZ]) (?=\S)/g;

// The same word at the very end of a text, before the space that leads into what follows it.
const trailingSingleLetterWord = /(?<=^|[\s(„"])([aiouwzAIOUWZ]) $/;

// In English only "I" and "a" are single-letter words; they too look unfinished at the end of a line.
const englishWord = /(?<=^|[\s(“"])([aAI]) (?=\S)/g;
const trailingEnglishWord = /(?<=^|[\s(“"])([aAI]) $/;

/**
 * `followed`: more text comes right after this one (in Markdown, a link or bold text after " i "), so a single
 * letter at its end is glued to that too.
 */
export function fixOrphans(text: string, lang: Languages, { followed = false } = {}): string {
  const [word, trailing] =
    lang === "pl" ? [singleLetterWord, trailingSingleLetterWord] : [englishWord, trailingEnglishWord];
  const fixed = text.replace(word, `$1${NBSP}`);
  return followed ? fixed.replace(trailing, `$1${NBSP}`) : fixed;
}
