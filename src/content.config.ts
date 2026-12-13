import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { type ImageFunction, defineCollection } from "astro:content";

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
      image: z.string().optional(),
      /** Small print at the end of the page, e.g. where the data of the panorama comes from. */
      credit: z.string().optional(),
      /** About page: the portrait beside the introduction; left out, the text takes its place. */
      photo: shot(image).optional(),
      /** About page: the heading and the first sentence above the jobs (collection `job`). */
      experience: z.object({ heading: z.string(), text: z.string().optional() }).optional(),
      /** About page: one school, its year on the road and its courses. */
      education: z
        .object({
          heading: z.string(),
          school: z.string(),
          year: z.number().int(),
          items: z.array(z.string()),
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
  // The body is the description.
  schema: ({ image }) =>
    z.object({
      order: sort,
      name: z.string(),
      /** What the gauge shows. */
      installs: z.number().int().min(0),
      /** How the text puts the number, next to the name. */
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
  "about-me": aboutMeCollection,
  project: projectCollection,
  "social-link": socialLinkCollection,
  uses: usesCollection,
};
