import { expect, test, type Page } from "@playwright/test";

import { callService, getState, sleep, waitForState } from "../harness/api";
import {
  enableNotifications,
  excludeCactus,
  expectCardReady,
  openDashboard,
  openDashboardWithoutReloadWait,
  resetBaseline,
  setMoisture,
  state,
  token,
  waitForReloadedOptions,
} from "../harness/state";

// Not `serial`: one failure must not skip the remaining scenarios. Each test
// resets the fake plants and the options it depends on in `beforeEach`, so a
// single worker can still run them in isolation.

const card = (page: Page) => page.locator("watering-project-card");
const section = (page: Page, key: string) => card(page).locator(`[data-section="${key}"]`);

test.beforeEach(async ({}, testInfo) => {
  testInfo.setTimeout(180_000);
  await resetBaseline();
});

test("1. mounts on its own sidebar tab, not on the main page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  await openDashboard(page);

  // The integration owns the sidebar entry (title + mdi:sprout icon); no Lovelace
  // dashboard and no resource is configured anywhere.
  const sidebar = page.locator("ha-sidebar");
  await expect(sidebar.getByRole("link", { name: "Watering Project" })).toBeVisible();

  await expect(card(page)).toBeVisible();
  await expect(card(page).locator("ha-card")).toHaveCount(1);

  // ... and the overview must stay clean.
  await page.goto("/lovelace/0");
  await expect(page.locator("watering-project-card")).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("1b. panel carries the same top bar as other screens", async ({ page }) => {
  // Enter the panel from another page so history has somewhere to go back to.
  await openDashboardWithoutReloadWait(page);
  await page.goto("/lovelace/0");
  await page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" }).click();
  await expectCardReady(page);

  const panel = page.locator("watering-project-panel");
  const back = panel.locator("button.back");
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute("aria-label", "Back");
  await expect(panel.locator(".title")).toHaveText("Watering Project");

  // Top-left corner of the panel, like Home Assistant's own subpage headers.
  const panelBox = await panel.boundingBox();
  const backBox = await back.boundingBox();
  expect(backBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  expect(backBox!.x - panelBox!.x).toBeLessThan(64);
  expect(backBox!.y - panelBox!.y).toBeLessThan(64);

  await back.click();
  // Home Assistant normalises the dashboard URL to /home/overview.
  await expect(page).toHaveURL(/\/home(\/overview)?$/);
});

test("2. renders sections that match the needs_water entities", async ({ page }) => {
  await openDashboard(page);

  await expect(section(page, "dry").locator(".count")).toHaveText("3");
  await expect(section(page, "no_data").locator(".count")).toHaveText("1");
  await expect(section(page, "healthy").locator(".count")).toHaveText("1");
  await expect(section(page, "suspect")).toHaveCount(0);

  const ficus = await getState(token, "binary_sensor.kitchen_ficus_needs_water");
  const cactus = await getState(token, "binary_sensor.cactus_needs_water");
  expect(ficus?.state).toBe("on");
  expect(cactus?.state).toBe("off");

  await expect(card(page).locator('.plant-row[data-status="dry"]')).toHaveCount(3);

  // Baseline: Monstera's battery reports 0 % (flat for 0 days, so not suspect).
  // The row is folded and the badge is visible without expanding it.
  const monsteraRow = card(page).locator(".plant-row", { hasText: "Monstera" });
  await expect(monsteraRow).toHaveAttribute("aria-expanded", "false");
  await expect(monsteraRow.locator(".badge")).toHaveText("low battery");
});

test("3. section 1 appears only when a battery goes suspect", async ({ page }) => {
  await openDashboard(page);
  await expect(section(page, "suspect")).toHaveCount(0);

  await callService(token, "fake_plants", "age_battery", {
    entity_id: "sensor.monstera_battery",
    days: 31,
  });
  await waitForState(token, "sensor.kitchen_monstera_status", (value) => value === "suspect_battery");

  await page.reload();
  await expectCardReady(page);

  const suspect = section(page, "suspect");
  await expect(suspect.locator(".count")).toHaveText("1");
  await expect(suspect).toContainText("Monstera");
});

test("4. hysteresis keeps 72 % dry and releases at 76 % live", async ({ page }) => {
  await openDashboard(page);

  await setMoisture("sensor.ficus_moisture", "72");
  await sleep(2_000);
  await expect(card(page).locator('[data-plant-id="' + (await plantId(page, "Ficus")) + '"]')).toHaveCount(1);
  await expect(section(page, "dry")).toContainText("Ficus");

  await setMoisture("sensor.ficus_moisture", "76");
  await waitForState(token, "sensor.kitchen_ficus_status", (value) => value === "healthy");

  // No reload: the websocket push must move the row.
  await expect(section(page, "healthy")).toContainText("Ficus");
  await expect(section(page, "dry")).not.toContainText("Ficus");
});

test("5. collapse state survives a reload", async ({ page }) => {
  await openDashboard(page);

  const header = section(page, "dry").locator(".section-header");
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "false");

  await page.reload();
  await expectCardReady(page);

  await expect(section(page, "dry").locator(".section-header")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(section(page, "dry").locator(".section-body")).toBeHidden();
});

test("6. rooms sort alphabetically with Unassigned last", async ({ page }) => {
  await setMoisture("sensor.cactus_moisture", "20");
  await waitForState(token, "sensor.cactus_status", (value) => value === "dry");
  await openDashboard(page);

  const rooms = section(page, "dry").locator(".room-title");
  await expect(rooms).toHaveText(["Bedroom", "Kitchen", "Unassigned"]);
});

test("7. an excluded device leaves the list and shows in the footer", async ({ page }) => {
  await openDashboard(page);
  await expect(section(page, "healthy")).toContainText("Cactus");

  await excludeCactus();
  await waitForReloadedOptions();
  await page.reload();
  await expectCardReady(page);

  await expect(card(page).locator(".excluded")).toContainText("Cactus");
  await expect(card(page).locator(".excluded")).toContainText("option");
  await expect(card(page).locator(".plant-name", { hasText: "Cactus" })).toHaveCount(0);
});

test("8. notify.fake_phone fires once per drought", async ({ page }) => {
  await enableNotifications();
  await waitForReloadedOptions();

  // Clear the drought: every plant above the release threshold, including Basil,
  // whose dead sensor would otherwise block confirmed recovery.
  for (const entityId of [
    "sensor.ficus_moisture",
    "sensor.orchid_moisture",
    "sensor.monstera_moisture",
    "sensor.basil_moisture",
    "sensor.cactus_moisture",
  ]) {
    await setMoisture(entityId, "95");
  }
  await waitForState(
    token,
    "sensor.watering_project_plants_needing_water",
    (value) => value === "0",
  );

  // A previous run may have left notifications enabled and a recorded push.
  await callService(token, "fake_plants", "reset_notifications", {});
  const baseline = 0;

  await setMoisture("sensor.ficus_moisture", "20");
  await waitForState(
    token,
    "sensor.fake_last_notification",
    (value) => value.endsWith("Ficus") && value.includes("1 plant needs water"),
  );

  // Second thirsty plant inside the repeat window: still one push.
  await setMoisture("sensor.orchid_moisture", "20");
  await waitForState(token, "sensor.bedroom_orchid_status", (value) => value === "dry");
  await sleep(3_000);

  const after = await getState(token, "sensor.fake_notification_count");
  expect(Number(after?.state ?? "0")).toBe(baseline + 1);
  const message = await getState(token, "sensor.fake_last_notification");
  expect(message?.state).toContain("1 plant needs water");

  // Leave the instance quiet for the next run.
  await resetBaseline();
});

test("9. a rapid moisture rise is recorded as last watered", async ({ page }) => {
  await openDashboard(page);

  const plant = card(page).locator(".plant", { hasText: "Ficus" }).first();
  await plant.locator(".plant-row").click();
  await expect(plant.locator(".details")).toBeVisible();
  const watered = plant.locator('dt:text-is("Last watered") + dd time');
  await expect(watered).toBeVisible();
  const before = await watered.getAttribute("datetime");

  // Dry the plant down, then water it: a quick rise well above 10 points.
  await setMoisture("sensor.ficus_moisture", "20");
  await waitForState(token, "sensor.kitchen_ficus_status", (value) => value === "dry");
  await setMoisture("sensor.ficus_moisture", "75");
  await waitForState(token, "sensor.kitchen_ficus_status", (value) => value === "healthy");

  // The payload push carried the new timestamp; the row was never reloaded.
  await expect.poll(async () => watered.getAttribute("datetime")).not.toBe(before);
  const after = await watered.getAttribute("datetime");
  expect(after).toBeTruthy();
  expect(Date.now() - new Date(after ?? "").getTime()).toBeLessThan(120_000);
  await expect(watered).not.toHaveText("unknown");
});

test("10. card view shows moisture and battery and adapts its columns", async ({ page }) => {
  await openDashboard(page);

  // Scope the switch to the panel and match the label exactly: "List" is a word
  // any other button on the page could contain.
  const panel = page.locator("watering-project-panel");
  const toggle = (name: "List" | "Cards") =>
    panel.getByRole("button", { name, exact: true });

  await toggle("Cards").click();
  await expect(toggle("Cards")).toHaveAttribute("aria-pressed", "true");
  await expect(toggle("List")).toHaveAttribute("aria-pressed", "false");
  // One grid per room: the dry section has a Bedroom and a Kitchen grid.
  await expect(section(page, "dry").locator(".plant-grid")).toHaveCount(2);
  await expect(card(page).locator(".plant-row")).toHaveCount(0);

  // Ordering inside a room is unchanged: the drier Kitchen plant comes first.
  await expect(
    section(page, "dry").locator(".plant-grid").last().locator(".plant-name"),
  ).toHaveText(["Monstera", "Ficus"]);

  // Name, moisture and battery without unfolding, and the status dot carries the
  // same colour as the list row (kept in sync by the [data-status] selector).
  const ficus = card(page).locator(".plant-card", { hasText: "Ficus" }).first();
  await expect(ficus.locator(".plant-name")).toHaveText("Ficus");
  await expect(ficus.locator(".moisture")).toHaveText("42 %");
  await expect(ficus.locator(".battery")).toHaveText("80 %");
  await expect(ficus.locator(".dot")).toHaveCSS("background-color", "rgb(219, 68, 55)");
  await expect(ficus.locator(".details")).toHaveCount(0);
  await expect(ficus.locator(".plant-card-button")).toHaveAccessibleName(
    /Ficus.*Moisture.*42 %.*Battery.*80 %/,
  );

  // Expanding a card reuses the list's details block and ties the button to it.
  await ficus.locator(".plant-card-button").click();
  await expect(ficus.locator(".details")).toContainText("Last watered");
  await expect(ficus.locator(".details dt")).toHaveText([
    "Room",
    "Temperature",
    "Battery",
    "Last reported",
    "Last watered",
  ]);
  const detailsId = await ficus.locator(".details").getAttribute("id");
  expect(detailsId).toBeTruthy();
  await expect(ficus.locator(".plant-card-button")).toHaveAttribute("aria-controls", detailsId!);

  // Columns follow the width: repeat(auto-fill, minmax(190px, 1fr)). 1280 px with
  // the default 256 px sidebar measured 5 columns, 480 px measured 2.
  const grid = section(page, "dry").locator(".plant-grid").first();
  const columns = async (): Promise<number> =>
    (await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)).split(" ").length;
  expect(await columns()).toBeGreaterThanOrEqual(4);
  await page.setViewportSize({ width: 480, height: 900 });
  await expect.poll(columns).toBeLessThanOrEqual(2);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(columns).toBeGreaterThanOrEqual(4);

  // Switching views keeps the open plant open in the other layout.
  await toggle("List").click();
  await expect(card(page).locator(".plant-row").first()).toBeVisible();
  await expect(card(page).locator(".plant-card")).toHaveCount(0);
  await expect(card(page).locator(".plant-grid")).toHaveCount(0);
  await expect(toggle("List")).toHaveAttribute("aria-pressed", "true");
  const ficusRow = card(page).locator(".plant", { hasText: "Ficus" }).first().locator(".plant-row");
  await expect(ficusRow).toHaveAttribute("aria-expanded", "true");
  await toggle("Cards").click();
  await expect(
    card(page).locator(".plant-card", { hasText: "Ficus" }).first().locator(".plant-card-button"),
  ).toHaveAttribute("aria-expanded", "true");

  // The choice survives a reload; the open row does not (it is view state).
  await page.reload();
  await expectCardReady(page);
  await expect(card(page).locator(".plant-card").first()).toBeVisible();
  await expect(panel.getByRole("button", { name: "Cards", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await toggle("List").click();
  await expect(card(page).locator(".plant-row").first()).toBeVisible();
  await expect(ficusRow).toHaveAttribute("aria-expanded", "false");
});

async function plantId(page: Page, label: string): Promise<string> {
  const id = await card(page)
    .locator(".plant", { hasText: label })
    .first()
    .getAttribute("data-plant-id");
  return id ?? "";
}
