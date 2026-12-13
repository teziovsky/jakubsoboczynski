import { defineConfig, devices } from "@playwright/test";

// Not 8010, which `pnpm dev` uses, so tests can run while the dev server is open.
const port = 8011;

// Set SKIP_BUILD=1 to reuse an existing `dist` when iterating on a single
// project and file: SKIP_BUILD=1 pnpm test:e2e --project=chromium tests/e2e/theme.spec.ts
const build = process.env.SKIP_BUILD ? "" : "pnpm run build && ";

// Local runs are kept light: 3 workers (PW_WORKERS to change), no traces
// (PW_TRACE=1 to keep them for failed tests) and no Firefox (PW_FIREFOX=1 adds it).
const ci = !!process.env.CI;
// On CI Playwright picks the number itself.
const workers = ci ? {} : { workers: Number(process.env.PW_WORKERS ?? 3) };
const trace = ci || process.env.PW_TRACE ? "retain-on-failure" : "off";
const firefox = ci || !!process.env.PW_FIREFOX;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  ...workers,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    ...(firefox ? [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }] : []),
  ],
  webServer: {
    // --ignore-lock keeps `astro preview` in the foreground (it auto-backgrounds when it detects an AI agent).
    command: `${build}exec ./node_modules/.bin/astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    timeout: 180_000,
  },
});
