/**
 * Install-lane bootstrap.
 *
 * This lane installs Watering Project the way a user does: HACS UI -> custom
 * repository -> download -> restart -> add integration. Nothing here copies the
 * integration into the container.
 *
 * One thing cannot be done in a browser without a human: HACS's GitHub device
 * authorization. HACS 2.x only supports the OAuth device flow at setup, so the
 * harness seeds HACS's own config entry (domain `hacs`, `data.token`) directly in
 * `.storage/core.config_entries` while Home Assistant is stopped. That is HACS's
 * credential, not our code; everything the lane is meant to prove (download,
 * install, restart, integration setup, sidebar tab) still happens through the UI.
 *
 * Token: `HACS_TOKEN` (a classic GitHub token with no scopes is enough). HACS will
 * run without one for a handful of API calls, but rate limits make that flaky.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import {
  BASE_URL,
  createEntry,
  ensureOnboarded,
  listEntries,
  sleep,
  waitForState,
  waitForHomeAssistant,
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
const CONFIG_DIR = resolve(ROOT, "config");
const ENTRIES_STORE = resolve(CONFIG_DIR, ".storage/core.config_entries");

function compose(...args: string[]): void {
  execFileSync("docker", ["compose", ...args], { cwd: ROOT, stdio: "inherit" });
}

/** HACS cannot be authorized headlessly; seed its entry with the token we have. */
async function ensureHacsEntry(tokens: Tokens): Promise<void> {
  const entries = await listEntries(tokens.access_token);
  if (entries.some((entry) => entry.domain === "hacs")) {
    return;
  }

  // The config-entry store is written with a delay; on a freshly onboarded instance
  // the file can still be missing the first time we stop Home Assistant. Retry
  // stop/seed/start instead of failing the lane on a flush race.
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    compose("stop", "homeassistant");
    if (existsSync(ENTRIES_STORE) && statSync(ENTRIES_STORE).size > 0) {
      seedHacsEntry();
      compose("start", "homeassistant");
      await waitForHomeAssistant();
      return;
    }
    compose("start", "homeassistant");
    await waitForHomeAssistant();
    await sleep(5_000);
  }
  throw new Error(
    `${ENTRIES_STORE} never appeared; Home Assistant did not flush its config ` +
      `entries, so HACS cannot be seeded.`,
  );
}

function seedHacsEntry(): void {
  const store = JSON.parse(readFileSync(ENTRIES_STORE, "utf8")) as {
    data: { entries: Array<Record<string, unknown>> };
  };
  if (store.data.entries.some((entry) => entry["domain"] === "hacs")) {
    return;
  }
  const now = new Date().toISOString();
  store.data.entries.push({
    created_at: now,
    data: { token: process.env["HACS_TOKEN"] ?? "" },
    disabled_by: null,
    discovery_keys: {},
    domain: "hacs",
    entry_id: "01J0000000000000000000HACS",
    minor_version: 1,
    modified_at: now,
    options: { experimental: true },
    pref_disable_new_entities: false,
    pref_disable_polling: false,
    source: "user",
    subentries: [],
    title: "",
    unique_id: null,
    version: 1,
  });
  writeFileSync(ENTRIES_STORE, JSON.stringify(store, null, 2));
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
