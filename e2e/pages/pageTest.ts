import { browserTest } from "../config/browserTest";
import { electronTest } from "../electron/electronTest";

export { expect } from "@playwright/test";

const isElectron = process.env.PWPAGE_IMPL === "electron";

export const firmwarePage = "#/flash";
// Both share the same page and platform fixtures; electronTest only adds
// electronApp, which the shared page specs don't use.
export const test = (isElectron
  ? electronTest
  : browserTest) as unknown as typeof browserTest;
