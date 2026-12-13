#!/usr/bin/env node
/**
 * Seed HACS's config entry before Home Assistant starts.
 *
 * HACS 2.x can only be authorized through a GitHub device flow, which needs a human
 * in a browser. Everything else in this lane is a real user flow, so the one thing
 * we pre-seed is HACS's own credential.
 *
 * Writing the store *before first boot* (instead of stopping a running instance and
 * patching it) avoids two CI problems: the config-entry store is flushed with a
 * delay, and the files Home Assistant writes are owned by container root, so the
 * runner user cannot rewrite them afterwards.
 *
 *   HACS_TOKEN=... node seed-hacs.mjs     # or put HACS_TOKEN in .env.local
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const storePath = resolve(root, "config/.storage/core.config_entries");

function loadLocalEnv() {
  const path = resolve(root, ".env.local");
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

const token = process.env["HACS_TOKEN"] ?? "";
if (token === "") {
  console.error(
    "HACS_TOKEN is empty. HACS needs a GitHub token (classic PAT, no scopes) for " +
      "its API calls; anonymous access is rate-limited into uselessness.",
  );
  process.exit(1);
}

if (existsSync(storePath)) {
  console.log(`${storePath} already exists; leaving it alone.`);
  process.exit(0);
}

const now = new Date().toISOString();
const store = {
  version: 1,
  minor_version: 5,
  key: "core.config_entries",
  data: {
    entries: [
      {
        created_at: now,
        data: { token },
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
      },
    ],
  },
};

mkdirSync(dirname(storePath), { recursive: true });
writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o644 });
console.log(`Seeded HACS config entry in ${storePath}`);
