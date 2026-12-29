"""Cross-file consistency checks.

These catch the failures that no unit test sees: the version string drifting from
the manifest, the HACS floor drifting from the runtime gate, and a translation
file that silently lost a key (Home Assistant then renders raw keys in the UI).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from custom_components.watering_project.const import (
    DOMAIN,
    MIN_HOMEASSISTANT_VERSION,
    PANEL_TITLE,
    SCHEMA_VERSION,
    VERSION,
)

ROOT = Path(__file__).resolve().parent.parent
INTEGRATION = ROOT / "custom_components" / DOMAIN
E2E_CONFIG = ROOT / "tests" / "e2e" / "config" / "configuration.yaml"


def _manifest() -> dict:
    return json.loads((INTEGRATION / "manifest.json").read_text(encoding="utf-8"))


def test_manifest_identity() -> None:
    manifest = _manifest()

    assert manifest["domain"] == DOMAIN
    assert manifest["config_flow"] is True
    assert set(manifest["dependencies"]) == {
        "frontend",
        "http",
        "panel_custom",
        "websocket_api",
    }
    assert manifest["requirements"] == []


def test_version_const_matches_the_manifest() -> None:
    """The panel's cache-busting `?v=` comes from the code, not from a doc snippet."""
    assert VERSION == _manifest()["version"]


def test_frontend_package_carries_the_integration_version() -> None:
    """package.json and both package-lock entries mirror manifest.json.

    The earlier version of this check compared the manifest with itself, so a
    stale package.json or lockfile would have passed.
    """
    package = json.loads((ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    lock = json.loads((ROOT / "frontend" / "package-lock.json").read_text(encoding="utf-8"))

    assert package["version"] == VERSION
    assert lock["version"] == VERSION
    assert lock["packages"][""]["version"] == VERSION


def test_hacs_floor_matches_runtime_gate() -> None:
    hacs = json.loads((ROOT / "hacs.json").read_text(encoding="utf-8"))

    assert hacs["homeassistant"] == MIN_HOMEASSISTANT_VERSION
    assert hacs["name"] == _manifest()["name"]


def test_translations_match_strings() -> None:
    strings = json.loads((INTEGRATION / "strings.json").read_text(encoding="utf-8"))
    english = json.loads((INTEGRATION / "translations" / "en.json").read_text(encoding="utf-8"))

    assert strings == english, (
        "translations/en.json drifted from strings.json; Home Assistant only ships "
        "the translated file"
    )


def test_translation_keys_the_code_depends_on_exist() -> None:
    strings = json.loads((INTEGRATION / "strings.json").read_text(encoding="utf-8"))

    assert set(strings["issues"]) == {"notify_service_missing", "battery_suspect"}
    for key in ("notify_service_missing", "battery_suspect"):
        assert strings["issues"][key]["title"]
        assert strings["issues"][key]["description"]

    for status in ("suspect_battery", "no_data", "dry", "healthy"):
        assert strings["entity"]["sensor"]["status"]["state"][status]

    assert strings["entity"]["binary_sensor"]["needs_water"]["name"]
    assert strings["entity"]["sensor"]["status"]["name"]


def test_schema_version_has_a_card_counterpart() -> None:
    card = (ROOT / "frontend" / "src" / "types.ts").read_text(encoding="utf-8")
    match = re.search(r"export const EXPECTED_SCHEMA = (\d+);", card)
    oldest = re.search(r"export const MIN_SUPPORTED_SCHEMA = (\d+);", card)

    assert match is not None
    assert int(match.group(1)) == SCHEMA_VERSION
    # The card must keep reading older payloads: an additive field is not a
    # breaking change, and between an update landing on disk and the Home
    # Assistant restart the new bundle sees the previous schema.
    assert oldest is not None
    assert 1 <= int(oldest.group(1)) <= SCHEMA_VERSION


def test_committed_bundle_exists_and_is_a_module() -> None:
    bundle = INTEGRATION / "www" / "watering-project-card.js"
    text = bundle.read_text(encoding="utf-8")

    assert bundle.stat().st_size > 10_000, "bundle looks empty"
    # The panel is the entry point Home Assistant mounts; the card must be defined
    # in the same module because the panel renders it.
    assert "watering-project-panel" in text
    assert "watering-project-card" in text
    assert "customElements.define" in text


def test_panel_title_matches_the_registered_panel() -> None:
    """The top bar's title must read exactly what the sidebar entry is called."""
    panel = (ROOT / "frontend" / "src" / "panel.ts").read_text(encoding="utf-8")
    match = re.search(r'export const PANEL_TITLE = "([^"]+)";', panel)

    assert match is not None
    assert match.group(1) == PANEL_TITLE


def test_committed_bundle_carries_the_panel_chrome() -> None:
    """The bundle the panel loads must ship the back button next to the card."""
    bundle = INTEGRATION / "www" / "watering-project-card.js"
    text = bundle.read_text(encoding="utf-8")

    assert '"Back"' in text
    assert PANEL_TITLE in text


def test_package_script_ships_the_runtime_files() -> None:
    """The HAOS zip must contain the card bundle and translations, not caches."""
    import importlib.util

    script = ROOT / "scripts" / "package_integration.py"
    spec = importlib.util.spec_from_file_location("package_integration", script)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    names = {
        str(path.relative_to(module.SOURCE)).replace("\\", "/") for path in module.iter_files()
    }

    assert "manifest.json" in names
    assert "www/watering-project-card.js" in names
    assert "translations/en.json" in names
    assert "strings.json" in names
    assert not any("__pycache__" in name or name.endswith(".pyc") for name in names)


def test_e2e_ships_no_lovelace_configuration() -> None:
    """The surface is the integration's own panel: nothing to register, nothing to edit.

    A Lovelace resource or dashboard in the e2e config would hide a regression in
    the panel registration, so the harness must run on a stock frontend.
    """
    config = E2E_CONFIG.read_text(encoding="utf-8")
    sections = set(re.findall(r"^([a-z_]+):", config, re.MULTILINE))

    assert "lovelace" not in sections
    assert "resources" not in sections
    assert "watering-dashboard.yaml" not in config
    assert not (ROOT / "tests" / "e2e" / "config" / "watering-dashboard.yaml").exists()


INSTALL_LANE = ROOT / "tests" / "e2e-install"


def test_install_lane_never_copies_the_integration() -> None:
    """The install lane must install the plugin the way a user does.

    A bind mount or COPY of `custom_components/watering_project` would make the
    lane pass without ever exercising HACS, which is the whole point.
    """
    compose = (INSTALL_LANE / "docker-compose.yml").read_text(encoding="utf-8")
    dockerfile = (ROOT / "docker" / "e2e-install.Dockerfile").read_text(encoding="utf-8")
    entrypoint = (ROOT / "docker" / "e2e-install-entrypoint.sh").read_text(encoding="utf-8")

    assert "custom_components/watering_project" not in compose
    assert "custom_components/watering_project" not in dockerfile
    assert "watering_project" not in entrypoint
    # HACS is the installer; it is allowed to be preinstalled.
    assert "custom_components/hacs" in dockerfile
    assert "custom_components/hacs" in entrypoint


def test_install_lane_installs_the_published_repository() -> None:
    """The URL the lane types into HACS must be the repository we publish."""
    spec = (INSTALL_LANE / "specs" / "install.spec.ts").read_text(encoding="utf-8")
    state = (INSTALL_LANE / "harness" / "state.ts").read_text(encoding="utf-8")
    documentation = _manifest()["documentation"]

    match = re.search(r'https://github\.com/[^"\s]+', state)
    assert match is not None, "install lane has no repository URL"
    assert match.group(0).lower() in documentation.lower().replace("#readme", "")
    assert "pluginUrl" in spec


def test_install_lane_pins_the_supported_home_assistant_series() -> None:
    """HACS is gone from 2026.11 on (native Marketplace), so the lane stays on 2026.10."""
    dockerfile = (ROOT / "docker" / "e2e-install.Dockerfile").read_text(encoding="utf-8")
    series = ".".join(MIN_HOMEASSISTANT_VERSION.split(".")[:2])

    match = re.search(r"home-assistant:([0-9][^\s]*)", dockerfile)
    assert match is not None
    assert match.group(1).startswith(f"{series}."), (
        "install lane image drifted off the supported series; HACS no longer works "
        "from Home Assistant 2026.11 (native Marketplace replaced it)"
    )


def test_install_lane_requires_a_hacs_token() -> None:
    """HACS cannot be authorized headlessly; the lane must fail loudly without it."""
    workflow = (ROOT / ".github" / "workflows" / "install.yml").read_text(encoding="utf-8")

    assert "HACS_TOKEN" in workflow
    assert "No GitHub token available" in workflow
    assert "release:" in workflow


MARKETPLACE_LANE = ROOT / "tests" / "e2e-marketplace"


def test_marketplace_lane_never_copies_the_integration() -> None:
    """The Marketplace lane must install the plugin the way a user does.

    The image is plain Home Assistant (the Marketplace ships with core from 2026.11),
    and only the fake-hardware fixture is mounted — the integration itself has to
    come from the published release through the Marketplace UI.
    """
    compose = (MARKETPLACE_LANE / "docker-compose.yml").read_text(encoding="utf-8")
    config = (MARKETPLACE_LANE / "config" / "configuration.yaml").read_text(encoding="utf-8")

    assert "custom_components/watering_project" not in compose
    assert "build:" not in compose
    assert "ghcr.io/home-assistant/home-assistant:" in compose
    # The lane's HA config must not point at the integration either (only its logger).
    for line in config.splitlines():
        if "watering_project" in line:
            assert line.strip().startswith("custom_components.watering_project:")


def test_marketplace_lane_adds_the_published_repository_by_url() -> None:
    """The spec must add and install the repository through the Marketplace UI."""
    spec = (MARKETPLACE_LANE / "specs" / "install.spec.ts").read_text(encoding="utf-8")
    state = (MARKETPLACE_LANE / "harness" / "state.ts").read_text(encoding="utf-8")
    documentation = _manifest()["documentation"]

    match = re.search(r'https://github\.com/[^"\s]+', state)
    assert match is not None
    assert match.group(0).lower() in documentation.lower().replace("#readme", "")
    assert "pluginUrl" in spec
    assert "add from link" in spec.lower()


def test_marketplace_lane_pins_a_marketplace_home_assistant_series() -> None:
    """The Marketplace ships from 2026.11; the lane must not run the HACS-less floor."""
    compose = (MARKETPLACE_LANE / "docker-compose.yml").read_text(encoding="utf-8")

    match = re.search(r"home-assistant:(2026)\.(\d+)\.", compose)
    assert match is not None
    assert int(match.group(2)) >= 11, (
        "the Marketplace lane must use a Home Assistant series that ships the "
        "native Marketplace (2026.11 or newer)"
    )


def test_marketplace_lane_requires_a_github_token() -> None:
    """Adding a custom repository needs a GitHub connection; fail loudly without it."""
    workflow = (ROOT / ".github" / "workflows" / "install.yml").read_text(encoding="utf-8")
    seed = (MARKETPLACE_LANE / "seed-marketplace.mjs").read_text(encoding="utf-8")

    assert "marketplace:" in workflow
    assert "seed-marketplace.mjs" in workflow
    assert "No GitHub token available" in workflow
    assert "tree" in workflow or "marketplace-install-report" in workflow
    # The seed script must require the token instead of trying anonymously.
    assert "process.exit(1)" in seed
    assert "marketplace" in seed


def test_e2e_notify_url_points_at_the_panel() -> None:
    harness = (ROOT / "tests" / "e2e" / "harness" / "state.ts").read_text(encoding="utf-8")

    assert '"/watering-project"' in harness
    assert "lovelace/plants" not in harness
