#!/usr/bin/env node
/**
 * Seed the Marketplace's GitHub connection before Home Assistant starts.
 *
 * The Marketplace lives in the core and its config entry holds the GitHub token
 * (`data.token`). Connecting GitHub is an OAuth device flow a human approves on
 * github.com, so in an automated lane the token is written straight into an
 * otherwise empty config-entry store before first boot. Everything else the lane
 * proves — accepting the first-run warning, adding the repository from a link,
 * installing it, adding the integration — happens through the UI.
 *
 *   GITHUB_TOKEN=... node seed-marketplace.mjs    # or HACS_TOKEN, or .env.local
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

const token = process.env["GITHUB_TOKEN"] ?? process.env["HACS_TOKEN"] ?? "";
if (token === "") {
  console.error(
    "No GitHub token. The Marketplace needs one for custom repositories (it reads " +
      "them from GitHub): set GITHUB_TOKEN (or HACS_TOKEN) in the environment or in " +
      ".env.local. A classic PAT with no scopes is enough.",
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
        domain: "marketplace",
        entry_id: "01J0000000000000000000MRKT",
        minor_version: 1,
        modified_at: now,
        options: {},
        pref_disable_new_entities: false,
        pref_disable_polling: false,
        source: "system",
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
console.log(`Seeded the Marketplace config entry in ${storePath}`);
