import { defineConfig, devices } from "@playwright/test";

/**
 * Install lane: proves the published release can be installed by a user.
 *
 *   cd tests/e2e-install && docker compose up -d --build && npx playwright test
 *
 * This suite never copies the integration into the container. `harness/setup.ts`
 * only seeds HACS's own auth entry (HACS cannot be authorized headlessly), and the
 * spec drives the HACS UI: custom repository -> download -> restart -> add
 * integration.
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
    baseURL: process.env["HA_URL"] ?? "http://localhost:8124",
    trace: "retain-on-failure",
    video: "off",
    screenshot: "only-on-failure",
    actionTimeout: 30_000,
    navigationTimeout: 120_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
