# Marketplace install lane — Home Assistant 2026.11+, in a browser

Proves that a user can install **Watering Project** with no terminal, no file copy,
no Node, no Python, on a Home Assistant that has the native **Marketplace** (HACS
was removed in 2026.11). Marketplace → Add from link → Install → Set up.

What makes this lane different from `tests/e2e`:

| | `tests/e2e` | `tests/e2e-install` (HACS) | `tests/e2e-marketplace` |
| --- | --- | --- | --- |
| Home Assistant | 2026.10.2 | 2026.10.2 | **2026.12.3** |
| Installer | none (bind mount) | HACS | **native Marketplace** |
| Integration source | working tree | published release | published release |
| Home Assistant config | prepopulated | pristine | pristine |

## What all of it does in the browser

1. `seed-marketplace.mjs` runs **before** Home Assistant boots and writes the
   Marketplace's config entry with a GitHub token. Connecting GitHub is an OAuth
   device flow a human approves, so it is the one thing that cannot be done in the
   browser; everything else is UI. Home Assistant appends its own system entries on
   first start.
2. `harness/global-setup.ts` onboards Home Assistant, asserts the Marketplace entry
   reached `loaded`, and adds the `dev/fake_plants` fixture entry (moisture sensors so
   the installed card has data).
3. `specs/install.spec.ts`, in order:
   - asserts no **Watering Project** sidebar tab exists yet,
   - opens `/marketplace` and accepts the Marketplace's **first-run warning**
     ("I understand the risks and agree" → Continue) — without it every install is
     refused,
   - **Add from link** → the GitHub repository URL → Add (the project is not in the
     default catalog, so this is how it enters the list),
   - searches the repository, opens its page (which must say *Requires Home Assistant
     2026.10.0 or newer*), clicks *Install* and confirms the dialog,
   - waits for the "Version v… installed" banner, then clicks *Set up* and drives the
     zero-field config flow,
   - requires the sidebar tab to appear **without a reload**, opens it and checks the
     view is laid out: `ha-panel-custom` + `watering-project-panel`, a top bar with
     a back button in the top-left corner and the title, a card with
     non-zero size, the dry section with `Ficus`, room headings, `Cactus` only under
     well watered, and no console or page errors on that route,
   - repeats the tab + data check as a **non-admin** user (separate browser context,
     `system-users` group),
   - uninstalls through the Marketplace (repository page → Menu → Uninstall →
     *Delete and uninstall* → confirm), requires the tab to disappear live and the
     entry to be gone, then reinstalls and requires tab and data back.

## Requirements

- Docker with ~2 GB free
- Node 22+
- A GitHub token: **classic PAT, no scopes** (public read is enough). The
  Marketplace needs a GitHub connection for *Add from link*; the harness seeds it:

  ```sh
  echo "GITHUB_TOKEN=$(gh auth token)" > .env.local   # gitignored (HACS_TOKEN also accepted)
  ```

- The lane installs the **published** release, so the repo needs a GitHub release
  (the Marketplace resolves versions from releases, and `hacs.json` carries the
  Home Assistant floor it enforces).

## Run

```sh
cd tests/e2e-marketplace
npm ci
npx playwright install chromium
./reset.sh            # wipe .storage/custom_components, then seed the connection
docker compose up -d  # pulls ghcr.io/home-assistant/home-assistant:2026.12.3
npx playwright test
docker compose down
```

## Why a second lane instead of replacing the HACS one

The integration supports Home Assistant ≥ 2026.10, and 2026.10 has no Marketplace —
HACS is that series' only installer. So both lanes stay until the floor moves past
2026.11; this lane is the one that matches current Home Assistant releases. The
HACS-specific notes in `tests/e2e-install/README.md` still apply there.

## CI

The `marketplace` job in `.github/workflows/install.yml` runs this lane on
`release: published`, on demand and weekly. It uses `secrets.HACS_TOKEN` when set and
otherwise the workflow's own `GITHUB_TOKEN`, and fails loudly when neither is
available.
