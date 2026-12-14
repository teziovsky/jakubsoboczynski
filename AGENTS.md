# AGENTS.md

## Commands

- `pnpm run fix` is the broad local cleanup path: format, ESLint `--fix`, then `astro check`.
- For focused verification use `pnpm run typecheck` (`astro check`) and `pnpm run build`.
- `pnpm test` runs Vitest unit tests (`tests/unit`, `@` alias works). `pnpm test:e2e` builds the site, serves it with `astro preview` on port 8011 (8010 is left to `pnpm dev`) and runs Playwright (`tests/e2e`) in chromium and webkit. Local runs use 3 workers and no traces; `PW_WORKERS=<n>`, `PW_TRACE=1` and `PW_FIREFOX=1` (adds the firefox project) change that, CI runs everything. While iterating run only the spec you changed, reusing the build: `SKIP_BUILD=1 pnpm test:e2e --project=chromium tests/e2e/theme.spec.ts`. Avoid `--repeat-each`.
- Avoid `pnpm run clean` unless intentionally deleting dependencies and lockfiles; it removes `.astro`, `dist`, `node_modules`, `package-lock.json`, `pnpm-lock.yaml`, and `bun.lockb`.

## App Shape

- This is a fully static Astro 7 portfolio (no adapter) deployed to Cloudflare Workers static assets; `wrangler.jsonc` serves `./dist` with `not_found_handling: "404-page"`.
- `@/*` resolves to `src/*`; keep imports in that style when matching existing code.
- Tailwind is v4 via `@tailwindcss/vite` and configured in `src/global.css` with `@theme`, `@utility`, and `@variant`, not a `tailwind.config.*` file.
- The share images (`public/og/{lang}/*.png`, 1200 × 630) and the icons (`public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`) are made from sources kept outside the repo, in `../jakubsoboczynski-media/og-src/`: `render.sh` renders the share images, `render-icons.mjs` the PNG icons. `favicon.svg` keeps its light colours as attributes and only the dark ones in CSS, because the SVG minifier would inline plain CSS rules and break the dark variant.

## I18n And Content

- Site helpers treat Polish as the unprefixed/default language: `src/i18n/ui.ts` has `defaultLang = "pl"`; `/en/...` is English. Do not infer default language from `astro.config.mjs` alone.
- Shared page views live in `src/pages/_components/*-view.astro`; route files at root and `src/pages/en/` are thin wrappers.
- Content collections are file-backed under `src/data/{about-me,project,social-link,uses}/{pl,en}` and schemas live in `src/content.config.ts`.
- `about-me` and `uses` views load fixed IDs (`${lang}/o-mnie`, `${lang}/uses-tech`); project and social-link views filter entries by `id.startsWith(lang)`.
- Adding user-facing text usually requires both locale MDX files plus matching keys in `src/i18n/ui.ts`.
- Markdown frontmatter gets `lastModified` and `minutesRead` from remark plugins during render; do not hand-maintain those fields unless a schema explicitly needs them.

## Formatting And Hooks

- After changes run `npm run fix` to apply formatting and linting fixes.
