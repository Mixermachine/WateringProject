import { beforeEach, describe, expect, it, vi } from "vitest";

import { PANEL_TITLE, PANEL_TYPE, WateringProjectPanel } from "../src/panel";
import {
  EXPECTED_SCHEMA,
  type HomeAssistantLike,
  type ViewMode,
  type WateringPayload,
} from "../src/types";
// Importing the card module registers both custom elements, exactly like the
// single bundle Home Assistant loads from the panel's `module_url`.
import "../src/watering-project-card";

function mountPanel(): WateringProjectPanel {
  const panel = document.createElement(PANEL_TYPE) as WateringProjectPanel;
  document.body.appendChild(panel);
  return panel;
}

beforeEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
});

function cardIn(panel: WateringProjectPanel): { view?: ViewMode } | null {
  return panel.shadowRoot?.querySelector("watering-project-card") as {
    view?: ViewMode;
  } | null;
}

function viewButton(panel: WateringProjectPanel, view: ViewMode): HTMLButtonElement | null {
  return panel.shadowRoot?.querySelector<HTMLButtonElement>(`button[data-view="${view}"]`) ?? null;
}

function cardElement(panel: WateringProjectPanel): (HTMLElement & { updateComplete: Promise<boolean> }) | null {
  return (panel.shadowRoot?.querySelector("watering-project-card") ?? null) as
    | (HTMLElement & { updateComplete: Promise<boolean> })
    | null;
}

interface FakeHass {
  hass: HomeAssistantLike;
  push: (message: unknown) => void;
}

function fakeHass(): FakeHass {
  const callbacks: Array<(message: unknown) => void> = [];
  return {
    hass: {
      states: {},
      connection: {
        subscribeMessage: (callback) => {
          callbacks.push(callback);
          return Promise.resolve(async () => undefined);
        },
      },
    },
    push: (message) => callbacks[callbacks.length - 1]?.(message),
  };
}

function onePlantPayload(): WateringPayload {
  const plant = {
    plant_id: "dev_ficus",
    label: "Ficus",
    area_id: null,
    area_name: "Kitchen",
    moisture_entity_id: "sensor.ficus_moisture",
    battery_entity_id: null,
    temperature_entity_id: null,
    threshold: null,
    status: "dry" as const,
    needs_water: true,
    moisture: 30,
    zero_days: null,
    last_watered: null,
    battery: { last_value: null, last_seen: null, never_reported: true },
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
    plants: [plant],
    summary: { total: 1, dry: 1, suspect_battery: 0, no_data: 0, healthy: 0, needs_water: true },
    excluded: [],
  };
}

/** Mount the panel against a stub hass and deliver the first payload. */
async function mountWithData(): Promise<WateringProjectPanel> {
  const fake = fakeHass();
  const panel = mountPanel();
  panel.hass = fake.hass;
  await panel.updateComplete;
  const card = cardElement(panel);
  await card?.updateComplete;
  fake.push(onePlantPayload());
  await card?.updateComplete;
  return panel;
}

describe("view switch", () => {
  it("swaps the rendered rows for cards and back inside the panel", async () => {
    const panel = await mountWithData();
    const card = cardElement(panel);
    expect(card).not.toBeNull();

    // List first: one row, no card grid.
    expect(card?.shadowRoot?.querySelectorAll(".plant-row")).toHaveLength(1);
    expect(card?.shadowRoot?.querySelectorAll(".plant-card")).toHaveLength(0);

    viewButton(panel, "cards")?.click();
    await panel.updateComplete;
    await card?.updateComplete;

    expect(card?.shadowRoot?.querySelectorAll(".plant-card")).toHaveLength(1);
    expect(card?.shadowRoot?.querySelectorAll(".plant-row")).toHaveLength(0);
    expect(card?.shadowRoot?.querySelector(".plant-grid")).not.toBeNull();
    expect(card?.shadowRoot?.querySelector(".plant-name")?.textContent).toBe("Ficus");

    viewButton(panel, "list")?.click();
    await panel.updateComplete;
    await card?.updateComplete;

    expect(card?.shadowRoot?.querySelectorAll(".plant-row")).toHaveLength(1);
    expect(card?.shadowRoot?.querySelectorAll(".plant-card")).toHaveLength(0);
    expect(card?.shadowRoot?.querySelector(".plant-grid")).toBeNull();
    expect(window.localStorage.getItem("watering-project:view")).toBe("list");
  });

  it("survives repeated toggling", async () => {
    const panel = await mountWithData();
    const card = cardElement(panel);

    for (let round = 0; round < 3; round += 1) {
      viewButton(panel, "cards")?.click();
      await panel.updateComplete;
      await card?.updateComplete;
      expect(card?.shadowRoot?.querySelectorAll(".plant-card")).toHaveLength(1);
      expect(viewButton(panel, "cards")?.getAttribute("aria-pressed")).toBe("true");

      viewButton(panel, "list")?.click();
      await panel.updateComplete;
      await card?.updateComplete;
      expect(card?.shadowRoot?.querySelectorAll(".plant-row")).toHaveLength(1);
      expect(viewButton(panel, "list")?.getAttribute("aria-pressed")).toBe("true");
    }
    expect(window.localStorage.getItem("watering-project:view")).toBe("list");
  });

  it("starts on cards when the stored view says so and renders cards at once", async () => {
    window.localStorage.setItem("watering-project:view", "cards");
    const panel = await mountWithData();
    const card = cardElement(panel);

    expect(viewButton(panel, "cards")?.getAttribute("aria-pressed")).toBe("true");
    expect(card?.shadowRoot?.querySelectorAll(".plant-card")).toHaveLength(1);
    expect(card?.shadowRoot?.querySelectorAll(".plant-row")).toHaveLength(0);
  });
});

describe("panel chrome", () => {
  it("renders a top bar with a back button and the page title", async () => {
    const panel = mountPanel();
    await panel.updateComplete;

    const back = panel.shadowRoot?.querySelector<HTMLButtonElement>("button.back");
    expect(back).not.toBeNull();
    expect(back?.type).toBe("button");
    expect(back?.getAttribute("aria-label")).toBe("Back");
    expect(back?.querySelector("svg")).not.toBeNull();
    expect(panel.shadowRoot?.querySelector(".title")?.textContent?.trim()).toBe(PANEL_TITLE);
  });

  it("goes back in browser history when the back button is clicked", async () => {
    const historyBack = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const panel = mountPanel();
    await panel.updateComplete;

    panel.shadowRoot?.querySelector<HTMLButtonElement>("button.back")?.click();

    expect(historyBack).toHaveBeenCalledTimes(1);
  });

  it("keeps the card as the panel's content", async () => {
    const panel = mountPanel();
    await panel.updateComplete;

    expect(panel.shadowRoot?.querySelector("watering-project-card")).not.toBeNull();
  });

  it("starts on the list view and hands the choice to the card", async () => {
    const panel = mountPanel();
    await panel.updateComplete;

    expect(cardIn(panel)?.view).toBe("list");
    expect(viewButton(panel, "list")?.getAttribute("aria-pressed")).toBe("true");
    expect(viewButton(panel, "cards")?.getAttribute("aria-pressed")).toBe("false");

    viewButton(panel, "cards")?.click();
    await panel.updateComplete;

    expect(cardIn(panel)?.view).toBe("cards");
    expect(viewButton(panel, "cards")?.getAttribute("aria-pressed")).toBe("true");
    expect(viewButton(panel, "list")?.getAttribute("aria-pressed")).toBe("false");
    expect(window.localStorage.getItem("watering-project:view")).toBe("cards");
  });

  it("falls back to the list for an unknown stored value", async () => {
    for (const stored of ["cards ", "Cards", "gallery", "{}"]) {
      window.localStorage.setItem("watering-project:view", stored);
      const panel = mountPanel();
      await panel.updateComplete;

      expect(cardIn(panel)?.view).toBe("list");
      expect(viewButton(panel, "list")?.getAttribute("aria-pressed")).toBe("true");
      panel.remove();
    }
  });

  it("still switches the view when storage throws (private mode)", async () => {
    const original = Storage.prototype.getItem;
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.getItem = () => {
      throw new Error("denied");
    };
    Storage.prototype.setItem = () => {
      throw new Error("denied");
    };
    try {
      const panel = mountPanel();
      await panel.updateComplete;
      expect(cardIn(panel)?.view).toBe("list");

      viewButton(panel, "cards")?.click();
      await panel.updateComplete;
      expect(cardIn(panel)?.view).toBe("cards");
    } finally {
      Storage.prototype.getItem = original;
      Storage.prototype.setItem = originalSet;
    }
  });

  it("does not rewrite storage when the active view is clicked again", async () => {
    const panel = mountPanel();
    await panel.updateComplete;
    window.localStorage.setItem("watering-project:view", "cards");
    viewButton(panel, "list")?.click();
    await panel.updateComplete;

    // Clicking the already-active option leaves the stored value untouched.
    expect(window.localStorage.getItem("watering-project:view")).toBe("cards");
    viewButton(panel, "list")?.click();
    await panel.updateComplete;
    expect(window.localStorage.getItem("watering-project:view")).toBe("cards");
  });

  it("remembers the view across a page load", async () => {
    window.localStorage.setItem("watering-project:view", "cards");

    const panel = mountPanel();
    await panel.updateComplete;

    expect(cardIn(panel)?.view).toBe("cards");
    expect(viewButton(panel, "cards")?.getAttribute("aria-pressed")).toBe("true");

    viewButton(panel, "list")?.click();
    await panel.updateComplete;

    expect(cardIn(panel)?.view).toBe("list");
    expect(window.localStorage.getItem("watering-project:view")).toBe("list");
  });
});
