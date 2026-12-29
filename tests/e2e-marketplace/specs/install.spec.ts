/**
 * Marketplace install lane: a user installs Watering Project into a pristine Home
 * Assistant 2026.12, where HACS no longer runs and the native Marketplace replaced
 * it.
 *
 * Everything happens through the browser, in the order a user does it:
 * Settings -> Marketplace -> accept the first-run warning -> find the repository in
 * the catalog -> Install -> Set up -> Add integration. Nothing is copied into the
 * container; the only pre-seeded thing is the Marketplace's GitHub connection
 * (see harness/global-setup.ts), because connecting GitHub is a device flow a human
 * approves.
 *
 * The integration under test is the *published release* that the Marketplace
 * resolves from GitHub, not the working tree.
 */

import { expect, test, type Page } from "@playwright/test";

import {
  BASE_URL,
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

test("installs the published Watering Project release through the Marketplace", async ({
  page,
}) => {
  test.setTimeout(1_200_000);

  let repositoryUrl = "";

  await test.step("no Watering Project before installing", async () => {
    await openHome(page);
    await expect(
      page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" }),
    ).toHaveCount(0);
  });

  await test.step("accept the Marketplace's first-run warning", async () => {
    await page.goto("/marketplace");
    // Without this acceptance the Marketplace refuses every install.
    const agree = page.getByText(/understand the risks and agree/i);
    await agree.waitFor({ timeout: 120_000 });
    await agree.click();
    await page.getByRole("button", { name: /^continue$/i }).click();
    await expect(agree).toHaveCount(0);
  });

  await test.step("add the repository from its GitHub link", async () => {
    // The project is not in the Marketplace's default catalog, so it enters the
    // list through "Add from link" — which is why the lane needs a GitHub
    // connection (seeded, see seed-marketplace.mjs).
    await page.getByRole("button", { name: /add from link/i }).click();
    const dialog = page.locator("ha-dialog");
    await dialog.getByRole("textbox").first().fill(pluginUrl);
    await dialog.getByRole("button", { name: /^add$/i }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });

    // The dialog closes before the Marketplace has finished registering the
    // repository, and navigating away cancels the in-flight request. Wait for the
    // repository to be listed before leaving the page.
    await waitForRepositoryListed();
    // The panel keeps the list it fetched when it opened; reopen it so the newly
    // added repository is part of it.
    await page.goto("/marketplace");
  });

  await test.step("open the repository page", async () => {
    await searchCatalog(page, "Watering Project");
    await page.getByRole("button", { name: /watering project/i }).first().click();
    await expect(page).toHaveURL(/\/marketplace\/repository\/\d+$/);
    repositoryUrl = page.url();

    // The catalog entry must advertise our floor, read from hacs.json. Anchor the
    // pattern: the repository page also renders the README (render_readme), and the
    // README itself mentions the phrase in a sentence, which is a second match.
    const requirement = page.getByText(/^requires home assistant/i);
    await expect(requirement).toBeVisible();
    await expect(requirement).toContainText("2026.10");
  });

  await test.step("install the release", async () => {
    await installRelease(page);
    await page.screenshot({ path: "test-results/after-install.png" });
  });

  await test.step("set the integration up through the flow", async () => {
    await openSetup(page);
    await finishConfigFlow(page);

    // The suggested area is what makes this dialog useful: the rooms the sensors
    // already sit in come up prefilled instead of an empty picker. The dialog is
    // Home Assistant's own and it can be torn down together with the flow dialog
    // before a test can look at it (CI sees that), so assert the prefill when it
    // is up and always assert the outcome (the device areas) below.
    const assignDialog = page.getByRole("dialog", { name: "Name and assign" });
    const dialogShown = await assignDialog
      .waitFor({ state: "visible", timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    if (dialogShown) {
      // Query from the page, not from the dialog: the dialog's content is slotted
      // into ha-dialog's shadow root, so it is not a DOM descendant of the dialog
      // element and a scoped role query finds nothing.
      await expect(page.getByRole("button", { name: /^area kitchen$/i }).first()).toBeVisible();
    }

    await dismissDeviceDialog(page);
    await expectPlantDevicesHaveArea();
  });

  await test.step("the sidebar tab appears on its own, without a reload", async () => {
    const link = page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" });
    await expect(link).toBeVisible({ timeout: 60_000 });
  });

  await test.step("the tab opens our view, laid out correctly", async () => {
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

    const box = await card.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(200);
    expect(box?.width ?? 0).toBeGreaterThan(300);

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
    // second page would overwrite the admin's tokens.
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

  await test.step("uninstalling through the Marketplace removes the tab, live", async () => {
    const sidebarLink = page.locator("ha-sidebar").getByRole("link", {
      name: "Watering Project",
    });

    await page.goto(repositoryUrl);
    await page.getByRole("button", { name: /^menu$/i }).first().click();
    await page.getByRole("menuitem", { name: /^uninstall$/i }).click();

    // The Marketplace refuses to pull files out from under a configured entry and
    // offers to delete the entry first; that second confirmation is explicit.
    await page.getByRole("button", { name: /delete and uninstall/i }).last().click();
    await expect(page.getByText(/this cannot be undone/i)).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /delete and uninstall/i }).last().click();

    await expect(sidebarLink).toHaveCount(0, { timeout: 60_000 });
    const entries = await listEntries(token);
    expect(entries.filter((entry) => entry.domain === "watering_project")).toEqual([]);
  });

  await test.step("reinstalling brings the tab and the data back", async () => {
    const sidebarLink = page.locator("ha-sidebar").getByRole("link", {
      name: "Watering Project",
    });

    await installRelease(page);

    if (await page.getByText(/restart required/i).isVisible().catch(() => false)) {
      // Home Assistant cannot hot-load an integration that was loaded and removed in
      // the same run; the Marketplace shows "Restart required". Restart the same way
      // its button does, then come back to the repository page.
      await callService(token, "homeassistant", "restart");
      await waitForRestart();
      await page.goto(repositoryUrl);
    }

    await openSetup(page);
    await finishConfigFlow(page);
    await dismissDeviceDialog(page);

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
 * Type into the Marketplace catalog search and wait until the text sticks.
 *
 * The panel re-renders when the repository list arrives, wiping whatever was typed
 * before that; the box is found by placeholder because the closed Add-from-link
 * dialog stays in the DOM (hidden) and its field comes first in role order.
 */
async function searchCatalog(page: Page, text: string): Promise<void> {
  const search = page.getByPlaceholder(/search \d+ repositories/i);
  await expect(search).toBeVisible({ timeout: 120_000 });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await search.fill(text);
    await sleep(500);
    if ((await search.inputValue().catch(() => "")) === text) {
      return;
    }
    await sleep(500);
  }
  throw new Error(`could not keep "${text}" in the Marketplace search box`);
}

/**
 * Wait for a requested restart to actually happen: down, then up again.
 *
 * `waitForHomeAssistant` alone returns immediately while Home Assistant is still
 * shutting down, and a navigation sent in that window is lost when the frontend
 * comes back on the default dashboard.
 */
async function waitForRestart(): Promise<void> {
  const deadline = Date.now() + 120_000;
  let wentDown = false;
  while (Date.now() < deadline) {
    try {
      await fetch(`${BASE_URL}/auth/providers`);
    } catch {
      wentDown = true;
      break;
    }
    await sleep(1_000);
  }
  if (!wentDown) {
    throw new Error("Home Assistant never went down for the requested restart");
  }
  await sleep(3_000);
  await waitForHomeAssistant(900_000);
  await waitForHomeAssistantRunning(token);
}

/**
 * Get the integration's setup dialog open.
 *
 * After a Marketplace install Home Assistant opens it on its own as soon as the new
 * integration is loaded ("Set up" is the fallback). Clicking "Set up" while that
 * dialog is appearing fails — the dialog intercepts pointer events.
 */
async function openSetup(page: Page): Promise<void> {
  // Look for the flow's own Submit button: the dialog wrapper itself reports as
  // invisible while still intercepting pointer events, which makes "click Set up"
  // fail with "dialog-data-entry-flow intercepts pointer events".
  const submit = page.getByRole("button", { name: /^submit$/i }).first();

  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (await submit.isVisible().catch(() => false)) {
      return;
    }
    await sleep(500);
  }
  await page.getByRole("button", { name: /set up/i }).first().click();
  await submit.waitFor({ state: "visible", timeout: 60_000 });
}

/** Click Install on the repository page, confirm the dialog, wait for the result. */
async function installRelease(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^install$/i }).first().click();
  // Wait for the confirmation before clicking "the last Install": without it the
  // locator resolves to the page button again and nothing is installed.
  await expect(
    page.getByText(/not reviewed or supported by the home assistant project/i),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^install$/i }).last().click();
  // Reinstalling in the same Home Assistant run cannot be hot-loaded: the page
  // then shows "Restart required" instead of "Version ... installed".
  await expect(
    page.getByText(/version v?\d+\.\d+\.\d+ installed|restart required/i),
  ).toBeVisible({ timeout: 240_000 });
}

/** Poll the Marketplace's repository list until the project is registered. */
async function waitForRepositoryListed(): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const repositories = await wsCommand<Array<{ full_name?: string }>>(
      token,
      "marketplace/repositories/list",
    );
    if (
      repositories.some(
        (repository) =>
          (repository.full_name ?? "").toLowerCase() === "mixermachine/wateringproject",
      )
    ) {
      return;
    }
    await sleep(1_000);
  }
  throw new Error("the Marketplace never listed mixermachine/wateringproject");
}

/** Drive the zero-field config flow: Submit (step) and Finish (success) clicks. */
async function finishConfigFlow(page: Page): Promise<void> {
  const button = (name: RegExp) => page.getByRole("button", { name }).first();
  const assignDialog = page.getByRole("dialog", { name: "Name and assign" });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const entries = await listEntries(token);
    if (entries.some((entry) => entry.domain === "watering_project")) {
      break;
    }
    // The "Name and assign" step has its own Finish button. Leave it alone: the
    // caller asserts the prefilled areas and then closes it. Clicking it here
    // closes the dialog before that assertion can see it.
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
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const created = (await listEntries(token)).find(
      (entry) => entry.domain === "watering_project",
    );
    if (created?.state === "loaded") {
      return;
    }
    await sleep(1_000);
  }
  throw new Error("the Watering Project entry never reached state loaded");
}

/**
 * Close Home Assistant's "Name and assign" step: it makes the rest of the page
 * inert (role queries see nothing) and keeps intercepting pointer events until it
 * is gone.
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
