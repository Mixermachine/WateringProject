import { defineConfig, devices } from "@playwright/test";

/**
 * Marketplace install lane: proves the published release can be installed through
 * the native Marketplace on Home Assistant 2026.11+ (where HACS no longer runs).
 *
 *   cd tests/e2e-marketplace && ./reset.sh && docker compose up -d && npx playwright test
 *
 * This suite never copies the integration into the container. `seed-marketplace.mjs`
 * only pre-seeds the Marketplace's GitHub connection (the connection itself is a
 * device flow a human has to approve), and the spec drives the Marketplace UI:
 * Add from link -> Install -> Add integration.
 */
export default defineConfig({
  testDir: "./specs",
  timeout: 600_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./harness/global-setup.ts",
  use: {
    baseURL: process.env["HA_URL"] ?? "http://localhost:8125",
    trace: "retain-on-failure",
    video: "off",
    screenshot: "only-on-failure",
    actionTimeout: 30_000,
    navigationTimeout: 120_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
