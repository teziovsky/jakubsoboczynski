import stored from "@/data/raycast-installs.json";
import type { Languages } from "@/i18n/ui";
import type { GaugeFace } from "@/lib/gauge-state";

/** The extensions by their names in the Raycast Store; all of them count towards the total. */
type Extension = keyof typeof stored;
export type Installs = Record<Extension, number>;

const names = Object.keys(stored) as Extension[];
const STORE = "https://backend.raycast.com/api/v1/extensions/teziovsky";

type Options = {
  fetch?: typeof globalThis.fetch;
  warn?: (message: string) => void;
  /** Milliseconds one extension may take. */
  timeout?: number;
};

/**
 * Installs from the Raycast Store. Its API is public but not documented, so an answer that fails or makes no sense
 * (the number never goes down) leaves the last known number, from src/data/raycast-installs.json.
 */
export async function loadInstalls({
  fetch = globalThis.fetch,
  warn = console.warn,
  timeout = 5000,
}: Options = {}): Promise<Installs> {
  const load = async (name: Extension): Promise<[Extension, number]> => {
    try {
      const response = await fetch(`${STORE}/${name}`, { signal: AbortSignal.timeout(timeout) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const installs = ((await response.json()) as { download_count?: unknown } | null)?.download_count;
      if (typeof installs !== "number" || !Number.isInteger(installs) || installs < stored[name]) {
        throw new Error(`unexpected download_count: ${JSON.stringify(installs)}`);
      }
      return [name, installs];
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      warn(`[raycast-installs] ${name}: ${reason}; using the stored ${stored[name]}`);
      return [name, stored[name]];
    }
  };
  return Object.fromEntries(await Promise.all(names.map(load))) as Installs;
}

let loaded: Promise<Installs> | undefined;

/**
 * The same numbers for every page of a build. The views ask for them, not the schemas of the collections: Astro
 * keeps the parsed entries between builds, and old numbers with them.
 */
export function getInstalls(): Promise<Installs> {
  return (loaded ??= loadInstalls());
}

export function totalInstalls(installs: Installs): number {
  return names.reduce((sum, name) => sum + installs[name], 0);
}

/** Down to full hundreds (tens below 100), for "over 3,100". */
export function roundInstalls(installs: number): number {
  const step = installs >= 100 ? 100 : installs >= 10 ? 10 : 1;
  return Math.floor(installs / step) * step;
}

/** The rounded number as text, e.g. "5500" in Polish and "5,500" in English. */
export function installsText(installs: number, lang: Languages): string {
  return new Intl.NumberFormat(lang).format(roundInstalls(installs));
}

/** Puts the number in place of `{installs}`, which is how the content files write it. */
export function fillInstalls(text: string, installs: number, lang: Languages): string {
  return text.replaceAll("{installs}", installsText(installs, lang));
}

/** The gauge with the rounded number; its scale starts at 0–4000 and doubles until `largest` fits. */
export function installsFace(
  face: Pick<GaugeFace, "id" | "minor" | "label">,
  installs: number,
  largest = installs,
): GaugeFace {
  let max = 4000;
  while (roundInstalls(largest) > max) max *= 2;
  const scale = [0, 1, 2, 3, 4].map((quarter) => String((max / 4) * quarter));
  return { ...face, scale, max, value: roundInstalls(installs) };
}
