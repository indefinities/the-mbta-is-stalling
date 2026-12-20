import { defineConfig, devices } from "@playwright/test";

// End-to-end and accessibility tests, run against the production build (`pnpm build` first),
// as the Next.js docs recommend: every page is prerendered, so that's what visitors get.
const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // A small phone: most visitors check their commute on one.
    { name: "mobile", use: { ...devices["iPhone SE"], defaultBrowserType: "chromium" } },
  ],
  webServer: {
    command: `pnpm exec next start --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
