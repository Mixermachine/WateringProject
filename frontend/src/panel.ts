import { LitElement, css, html } from "lit";

import { STORAGE_PREFIX, type HomeAssistantLike, type ViewMode } from "./types";

/**
 * Sidebar panel wrapper.
 *
 * Home Assistant mounts this element for the integration's own sidebar entry and
 * waits until it is defined, so the card never races the first render. Every
 * decision still comes from the integration over the websocket subscription.
 *
 * The panel adds the top app bar Home Assistant's own subpages carry: a back
 * button on the left, the page title, and the list/card view switch. The card is
 * also usable on a dashboard, where that chrome would be wrong, so it stays in
 * this wrapper; the card itself only obeys the `view` property.
 */
export const PANEL_TYPE = "watering-project-panel";
export const PANEL_TITLE = "Watering Project";

/** Remembered per browser, next to the card's own collapse state. */
const VIEW_STORAGE_KEY = `${STORAGE_PREFIX}view`;

export class WateringProjectPanel extends LitElement {
  static override properties = {
    hass: { attribute: false },
    _view: { state: true },
  };

  declare hass?: HomeAssistantLike;

  // A plain field on a reactive property only works because tsconfig has
  // `useDefineForClassFields: false`: the initialiser goes through Lit's
  // prototype accessor. With that flag on it would become an own data property
  // that shadows the accessor and the view would stop re-rendering.
  private _view: ViewMode = "list";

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
      outline: 2px solid var(--primary-color, #03a9f4);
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

    .view-toggle {
      display: inline-flex;
      flex: none;
      margin-left: auto;
      border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
      border-radius: 16px;
      overflow: hidden;
    }

    .view-button {
      padding: 6px 14px;
      border: none;
      background: none;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: var(--ha-font-size-s, 0.875rem);
      cursor: pointer;
    }

    .view-button:hover {
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.04));
      color: var(--primary-text-color);
    }

    /* The pressed state is text + fill + accent bar, not white-on-primary:
       HA's light theme primary (#03a9f4) with white text is ~2.6:1, under AA,
       and this is the only control in the panel carrying mode state. */
    .view-button[aria-pressed="true"] {
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.08));
      color: var(--primary-text-color);
      font-weight: 600;
      box-shadow: inset 0 -2px 0 var(--primary-color, #03a9f4);
    }

    /* Dark on light / light on dark in both themes; the ring sits inside the
       button because .view-toggle clips anything outside its rounded box. */
    .view-button:focus-visible {
      outline: 2px solid var(--primary-text-color, #212121);
      outline-offset: -2px;
    }

    .content {
      height: calc(100% - var(--header-height, 56px));
      overflow: auto;
    }

    watering-project-card {
      display: block;
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this._view = this._storedView();
  }

  protected override render() {
    return html`
      <header class="toolbar">
        <button class="back" type="button" aria-label="Back" title="Back" @click=${this._back}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
        </button>
        <span class="title">${PANEL_TITLE}</span>
        <div class="view-toggle" role="group" aria-label="View mode">
          <button
            class="view-button"
            type="button"
            data-view="list"
            aria-pressed=${this._view === "list" ? "true" : "false"}
            @click=${() => this._setView("list")}
          >
            List
          </button>
          <button
            class="view-button"
            type="button"
            data-view="cards"
            aria-pressed=${this._view === "cards" ? "true" : "false"}
            @click=${() => this._setView("cards")}
          >
            Cards
          </button>
        </div>
      </header>
      <div class="content">
        <watering-project-card .hass=${this.hass} .view=${this._view}></watering-project-card>
      </div>
    `;
  }

  private _storedView(): ViewMode {
    try {
      return window.localStorage.getItem(VIEW_STORAGE_KEY) === "cards" ? "cards" : "list";
    } catch {
      // Private mode / disabled storage: the view is a nicety, not a need.
      return "list";
    }
  }

  private _setView(view: ViewMode): void {
    if (this._view === view) {
      return;
    }
    this._view = view;
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      // Ignore: see _storedView.
    }
  }

  private _back(): void {
    window.history.back();
  }
}
