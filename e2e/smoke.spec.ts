import { test, expect } from "@playwright/test";
import { loginAs, ADMIN_ORG1, DOCTOR_ORG1 } from "./fixtures/auth";

test.describe("Smoke Tests", () => {
  test("homepage loads and shows login", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Nobetçik" })).toBeVisible();
  });

  test("admin can navigate all pages", async ({ page }) => {
    await loginAs(page, ADMIN_ORG1);

    await page.goto("/schedules");
    await expect(page.getByRole("heading", { name: "Çizelgeler" })).toBeVisible();

    await page.goto("/doctors");
    await expect(page.getByRole("heading", { name: "Doktorlar" })).toBeVisible();

    await page.goto("/shift-templates");
    await expect(page.getByRole("heading", { name: "Nöbet Tipleri" })).toBeVisible();

    await page.goto("/holidays");
    await expect(page.getByRole("heading", { name: "Tatiller" })).toBeVisible();

    await page.goto("/availability");
    await expect(page.getByRole("heading", { name: "Uygunluk Takvimi" })).toBeVisible();

    await page.goto("/fairness");
    await expect(page.getByRole("heading", { name: "Adalet Panosu" })).toBeVisible();

    await page.goto("/invitations");
    await expect(page.getByRole("heading", { name: "Davetler" })).toBeVisible();
  });

  test("doctor sees limited navigation", async ({ page }) => {
    await loginAs(page, DOCTOR_ORG1);

    await page.goto("/schedules");
    await expect(page.getByRole("heading", { name: "Çizelgeler" })).toBeVisible();

    // Doctor should not see admin-only nav items
    await expect(page.getByRole("link", { name: "Nöbet Tipleri" })).not.toBeVisible();
    await expect(page.getByRole("link", { name: "Davetler" })).not.toBeVisible();
  });
});
