/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

// Astro's own Vite config, so that tests can render .astro components with the container API.
export default getViteConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
  },
});
