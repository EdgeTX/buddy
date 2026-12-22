import { expect, test } from "./pageTest";

test.afterEach(async ({ page }) => {
  await page.evaluate(() => localStorage.clear());
});

test("shows a compatibility notice for unsupported browsers", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "chromium");
  await page.reload();
  const modal = page.getByText("Your browser doesn't support EdgeTX Buddy", {
    exact: true,
  });
  await expect(modal).toBeVisible();

  await page.getByRole("button", { name: "Close" }).click();

  await expect(modal).toBeHidden();
});

test("compatibility dialog in unsupported browsers can be set to never show again", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "chromium");
  await page.reload();
  await page.getByLabel("Don't show again", { exact: true }).click();

  await page.reload();
  await expect(page.getByText("Radio firmware", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Your browser doesn't support EdgeTX Buddy", { exact: true })
  ).toHaveCount(0);
});
