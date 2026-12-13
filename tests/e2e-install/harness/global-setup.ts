/**
 * Install-lane bootstrap.
 *
 * This lane installs Watering Project the way a user does: HACS UI -> custom
 * repository -> download -> restart -> add integration. Nothing here copies the
 * integration into the container.
 *
 * One thing cannot be done in a browser without a human: HACS's GitHub device
 * authorization. HACS 2.x only supports the OAuth device flow at setup, so
 * `seed-hacs.mjs` writes HACS's own config entry (domain `hacs`, `data.token`)
 * before Home Assistant starts. That is HACS's credential, not our code; everything
 * the lane is meant to prove (download, install, restart, integration setup,
 * sidebar tab) still happens through the UI.
 *
 * Token: `HACS_TOKEN` (a classic GitHub token with no scopes is enough). Read from
 * the environment or from the gitignored `.env.local`, so it never appears in a
 * command line, a CI log or a commit.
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

/**
 * Optional `.env.local` (gitignored) with `HACS_TOKEN=...`, so the token never has
 * to travel through a shell command line, a CI log or a commit.
 */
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

/**
 * HACS's credential is seeded before Home Assistant ever starts (see
 * `seed-hacs.mjs`, called by `reset.sh` and CI). Here we only verify it took effect:
 * stopping a running instance to patch its store is fragile (delayed flush, files
 * owned by container root) and is not needed.
 */
async function ensureHacsEntry(tokens: Tokens): Promise<void> {
  const entries = await listEntries(tokens.access_token);
  if (entries.some((entry) => entry.domain === "hacs")) {
    return;
  }
  throw new Error(
    "HACS has no config entry. Seed it before starting Home Assistant: " +
      "`node seed-hacs.mjs` (or `./reset.sh`, which also wipes runtime state).",
  );
}

async function waitForHacsLoaded(tokens: Tokens): Promise<void> {
  const deadline = Date.now() + 180_000;
  let last = "missing";
  while (Date.now() < deadline) {
    const entries = await listEntries(tokens.access_token);
    const hacs = entries.find((entry) => entry.domain === "hacs");
    last = hacs?.state ?? "missing";
    if (last === "loaded") {
      return;
    }
    await sleep(2_000);
  }
  throw new Error(
    `HACS did not reach state "loaded" (last: ${last}). Check ` +
      `tests/e2e-install/config/home-assistant.log and set HACS_TOKEN if GitHub ` +
      `rate-limited the anonymous calls.`,
  );
}

export default async function globalSetup(): Promise<void> {
  await waitForHomeAssistant();
  const tokens = await ensureOnboarded();

  await ensureHacsEntry(tokens);
  await waitForHacsLoaded(tokens);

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
