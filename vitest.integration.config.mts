import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Run through `npm run test:integration` (scripts/vitest.mjs) on Windows.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    testTimeout: 30_000,
    // The first run downloads MongoDB (about 600 MB).
    hookTimeout: 300_000,
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
