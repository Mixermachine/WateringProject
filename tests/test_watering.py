"""Tests for the inferred last-watered tracker."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from custom_components.watering_project.store import WateringStore
from custom_components.watering_project.watering import WateringTracker
from homeassistant.core import HomeAssistant

NOW = datetime(2026, 1, 15, 12, 0, tzinfo=UTC)
PLANT = "dev_ficus"


async def _tracker(
    hass: HomeAssistant, entry_id: str = "test"
) -> tuple[WateringTracker, WateringStore]:
    store = WateringStore(hass, entry_id)
    await store.async_load()
    return WateringTracker(store), store


async def test_first_reading_is_only_a_baseline(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)

    assert tracker.observe(PLANT, "20", NOW) is True

    record = tracker.record(PLANT)
    assert record is not None
    assert record.last_moisture == 20.0
    assert record.last_watered is None


async def test_rapid_rise_counts_as_watering(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    later = NOW + timedelta(minutes=20)
    assert tracker.observe(PLANT, "75", later) is True

    assert tracker.last_watered(PLANT) == later
    assert tracker.record(PLANT).last_moisture == 75.0


async def test_rise_below_the_threshold_is_not_watering(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    later = NOW + timedelta(minutes=20)
    tracker.observe(PLANT, "29.9", later)

    assert tracker.last_watered(PLANT) is None
    assert tracker.record(PLANT).last_moisture == 29.9


async def test_slow_drift_is_not_watering(hass: HomeAssistant) -> None:
    """Steady small rises over hours never add up to a watering event."""
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    for step in range(1, 6):
        tracker.observe(PLANT, str(20 + step * 5), NOW + timedelta(hours=step))

    assert tracker.last_watered(PLANT) is None


async def test_jump_after_a_long_gap_is_ignored(hass: HomeAssistant) -> None:
    """Integration offline for a day: the jump cannot be timed to a moment."""
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    tracker.observe(PLANT, "80", NOW + timedelta(hours=3))

    assert tracker.last_watered(PLANT) is None
    # The new reading is still the baseline for the next comparison.
    assert tracker.record(PLANT).last_moisture == 80.0


async def test_jump_at_the_window_edge_counts(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    at_edge = NOW + timedelta(hours=2)
    tracker.observe(PLANT, "80", at_edge)

    assert tracker.last_watered(PLANT) == at_edge


async def test_unchanged_reports_keep_the_window_open(hass: HomeAssistant) -> None:
    """A sensor that repeats 20 % for hours must still see the jump as rapid.

    The window is measured between readings, not between value changes: the last
    20 % report is the baseline, not the first one.
    """
    tracker, _ = await _tracker(hass)
    for hour in range(0, 5):
        tracker.observe(PLANT, "20", NOW + timedelta(hours=hour))

    watered_at = NOW + timedelta(hours=5)
    tracker.observe(PLANT, "70", watered_at)

    assert tracker.last_watered(PLANT) == watered_at


async def test_downward_change_is_not_watering(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "80", NOW)

    tracker.observe(PLANT, "20", NOW + timedelta(minutes=10))

    assert tracker.last_watered(PLANT) is None


async def test_unknown_reading_keeps_baseline(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)

    assert tracker.observe(PLANT, "unavailable", NOW + timedelta(minutes=5)) is False
    tracker.observe(PLANT, "75", NOW + timedelta(minutes=10))

    assert tracker.last_watered(PLANT) == NOW + timedelta(minutes=10)


async def test_second_watering_moves_the_timestamp(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)
    first = NOW + timedelta(minutes=10)
    tracker.observe(PLANT, "70", first)

    tracker.observe(PLANT, "25", first + timedelta(days=2))
    second = first + timedelta(days=2, minutes=10)
    tracker.observe(PLANT, "75", second)

    assert tracker.last_watered(PLANT) == second


async def test_state_survives_a_reload(hass: HomeAssistant) -> None:
    tracker, store = await _tracker(hass)
    tracker.observe(PLANT, "20", NOW)
    watered_at = NOW + timedelta(minutes=10)
    tracker.observe(PLANT, "70", watered_at)
    await store.async_save_now()

    reloaded_store = WateringStore(hass, "test")
    await reloaded_store.async_load()
    reloaded = WateringTracker(reloaded_store)

    assert reloaded.last_watered(PLANT) == watered_at
    # The baseline came back too: a rise right after the restart is compared
    # against 70, not treated as a first reading.
    reloaded.observe(PLANT, "72", watered_at + timedelta(minutes=5))
    assert reloaded.last_watered(PLANT) == watered_at


async def test_apply_observations_prunes_vanished_plants(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe("dev_ficus", "20", NOW)
    tracker.observe("dev_basil", "20", NOW)

    changed = tracker.apply_observations({"dev_ficus": "20"}, NOW, ["dev_ficus"])

    assert changed is True
    assert set(tracker.records) == {"dev_ficus"}


async def test_apply_observations_ignores_plants_without_a_reading(hass: HomeAssistant) -> None:
    tracker, _ = await _tracker(hass)
    tracker.observe("dev_ficus", "20", NOW)

    changed = tracker.apply_observations({}, NOW, ["dev_ficus"])

    assert changed is False
    assert tracker.last_watered("dev_ficus") is None
