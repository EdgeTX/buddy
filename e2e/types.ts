import type { ElectronApplication, Page } from "@playwright/test";

export { expect } from "@playwright/test";

export type PageTestFixtures = {
  page: Page;
};

export type PageWorkerFixtures = {
  isElectron: boolean;
};

export type ElectronTestFixtures = PageTestFixtures & {
  electronApp: ElectronApplication;
};
