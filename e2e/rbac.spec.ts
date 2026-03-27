import { test, expect } from "@playwright/test";
import { loginAs, ADMIN_ORG1, DOCTOR_ORG1 } from "./fixtures/auth";

test.describe("RBAC", () => {
  test("admin can access doctor management", async ({ page }) => {
    await loginAs(page, ADMIN_ORG1);
    await page.goto("/doctors");
    await expect(page.getByRole("button", { name: /doktor ekle/i })).toBeVisible();
  });

  test("doctor cannot see add doctor button", async ({ page }) => {
    await loginAs(page, DOCTOR_ORG1);
    await page.goto("/doctors");
    await expect(page.getByRole("button", { name: /doktor ekle/i })).not.toBeVisible();
  });

  test("admin can access invitation page", async ({ page }) => {
    await loginAs(page, ADMIN_ORG1);
    await page.goto("/invitations");
    await expect(page.getByRole("button", { name: /davet gönder/i })).toBeVisible();
  });
});
