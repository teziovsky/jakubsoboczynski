# AGENTS.md

## Commands

- `pnpm run fix` is the broad local cleanup path: format, ESLint `--fix`, then `astro check`.
- For focused verification use `pnpm run typecheck` (`astro check`) and `pnpm run build`.
- `pnpm test` runs Vitest unit tests (`tests/unit`, `@` alias works); `public-output.test.ts` reads `dist`, so run `pnpm run build` first. `pnpm test:e2e` builds the site, serves it with `astro preview` on port 8011 (8010 is left to `pnpm dev`) and runs Playwright (`tests/e2e`) in chromium, webkit and firefox. Local runs use 3 workers and no traces; `PW_WORKERS=<n>` and `PW_TRACE=1` change that; with `CI` set Playwright runs everything (the repo has no CI workflow: tests run locally). While iterating run only the spec you changed, reusing the build: `SKIP_BUILD=1 pnpm test:e2e --project=chromium tests/e2e/theme.spec.ts`. Avoid `--repeat-each`. `pnpm lighthouse` audits a build served with `pnpm preview --port 8011` (the dev server says nothing about performance).
- Avoid `pnpm run clean` unless intentionally deleting dependencies and lockfiles; it removes `.astro`, `dist`, `node_modules`, `package-lock.json`, `pnpm-lock.yaml`, and `bun.lockb`.

## App Shape

- This is a fully static Astro 7 portfolio (no adapter) deployed to Cloudflare Workers static assets; `wrangler.jsonc` serves `./dist` with `not_found_handling: "404-page"`. The build moves the English 404 page to `dist/en/404.html` (`english-404-page` in `astro.config.mjs`); `tests/e2e/deployed.spec.ts` checks it under `wrangler dev`.
- `@/*` resolves to `src/*`; keep imports in that style when matching existing code.
- Plain CSS, no framework: `src/styles/tokens.css` (colours and sizes), `site.css` (base), `cockpit.css` (the homepage cockpit), `road.css` (the road layout of the subpages and the narrow homepage), `footer.css`. Components keep their own `<style>`.
- Page colours use `light-dark()`. `.car` (the cockpit and the dashboards) is always dark: it sets `color-scheme: dark`, so page colours inside it always take their dark value. World colours (sky, road, ground, panoramas) follow the theme everywhere, `.car` included.
- The theme is set before the first paint by the inline head script (`src/lib/head-script.ts`); `src/scripts/theme.ts` then keeps the buttons in sync. Until it runs, theme buttons leave out `aria-pressed` and the theme on `<html>` decides their look.
- Page changes are view transitions in CSS (`site.css`). The `@view-transition` rule itself is inline in the head (`site-layout.astro`): from a linked style sheet Chrome reads it too late and runs none.
- The homepage is a cockpit in windows of at least 80em × 43.75em (`COCKPIT_QUERY` in `src/scripts/layout.ts`, set as `:root[data-layout="cockpit"]` before the first paint), otherwise the road layout; subpages always use the road.
- Folders:
  - `src/layouts/site-layout.astro`: the document, head and SEO (`noindex` for the 404 page, `imageAlt` for the share image); `src/components/site/subpage-layout.astro` builds every subpage on it.
  - `src/components/{shared,cockpit,site}`: parts used everywhere, parts of the cockpit, the header, menu and footer.
  - `src/lib`: pure code (geometry of the road, wheel and gauges, gauge state, typography, structured data); `src/scripts`: browser code, one file per behaviour, wired in `home.ts` and `subpage.ts`.
  - `src/assets/{fonts,world,shots}`: the font, panoramas and road surfaces, screenshots of the apps.
- The share images (`public/og/{lang}/*.png`, 1200 × 630) and the icons (`public/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`) are made from sources kept outside the repo, in `../jakubsoboczynski-media/og-src/`: `render.sh` renders the share images, `render-icons.mjs` the PNG icons. `favicon.svg` keeps its light colours as attributes and only the dark ones in CSS, because the SVG minifier would inline plain CSS rules and break the dark variant.
- Budgets (`tests/e2e/budget.spec.ts`): the homepage up to 600 KB, one panorama of the current layout and theme, own JavaScript up to 15 KB gzip.

## I18n And Content

- Site helpers treat Polish as the unprefixed/default language: `src/i18n/ui.ts` has `defaultLang = "pl"`; `/en/...` is English. Do not infer default language from `astro.config.mjs` alone.
- Shared page views live in `src/pages/_components/*-view.astro`; route files at root and `src/pages/en/` are thin wrappers.
- Content collections live under `src/data/<collection>/{pl,en}/` with schemas in `src/content.config.ts`:
  - `page`: title, description, heading and links of each page, one file per page (`index`, `wayfold`, `projekty`, `o-mnie`, `uses`, `404`);
  - `home-section`: the homepage sections; `wayfold-section`: the sections of the Wayfold page;
  - `app`, `extension`: the projects page; `job`: the about page; `uses-category`: the uses page.
- Both languages have the same file names and ids (`tests/unit/translations.test.ts`). Adding user-facing text usually requires both locale MDX files, plus matching keys in `src/i18n/ui.ts` for text outside the collections.
- Installs of the Raycast extensions come from the Raycast Store when the site is built (`src/lib/raycast-installs.ts`); texts write them as `{installs}` (`{props.installs}` in the MDX body of `projekty`). When the store does not answer, the build warns and takes `src/data/raycast-installs.json`, the last known numbers; its keys are also the list of extensions in the total. Tests compare the gauge with the text instead of expecting a number.
- `remarkFixOrphans` glues single-letter words (Polish, and English "I" and "a") to the next word in the Markdown of every collection; text from frontmatter goes through `fixOrphans` (`src/lib/typography.ts`) in the views.

## Tests

- `tests/unit`: pure code and components rendered with Astro's container API. `public-output.test.ts` reads `dist`, so run `pnpm run build` first.
- `tests/e2e`: one spec per behaviour; `helpers/cockpit.ts` opens a page in a given window, `helpers/contrast.ts` measures the contrast of text over what is drawn behind it. `seo.spec.ts` and `subpages.spec.ts` loop over lists of pages in both languages; a new page adds an entry there.

## Formatting And Hooks

- After changes run `npm run fix` to apply formatting and linting fixes.
