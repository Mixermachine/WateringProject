import { beforeEach, describe, expect, it, vi } from "vitest";

import { PANEL_TITLE, PANEL_TYPE, WateringProjectPanel } from "../src/panel";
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
});
