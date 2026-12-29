import { beforeEach, describe, expect, it, vi } from "vitest";

import { CARD_TYPE, WateringProjectCard } from "../src/watering-project-card";
import {
  EXPECTED_SCHEMA,
  MIN_SUPPORTED_SCHEMA,
  type CardConfig,
  type HassEntityState,
  type HomeAssistantLike,
  type PlantRecord,
  type WateringPayload,
} from "../src/types";
import golden from "./fixtures/plants.golden.json";

const CARD_TAG = "watering-project-card";
const CONFIG = { type: `custom:${CARD_TYPE}` };

function cloneGolden(): WateringPayload {
  return JSON.parse(JSON.stringify(golden)) as WateringPayload;
}

function payload(plants: PlantRecord[], overrides: Partial<WateringPayload> = {}): WateringPayload {
  const summary = {
    total: plants.length,
    dry: plants.filter((item) => item.status === "dry").length,
    suspect_battery: plants.filter((item) => item.status === "suspect_battery").length,
    no_data: plants.filter((item) => item.status === "no_data").length,
    healthy: plants.filter((item) => item.status === "healthy").length,
    needs_water: plants.some((item) => item.needs_water),
  };
  return {
    schema_version: EXPECTED_SCHEMA,
    config: {
      moisture_default: 70,
      battery_suspect_days: 30,
      include_devices: [],
      exclude_devices: [],
      notify_enabled: false,
    },
    summary,
    excluded: [],
    ...overrides,
    plants,
  };
}

function makePlant(overrides: Partial<PlantRecord> = {}): PlantRecord {
  return {
    plant_id: overrides.plant_id ?? "plant",
    label: overrides.label ?? "Plant",
    area_id: overrides.area_id ?? null,
    area_name: overrides.area_name ?? null,
    moisture_entity_id: overrides.moisture_entity_id ?? "sensor.plant_moisture",
    battery_entity_id: overrides.battery_entity_id ?? null,
    temperature_entity_id: overrides.temperature_entity_id ?? null,
    threshold: null,
    status: overrides.status ?? "dry",
    needs_water: overrides.needs_water ?? overrides.status === "dry",
    moisture: overrides.moisture ?? 40,
    zero_days: overrides.zero_days ?? null,
    last_watered: overrides.last_watered ?? null,
    battery: overrides.battery ?? { last_value: null, last_seen: null, never_reported: true },
  };
}

interface FakeConnection {
  callbacks: Array<(message: unknown) => void>;
  subscribes: number;
  unsubscribe: ReturnType<typeof vi.fn>;
}

interface FakeHass extends HomeAssistantLike {
  fake: FakeConnection;
}

function makeHass(
  states: Record<string, HassEntityState> = {},
  options: { rejectWith?: unknown } = {},
): FakeHass {
  const fake: FakeConnection = {
    callbacks: [],
    subscribes: 0,
    unsubscribe: vi.fn(async () => undefined),
  };

  const hass: FakeHass = {
    states,
    connection: {
      subscribeMessage: (callback) => {
        fake.subscribes += 1;
        if (options.rejectWith !== undefined) {
          return Promise.reject(options.rejectWith);
        }
        fake.callbacks.push(callback);
        return Promise.resolve(fake.unsubscribe);
      },
    },
    fake,
  };
  return hass;
}

function push(hass: FakeHass, message: unknown): void {
  const callback = hass.fake.callbacks[hass.fake.callbacks.length - 1];
  if (callback === undefined) {
    throw new Error("card did not subscribe");
  }
  callback(message);
}

async function mount(
  payloadOrHass: WateringPayload | FakeHass,
  states: Record<string, HassEntityState> = {},
  config: CardConfig = CONFIG,
): Promise<{ card: WateringProjectCard; hass: FakeHass; element: HTMLElement }> {
  const hass = "fake" in payloadOrHass ? payloadOrHass : makeHass(states);
  const card = document.createElement(CARD_TAG) as WateringProjectCard;
  card.setConfig(config);
  document.body.appendChild(card);
  card.hass = hass;
  await card.updateComplete;

  if (!("fake" in payloadOrHass)) {
    push(hass, payloadOrHass);
    await card.updateComplete;
  }

  return { card, hass, element: card };
}

function query<T extends Element = HTMLElement>(root: HTMLElement, selector: string): T | null {
  return root.shadowRoot?.querySelector<T>(selector) ?? null;
}

function queryAll<T extends Element = HTMLElement>(root: HTMLElement, selector: string): T[] {
  return Array.from(root.shadowRoot?.querySelectorAll<T>(selector) ?? []);
}

function textOf(root: HTMLElement, selector: string): string {
  return query(root, selector)?.textContent?.trim() ?? "";
}

beforeEach(() => {
  window.localStorage.clear();
  document.body.innerHTML = "";
});

describe("card registration", () => {
  it("registers itself in the card picker", () => {
    const entry = window.customCards?.find((card) => card["type"] === CARD_TYPE);
    expect(entry).toBeDefined();
    expect(entry?.["name"]).toBe("Watering Project");
  });

  it("rejects a foreign card type", () => {
    const card = document.createElement(CARD_TAG) as WateringProjectCard;
    expect(() => card.setConfig({ type: "custom:other" })).toThrow(/watering-project-card/);
  });
});

describe("render", () => {
  it("renders four sections with the golden fixture", async () => {
    const { element } = await mount(cloneGolden());

    const sections = queryAll(element, "[data-section]").map((node) =>
      node.getAttribute("data-section"),
    );
    expect(sections).toEqual(["suspect", "dry", "no_data", "healthy"]);

    // Current payload: no pending-update hint.
    expect(query(element, ".notice")).toBeNull();
    expect(query(element, ".section-suspect .count")?.textContent).toBe("1");
    expect(query(element, ".section-dry .count")?.textContent).toBe("2");
    expect(query(element, ".section-no_data .count")?.textContent).toBe("1");
    expect(query(element, ".section-healthy .count")?.textContent).toBe("1");
  });

  it("hides the suspect section when empty and keeps the dry section", async () => {
    const plants = [makePlant({ plant_id: "a", label: "A", status: "healthy" })];
    const { element } = await mount(payload(plants));

    expect(query(element, ".section-suspect")).toBeNull();
    expect(query(element, ".section-dry")).not.toBeNull();
    expect(textOf(element, ".section-dry .section-empty")).toBe("No plants.");
  });

  it("collapses the healthy section by default", async () => {
    const { element } = await mount(cloneGolden());

    const body = query(element, ".section-healthy .section-body");
    expect(body?.hasAttribute("hidden")).toBe(true);
    expect(
      query(element, ".section-healthy .section-header")?.getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("orders rooms alphabetically with Unassigned last", async () => {
    const plants = [
      makePlant({ plant_id: "u", label: "Unassigned plant", area_name: null, moisture: 10 }),
      makePlant({ plant_id: "k", label: "Kitchen plant", area_name: "Kitchen", moisture: 50 }),
      makePlant({ plant_id: "b", label: "Bedroom plant", area_name: "Bedroom", moisture: 20 }),
      makePlant({ plant_id: "k2", label: "Kitchen low", area_name: "Kitchen", moisture: 30 }),
    ];
    const { element } = await mount(payload(plants));

    const rooms = queryAll(element, ".section-dry .room-title").map((node) => node.textContent);
    expect(rooms).toEqual(["Bedroom", "Kitchen", "Unassigned"]);

    const kitchenRows = queryAll(element, ".section-dry .room").map((room) =>
      Array.from(room.querySelectorAll(".plant-name")).map((node) => node.textContent),
    );
    expect(kitchenRows[1]).toEqual(["Kitchen low", "Kitchen plant"]);
  });

  it("uses live hass states for the displayed moisture", async () => {
    const plant = makePlant({ plant_id: "a", label: "A", moisture: 40 });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "64", attributes: { unit_of_measurement: "%" } },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(textOf(element, ".moisture")).toBe("64 %");
  });

  it("badges a battery that never reported and an unavailable temperature", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      battery_entity_id: "sensor.a_battery",
      temperature_entity_id: "sensor.a_temperature",
      battery: { last_value: null, last_seen: null, never_reported: true },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
      "sensor.a_battery": { state: "unavailable", attributes: {} },
      "sensor.a_temperature": { state: "unknown", attributes: {} },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    const badges = queryAll(element, ".badge").map((node) => node.textContent);
    expect(badges).toEqual(["temp?", "batt?"]);
  });

  it("does not badge a missing battery sensor", async () => {
    const plant = makePlant({ plant_id: "a", label: "A", battery_entity_id: null });
    const { element } = await mount(payload([plant]));

    expect(queryAll(element, ".badge")).toEqual([]);
  });

  it("badges a flat battery in the folded row", async () => {
    // The case the integration exists for: a sensor reports 0 % for weeks while
    // still sending moisture. The badge must be visible without unfolding.
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 0, last_seen: "2025-01-01T09:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
      "sensor.a_battery": { state: "0", attributes: {} },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    const row = query<HTMLButtonElement>(element, ".plant-row");
    expect(row?.getAttribute("aria-expanded")).toBe("false");
    expect(queryAll(element, ".badge").map((node) => node.textContent)).toEqual(["low battery"]);
    expect(query(element, ".badge")?.classList.contains("badge-warn")).toBe(true);
  });

  it("reads the live battery state for the badge, not just the payload", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 80, last_seen: "2025-01-01T09:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
      "sensor.a_battery": { state: "1", attributes: {} },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(queryAll(element, ".badge").map((node) => node.textContent)).toEqual(["low battery"]);
  });

  it("does not badge a battery that still has charge", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 55, last_seen: "2025-01-01T09:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
      "sensor.a_battery": { state: "55", attributes: {} },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(queryAll(element, ".badge")).toEqual([]);
  });

  it("expands a row into details with an absolute timestamp", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      area_name: "Kitchen",
      moisture: 40,
      battery_entity_id: "sensor.a_battery",
      temperature_entity_id: "sensor.a_temperature",
    });
    const hass = makeHass({
      "sensor.plant_moisture": {
        state: "40",
        attributes: {},
        last_reported: "2026-01-15T10:00:00+00:00",
        last_updated: "2026-01-14T09:00:00+00:00",
      },
      "sensor.a_battery": { state: "80", attributes: { unit_of_measurement: "%" } },
      "sensor.a_temperature": { state: "21.5", attributes: { unit_of_measurement: "°C" } },
    });
    const { element, card } = await mount(hass);
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(query(element, ".details")).toBeNull();
    query<HTMLButtonElement>(element, ".plant-row")?.click();
    await card.updateComplete;

    const details = query(element, ".details");
    expect(details).not.toBeNull();
    expect(details?.textContent).toContain("80 %");
    expect(details?.textContent).toContain("21.5 °C");
    expect(details?.textContent).toContain("2026");
    expect(
      query(element, ".plant-row")?.getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("shows when the plant was last watered in the expanded row", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "A",
      last_watered: "2026-01-14T08:30:00+00:00",
    });
    const { element, card } = await mount(payload([plant]));

    query<HTMLButtonElement>(element, ".plant-row")?.click();
    await card.updateComplete;

    const terms = queryAll(element, ".details dt").map((node) => node.textContent);
    const values = queryAll(element, ".details dd").map((node) => node.textContent?.trim());
    const watered = terms.indexOf("Last watered");
    expect(watered).toBeGreaterThanOrEqual(0);
    expect(values[watered]).toContain("2026");
    expect(values[watered]).not.toContain("unknown");
  });

  it("prints unknown when the plant has never been watered", async () => {
    const plant = makePlant({ plant_id: "a", label: "A", last_watered: null });
    const { element, card } = await mount(payload([plant]));

    query<HTMLButtonElement>(element, ".plant-row")?.click();
    await card.updateComplete;

    const terms = queryAll(element, ".details dt").map((node) => node.textContent);
    const values = queryAll(element, ".details dd").map((node) => node.textContent?.trim());
    const watered = terms.indexOf("Last watered");
    expect(watered).toBeGreaterThanOrEqual(0);
    expect(values[watered]).toBe("unknown");
  });

  it("shows the flat-battery age for a suspect plant", async () => {
    const { element } = await mount(cloneGolden());

    const suspectRow = query(element, ".section-suspect .plant-row") as HTMLButtonElement;
    suspectRow.click();
    await (element as WateringProjectCard).updateComplete;

    const details = query(element, ".section-suspect .details");
    expect(details?.textContent).toContain("Battery flat for");
    expect(details?.textContent).toContain("31 days");
  });

  it("renders the excluded footer collapsed", async () => {
    const { element } = await mount(cloneGolden());

    const footer = query<HTMLDetailsElement>(element, "details.excluded");
    expect(footer).not.toBeNull();
    expect(footer?.open).toBe(false);
    expect(footer?.textContent).toContain("2 device(s) excluded");
    expect(footer?.textContent).toContain("keyword:leak");
  });

  it("renders an empty state without sections", async () => {
    const { element } = await mount(payload([]));

    expect(query(element, "[data-section]")).toBeNull();
    expect(textOf(element, ".status-title")).toBe("No plants found.");
  });
});

describe("collapse persistence", () => {
  it("round-trips through localStorage when an id is set", async () => {
    const { element } = await mount(cloneGolden(), {}, { ...CONFIG, id: "plants-main" });

    const header = query<HTMLButtonElement>(element, ".section-dry .section-header");
    header?.click();
    await (element as WateringProjectCard).updateComplete;

    const stored = window.localStorage.getItem("watering-project:plants-main:collapsed");
    expect(stored).toContain('"dry":true');

    document.body.innerHTML = "";
    const second = await mount(cloneGolden(), {}, { ...CONFIG, id: "plants-main" });
    expect(
      query(second.element, ".section-dry .section-body")?.hasAttribute("hidden"),
    ).toBe(true);
  });

  it("does not persist without an id", async () => {
    const { element } = await mount(cloneGolden());

    query<HTMLButtonElement>(element, ".section-dry .section-header")?.click();
    await (element as WateringProjectCard).updateComplete;

    expect(window.localStorage.length).toBe(0);
  });

  it("survives unreadable storage", async () => {
    window.localStorage.setItem("watering-project:bad:collapsed", "{not json");
    const { element } = await mount(cloneGolden(), {}, { ...CONFIG, id: "bad" });

    expect(query(element, ".section-suspect")).not.toBeNull();
  });
});

describe("card view", () => {
  it("keeps sections and rooms but lays the plants out as cards", async () => {
    const { card, element } = await mount(cloneGolden());
    card.view = "cards";
    await card.updateComplete;

    expect(queryAll(element, ".plant-row")).toEqual([]);
    expect(queryAll(element, ".plant-card")).toHaveLength(5);
    expect(queryAll(element, "[data-section]").map((node) => node.getAttribute("data-section")))
      .toEqual(["suspect", "dry", "no_data", "healthy"]);
    // One grid per room: suspect/Kitchen, dry/Bedroom, dry/Kitchen,
    // no_data/Bedroom, healthy/Unassigned.
    expect(queryAll(element, ".plant-grid")).toHaveLength(5);
    expect(queryAll(element, ".room-title").map((node) => node.textContent)).toEqual([
      "Kitchen",
      "Bedroom",
      "Kitchen",
      "Bedroom",
      "Unassigned",
    ]);
  });

  it("shows name, moisture and battery on the collapsed card", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Ficus",
      moisture: 42,
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 80, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "42", attributes: {} },
      "sensor.a_battery": { state: "80", attributes: { unit_of_measurement: "%" } },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    const item = query(element, ".plant-card");
    expect(item?.querySelector(".plant-name")?.textContent).toBe("Ficus");
    expect(item?.querySelector(".moisture")?.textContent).toBe("42 %");
    expect(item?.querySelector(".battery")?.textContent).toBe("80 %");
    expect(item?.querySelector(".details")).toBeNull();
    // The status lives on the card button, which is what the dot colour is
    // keyed on (same as the list row).
    expect(query(element, ".plant-card-button")?.getAttribute("data-status")).toBe("dry");
  });

  it("expands a card into the same details as a list row", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Ficus",
      area_name: "Kitchen",
      moisture: 42,
      battery_entity_id: "sensor.a_battery",
      last_watered: "2026-01-14T08:30:00+00:00",
      battery: { last_value: 80, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "42", attributes: {} },
      "sensor.a_battery": { state: "80", attributes: { unit_of_measurement: "%" } },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    const button = query<HTMLButtonElement>(element, ".plant-card-button");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    button?.click();
    await card.updateComplete;

    const details = query(element, ".details");
    expect(details).not.toBeNull();
    expect(details?.textContent).toContain("Kitchen");
    expect(details?.textContent).toContain("80 %");
    const terms = queryAll(element, ".details dt").map((node) => node.textContent);
    expect(terms).toContain("Last watered");
    expect(query(element, ".plant-card-button")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("omits the battery value for a plant without a battery sensor", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Cactus",
      battery_entity_id: null,
      moisture: 91,
    });
    const { card, element } = await mount(payload([plant]));
    card.view = "cards";
    await card.updateComplete;

    expect(query(element, ".plant-card .battery")).toBeNull();
    expect(query(element, ".plant-card .moisture")?.textContent).toBe("91 %");
  });

  it("keeps the low battery badge on the collapsed card", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Monstera",
      moisture: 12,
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 0, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "12", attributes: {} },
      "sensor.a_battery": { state: "0", attributes: { unit_of_measurement: "%" } },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(queryAll(element, ".plant-card .badge").map((node) => node.textContent)).toEqual([
      "low battery",
    ]);
  });

  it("leaves the list rendering as the default", async () => {
    const { element } = await mount(cloneGolden());

    expect(queryAll(element, ".plant-grid")).toEqual([]);
    expect(queryAll(element, ".plant-card")).toEqual([]);
    expect(queryAll(element, ".plant-row")).toHaveLength(5);
  });

  it("keeps the room -> section mapping and the moisture order inside a room", async () => {
    const plants = [
      makePlant({ plant_id: "a", label: "Wet", area_name: "Kitchen", moisture: 60, status: "dry" }),
      makePlant({ plant_id: "b", label: "Dry", area_name: "Kitchen", moisture: 20, status: "dry" }),
      makePlant({ plant_id: "c", label: "Bed", area_name: "Bedroom", moisture: 40, status: "dry" }),
      makePlant({ plant_id: "d", label: "Fine", area_name: "Kitchen", moisture: 90, status: "healthy" }),
    ];
    const { card, element } = await mount(payload(plants));
    card.view = "cards";
    await card.updateComplete;

    const drySection = query<HTMLElement>(element, '[data-section="dry"]');
    const healthySection = query<HTMLElement>(element, '[data-section="healthy"]');
    expect(drySection).not.toBeNull();
    expect(healthySection).not.toBeNull();

    // Rooms in the dry section, each with its own grid, in moisture order.
    const rooms = Array.from(drySection?.querySelectorAll(".room") ?? []).map((room) => ({
      title: room.querySelector(".room-title")?.textContent,
      names: Array.from(room.querySelectorAll(".plant-card .plant-name")).map(
        (node) => node.textContent,
      ),
    }));
    expect(rooms).toEqual([
      { title: "Bedroom", names: ["Bed"] },
      { title: "Kitchen", names: ["Dry", "Wet"] },
    ]);
    // The healthy plant is a card in the healthy section, not in the dry grid.
    expect(healthySection?.querySelectorAll(".plant-card")).toHaveLength(1);
    expect(healthySection?.querySelector(".plant-name")?.textContent).toBe("Fine");
  });

  it("shows temp?/batt? badges and a dash battery on a card with dead entities", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Basil",
      battery_entity_id: "sensor.a_battery",
      temperature_entity_id: "sensor.a_temperature",
      battery: { last_value: 64, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
      "sensor.a_battery": { state: "unavailable", attributes: {} },
      "sensor.a_temperature": { state: "unknown", attributes: {} },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(queryAll(element, ".plant-card .badge").map((node) => node.textContent)).toEqual([
      "temp?",
      "batt?",
    ]);
    // The battery entity exists but does not report: the value slot shows a dash.
    expect(query(element, ".plant-card .battery")?.textContent).toBe("—");
  });

  it("does not render an empty badge container on a plain card", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Cactus",
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 80, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "91", attributes: {} },
      "sensor.a_battery": { state: "80", attributes: { unit_of_measurement: "%" } },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(query(element, ".plant-card-badges")).toBeNull();
  });

  it("labels the values and ties an open card to its details block", async () => {
    const plant = makePlant({
      plant_id: "a",
      label: "Ficus",
      moisture: 42,
      battery_entity_id: "sensor.a_battery",
      battery: { last_value: 80, last_seen: "2026-01-15T10:00:00+00:00", never_reported: false },
    });
    const hass = makeHass({
      "sensor.plant_moisture": { state: "42", attributes: {} },
      "sensor.a_battery": { state: "80", attributes: { unit_of_measurement: "%" } },
    });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([plant]));
    await card.updateComplete;

    expect(queryAll(element, ".plant-card .sr-only").map((node) => node.textContent)).toEqual([
      "Moisture",
      "Battery",
    ]);
    const button = query<HTMLButtonElement>(element, ".plant-card-button");
    expect(button?.getAttribute("aria-controls")).toBeNull();
    button?.click();
    await card.updateComplete;

    const details = query(element, ".details");
    expect(details?.id).toBeTruthy();
    expect(query(element, ".plant-card-button")?.getAttribute("aria-controls")).toBe(details?.id);
  });

  it("does not resubscribe when the view changes", async () => {
    const hass = makeHass({
      "sensor.plant_moisture": { state: "42", attributes: {} },
    });
    const { card, element } = await mount(hass);
    push(hass, payload([makePlant({ plant_id: "a", label: "A", moisture: 42 })]));
    await card.updateComplete;
    const before = hass.fake.subscribes;

    card.view = "cards";
    await card.updateComplete;
    card.view = "list";
    await card.updateComplete;

    expect(hass.fake.subscribes).toBe(before);
    expect(queryAll(element, ".plant-grid")).toEqual([]);
  });

  it("keeps an expanded plant open across a view switch", async () => {
    const { card, element } = await mount(cloneGolden());
    const rowFor = (label: string) =>
      queryAll<HTMLButtonElement>(element, ".plant-row").find(
        (row) => row.querySelector(".plant-name")?.textContent === label,
      );
    const cardFor = (label: string) =>
      queryAll<HTMLElement>(element, ".plant-card").find(
        (item) => item.querySelector(".plant-name")?.textContent === label,
      );

    rowFor("Ficus")?.click();
    await card.updateComplete;
    expect(rowFor("Ficus")?.getAttribute("aria-expanded")).toBe("true");

    card.view = "cards";
    await card.updateComplete;
    expect(
      cardFor("Ficus")?.querySelector(".plant-card-button")?.getAttribute("aria-expanded"),
    ).toBe("true");
    expect(cardFor("Ficus")?.querySelector(".details")).not.toBeNull();
    expect(cardFor("Cactus")?.querySelector(".details")).toBeNull();

    card.view = "list";
    await card.updateComplete;
    expect(rowFor("Ficus")?.getAttribute("aria-expanded")).toBe("true");
    expect(rowFor("Cactus")?.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps a collapsed section collapsed when switching views", async () => {
    const { card, element } = await mount(cloneGolden());
    const body = () => query(element, '[data-section="dry"] .section-body');
    expect(body()?.hasAttribute("hidden")).toBe(false);

    query<HTMLButtonElement>(element, '[data-section="dry"] .section-header')?.click();
    await card.updateComplete;
    expect(body()?.hasAttribute("hidden")).toBe(true);

    card.view = "cards";
    await card.updateComplete;
    expect(body()?.hasAttribute("hidden")).toBe(true);

    card.view = "list";
    await card.updateComplete;
    expect(body()?.hasAttribute("hidden")).toBe(true);
  });

  it("updates the card grid live when a new payload arrives", async () => {
    const hass = makeHass({ "sensor.plant_moisture": { state: "20", attributes: {} } });
    const { card, element } = await mount(hass);
    card.view = "cards";
    push(hass, payload([makePlant({ plant_id: "a", label: "A", moisture: 20, status: "dry" })]));
    await card.updateComplete;
    expect(query(element, '[data-section="dry"] .plant-card .plant-name')?.textContent).toBe("A");
    expect(query(element, '[data-section="healthy"] .plant-card')).toBeNull();

    push(
      hass,
      payload([
        makePlant({ plant_id: "a", label: "A", moisture: 90, status: "healthy", needs_water: false }),
      ]),
    );
    await card.updateComplete;

    expect(query(element, '[data-section="healthy"] .plant-card .plant-name')?.textContent).toBe(
      "A",
    );
    expect(query(element, '[data-section="dry"] .plant-card')).toBeNull();
  });

  it("ignores the panel's stored view when used as a dashboard card", async () => {
    window.localStorage.setItem("watering-project:view", "cards");
    const { element } = await mount(cloneGolden());

    expect(queryAll(element, ".plant-card")).toEqual([]);
    expect(queryAll(element, ".plant-row")).toHaveLength(5);
  });
});

describe("connection states", () => {
  it("shows a loading row until the first payload arrives", async () => {
    const card = document.createElement(CARD_TAG) as WateringProjectCard;
    card.setConfig(CONFIG);
    document.body.appendChild(card);
    card.hass = makeHass();
    await card.updateComplete;

    expect(textOf(card, ".status-title")).toBe("Loading plant status…");
  });

  it("shows not_loaded with a working retry", async () => {
    const hass = makeHass(
      {},
      { rejectWith: Object.assign(new Error("not_loaded"), { code: "not_loaded" }) },
    );
    const { element, card } = await mount(hass, {});
    await card.updateComplete;

    expect(textOf(element, ".status-title")).toBe("Watering Project is not loaded.");
    expect(query(element, ".retry")).not.toBeNull();

    const before = hass.fake.subscribes;
    query<HTMLButtonElement>(element, ".retry")?.click();
    await Promise.resolve();
    expect(hass.fake.subscribes).toBe(before + 1);
  });

  it("reports a schema mismatch instead of rendering undefined", async () => {
    const mismatched = { ...cloneGolden(), schema_version: EXPECTED_SCHEMA + 1 };
    const { element } = await mount(mismatched as WateringPayload);

    expect(textOf(element, ".status-title")).toMatch(/versions do not match/);
    expect(textOf(element, ".status-detail")).toContain(String(EXPECTED_SCHEMA + 1));
    // The old advice ("bump the ?v= suffix of the card resource URL") is stale:
    // there is no manual resource since the panel registers itself.
    expect(textOf(element, ".status-detail")).not.toContain("?v=");
    // A payload newer than the bundle means the cached card is behind.
    expect(textOf(element, ".status-detail")).toMatch(/reload the page/i);
    expect(textOf(element, ".status-detail")).not.toMatch(/restart/i);
    expect(query(element, "[data-section]")).toBeNull();
  });

  it("reads a schema 1 payload (no last_watered field) without a mismatch row", async () => {
    // The state right after an update before Home Assistant restarts: the JS on
    // disk is the new bundle, the running Python still sends schema 1.
    const legacy = cloneGolden() as unknown as {
      schema_version: number;
      plants: Array<Record<string, unknown>>;
    };
    legacy.schema_version = MIN_SUPPORTED_SCHEMA;
    for (const plant of legacy.plants) {
      delete plant["last_watered"];
    }
    const { element, card } = await mount(legacy as unknown as WateringPayload);

    expect(queryAll(element, ".status")).toEqual([]);
    expect(queryAll(element, "[data-section]").map((node) => node.getAttribute("data-section")))
      .toEqual(["suspect", "dry", "no_data", "healthy"]);
    // Not an error screen: a non-blocking hint names the pending restart.
    const notice = query(element, ".notice");
    expect(notice?.getAttribute("role")).toBe("status");
    expect(notice?.textContent?.replace(/\s+/g, " ")).toContain("Restart Home Assistant");
    expect(textOf(element, ".notice")).toContain("payload schema 1");
    expect(textOf(element, ".notice")).toContain(`this card reads ${EXPECTED_SCHEMA}`);

    const row = queryAll<HTMLButtonElement>(element, ".plant-row")[0];
    row?.click();
    await card.updateComplete;
    const terms = queryAll(element, ".details dt").map((node) => node.textContent);
    const values = queryAll(element, ".details dd").map((node) => node.textContent?.trim());
    expect(values[terms.indexOf("Last watered")]).toBe("unknown");
  });

  it("reports a payload older than anything the card understands", async () => {
    const tooOld = { ...cloneGolden(), schema_version: MIN_SUPPORTED_SCHEMA - 1 };
    const { element } = await mount(tooOld as WateringPayload);

    expect(textOf(element, ".status-title")).toMatch(/versions do not match/);
    // Older payload means the running integration is behind the installed files.
    expect(textOf(element, ".status-detail")).toMatch(/restart Home Assistant/i);
    expect(query(element, "[data-section]")).toBeNull();
  });

  it("reports a missing websocket connection", async () => {
    const card = document.createElement(CARD_TAG) as WateringProjectCard;
    card.setConfig(CONFIG);
    document.body.appendChild(card);
    card.hass = { states: {} };
    await card.updateComplete;

    expect(textOf(card, ".status-title")).toBe("Could not load plant status.");
  });

  it("rejects a payload it cannot read", async () => {
    const hass = makeHass();
    const { card } = await mount(hass, {});
    push(hass, { nope: true });
    await card.updateComplete;

    expect(textOf(card, ".status-title")).toBe("Could not load plant status.");
  });
});

describe("update budget", () => {
  it("renders zero times for 1000 unrelated state updates", async () => {
    const { card, hass } = await mount(cloneGolden());

    let renders = 0;
    const original = card.requestUpdate.bind(card);
    card.requestUpdate = ((...args: Parameters<typeof original>) => {
      renders += 1;
      return original(...args);
    }) as typeof card.requestUpdate;

    for (let index = 0; index < 1000; index += 1) {
      card.hass = {
        ...hass,
        states: {
          ...hass.states,
          "sensor.unrelated": { state: String(index), attributes: {} },
        },
      };
    }

    expect(renders).toBe(0);
  });

  it("re-renders when a tracked entity changes", async () => {
    const { card, hass } = await mount(cloneGolden());

    let renders = 0;
    const original = card.requestUpdate.bind(card);
    card.requestUpdate = ((...args: Parameters<typeof original>) => {
      renders += 1;
      return original(...args);
    }) as typeof card.requestUpdate;

    card.hass = {
      ...hass,
      states: {
        "sensor.ficus_moisture": { state: "41", attributes: {} },
      },
    };

    expect(renders).toBe(1);
  });

  it("renders 200 plants under budget and hits the memo", async () => {
    const plants = Array.from({ length: 200 }, (_, index) =>
      makePlant({
        plant_id: `plant-${index}`,
        label: `Plant ${index}`,
        moisture_entity_id: `sensor.plant_${index}`,
        area_name: `Room ${index % 10}`,
        moisture: index % 100,
        status: index % 3 === 0 ? "healthy" : "dry",
      }),
    );

    const started = performance.now();
    const { card, hass } = await mount(payload(plants));
    const initial = performance.now() - started;
    expect(initial).toBeLessThan(300);

    const memoStart = performance.now();
    for (let index = 0; index < 200; index += 1) {
      card.hass = { ...hass, states: { ...hass.states } };
    }
    const perUpdate = (performance.now() - memoStart) / 200;
    expect(perUpdate).toBeLessThan(0.1);
  });
});

describe("metadata and lifecycle", () => {
  it("renders an optional title and omits it by default", async () => {
    const titled = await mount(cloneGolden(), {}, { ...CONFIG, title: "My Plants" });
    expect(textOf(titled.element, ".card-title")).toBe("My Plants");
    expect(titled.element.shadowRoot?.querySelector("h2")).not.toBeNull();

    document.body.innerHTML = "";
    const plain = await mount(cloneGolden());
    expect(plain.element.shadowRoot?.querySelector("h2")).toBeNull();
  });

  it("reports a card size and grid options for the layout engine", async () => {
    const { card } = await mount(cloneGolden());

    const size = card.getCardSize();
    expect(size).toBeGreaterThan(3);
    expect(Number.isInteger(size)).toBe(true);

    expect(card.getGridOptions()).toMatchObject({ columns: 12, min_columns: 6 });
  });

  it("falls back to the payload moisture when the entity has no state", async () => {
    const plant = makePlant({ plant_id: "a", label: "A", moisture: 47 });
    const { element } = await mount(payload([plant]));

    expect(textOf(element, ".moisture")).toBe("47 %");
  });

  it("shows a single day in the flat-battery line", async () => {
    const plant = makePlant({
      plant_id: "s",
      label: "S",
      status: "suspect_battery",
      needs_water: false,
      zero_days: 1,
      moisture: 10,
    });
    const { element, card } = await mount(payload([plant]));

    query<HTMLButtonElement>(element, ".section-suspect .plant-row")?.click();
    await card.updateComplete;

    expect(query(element, ".section-suspect .details")?.textContent).toContain("1 day");
    expect(query(element, ".section-suspect .details")?.textContent).not.toContain("1 days");
  });

  it("hides the excluded footer when nothing is excluded", async () => {
    const { element } = await mount(payload([makePlant({ label: "A" })]));

    expect(query(element, "details.excluded")).toBeNull();
  });

  it("resubscribes after being detached and reattached", async () => {
    const hass = makeHass({
      "sensor.plant_moisture": { state: "40", attributes: {} },
    });
    const { card, element } = await mount(hass);
    push(hass, payload([makePlant({ plant_id: "a", label: "A" })]));
    await card.updateComplete;
    expect(hass.fake.subscribes).toBe(1);

    element.remove();
    await Promise.resolve();
    expect(hass.fake.unsubscribe).toHaveBeenCalledTimes(1);

    document.body.appendChild(element);
    card.hass = hass;
    await card.updateComplete;

    expect(hass.fake.subscribes).toBe(2);
    // Live state still wins for the displayed value; membership changes only via
    // the payload, so push a status flip and watch the row move.
    push(hass, payload([makePlant({ plant_id: "a", label: "A", status: "healthy" })]));
    await card.updateComplete;

    expect(textOf(element, ".moisture")).toBe("40 %");
    expect(textOf(element, ".section-dry .section-empty")).toBe("No plants.");
    expect(query(element, ".section-healthy")?.textContent).toContain("A");
  });

  it("drops a plant whose status the card does not know", async () => {
    const known = makePlant({ plant_id: "a", label: "Known" });
    const unknown = { ...makePlant({ plant_id: "b", label: "Future" }), status: "flooded" };
    const { element } = await mount(payload([known, unknown as unknown as PlantRecord]));

    expect(textOf(element, ".plant-name")).toBe("Known");
    expect(element.shadowRoot?.textContent ?? "").not.toContain("Future");
  });
});
