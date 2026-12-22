import md5 from "md5";
import { Readable } from "stream";
import clipboardy from "clipboardy";
import fs from "fs/promises";
import path from "path";
import { test, expect } from "../pageTest";

test.beforeEach(async ({ page }) => {
  await page
    .getByText("Radio firmware", { exact: true })
    .click({ timeout: 10000 });
  await page.click('.ant-tabs-tab:has-text("GitHub")');
});

test("Latest firmware is pre selected by default", async ({ page }) => {
  await page.getByLabel("Firmware version", { exact: true }).press("Enter");

  await page
    .locator('[role=option][aria-selected="true"]')
    .waitFor({ state: "attached" });
  await expect(page.getByRole("button", { name: "Copy URL" })).toBeEnabled();
});

test("Radio model can be searched", async ({ page }) => {
  await page.getByLabel("Firmware version", { exact: true }).press("Enter");
  await page
    .getByText('EdgeTX "Centurion" v2.10.6', { exact: true })
    .click({ timeout: 20000 });

  const radioSelector = page.getByLabel("Radio model", { exact: true });
  await expect(radioSelector).toBeEnabled();
  await radioSelector.click();
  await radioSelector.fill("Jumper");
  await page
    .locator('#target_list[role=listbox] > [role="option"]')
    .first()
    .waitFor({ state: "attached" });

  const options = await page
    .locator('#target_list[role=listbox] > [role="option"]')
    .all();

  await Promise.all(
    options.map(async (option) => {
      await expect(option).toHaveAttribute("aria-label", /Jumper/);
    })
  );
});

test("Flash via USB is disabled if model is not selected", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  const expectFlashButtonIsDisabled = async () => {
    await expect(
      page.getByRole("button", { name: "Flash via USB" })
    ).toBeDisabled();
  };

  await expectFlashButtonIsDisabled();
  await page.getByLabel("Firmware version", { exact: true }).press("Enter");
  await page
    .getByText('EdgeTX "Centurion" v2.10.6', { exact: true })
    .click({ timeout: 20000 });

  await expectFlashButtonIsDisabled();
  const radioSelector = page.getByLabel("Radio model", { exact: true });
  await expect(radioSelector).toBeEnabled();

  await expectFlashButtonIsDisabled();

  await radioSelector.click();
  await page.getByText("Flysky NV14", { exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Flash via USB" })
  ).toBeEnabled();
});

const streamToString = (stream: Readable): Promise<string> => {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    stream.on("data", (chunk) => chunks.push(Buffer.from(chunk as Buffer)));
    stream.on("error", (err) => reject(err));
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
};

[
  {
    testCase: "Can download the selected firmware target",
    radioName: "FrSky X-Lite S",
    expected: {
      fileName: "xlites-v2.10.6.bin",
      fileHash: "517d8108fdc638091c6e5f0804e82a6f",
    },
  },
  {
    testCase: "Downloads correct firmware for devices with similar code names",
    radioName: "FrSky QX7",
    expected: {
      // In this case `x7` could match `x7-access` due to the way the code names
      // were previously matched
      fileName: "x7-v2.10.6.bin",
      fileHash: "f8322236e059ecdfa6487aea8b4668b0",
    },
  },
].forEach(({ testCase, radioName, expected }) => {
  test(testCase, async ({ page, isElectron, tempDownloadDir }) => {
    await page.getByLabel("Firmware version", { exact: true }).press("Enter");
    await page
      .getByText('EdgeTX "Centurion" v2.10.6', { exact: true })
      .click({ timeout: 20000 });

    const radioSelector = page.getByLabel("Radio model", { exact: true });
    await expect(radioSelector).toBeEnabled();

    await radioSelector.click();
    await page.getByText(radioName, { exact: true }).click();

    const [download] = await Promise.all([
      // Start waiting for the download
      !isElectron ? page.waitForEvent("download") : undefined,
      // Perform the action that initiates download
      page.getByRole("button", { name: "Download file" }).click(),
    ]);

    // In browser we can use the download event
    if (download) {
      expect(download.suggestedFilename()).toBe(expected.fileName);
      expect(
        md5(await streamToString((await download.createReadStream())!))
      ).toBe(expected.fileHash);
    } else {
      // In electron we have to read the download path
      const expectedFilePath = path.join(tempDownloadDir, expected.fileName);
      await expect
        .poll(async () =>
          md5(
            await fs
              .readFile(expectedFilePath)
              .then((data) => data.toString())
              .catch(() => "")
          )
        )
        .toBe(expected.fileHash);
    }
  });
});

test("Copy URL button copies a link to the selected firmware", async ({
  page,
  isLinux,
  isElectron,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  await page.getByLabel("Firmware version", { exact: true }).press("Enter");
  await page
    .locator(".ant-select-item-option[title='EdgeTX \"Centurion\" v2.10.6']")
    .click();

  const radioSelector = page.getByLabel("Radio model", { exact: true });
  await expect(radioSelector).toBeEnabled();

  await radioSelector.click();
  await page.getByText("FrSky Horus X10", { exact: true }).click();

  await page.getByRole("button", { name: "Copy URL" }).click();

  if (isLinux && !isElectron) {
    await page.context().grantPermissions(["clipboard-read"]);
  }

  const copiedUrl = isLinux
    ? await page.evaluate(() => navigator.clipboard.readText())
    : await clipboardy.read();

  if (isElectron) {
    expect(copiedUrl).toBe(
      "buddy.edgetx.org/#/flash?source=releases&version=v2.10.6&target=x10"
    );
  } else {
    expect(copiedUrl).toBe(
      "localhost:8081/#/flash?source=releases&version=v2.10.6&target=x10"
    );
  }
});
