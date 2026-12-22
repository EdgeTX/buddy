import type { BrowserContext } from "@playwright/test";
import { PageTestFixtures, PageWorkerFixtures } from "../types";
import { baseTest } from "./baseTest";

let cachedContext: BrowserContext | undefined;

export const browserTest = baseTest.extend<
  PageTestFixtures,
  PageWorkerFixtures
>({
  isElectron: [false, { scope: "worker" }],

  context: async ({ browser }, run) => {
    if (!cachedContext) {
      cachedContext = await browser.newContext();
    }
    await run(cachedContext);
  },

  page: async ({ browserName, context }, run) => {
    const page = await context.newPage();
    await page.goto("#/");
    await page.evaluate(() => localStorage.clear());
    if (browserName !== "chromium") {
      await page
        .getByText("Your browser doesn't support EdgeTX Buddy", { exact: true })
        .waitFor();
      await page.getByRole("button", { name: "Close" }).click();
    }

    await run(page);
    await page.close();
  },
});

export { expect } from "@playwright/test";
