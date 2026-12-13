#!/usr/bin/env sh
# Entrypoint for the install e2e image.
#
# HACS is the installer under test: it has to exist before Home Assistant can show
# anything to install, so the image ships it at /opt/hacs and this script copies it
# into the (empty) config volume on first boot. HACS's own release zip is the only
# thing seeded here.
#
# The Watering Project integration is deliberately absent: the Playwright spec
# installs it through the HACS UI, downloads it from the published GitHub release
# and restarts Home Assistant, exactly like a user.
set -eu

if [ ! -d /config/custom_components/hacs ]; then
    mkdir -p /config/custom_components
    cp -R /opt/hacs /config/custom_components/hacs
    echo "install-e2e: seeded HACS $(grep -o '"version": *"[^"]*"' /opt/hacs/manifest.json || true)"
fi

exec /init
