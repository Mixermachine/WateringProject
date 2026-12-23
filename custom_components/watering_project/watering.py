"""Last-watered tracking, inferred from a rapid rise in moisture.

No sensor reports "watered", so the integration infers it: two consecutive
observations of the same plant count as watering when the reading rose by at
least ``MOISTURE_RISE_FOR_WATERING`` percentage points and the two observations
are at most ``WATERING_RISE_WINDOW`` apart.

Why it is persisted instead of kept in memory: the comparison baseline is the
previous reading, and a restart between the last dry report and the first wet
one must not lose the jump (nor invent one from an unrelated old reading).
``last_observed`` is stored on every numeric reading for the same reason the
battery tracker stores ``last_seen``: the window is measured between readings,
not between value changes — a sensor that reports 30 % for three days and then
80 % was watered in the last report interval, not three days ago.

Unknown is not a reading: an ``unavailable``/non-numeric state leaves the
baseline and the clock alone, otherwise a sensor dropping off the network would
erase the jump it reports when it comes back.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Final

from .classification import parse_numeric
from .const import MOISTURE_RISE_FOR_WATERING, WATERING_RISE_WINDOW
from .store import SECTION_WATERING, WateringStore, isoformat, parse_datetime

_LOGGER: Final = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class WateringRecord:
    """Persisted last-watered state for one plant."""

    last_watered: datetime | None = None
    last_moisture: float | None = None
    last_observed: datetime | None = None


class WateringTracker:
    """Owns the ``watering`` section of the integration store."""

    def __init__(self, store: WateringStore) -> None:
        """Initialise the tracker on an already-loaded store."""
        if not store.loaded:
            raise RuntimeError("WateringStore must be loaded before WateringTracker")
        self._store = store

    @property
    def records(self) -> dict[str, dict[str, Any]]:
        """Raw persisted records, keyed by plant id."""
        return self._store.section(SECTION_WATERING)

    def record(self, plant_id: str) -> WateringRecord | None:
        """Return the record for one plant, or ``None`` when unknown."""
        raw = self.records.get(plant_id)
        if raw is None:
            return None
        return WateringRecord(
            last_watered=parse_datetime(raw.get("last_watered")),
            last_moisture=parse_numeric(raw.get("last_moisture")),
            last_observed=parse_datetime(raw.get("last_observed")),
        )

    def last_watered(self, plant_id: str) -> datetime | None:
        """When the plant was last inferred to be watered."""
        record = self.record(plant_id)
        return record.last_watered if record is not None else None

    # -- mutation ----------------------------------------------------------

    def observe(self, plant_id: str, raw_state: Any, now: datetime) -> bool:
        """Observe one moisture reading. Returns whether the store changed."""
        value = parse_numeric(raw_state)
        if value is None:
            # Unknown is not a reading: keep baseline and clock, and do not
            # rewrite the record on every evaluation while the sensor is out.
            return False

        record = self.records.setdefault(
            plant_id, {"last_watered": None, "last_moisture": None, "last_observed": None}
        )
        changed = False

        previous = parse_numeric(record.get("last_moisture"))
        previous_at = parse_datetime(record.get("last_observed"))
        if previous is not None and previous_at is not None:
            rise = value - previous
            elapsed = now - previous_at
            if (
                rise >= MOISTURE_RISE_FOR_WATERING
                and timedelta(0) <= elapsed <= WATERING_RISE_WINDOW
            ):
                record["last_watered"] = isoformat(now)
                changed = True
                _LOGGER.debug(
                    "Watering inferred for %s: %.1f%% -> %.1f%% in %s",
                    plant_id,
                    previous,
                    value,
                    elapsed,
                )

        if record.get("last_moisture") != value:
            record["last_moisture"] = value
            changed = True
        observed = isoformat(now)
        if record.get("last_observed") != observed:
            record["last_observed"] = observed
            changed = True

        if changed:
            self._store.mark_dirty()
        return changed

    def apply_observations(
        self,
        readings: Mapping[str, Any],
        now: datetime,
        plant_ids: Iterable[str],
    ) -> bool:
        """Observe a batch of readings, then prune plants that disappeared."""
        known = list(plant_ids)
        changed = False
        for plant_id in known:
            if plant_id not in readings:
                continue
            if self.observe(plant_id, readings[plant_id], now):
                changed = True
        if self.prune(known):
            changed = True
        return changed

    def prune(self, plant_ids: Iterable[str]) -> bool:
        """Drop records for plants that are no longer discovered."""
        keep = set(plant_ids)
        stale = [plant_id for plant_id in self.records if plant_id not in keep]
        for plant_id in stale:
            _LOGGER.debug("Dropping watering record for %s", plant_id)
            self.records.pop(plant_id, None)
        if stale:
            self._store.mark_dirty()
            return True
        return False
