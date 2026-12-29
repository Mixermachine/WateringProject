/**
 * Wire format of the `watering_project/subscribe` payload.
 *
 * The Python side owns every rule; these types only describe what the card is
 * allowed to read.
 *
 * Schema policy: a field that is only *added* does not break either side (an
 * old card ignores it, a new card treats it as absent), so the card accepts
 * every schema from `MIN_SUPPORTED_SCHEMA` up to `EXPECTED_SCHEMA`. Only a
 * payload outside that range — newer than the bundle (stale browser cache) or
 * older than anything this bundle understands — renders the mismatch row.
 *
 * This matters for the upgrade itself: HACS/Marketplace writes the new files to
 * disk while Home Assistant still runs the old Python module, and the panel was
 * registered with the old cache-busting URL. The page then loads the *new*
 * bundle against the *old* payload. Failing on any schema difference turned
 * that ordinary "files updated, restart pending" state into a dead end.
 */

export const MIN_SUPPORTED_SCHEMA = 1;
export const EXPECTED_SCHEMA = 2;

/** localStorage namespace shared by the panel (view) and the card (collapse). */
export const STORAGE_PREFIX = "watering-project:";

export type PlantStatus = "suspect_battery" | "no_data" | "dry" | "healthy";

/**
 * How the plants are laid out. The panel switches and remembers it; a dashboard
 * card left alone renders the list.
 */
export type ViewMode = "list" | "cards";

export interface BatteryInfo {
  last_value: number | null;
  last_seen: string | null;
  never_reported: boolean;
}

export interface PlantRecord {
  plant_id: string;
  label: string;
  area_id: string | null;
  area_name: string | null;
  moisture_entity_id: string;
  battery_entity_id: string | null;
  temperature_entity_id: string | null;
  threshold: number | null;
  status: PlantStatus;
  needs_water: boolean;
  moisture: number | null;
  zero_days: number | null;
  /**
   * ISO timestamp inferred from the last rapid moisture rise, or null. Absent
   * (undefined) on schema 1 payloads, i.e. from an integration that predates
   * watering tracking.
   */
  last_watered?: string | null;
  battery: BatteryInfo;
}

export interface PayloadSummary {
  total: number;
  dry: number;
  suspect_battery: number;
  no_data: number;
  healthy: number;
  needs_water: boolean;
}

export interface ExcludedRecord {
  device_id: string;
  label: string;
  reason: string;
}

export interface PayloadConfig {
  moisture_default: number;
  battery_suspect_days: number;
  include_devices: string[];
  exclude_devices: string[];
  notify_enabled: boolean;
}

export interface WateringPayload {
  schema_version: number;
  config: PayloadConfig;
  plants: PlantRecord[];
  summary: PayloadSummary;
  excluded: ExcludedRecord[];
}

export interface CardConfig {
  type: string;
  title?: string;
  id?: string;
}

/** Subset of `hass` the card actually touches. */
export interface HassEntityState {
  state: string;
  attributes: Record<string, unknown>;
  last_reported?: string | null;
  last_updated?: string | null;
}

export interface HomeAssistantLike {
  states: Record<string, HassEntityState | undefined>;
  connection?: {
    subscribeMessage?: (
      callback: (message: unknown) => void,
      subscribeMessage: { type: string },
    ) => Promise<() => Promise<void>> | (() => Promise<void>);
  };
  localize?: (path: string, ...args: unknown[]) => string;
}

export type ConnectionState =
  | { kind: "connecting" }
  | { kind: "ready" }
  | { kind: "not_loaded" }
  | { kind: "error"; message: string };
