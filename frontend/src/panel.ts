import { LitElement, css, html } from "lit";

import type { HomeAssistantLike } from "./types";

/**
 * Sidebar panel wrapper.
 *
 * Home Assistant mounts this element for the integration's own sidebar entry and
 * waits until it is defined, so the card never races the first render. Every
 * decision still comes from the integration over the websocket subscription.
 *
 * The panel adds the top app bar Home Assistant's own subpages carry: a back
 * button on the left and the page title. The card is also usable on a dashboard,
 * where that chrome would be wrong, so it stays in this wrapper.
 */
export const PANEL_TYPE = "watering-project-panel";
export const PANEL_TITLE = "Watering Project";

export class WateringProjectPanel extends LitElement {
  static override properties = { hass: { attribute: false } };

  declare hass?: HomeAssistantLike;

  static override styles = css`
    :host {
      display: block;
      height: 100%;
      background: var(--primary-background-color);
    }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      height: var(--header-height, 56px);
      padding: 0 12px 0 4px;
      box-sizing: border-box;
      background: var(--app-header-background-color, var(--primary-background-color));
      color: var(--app-header-text-color, var(--primary-text-color));
      border-bottom: var(--app-header-border-bottom, none);
    }

    .back {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      width: 40px;
      height: 40px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }

    .back:hover {
      background: var(--hover-color, rgba(0, 0, 0, 0.06));
    }

    .back:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }

    .back svg {
      width: 24px;
      height: 24px;
      fill: currentColor;
    }

    .title {
      font-size: var(--ha-font-size-xl, 1.375rem);
      font-weight: var(--ha-font-weight-normal, 400);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .content {
      height: calc(100% - var(--header-height, 56px));
      overflow: auto;
    }

    watering-project-card {
      display: block;
    }
  `;

  protected override render() {
    return html`
      <header class="toolbar">
        <button class="back" type="button" aria-label="Back" title="Back" @click=${this._back}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
        </button>
        <span class="title">${PANEL_TITLE}</span>
      </header>
      <div class="content">
        <watering-project-card .hass=${this.hass}></watering-project-card>
      </div>
    `;
  }

  private _back(): void {
    window.history.back();
  }
}
