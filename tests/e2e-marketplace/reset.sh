#!/usr/bin/env sh
# Wipe everything Home Assistant or the Marketplace wrote, so the lane always starts
# from a pristine instance (CI gets this for free with a fresh checkout).
set -eu
cd "$(dirname "$0")"
docker compose down -v 2>/dev/null || true
rm -rf config/.storage config/custom_components config/.cloud config/.uuid \
       config/.HA_VERSION config/.ha_run.lock config/*.log config/*.log.* \
       config/*.db config/*.db-* config/deps config/tts config/blueprints \
       config/secrets.yaml config/.auth .auth test-results
mkdir -p config
# The Marketplace's GitHub connection has to exist before Home Assistant boots; see
# seed-marketplace.mjs.
node seed-marketplace.mjs
