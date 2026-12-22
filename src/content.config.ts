import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { type ImageFunction, defineCollection } from "astro:content";

import { gaugeFaceSchema, installsFaceSchema, linkSchema, sectionIds } from "./lib/content-schema";

const sort = z.number().int().min(1);

/** A picture with its alt text; the file lies next to the entry or in src/assets. */
const shot = (image: ImageFunction) => z.object({ src: image(), alt: z.string() });

const pageCollection = defineCollection({
  // Keep "pl/index" as the id; the default id drops the file name of an index file.
  loader: glob({
    base: "./src/data/page",
    pattern: "**/*.{md,mdx}",
    generateId: ({ entry }) => entry.replace(/\.mdx?$/, ""),
  }),
  schema: ({ image }) =>
    z.object({
      /** The complete document title, the layout adds nothing to it. */
      title: z.string(),
      description: z.string(),
      heading: z.string(),
      lead: z.string().optional(),
      links: z.array(linkSchema).default([]),
      /** Small print at the end of the page, e.g. where the data of the panorama comes from. */
      credit: z.string().optional(),
      /** Projects page: what I added to the Raycast extensions of other people, under my own. */
      contributions: z.string().optional(),
      /** About page: the portrait beside the introduction; left out, the text takes its place. */
      photo: shot(image).optional(),
      /** About page: the heading and the first sentence above the jobs (collection `job`), and their two groups. */
      experience: z
        .object({ heading: z.string(), text: z.string().optional(), current: z.string(), past: z.string() })
        .optional(),
      /** About page: one school and its degrees, the newest first, each with its years on the road. */
      education: z
        .object({
          heading: z.string(),
          school: z.string(),
          degrees: z.array(z.object({ years: z.string(), title: z.string(), note: z.string().optional() })),
          gauge: gaugeFaceSchema,
        })
        .optional(),
      /** About page: the technologies by area, on a sign; `links` of the page follow it. */
      stack: z
        .object({
          heading: z.string(),
          gauge: gaugeFaceSchema,
          groups: z.array(z.object({ label: z.string(), items: z.array(z.string()) })),
        })
        .optional(),
    }),
});

const jobCollection = defineCollection({
  loader: glob({ base: "./src/data/job", pattern: "**/*.{md,mdx}" }),
  // The body is what the job was: a sentence or a list.
  schema: z.object({
    order: sort,
    role: z.string(),
    company: z.string(),
    /** The year it started, on the sign by the road. */
    year: z.number().int(),
    /** The year it ended; without it the job goes on and stands among the current ones. */
    until: z.number().int().optional(),
    /** Shown as written, e.g. "kwiecień 2024 do dziś". */
    period: z.string(),
    tech: z.array(z.string()).default([]),
    gauge: gaugeFaceSchema,
  }),
});

const usesCategoryCollection = defineCollection({
  loader: glob({ base: "./src/data/uses-category", pattern: "**/*.{md,mdx}" }),
  // The body is a list, one item per line: `- **Name**, what it is for`.
  schema: z.object({
    order: sort,
    /** The anchor of the section, which the knob links to. */
    id: z.string().regex(/^[a-z0-9-]+$/),
    heading: z.string(),
  }),
});

const homeSectionCollection = defineCollection({
  loader: glob({ base: "./src/data/home-section", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    order: sort,
    id: z.enum(sectionIds),
    menuLabel: z.string(),
    heading: z.string(),
    gauge: z.union([installsFaceSchema, gaugeFaceSchema]),
    /** `{installs}` in a text becomes the number of installs of all Raycast extensions. */
    items: z.array(z.object({ title: z.string(), meta: z.string().optional(), text: z.string() })).default([]),
    links: z.array(linkSchema).default([]),
  }),
});

const wayfoldSectionCollection = defineCollection({
  loader: glob({ base: "./src/data/wayfold-section", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    order: sort,
    heading: z.string(),
    /** The face the sticky gauge shows while the section is read; without one the gauge keeps the last face. */
    gauge: gaugeFaceSchema.optional(),
    /** text: the body, its items (if any) as a list of facts on a sign; timeline: numbered steps; cases: titled paragraphs. */
    kind: z.enum(["text", "timeline", "cases"]).default("text"),
    items: z
      .array(z.object({ title: z.string(), text: z.string().optional(), gauge: gaugeFaceSchema.optional() }))
      .default([]),
    links: z.array(linkSchema).default([]),
  }),
});

const appCollection = defineCollection({
  loader: glob({ base: "./src/data/app", pattern: "**/*.{md,mdx}" }),
  // The body is the description.
  schema: ({ image }) =>
    z.object({
      order: sort,
      name: z.string(),
      /** screen: a whole screen of its own; half: one side of the road, next to the other half; small: a short note. */
      size: z.enum(["screen", "half", "small"]),
      tech: z.array(z.string()).default([]),
      /** A small app links its name to the first one. */
      links: z.array(linkSchema).default([]),
      /** A sentence after the technologies; the part equal to its link's label becomes the link. */
      note: z.object({ text: z.string(), link: linkSchema.optional() }).optional(),
      /** Left out, the app is shown without a picture. */
      shot: shot(image).optional(),
      /** The phone app over the shot of a screen-size app. */
      phoneShot: shot(image).optional(),
      /** False keeps the entry out of the page. */
      published: z.boolean().default(true),
    }),
});

const extensionCollection = defineCollection({
  loader: glob({ base: "./src/data/extension", pattern: "**/*.{md,mdx}" }),
  // The body is the description, the file name is the name in the Raycast Store.
  schema: ({ image }) =>
    z.object({
      order: sort,
      name: z.string(),
      /** The number next to the name, e.g. "over {installs}"; it comes from the Raycast Store (src/lib/raycast-installs.ts). */
      installsText: z.string(),
      shot: shot(image).optional(),
    }),
});

export const collections = {
  app: appCollection,
  extension: extensionCollection,
  page: pageCollection,
  job: jobCollection,
  "uses-category": usesCategoryCollection,
  "home-section": homeSectionCollection,
  "wayfold-section": wayfoldSectionCollection,
};
