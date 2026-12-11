import compress from "astro-compress";
import icon from "astro-icon";
import robotsTxt from "astro-robots-txt";
import { defineConfig, fontProviders } from "astro/config";

import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import partytown from "@astrojs/partytown";
import sitemap from "@astrojs/sitemap";

import tailwindcss from "@tailwindcss/vite";
import rehypeExternalLinks from "rehype-external-links";

import { remarkFixOrphans } from "./src/lib/remark-fix-orphans.ts";
import { remarkModifiedTime } from "./src/lib/remark-modified-time.mjs";
import { remarkReadingTime } from "./src/lib/remark-reading-time.mjs";

// https://astro.build/config
export default defineConfig({
  site: "https://jakubsoboczynski.pl",

  i18n: {
    locales: ["en", "pl"],
    defaultLocale: "pl",
  },

  // Astro 7 defaults to "jsx", which strips whitespace between inline elements.
  compressHTML: true,

  markdown: {
    processor: unified({
      remarkPlugins: [remarkModifiedTime, remarkReadingTime, remarkFixOrphans],
      rehypePlugins: [[rehypeExternalLinks, { target: "_blank", rel: ["noopener", "noreferrer"] }]],
    }),
  },

  fonts: [
    {
      provider: fontProviders.local(),
      name: "Overpass",
      cssVariable: "--font-overpass",
      options: {
        variants: [{ weight: "300 700", style: "normal", src: ["./src/assets/fonts/overpass.woff2"] }],
      },
    },
  ],

  integrations: [
    compress(),
    icon(),
    partytown({
      config: {
        forward: ["dataLayer.push"],
      },
    }),
    sitemap(),
    robotsTxt(),
    mdx(),
  ],

  vite: {
    plugins: [tailwindcss()],
    // Keep small images (asphalt.webp) as files instead of base64 inside the shared CSS.
    build: { assetsInlineLimit: 0 },
  },

  server: {
    port: 8010,
  },
});
