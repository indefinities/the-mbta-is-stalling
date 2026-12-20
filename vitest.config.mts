import { defineConfig } from "vitest/config";

// Unit tests for the data logic in src/lib. The pages themselves are async Server Components,
// which Vitest can't render, so they're covered by the Playwright tests in e2e/ instead.
export default defineConfig({
  // Resolves "@/..." from tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
