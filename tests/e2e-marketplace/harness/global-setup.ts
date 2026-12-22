/**
 * Marketplace-lane bootstrap.
 *
 * Home Assistant 2026.12 with the native Marketplace (HACS is gone from 2026.11).
 * The lane installs Watering Project the way a user does: Settings -> Marketplace ->
 * Add from link -> Install -> Add integration. Nothing here copies the integration
 * into the container.
 *
 * One thing cannot be done in a browser without a human: the Marketplace's GitHub
 * connection (OAuth device flow). `seed-marketplace.mjs` writes the Marketplace's
 * own config entry with a token before Home Assistant starts. Everything the lane
 * proves still happens through the UI.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import {
  BASE_URL,
  createEntry,
  ensureOnboarded,
  listEntries,
  sleep,
  waitForHomeAssistant,
  waitForState,
  type Tokens,
} from "./api";

const ROOT = resolve(process.cwd());

function loadLocalEnv(): void {
  const path = resolve(ROOT, ".env.local");
  if (!existsSync(path)) {
    return;
  }
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match !== null && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].trim();
    }
  }
}

loadLocalEnv();

const STATE_PATH = resolve(ROOT, ".auth/state.json");

async function waitForMarketplaceLoaded(tokens: Tokens): Promise<void> {
  const deadline = Date.now() + 180_000;
  let last = "missing";
  while (Date.now() < deadline) {
    const entries = await listEntries(tokens.access_token);
    const marketplace = entries.find((entry) => entry.domain === "marketplace");
    last = marketplace?.state ?? "missing";
    if (last === "loaded") {
      return;
    }
    await sleep(2_000);
  }
  throw new Error(
    `The Marketplace did not reach state "loaded" (last: ${last}). Check ` +
      `tests/e2e-marketplace/config/home-assistant.log.`,
  );
}

export default async function globalSetup(): Promise<void> {
  await waitForHomeAssistant();
  const tokens = await ensureOnboarded();

  await waitForMarketplaceLoaded(tokens);

  // Fake hardware fixture (not the integration under test): provides moisture
  // sensors so the installed card has something to render.
  const entries = await listEntries(tokens.access_token);
  if (!entries.some((entry) => entry.domain === "fake_plants")) {
    await createEntry(tokens.access_token, "fake_plants");
  }
  await waitForState(tokens.access_token, "sensor.ficus_moisture", () => true);

  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(
    STATE_PATH,
    JSON.stringify({ tokens, baseUrl: BASE_URL }, null, 2),
  );
}
