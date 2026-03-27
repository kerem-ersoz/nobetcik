import { test, expect } from "@playwright/test";
import { loginAs, ADMIN_ORG1 } from "./fixtures/auth";

test.describe("Mobile", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("mobile navigation works via hamburger menu", async ({ page }) => {
    await loginAs(page, ADMIN_ORG1);
    await page.goto("/schedules");

    // Desktop sidebar should be hidden on mobile
    await expect(page.locator("aside")).not.toBeVisible();

    // Open mobile menu
    await page.getByRole("button", { name: /menüyü aç/i }).click();
    await expect(page.getByRole("link", { name: "Doktorlar" })).toBeVisible();

    // Navigate
    await page.getByRole("link", { name: "Doktorlar" }).click();
    await expect(page.getByRole("heading", { name: "Doktorlar" })).toBeVisible();
  });

  test("no horizontal scroll on schedule page", async ({ page }) => {
    await loginAs(page, ADMIN_ORG1);
    await page.goto("/schedules");

    const scrollWidth = await page.evaluate(() => document.body.scrollWidth);
    const clientWidth = await page.evaluate(() => document.body.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  });
});
