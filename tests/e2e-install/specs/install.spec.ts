/**
 * Install lane: a user installs Watering Project into a pristine Home Assistant.
 *
 * Everything below happens through the browser, in the order a user does it:
 * HACS -> Custom repositories -> Add -> Download -> Restart -> Add integration.
 * The Playwright spec never touches `/config`: the only pre-seeded thing is HACS's
 * own GitHub credential (see harness/global-setup.ts), because HACS cannot be
 * authorized headlessly.
 *
 * The integration under test is the *published release* on GitHub, not the working
 * tree. That is the point of this lane: it proves the artifact users download
 * works. Run it after publishing a release.
 */

import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";

import {
  callService,
  createUser,
  listEntries,
  loginAs,
  sleep,
  waitForHomeAssistant,
  waitForHomeAssistantRunning,
  wsCommand,
} from "../harness/api";
import { browserInit, openHome, pluginUrl, token } from "../harness/state";

/** Second, deliberately non-admin account: the tab must not be admin-only. */
const GUEST = { name: "E2E Guest", username: "e2e-guest", password: "e2e-guest-password-123" };

test.describe.configure({ mode: "serial" });

const repoName = "Watering Project";

async function openHacs(page: Page): Promise<FrameLocator> {
  await openHome(page);
  await page.getByRole("link", { name: "HACS" }).click();
  const frame = page.frameLocator('iframe[title="HACS"]');
  // Every repository row has its own overflow button; the page-level one is first.
  await frame.getByRole("button", { name: "Overflow menu" }).first().waitFor({ timeout: 120_000 });
  return frame;
}

async function addCustomRepository(frame: FrameLocator, page: Page): Promise<void> {
  // The page-level menu is the unlabeled icon button in the top-right corner; every
  // repository row has its own labeled "Overflow menu" button, which is why the
  // selectors below never use that name.
  //
  // The menu is a dropdown that can swallow a click that lands while the store is
  // still rendering (CI hit it once: the click "succeeded", no dialog ever opened,
  // and the wait for the URL field timed out). Open it, wait for the item to be
  // visible, and retry the whole sequence if the dialog does not show up.
  const dialog = frame.locator("ha-dialog");
  const urlField = dialog.getByRole("textbox").first();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await urlField.isVisible().catch(() => false)) {
      break;
    }
    if (attempt > 0) {
      await page.reload();
      await frame
        .getByRole("button", { name: "Overflow menu" })
        .first()
        .waitFor({ timeout: 120_000 });
    }
    await frame.locator("ha-icon-button").first().click();
    const item = frame.getByText("Custom repositories");
    if (await item.isVisible({ timeout: 15_000 }).catch(() => false)) {
      await item.click();
    }
    await urlField.waitFor({ timeout: 15_000 }).catch(() => undefined);
  }

  // The dialog is an <ha-dialog> whose content is an <ha-form> (Repository URL +
  // Type). Scope every locator to the dialog: the page behind it has its own
  // search box and its own "Group by Status" combobox.
  await urlField.waitFor({ timeout: 60_000 });
  await urlField.fill(pluginUrl);

  await dialog.getByRole("combobox").first().click();
  await frame.getByRole("option", { name: /^integration$/i }).click();

  const add = dialog.getByRole("button", { name: /^add$/i });
  await expect(add).toBeEnabled({ timeout: 30_000 });
  await add.click();
  await page.screenshot({ path: "test-results/after-add-repository.png" });
  await expect(dialog).toBeHidden({ timeout: 60_000 });
}

/**
 * Playwright treats an element inside an `inert` subtree as not editable.
 *
 * HACS's dialog sometimes closes without releasing the `inert` it put on its own
 * dashboard root (CI hit it with the store rendered fine but the search box
 * unreachable: "element is inert" for 30 s), and a reload is the only way to clear
 * it from the test side. The custom repository is saved server-side by then.
 */
async function waitUsable(locator: Locator, timeoutMs = 15_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const usable = await locator
      .evaluate((element) => {
        if (element.closest("[inert]") !== null) {
          return false;
        }
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      })
      .catch(() => false);
    if (usable) {
      return true;
    }
    await sleep(500);
  }
  return false;
}

async function downloadRepository(frame: FrameLocator, page: Page): Promise<void> {
  // The list is virtualised and grouped; typing narrows it to the custom repo that
  // was just registered.
  const search = frame.locator('input[placeholder="Search"]').first();
  await search.waitFor({ state: "attached", timeout: 120_000 });
  if (!(await waitUsable(search))) {
    console.log("HACS left its dashboard inert after adding the repository; reloading");
    await page.reload();
    await page.locator("ha-sidebar").waitFor({ state: "visible", timeout: 120_000 });
  }
  await search.fill(repoName);
  await expect(search).toHaveValue(repoName);
  await frame.getByRole("row").filter({ hasText: repoName }).first().click();
  await page.screenshot({ path: "test-results/repository-page.png" });

  const download = frame.getByRole("button", { name: /^download$/i }).first();
  await download.waitFor({ timeout: 120_000 });
  await download.click();
  await page.screenshot({ path: "test-results/download-dialog.png" });

  const confirm = frame.getByRole("button", { name: /^(download|install|override)$/i }).last();
  if (await confirm.isVisible().catch(() => false)) {
    await confirm.click();
  }
  await page.screenshot({ path: "test-results/after-download.png" });
}

test("installs the published Watering Project release through the HACS UI", async ({ page }) => {
  test.setTimeout(1_200_000);

  const frame = await openHacs(page);

  await test.step("no Watering Project before installing", async () => {
    await expect(page.getByRole("link", { name: "Watering Project" })).toHaveCount(0);
  });

  await test.step("add the repository as a custom integration", async () => {
    await addCustomRepository(frame, page);
  });

  await test.step("download the release", async () => {
    await downloadRepository(frame, page);
  });

  await test.step("restart Home Assistant, as HACS asks", async () => {
    await callService(token, "homeassistant", "restart");
    await sleep(8_000);
    await waitForHomeAssistant(900_000);
    // Reachable is not loaded: the picker below is empty until integrations are back.
    await waitForHomeAssistantRunning(token);
  });

  await test.step("add the integration through the UI", async () => {
    await openHome(page);
    await addIntegrationThroughUi(page);
  });

  await test.step("the sidebar tab appears on its own, without a reload", async () => {
    // No reload, no navigation: the panel must show up live in the sidebar the
    // moment the entry is set up, the way add-ons' ingress panels do.
    const link = page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" });
    await expect(link).toBeVisible({ timeout: 60_000 });
  });

  await test.step("the tab opens our view, laid out correctly", async () => {
    // Scoped to this step: the HACS restart earlier legitimately drops websockets,
    // which would otherwise drown out real bundle errors.
    const errors: string[] = [];
    const onPageError = (error: Error) => errors.push(error.message);
    const onConsole = (message: { type: () => string; text: () => string }) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    };
    page.on("pageerror", onPageError);
    page.on("console", onConsole);

    await page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" }).click();
    await expect(page).toHaveURL(/\/watering-project$/);

    // Our element is mounted by Home Assistant's own panel wrapper, so the page
    // keeps the standard header instead of becoming a fullscreen takeover.
    await expect(page.locator("ha-panel-custom")).toHaveCount(1);
    await expect(page.locator("watering-project-panel")).toHaveCount(1);

    // Same top bar as Home Assistant's own screens: a back button in the top-left
    // corner and the page title.
    const panel = page.locator("watering-project-panel");
    const back = panel.locator("button.back");
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute("aria-label", "Back");
    await expect(panel.locator(".title")).toHaveText("Watering Project");
    const panelBox = await panel.boundingBox();
    const backBox = await back.boundingBox();
    expect(backBox!.x - panelBox!.x).toBeLessThan(64);
    expect(backBox!.y - panelBox!.y).toBeLessThan(64);

    const card = page.locator("watering-project-card");
    await expect(card).toBeVisible({ timeout: 120_000 });
    await expect(card.locator("ha-card")).toHaveCount(1);

    // Laid out, not collapsed to nothing.
    const box = await card.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(200);
    expect(box?.width ?? 0).toBeGreaterThan(300);

    // Real data from the fake sensors: the thirsty plants in the dry section,
    // grouped by room, and nothing empty.
    await expect(card.locator("[data-section='dry']")).toBeVisible();
    await expect(card.locator("[data-section='dry']")).toContainText("Ficus");
    await expect(card.locator("[data-section='dry'] .room-title").first()).toBeVisible();
    await expect(card.locator("[data-section='healthy']")).toContainText("Cactus");
    await expect(card.locator("[data-section='healthy']")).not.toContainText("Ficus");

    // The view switch is wired up in an installed instance: Cards swaps the list
    // for the card grid (the per-card detail assertions live in the e2e lane) and
    // List brings the rows back.
    await panel.getByRole("button", { name: "Cards", exact: true }).click();
    await expect(card.locator(".plant-card").first()).toBeVisible();
    await expect(card.locator(".plant-row")).toHaveCount(0);
    await panel.getByRole("button", { name: "List", exact: true }).click();
    await expect(card.locator(".plant-row").first()).toBeVisible();
    await expect(card.locator(".plant-card")).toHaveCount(0);

    await page.screenshot({ path: "test-results/panel-view.png", fullPage: true });

    page.off("pageerror", onPageError);
    page.off("console", onConsole);
    expect(errors).toEqual([]);
  });

  await test.step("a non-admin user gets the same tab and data", async () => {
    await createUser(token, GUEST.name, GUEST.username, GUEST.password);
    const guestTokens = await loginAs(GUEST.username, GUEST.password);

    // A separate context, not just a second page: localStorage is per origin, so a
    // second page would overwrite the admin's tokens (and inherit them back).
    const guestContext = await (page.context().browser()?.newContext() ??
      Promise.reject(new Error("no browser available")));
    const guestPage = await guestContext.newPage();
    await browserInit(guestPage, guestTokens);
    await guestPage.goto("/");
    await guestPage.locator("ha-sidebar").waitFor({ state: "visible", timeout: 120_000 });

    const guestLink = guestPage.locator("ha-sidebar").getByRole("link", {
      name: "Watering Project",
    });
    await expect(guestLink).toBeVisible({ timeout: 60_000 });
    await guestLink.click();

    const guestCard = guestPage.locator("watering-project-card");
    await expect(guestCard).toBeVisible({ timeout: 120_000 });
    await expect(guestCard.locator("[data-section='dry']")).toContainText("Ficus");
    await guestPage.screenshot({ path: "test-results/panel-view-guest.png", fullPage: true });
    await guestContext.close();
  });

  await test.step("removing the integration removes the tab, live", async () => {
    const sidebarLink = page.locator("ha-sidebar").getByRole("link", {
      name: "Watering Project",
    });

    // Through the UI, the way a user does it: integration page -> menu -> Delete.
    await page.goto("/config/integrations/integration/watering_project");
    // Button order on that page: page menu, entry menu, then per-device menus.
    await page.getByRole("button", { name: "Menu" }).nth(1).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    // The confirmation is a modal without a `dialog` role Playwright can target, so
    // key off its text and the confirm button's exact label ("Delete" is also the
    // menu item, but that one's role is menuitem).
    await expect(page.getByText("Delete Watering Project?")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(sidebarLink).toHaveCount(0, { timeout: 60_000 });
    const entries = await listEntries(token);
    expect(entries.filter((entry) => entry.domain === "watering_project")).toEqual([]);
  });

  await test.step("reinstalling brings the tab and the data back", async () => {
    const sidebarLink = page.locator("ha-sidebar").getByRole("link", {
      name: "Watering Project",
    });

    // Re-adding a just-removed integration is the case that used to break the
    // frontend route (an unload-time panel removal made the next visit bounce to
    // /home/overview), so this is a regression check, not a formality.
    await addIntegrationThroughUi(page);

    await expect(sidebarLink).toBeVisible({ timeout: 60_000 });
    await sidebarLink.click();
    const card = page.locator("watering-project-card");
    await expect(card.locator("[data-section='dry']")).toContainText("Ficus", {
      timeout: 120_000,
    });
    await expect(card.locator("[data-section='healthy']")).toContainText("Cactus");
    await page.screenshot({ path: "test-results/panel-view-reinstalled.png", fullPage: true });
  });
});

/**
 * Add the integration the way the UI does: picker -> tile -> flow -> Finish.
 *
 * The flow has no fields, so it is Submit (step) and Finish (success) clicks; the
 * loop stops as soon as the entry exists, which is what actually matters.
 */
async function addIntegrationThroughUi(page: Page): Promise<void> {
  await page.goto("/config/integrations/dashboard");
  await page.getByRole("button", { name: /add integration/i }).click();

  // Type into the dialog's own search field. The dashboard behind the dialog has a
  // "Search integrations" box of its own; typing there leaves the dialog's
  // virtualized brand list unfiltered, and an unfiltered list only renders its
  // visible rows, so Watering Project is never in the DOM to click.
  const dialog = page.locator("ha-dialog");
  const search = dialog.getByPlaceholder(/search for a brand name/i);
  await search.waitFor({ timeout: 120_000 });
  await search.fill("Watering Project");
  await dialog.getByRole("button", { name: "Watering Project" }).first().click();
  await page.screenshot({ path: "test-results/after-add-integration.png" });

  const button = (name: RegExp) => page.getByRole("button", { name }).first();
  const assignDialog = page.getByRole("dialog", { name: "Name and assign" });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const entries = await listEntries(token);
    if (entries.some((entry) => entry.domain === "watering_project")) {
      break;
    }
    // The "Name and assign" step has its own Finish button; clicking it here would
    // close the dialog before dismissDeviceDialog can see it.
    if (await assignDialog.isVisible().catch(() => false)) {
      break;
    }
    for (const name of [/^submit$/i, /^finish$/i, /^create entry$/i]) {
      const candidate = button(name);
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click().catch(() => undefined);
      }
    }
    await sleep(1_500);
  }

  // The entry can lag behind the dialog; wait for it to be listed and loaded.
  let created = (await listEntries(token)).find(
    (entry) => entry.domain === "watering_project",
  );
  for (let attempt = 0; attempt < 40 && created?.state !== "loaded"; attempt += 1) {
    await sleep(1_000);
    created = (await listEntries(token)).find(
      (entry) => entry.domain === "watering_project",
    );
  }
  expect(created?.state).toBe("loaded");
  await dismissDeviceDialog(page);
  await expectPlantDevicesHaveArea();
}

/**
 * Close Home Assistant's "Name and assign" step.
 *
 * After the flow creates devices, Home Assistant opens a dialog to name them and
 * pick areas. It makes the rest of the page inert (role queries see nothing) and
 * keeps intercepting pointer events until it is gone, so every assertion after an
 * install has to wait for it to detach.
 */
async function dismissDeviceDialog(page: Page): Promise<void> {
  // The button reads "Skip and finish" while no area is assigned and plain
  // "Finish" once the suggested areas are prefilled, so accept both.
  const finish = page.getByRole("button", { name: /^(skip and finish|finish)$/i });
  if (await finish.isVisible().catch(() => false)) {
    await finish.click();
  }
  await page
    .locator("dialog-data-entry-flow")
    .waitFor({ state: "detached", timeout: 30_000 })
    .catch(() => undefined);
}

/**
 * The plant devices must come up in the room their sensor already sits in.
 *
 * Home Assistant keeps a device record per config entry; it starts without an area
 * unless the entity's device info suggests one, and that suggestion is what
 * prefills the "Name and assign" dialog.
 */
async function expectPlantDevicesHaveArea(): Promise<void> {
  const entries = await listEntries(token);
  const entryId = entries.find((entry) => entry.domain === "watering_project")?.entry_id;
  expect(entryId).toBeDefined();
  const devices = await wsCommand<
    Array<{ area_id: string | null; config_entries: string[] }>
  >(token, "config/device_registry/list");
  const ours = devices.filter((device) => device.config_entries.includes(entryId ?? ""));
  expect(ours.length).toBeGreaterThan(0);
  expect(ours.filter((device) => device.area_id !== null).length).toBeGreaterThan(0);
}
