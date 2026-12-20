import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative asset URLs, so the build works under any GitHub Pages sub-path
  // (https://<user>.github.io/<repo>/) without hard-coding the repo name.
  base: "./",
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
