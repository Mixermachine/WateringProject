# Image for the "install from scratch" e2e lane.
#
# It contains Home Assistant and HACS (the installer), and nothing else. The
# Watering Project integration is never copied into this image: the Playwright spec
# installs it through the HACS UI from the published GitHub release.
#
# HACS is on its way out: Home Assistant 2026.11 ships the Marketplace natively and
# stops loading HACS entirely, so this lane is pinned to the 2026.10 series we
# still support. When the floor moves past 2026.11, delete this file and move the
# lane to the native Marketplace UI.
FROM alpine:3.20 AS hacs

ARG HACS_VERSION=2.0.5

RUN apk add --no-cache ca-certificates curl unzip \
    && curl -sSLo /tmp/hacs.zip \
        "https://github.com/hacs/integration/releases/download/${HACS_VERSION}/hacs.zip" \
    # hacs.zip is the *contents* of the integration folder (manifest.json at the
    # archive root plus its bundled frontend), not a `custom_components/` tree.
    && mkdir -p /opt/hacs-final \
    && unzip -q /tmp/hacs.zip -d /opt/hacs-final \
    && test -f /opt/hacs-final/manifest.json \
    && test -d /opt/hacs-final/hacs_frontend


FROM ghcr.io/home-assistant/home-assistant:2026.10.2

# HACS lands at /opt/hacs; the entrypoint copies it to
# /config/custom_components/hacs on first boot.

COPY --from=hacs /opt/hacs-final /opt/hacs
COPY docker/e2e-install-entrypoint.sh /usr/local/bin/hacs-seed

RUN chmod +x /usr/local/bin/hacs-seed

ENTRYPOINT ["/usr/local/bin/hacs-seed"]
