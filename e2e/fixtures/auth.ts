import { Page } from "@playwright/test";

export interface DevUser {
  sub: string;
  org_id: string;
  role: "admin" | "scheduler" | "doctor";
  email: string;
}

export const ADMIN_ORG1: DevUser = {
  sub: "dev-0a01-0",
  org_id: "00000000-0000-0000-0000-000000000a01",
  role: "admin",
  email: "ayşe.yılmaz@test.example.com",
};

export const SCHEDULER_ORG1: DevUser = {
  sub: "dev-0a01-1",
  org_id: "00000000-0000-0000-0000-000000000a01",
  role: "scheduler",
  email: "mehmet.kaya@test.example.com",
};

export const DOCTOR_ORG1: DevUser = {
  sub: "dev-0a01-2",
  org_id: "00000000-0000-0000-0000-000000000a01",
  role: "doctor",
  email: "zeynep.demir@test.example.com",
};

export const ADMIN_ORG2: DevUser = {
  sub: "dev-0b01-0",
  org_id: "00000000-0000-0000-0000-000000000b01",
  role: "admin",
  email: "canan.güneş@test.example.com",
};

/**
 * Set dev auth headers on the page context for API requests.
 * Call before navigating to any page.
 */
export async function loginAs(page: Page, user: DevUser) {
  await page.setExtraHTTPHeaders({
    "X-Dev-Auth": JSON.stringify(user),
  });
}
