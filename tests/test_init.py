"""Tests for the supported-version gate."""

from __future__ import annotations

import pytest
from custom_components.watering_project import async_setup_entry
from custom_components.watering_project.const import MIN_HOMEASSISTANT_VERSION
from homeassistant.core import Event, HomeAssistant
from homeassistant.exceptions import ConfigEntryError
from tests.helpers import add_entry, add_plant


def test_supported_version_accepts_floor() -> None:
    from custom_components.watering_project import homeassistant_version_supported

    assert homeassistant_version_supported(MIN_HOMEASSISTANT_VERSION) is True
    assert homeassistant_version_supported("2099.1.0") is True


def test_supported_version_rejects_older() -> None:
    from custom_components.watering_project import homeassistant_version_supported

    assert homeassistant_version_supported("2026.9.4") is False
    assert homeassistant_version_supported("2025.2.5") is False


def test_supported_version_handles_garbage() -> None:
    from custom_components.watering_project import homeassistant_version_supported

    assert homeassistant_version_supported("not-a-version") is False


async def test_setup_refuses_older_home_assistant(
    hass: HomeAssistant, enable_custom_integrations, monkeypatch: pytest.MonkeyPatch
) -> None:
    import custom_components.watering_project as integration

    monkeypatch.setattr(integration, "HA_VERSION", "2026.9.0")
    entry = add_entry(hass)
    add_plant(hass, entry, "ficus")

    with pytest.raises(ConfigEntryError, match="requires Home Assistant"):
        await async_setup_entry(hass, entry)


async def test_card_bundle_is_served(
    hass: HomeAssistant, enable_custom_integrations, hass_client
) -> None:
    """The built card must be reachable at the URL the README tells users to add."""
    from custom_components.watering_project.const import DOMAIN

    entry = add_entry(hass)
    add_plant(hass, entry, "ficus")
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_client()
    response = await client.get(f"/{DOMAIN}/watering-project-card.js")

    assert response.status == 200
    assert "watering-project-card" in await response.text()
    # Cache-busting is the user's job; the server must not pin the bundle.
    assert "max-age=2678400" not in response.headers.get("cache-control", "")


async def test_sidebar_panel_is_registered_and_removed(
    hass: HomeAssistant, enable_custom_integrations
) -> None:
    """Adding the integration must create the sidebar tab; removing it must clean up.

    The card has no Lovelace resource and no dashboard: a custom panel is the only
    registration, and Home Assistant waits for its module before mounting it.
    """
    from custom_components.watering_project.const import (
        PANEL_ELEMENT,
        PANEL_ICON,
        PANEL_TITLE,
        PANEL_URL_PATH,
        VERSION,
    )
    from homeassistant.components import frontend

    # The sidebar is rendered from `hass.panels`; without this event an open
    # frontend keeps the old sidebar until the user reloads the page.
    panel_events: list[Event] = []
    unsub = hass.bus.async_listen(frontend.EVENT_PANELS_UPDATED, panel_events.append)

    entry = add_entry(hass)
    add_plant(hass, entry, "ficus")
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert panel_events, "registering the tab must tell the frontend to refetch panels"

    panel = hass.data[frontend.DATA_PANELS][PANEL_URL_PATH]
    assert panel.sidebar_title == PANEL_TITLE
    assert panel.sidebar_icon == PANEL_ICON
    assert panel.require_admin is False
    custom = panel.config["_panel_custom"]
    assert custom["name"] == PANEL_ELEMENT
    assert custom["module_url"] == (f"/watering_project/watering-project-card.js?v={VERSION}")

    # A reload must not raise "panel already registered" or drop the tab.
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data[frontend.DATA_PANELS]

    # The tab actively survives an unload: the card shows `not_loaded`, and a
    # remove/re-add cycle would make the frontend bounce to the default dashboard.
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH in hass.data[frontend.DATA_PANELS]

    panel_events.clear()
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert PANEL_URL_PATH not in hass.data[frontend.DATA_PANELS]
    assert panel_events, "removing the tab must tell the frontend to refetch panels"
    unsub()


async def test_panel_url_follows_the_installed_files_after_an_update(
    hass: HomeAssistant, enable_custom_integrations, monkeypatch: pytest.MonkeyPatch, caplog
) -> None:
    """Files updated, Home Assistant not restarted yet.

    The running module is old, the bundle on disk is new. The panel URL must
    cache-bust against the bundle that will be served (the on-disk manifest), and
    the log must say that a restart is pending.
    """
    import custom_components.watering_project as integration
    from custom_components.watering_project.const import PANEL_URL_PATH, VERSION
    from homeassistant.components import frontend

    monkeypatch.setattr(integration, "installed_version", lambda: "9.9.9")

    entry = add_entry(hass)
    add_plant(hass, entry, "ficus")
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    panel = hass.data[frontend.DATA_PANELS][PANEL_URL_PATH]
    assert panel.config["_panel_custom"]["module_url"] == (
        "/watering_project/watering-project-card.js?v=9.9.9"
    )
    assert any(
        "9.9.9" in record.getMessage() and VERSION in record.getMessage()
        for record in caplog.records
    )


def test_installed_version_reads_the_manifest_and_tolerates_junk(tmp_path) -> None:
    from custom_components.watering_project import installed_version
    from custom_components.watering_project.const import VERSION

    # The real manifest on disk carries the running version in a release.
    assert installed_version() == VERSION

    good = tmp_path / "manifest.json"
    good.write_text('{"version": "1.2.3"}', encoding="utf-8")
    assert installed_version(good) == "1.2.3"

    for name, text in (("missing.json", None), ("junk.json", "not json"), ("empty.json", "{}")):
        path = tmp_path / name
        if text is not None:
            path.write_text(text, encoding="utf-8")
        assert installed_version(path) == VERSION


def test_yaml_configuration_is_refused(caplog: pytest.LogCaptureFixture) -> None:
    """The integration is config-entry only; a YAML block must be dropped loudly."""
    from custom_components.watering_project import CONFIG_SCHEMA
    from custom_components.watering_project.const import DOMAIN

    # `config_entry_only_config_schema` logs an error instead of raising, so the
    # log line is the contract that matters: the user gets told to remove the block.
    CONFIG_SCHEMA({DOMAIN: {"notify_service": "x"}})
    assert "does not support YAML setup" in caplog.text

    assert CONFIG_SCHEMA({}) == {}
