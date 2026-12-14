import { defineConfig } from "@playwright/test";

// End-to-end flows against a running site (E2E_BASE_URL, default the local dev server).
// Sign-up uses a throwaway address on E2E_EMAIL_DOMAIN; subscribe needs Stripe test mode on that site.
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.E2E_BASE_URL || "http://localhost:3000", trace: "retain-on-failure" },
});
