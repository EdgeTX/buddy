import { test, expect } from "../pageTest";

test.beforeEach(async ({ page }) => {
  await page
    .getByText("Radio firmware", { exact: true })
    .click({ timeout: 10000 });
  await page.click('.ant-tabs-tab:has-text("GitHub")');
});

test.describe.parallel("Flashing", () => {
  test("Flash v2.10.6 firmware", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium");
    // First page
    await page.getByLabel("Firmware version", { exact: true }).press("Enter");
    await page
      .locator(".ant-select-item-option[title='EdgeTX \"Centurion\" v2.10.6']")
      .click();

    const radioSelector = page.getByLabel("Radio model", { exact: true });
    await expect(radioSelector).toBeEnabled();
    await radioSelector.click();
    await page.getByText("Flysky NV14", { exact: true }).click();

    const flashButton = page.getByRole("button", { name: "Flash via USB" });
    await flashButton.click();

    // Second page
    await page.getByText("Good device", { exact: true }).click();

    const nextButton = page.getByRole("button", { name: "Next" });
    await expect(nextButton).toBeEnabled();

    await nextButton.click();

    // Confirmation page
    await expect(page.getByText("Flysky NV14", { exact: true })).toBeVisible();
    await expect(page.getByText("Good device", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Start flashing" }).click();

    // Flashing
    await expect(
      page.getByText("Flashing EdgeTX", { exact: true })
    ).toBeVisible();

    await expect(page.getByText("Downloaded", { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await expect(
      page.getByText("Firmware erased", { exact: true })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("Firmware flashed", { exact: true })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("Your radio has been flashed with EdgeTX", { exact: true })
    ).toBeVisible();
  });

  test("Flash firmware on disconnect bug device", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium");
    await page.getByLabel("Firmware version", { exact: true }).press("Enter");
    await page
      .locator(".ant-select-item-option[title='EdgeTX \"Centurion\" v2.10.6']")
      .click();

    const radioSelector = page.getByLabel("Radio model", { exact: true });
    await expect(radioSelector).toBeEnabled();
    await radioSelector.click();
    await page.getByText("Flysky NV14", { exact: true }).click();

    const flashButton = page.getByRole("button", { name: "Flash via USB" });
    await flashButton.click();

    await page.getByText("Disconnect bug device", { exact: true }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Start flashing" }).click();

    // Flashing
    await expect(page.getByText("Downloaded", { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await expect(
      page.getByText("Firmware erased", { exact: true })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("Firmware flashed", { exact: true })
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("Your radio has been flashed with EdgeTX", { exact: true })
    ).toBeVisible();
  });

  test("Flash firmware on locked device gives option to enable firmware upgrading", async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== "chromium");
    await page.getByLabel("Firmware version", { exact: true }).press("Enter");
    await page
      .locator(".ant-select-item-option[title='EdgeTX \"Centurion\" v2.10.6']")
      .click();

    const radioSelector = page.getByLabel("Radio model", { exact: true });
    await expect(radioSelector).toBeEnabled();
    await radioSelector.click();
    await page.getByText("Flysky NV14", { exact: true }).click();

    const flashButton = page.getByRole("button", { name: "Flash via USB" });
    await flashButton.click();

    await page.getByText("Locked device", { exact: true }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Start flashing" }).click();

    // Flashing
    await expect(page.getByText("Downloaded", { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await expect(
      page.getByText(
        "Device firmware may be read protected, preventing updates",
        { exact: true }
      )
    ).toBeVisible({ timeout: 10000 });
  });
});
