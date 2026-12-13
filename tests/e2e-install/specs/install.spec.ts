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

import { expect, test, type FrameLocator, type Page } from "@playwright/test";

import { callService, listEntries, sleep, waitForHomeAssistant } from "../harness/api";
import { openHome, pluginUrl, token } from "../harness/state";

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
  await frame.locator("ha-icon-button").first().click();
  await frame.getByText("Custom repositories").click();

  // The dialog is an <ha-dialog> whose content is an <ha-form> (Repository URL +
  // Type). Scope every locator to the dialog: the page behind it has its own
  // search box and its own "Group by Status" combobox.
  const dialog = frame.locator("ha-dialog");
  const urlField = dialog.getByRole("textbox").first();
  await urlField.waitFor({ timeout: 60_000 });
  await urlField.fill(pluginUrl);

  await dialog.getByRole("combobox").first().click();
  await frame.getByRole("option", { name: /^integration$/i }).click();

  const add = dialog.getByRole("button", { name: /^add$/i });
  await expect(add).toBeEnabled({ timeout: 30_000 });
  await add.click();
  await page.screenshot({ path: "test-results/after-add-repository.png" });
}

async function downloadRepository(frame: FrameLocator, page: Page): Promise<void> {
  // The list is virtualised and grouped; typing narrows it to the custom repo that
  // was just registered.
  await frame.locator('input[placeholder="Search"]').first().fill(repoName);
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
  });

  await test.step("add the integration through the UI", async () => {
    await openHome(page);
    await page.goto("/config/integrations/dashboard");
    await page.getByRole("button", { name: /add integration/i }).click();
    await page.getByPlaceholder(/search integrations/i).fill("Watering Project");
    await page.getByRole("button", { name: "Watering Project" }).first().click();
    await page.screenshot({ path: "test-results/after-add-integration.png" });

    // The flow has no fields, so it is Submit (step) and Finish (success) clicks.
    const button = (name: RegExp) => page.getByRole("button", { name }).first();
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const entries = await listEntries(token);
      if (entries.some((entry) => entry.domain === "watering_project")) {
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

    const entries = await listEntries(token);
    const created = entries.find((entry) => entry.domain === "watering_project");
    expect(created?.state).toBe("loaded");
  });

  await test.step("the sidebar tab appears on its own and renders plant data", async () => {
    // Home Assistant offers to name/assign the devices the flow just created; that
    // dialog makes the rest of the page inert, so close it before looking around.
    const skip = page.getByRole("button", { name: /skip and finish/i });
    if (await skip.isVisible().catch(() => false)) {
      await skip.click();
    }

    // No reload, no navigation: the panel must show up live in the sidebar the
    // moment the entry is set up, the way add-ons' ingress panels do.
    const link = page.locator("ha-sidebar").getByRole("link", { name: "Watering Project" });
    await expect(link).toBeVisible({ timeout: 60_000 });
    await link.click();
    const card = page.locator("watering-project-card");
    await card.waitFor({ state: "attached", timeout: 120_000 });
    await expect(card.locator("[data-section='dry']")).toBeVisible();
    await expect(card.getByText("Ficus")).toBeVisible();
  });
});
