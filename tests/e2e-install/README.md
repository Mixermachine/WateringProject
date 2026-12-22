# Install lane — HACS, in a browser

Proves that a user can install **Watering Project** with no terminal, no file copy,
no Node, no Python: HACS → custom repository → download → restart → add integration.

What makes this lane different from `tests/e2e`:

| | `tests/e2e` | `tests/e2e-install` |
| --- | --- | --- |
| Integration source | bind-mounted working tree | **the published GitHub release** |
| Frontend surface | panel registered by the integration | same, but installed from HACS |
| Home Assistant config | prepopulated | pristine (`default_config` only) |
| Speed | ~20 s | ~3–5 min, network-bound |
| Runs on | every push | releases, weekly schedule, manual |

## What all of it does in the browser

1. `seed-hacs.mjs` runs **before** Home Assistant boots and writes HACS's config
   entry (its GitHub credential) into an otherwise empty config-entry store — HACS
   cannot be authorized headlessly. Home Assistant appends its own system entries on
   first start.
2. `harness/global-setup.ts` onboards Home Assistant, asserts the HACS entry reached
   `loaded`, and adds the `dev/fake_plants` fixture entry (moisture sensors so the
   installed card has data).
3. `specs/install.spec.ts`, in order:
   - asserts no **Watering Project** sidebar tab exists yet,
   - opens HACS → top-right menu → *Custom repositories* → URL + type *Integration* → *Add*,
   - searches the repo, opens it, clicks *Download* and confirms the version,
   - restarts Home Assistant the way HACS tells users to (`homeassistant.restart`),
   - *Settings → Devices & services → Add integration → Watering Project → Submit*,
   - requires the sidebar tab to appear **without a reload**, opens it and checks the
     view is actually laid out: our panel element inside Home Assistant's panel
     wrapper, a top bar with a back button in the top-left corner and the title,
     a rendered card with non-zero size, the dry section with `Ficus`, the
     room headings, `Cactus` only in the well-watered section, and no console or
     page errors on that route,
   - repeats the tab + data check as a **non-admin** user (separate browser context,
     `system-users` group), because the tab is not supposed to be admin-only,
   - deletes the integration through the UI (integration page → menu → Delete) and
     requires the tab to disappear from the open browser, then confirms via the API
     that the entry is gone,
   - reinstalls it right away and requires the tab and the plant data to come back —
     the re-add path that used to bounce the frontend route, so it is a regression
     check rather than a formality.

If the release is broken — bad `manifest.json`, missing card bundle, unregistered
panel — the last step fails. That is the point of the lane.

## Requirements

- Docker with ~2 GB free (image ≈ 1.4 GB)
- Node 22+
- A GitHub token for HACS: **classic PAT, no scopes** (public read is enough).
  HACS 2.x only supports the OAuth *device* flow at setup, which needs a human on
  github.com, so `seed-hacs.mjs` writes its config entry with a token instead:

  ```sh
  echo "HACS_TOKEN=$(gh auth token)" > .env.local   # gitignored
  ```

  HACS itself is the only thing pre-seeded. The Watering Project install is 100%
  UI; nothing is copied into the container.
- The lane installs the **published** release, so the repo needs a GitHub release
  (this is how HACS resolves versions).

## Run

```sh
cd tests/e2e-install
npm ci
npx playwright install chromium
./reset.sh            # wipe .storage/custom_components from earlier runs
docker compose up -d  # builds the HA + HACS image
npx playwright test
docker compose down
```

`reset.sh` matters locally: HACS records the download in `.storage`, and a second run
would otherwise test an update instead of an install.

## Why HACS and not the Marketplace

Home Assistant 2026.11 replaced HACS with the native **Marketplace**, and HACS
refuses to run there. This integration supports Home Assistant ≥ 2026.10, so this
lane pins the 2026.10 image, while the current series is covered by
`tests/e2e-marketplace` (Home Assistant 2026.12.3, Marketplace, no HACS). A repo-consistency
test fails if this image drifts off 2026.10. When the floor moves past 2026.11,
delete this lane — the Marketplace lane already proves the current path.

## CI

`.github/workflows/install.yml` runs this lane on `release: published`, on demand and
weekly. It uses `secrets.HACS_TOKEN` when set and otherwise the workflow's own
`GITHUB_TOKEN` (enough for public repositories), and fails loudly when neither is
available instead of silently running a rate-limited HACS.
