import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

import { gaugeFaceSchema, linkSchema, sectionIds } from "./lib/content-schema";

const sort = z.number().int().min(1);
const lastModified = z.iso.datetime().optional();
const minutesRead = z
  .string()
  .regex(/^\d+ min read$/)
  .optional();

const aboutMeCollection = defineCollection({
  loader: glob({ base: "./src/data/about-me", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    title: z.string(),
    minutesRead,
    lastModified,
  }),
});

const projectCollection = defineCollection({
  loader: glob({ base: "./src/data/project", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    sort,
    title: z.string(),
    screenshot: z.object({
      src: z.string(),
      alt: z.string(),
    }),
    autoUpdateScreenshot: z.boolean().default(false),
    hidden: z.boolean().default(false),
    technologies: z.array(z.string()),
    githubUrl: z.url().nullable().optional(),
    demoUrl: z.url().optional(),
    stores: z
      .object({
        appStore: z.union([z.url(), z.literal("soon")]).optional(),
        googlePlay: z.union([z.url(), z.literal("soon")]).optional(),
      })
      .optional(),
    lastModified,
  }),
});

const socialLinkCollection = defineCollection({
  loader: glob({ base: "./src/data/social-link", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    sort,
    title: z.string(),
    link: z.url(),
    alt: z.string(),
    icon: z.string(),
    newTab: z.boolean(),
    lastModified,
  }),
});

const usesCollection = defineCollection({
  loader: glob({ base: "./src/data/uses", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    title: z.string(),
    minutesRead,
    lastModified,
  }),
});

const pageCollection = defineCollection({
  // Keep "pl/index" as the id; the default id drops the file name of an index file.
  loader: glob({
    base: "./src/data/page",
    pattern: "**/*.{md,mdx}",
    generateId: ({ entry }) => entry.replace(/\.mdx?$/, ""),
  }),
  schema: z.object({
    /** The complete document title, the layout adds nothing to it. */
    title: z.string(),
    description: z.string(),
    heading: z.string(),
    lead: z.string().optional(),
    links: z.array(linkSchema).default([]),
    image: z.string().optional(),
  }),
});

const homeSectionCollection = defineCollection({
  loader: glob({ base: "./src/data/home-section", pattern: "**/*.{md,mdx}" }),
  schema: z.object({
    order: sort,
    id: z.enum(sectionIds),
    menuLabel: z.string(),
    heading: z.string(),
    gauge: gaugeFaceSchema,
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

export const collections = {
  page: pageCollection,
  "home-section": homeSectionCollection,
  "wayfold-section": wayfoldSectionCollection,
  "about-me": aboutMeCollection,
  project: projectCollection,
  "social-link": socialLinkCollection,
  uses: usesCollection,
};
