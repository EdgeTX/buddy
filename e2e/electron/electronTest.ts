import path from "path";
import { _electron as electron } from "@playwright/test";
import { baseTest } from "../config/baseTest";
import { dev, headed, video } from "../config/env";
import { binaryPath, electronMain } from "../config/utils";
import { ElectronTestFixtures, PageWorkerFixtures } from "../types";

export { expect } from "@playwright/test";

export const electronTest = baseTest.extend<
  ElectronTestFixtures,
  PageWorkerFixtures
>({
  isElectron: [true, { scope: "worker" }],

  electronApp: async ({ tempDownloadDir }, run) => {
    // This env prevents 'Electron Security Policy' console message.
    process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = "true";
    const electronApp = await electron.launch({
      executablePath: !dev ? binaryPath() : undefined,
      args: !dev ? undefined : [electronMain],
      env: {
        ...process.env,
        E2E: "true",
        HEADLESS: !headed ? "true" : "false",
        DOWNLOAD_DIR: tempDownloadDir,
      },
      recordVideo: video
        ? {
            dir: path.join(__dirname, "../../e2e-recordings"),
          }
        : undefined,
    });

    await run(electronApp);
    await electronApp.close();
  },

  page: async ({ electronApp }, run) => {
    const page = await electronApp.firstWindow();
    // firstWindow() resolves as soon as the window exists, which can be
    // before loadFile()/loadURL() has navigated it from its initial blank
    // document to index.html. Queries that start on the blank document can fail with
    // "Execution context was destroyed" when the navigation commits.
    await page.waitForURL(/\/index\.html/);
    await run(page);
  },
});
