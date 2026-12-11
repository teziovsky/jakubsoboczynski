import { defineConfig, devices } from "@playwright/test";

const port = 8010;

// Set SKIP_BUILD=1 to reuse an existing `dist` when iterating on a single
// project and file: SKIP_BUILD=1 pnpm test:e2e --project=chromium tests/e2e/theme.spec.ts
const build = process.env.SKIP_BUILD ? "" : "pnpm run build && ";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
  webServer: {
    // --ignore-lock keeps `astro preview` in the foreground (it auto-backgrounds when it detects an AI agent).
    command: `${build}exec ./node_modules/.bin/astro preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    timeout: 180_000,
  },
});
