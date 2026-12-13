/** Shared state for the install lane: tokens and the browser bootstrap script. */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { BASE_URL, browserTokens, sleep, type Tokens } from "./api";

interface State {
  tokens: Tokens;
  baseUrl: string;
}

export const state: State = JSON.parse(
  readFileSync(resolve(process.cwd(), ".auth/state.json"), "utf8"),
) as State;

export const token = state.tokens.access_token;

export const pluginUrl = "https://github.com/Mixermachine/WateringProject";

export { BASE_URL, sleep };

/** Seed the token Home Assistant's frontend expects, before any navigation. */
export async function browserInit(page: import("@playwright/test").Page): Promise<void> {
  await page.addInitScript(await browserTokens(state.tokens));
}

export async function openHome(page: import("@playwright/test").Page): Promise<void> {
  await browserInit(page);
  await page.goto("/");
  await page.locator("ha-sidebar").waitFor({ state: "visible", timeout: 60_000 });
}
