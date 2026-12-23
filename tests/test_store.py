"""Tests for the persisted store: upgrade safety and junk tolerance."""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from custom_components.watering_project.store import (
    SECTION_BATTERY,
    SECTION_NOTIFY,
    SECTION_VERDICTS,
    SECTION_WATERING,
    STORAGE_VERSION,
    WateringStore,
)
from custom_components.watering_project.watering import WateringTracker
from homeassistant.core import HomeAssistant

KEY = "watering_project.entry1"
NOW = datetime(2026, 1, 15, 12, 0, tzinfo=UTC)


def _document(data: object) -> dict[str, object]:
    return {"version": STORAGE_VERSION, "minor_version": 1, "key": KEY, "data": data}


async def test_document_written_before_watering_tracking_still_loads(
    hass: HomeAssistant, hass_storage: dict[str, object]
) -> None:
    """0.2.3 wrote battery/verdicts/notify and no ``watering`` section.

    A new section is additive: the old document must load, the new section starts
    empty, and nothing else is dropped.
    """
    hass_storage[KEY] = _document(
        {
            SECTION_BATTERY: {
                "sensor.ficus_battery": {
                    "zero_since": "2026-01-01T00:00:00+00:00",
                    "last_value": 0,
                    "last_seen": "2026-01-15T12:00:00+00:00",
                }
            },
            SECTION_VERDICTS: {"dev_ficus": "dry"},
            SECTION_NOTIFY: {"last_notified": "2026-01-15T11:00:00+00:00"},
        }
    )

    store = WateringStore(hass, "entry1")
    await store.async_load()

    assert store.section(SECTION_WATERING) == {}
    assert store.section(SECTION_VERDICTS) == {"dev_ficus": "dry"}
    assert "sensor.ficus_battery" in store.section(SECTION_BATTERY)
    assert store.section(SECTION_NOTIFY) == {"last_notified": "2026-01-15T11:00:00+00:00"}

    tracker = WateringTracker(store)
    assert tracker.last_watered("dev_ficus") is None
    # The first reading after the upgrade is a baseline, not a jump from nothing.
    assert tracker.observe("dev_ficus", "80", NOW) is True
    assert tracker.last_watered("dev_ficus") is None


async def test_sections_survive_a_save_and_reload(
    hass: HomeAssistant, hass_storage: dict[str, object]
) -> None:
    store = WateringStore(hass, "entry1")
    await store.async_load()
    store.section(SECTION_VERDICTS)["dev_ficus"] = "dry"
    store.section(SECTION_WATERING)["dev_ficus"] = {
        "last_watered": "2026-01-10T08:00:00+00:00",
        "last_moisture": 75.0,
        "last_observed": "2026-01-10T08:00:00+00:00",
    }
    store.mark_dirty()
    await store.async_flush()

    reloaded = WateringStore(hass, "entry1")
    await reloaded.async_load()

    assert reloaded.section(SECTION_VERDICTS) == {"dev_ficus": "dry"}
    assert reloaded.section(SECTION_WATERING)["dev_ficus"]["last_moisture"] == 75.0


async def test_junk_in_one_section_does_not_poison_the_others(
    hass: HomeAssistant, hass_storage: dict[str, object]
) -> None:
    hass_storage[KEY] = _document(
        {
            SECTION_VERDICTS: {"dev_ficus": "dry", "dev_basil": 42, "dev_cactus": None},
            SECTION_BATTERY: ["not", "a", "dict"],
            SECTION_WATERING: {"dev_ficus": "nope"},
            SECTION_NOTIFY: {"last_notified": "2026-01-15T11:00:00+00:00"},
        }
    )

    store = WateringStore(hass, "entry1")
    await store.async_load()

    assert store.section(SECTION_VERDICTS) == {"dev_ficus": "dry"}
    assert store.section(SECTION_BATTERY) == {}
    assert store.section(SECTION_WATERING) == {}
    assert store.section(SECTION_NOTIFY) == {"last_notified": "2026-01-15T11:00:00+00:00"}


async def test_unreadable_document_starts_clean_and_warns(
    hass: HomeAssistant, hass_storage: dict[str, object], caplog
) -> None:
    """A downgrade or corrupted file must not crash setup."""
    hass_storage[KEY] = _document(["unexpected", "shape"])

    store = WateringStore(hass, "entry1")
    with caplog.at_level(logging.WARNING):
        await store.async_load()

    assert store.loaded is True
    assert store.as_dict() == {
        SECTION_BATTERY: {},
        SECTION_VERDICTS: {},
        SECTION_NOTIFY: {},
        SECTION_WATERING: {},
    }
    assert any("Discarding unreadable" in record.getMessage() for record in caplog.records)


async def test_load_is_idempotent(hass: HomeAssistant, hass_storage: dict[str, object]) -> None:
    hass_storage[KEY] = _document({SECTION_VERDICTS: {"dev_ficus": "dry"}})

    store = WateringStore(hass, "entry1")
    await store.async_load()
    store.section(SECTION_VERDICTS)["dev_basil"] = "dry"
    store.mark_dirty()
    await store.async_load()

    assert store.section(SECTION_VERDICTS) == {"dev_ficus": "dry", "dev_basil": "dry"}
