import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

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

export const collections = {
  "about-me": aboutMeCollection,
  project: projectCollection,
  "social-link": socialLinkCollection,
  uses: usesCollection,
};
