import { z } from "astro/zod";

import type { GaugeFace } from "@/lib/gauge-state";

/** Internal targets are written in Polish (`/wayfold/`), `AppLinks` localizes them. */
export const linkSchema = z.object({
  label: z.string(),
  href: z.string().regex(/^(\/|https?:\/\/|mailto:)/),
  primary: z.boolean().optional(),
});
export type Link = z.infer<typeof linkSchema>;

const pluralLabel = z.object({ one: z.string(), few: z.string(), many: z.string(), other: z.string() });

/** Same shape as `GaugeFace`, so a face can come straight from frontmatter. */
export const gaugeFaceSchema: z.ZodType<GaugeFace> = z.object({
  id: z.string(),
  scale: z.array(z.string()).min(2),
  minor: z.number().int().min(1),
  max: z.number().positive(),
  value: z.union([z.number(), z.object({ since: z.iso.date() }), z.literal("clock")]),
  text: z.string().optional(),
  from: z.number().optional(),
  label: z.union([z.string(), pluralLabel]),
});

/** A face for all installs of the Raycast extensions: `installsFace` fills in the number and the scale. */
export const installsFaceSchema = z.object({
  id: z.string(),
  installs: z.literal(true),
  minor: z.number().int().min(1),
  label: z.string(),
});

export const sectionIds = ["wayfold", "doswiadczenie", "narzedzia", "pomoc", "kontakt"] as const;
export type SectionId = (typeof sectionIds)[number];
