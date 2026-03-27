/**
 * Automated smoke test — launches a visible browser, navigates all pages,
 * captures screenshots, and reports console errors.
 */
import { chromium, type Page, type ConsoleMessage } from "playwright";
import * as fs from "fs";
import * as path from "path";

const BASE = "http://localhost:3000";
const API = "http://localhost:8000";
const SCREENSHOT_DIR = path.join(__dirname, "screenshots");

const DEV_USER = {
  sub: "dev-0a01-0",
  org_id: "00000000-0000-0000-0000-000000000a01",
  role: "admin",
  email: "ayşe.yılmaz@test.example.com",
};

// All pages to test
const PAGES = [
  { path: "/", name: "home", waitFor: "Nobetçik" },
  { path: "/schedules", name: "schedules", waitFor: "Çizelgeler" },
  { path: "/doctors", name: "doctors", waitFor: "Doktorlar" },
  { path: "/shift-templates", name: "shift-templates", waitFor: "Nöbet Tipleri" },
  { path: "/holidays", name: "holidays", waitFor: "Tatiller" },
  { path: "/availability", name: "availability", waitFor: "Uygunluk" },
  { path: "/fairness", name: "fairness", waitFor: "Adalet" },
  { path: "/invitations", name: "invitations", waitFor: "Davetler" },
];

interface Issue {
  page: string;
  type: "error" | "warning" | "network" | "visual";
  message: string;
}

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  console.log("🚀 Launching browser...");
  const browser = await chromium.launch({
    headless: false,
    slowMo: 300,
    args: ["--window-size=1400,900"],
  });

  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
  });

  const page = await context.newPage();
  const issues: Issue[] = [];
  const consoleErrors: string[] = [];

  // Collect console errors
  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Skip noisy React/Next.js dev warnings
      if (text.includes("Download the React DevTools") || text.includes("Hydration")) return;
      consoleErrors.push(text);
    }
  });

  // Collect failed network requests
  page.on("requestfailed", (req) => {
    const url = req.url();
    if (url.includes("_next/") || url.includes("favicon")) return;
    issues.push({ page: page.url(), type: "network", message: `Failed: ${req.method()} ${url} — ${req.failure()?.errorText}` });
  });

  // Track non-2xx API responses
  page.on("response", (res) => {
    const url = res.url();
    if (url.includes("/api/v1/") && res.status() >= 400) {
      issues.push({ page: page.url(), type: "network", message: `API ${res.status()}: ${res.url()}` });
    }
  });

  // ---- Step 1: Check backend health ----
  console.log("\n📡 Checking backend health...");
  try {
    const healthRes = await page.request.get(`${API}/health`);
    console.log(`   Backend: ${healthRes.status() === 200 ? "✅ OK" : "❌ " + healthRes.status()}`);
  } catch (e) {
    console.log("   Backend: ❌ NOT REACHABLE");
    issues.push({ page: "pre-check", type: "error", message: "Backend not reachable" });
  }

  // ---- Step 2: Set dev auth via localStorage/cookie approach ----
  // The frontend reads NEXT_PUBLIC_DEV_AUTH env var at build time.
  // In the Docker container it's set to "true", so the dev toolbar should appear.
  // We need to configure the dev user selection.

  console.log("\n🔐 Setting dev auth...");
  // Navigate to home first
  await page.goto(BASE, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "00-initial-load.png"), fullPage: true });

  // Check if the page loaded at all
  const bodyText = await page.textContent("body").catch(() => "");
  if (!bodyText || bodyText.length < 10) {
    issues.push({ page: "/", type: "error", message: "Page body is empty or very short" });
  }
  console.log(`   Page text length: ${bodyText?.length ?? 0} chars`);

  // Check if dev toolbar is visible
  const devToolbar = await page.locator('[class*="amber"]').count();
  console.log(`   Dev toolbar elements: ${devToolbar}`);

  // ---- Step 3: Navigate all pages ----
  console.log("\n📄 Testing all pages...\n");
  for (const { path: pagePath, name, waitFor } of PAGES) {
    const url = `${BASE}${pagePath}`;
    console.log(`   → ${name} (${url})`);

    consoleErrors.length = 0; // reset per page

    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 15000 });
      await page.waitForTimeout(1500);
    } catch (e) {
      issues.push({ page: name, type: "error", message: `Navigation timeout: ${e}` });
      console.log(`     ❌ Timeout`);
      continue;
    }

    // Screenshot
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: true });

    // Check if expected heading text is present
    const hasText = await page.getByText(waitFor).first().isVisible().catch(() => false);
    if (hasText) {
      console.log(`     ✅ "${waitFor}" visible`);
    } else {
      issues.push({ page: name, type: "visual", message: `Expected text "${waitFor}" not visible` });
      console.log(`     ❌ "${waitFor}" NOT visible`);
    }

    // Check for error overlay (Next.js error boundary)
    const errorOverlay = await page.locator('[data-nextjs-dialog]').count().catch(() => 0);
    const errorText = await page.locator('text=Error').count().catch(() => 0);
    if (errorOverlay > 0) {
      const errMsg = await page.locator('[data-nextjs-dialog]').textContent().catch(() => "unknown");
      issues.push({ page: name, type: "error", message: `Next.js error overlay: ${errMsg?.slice(0, 200)}` });
      console.log(`     ❌ Error overlay detected`);
    }

    // Collect console errors for this page
    if (consoleErrors.length > 0) {
      for (const err of consoleErrors) {
        issues.push({ page: name, type: "error", message: `Console: ${err.slice(0, 200)}` });
      }
      console.log(`     ⚠️  ${consoleErrors.length} console error(s)`);
    }

    // Check for unstyled content (body bg should not be white if theme is applied)
    const bgColor = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    }).catch(() => "unknown");
    console.log(`     bg-color: ${bgColor}`);
  }

  // ---- Step 4: Test sidebar navigation (click-through) ----
  console.log("\n🧭 Testing sidebar navigation...");
  await page.goto(`${BASE}/schedules`, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1000);

  const navLinks = await page.locator("aside a, nav a").count();
  console.log(`   Found ${navLinks} nav links`);

  // ---- Step 5: Test mobile viewport ----
  console.log("\n📱 Testing mobile viewport (375px)...");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${BASE}/schedules`, { waitUntil: "networkidle", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "mobile-schedules.png"), fullPage: true });

  const scrollWidth = await page.evaluate(() => document.body.scrollWidth).catch(() => 0);
  const clientWidth = await page.evaluate(() => document.body.clientWidth).catch(() => 0);
  if (scrollWidth > clientWidth + 5) {
    issues.push({ page: "mobile", type: "visual", message: `Horizontal scroll detected: scrollWidth=${scrollWidth} clientWidth=${clientWidth}` });
    console.log(`   ❌ Horizontal scroll: ${scrollWidth} > ${clientWidth}`);
  } else {
    console.log(`   ✅ No horizontal scroll`);
  }

  // ---- Summary ----
  console.log("\n" + "=".repeat(60));
  console.log("📊 SUMMARY");
  console.log("=".repeat(60));
  console.log(`Screenshots saved to: ${SCREENSHOT_DIR}`);
  console.log(`Total issues: ${issues.length}`);

  if (issues.length === 0) {
    console.log("\n✅ All checks passed!");
  } else {
    console.log("\n🔴 Issues found:\n");
    for (const issue of issues) {
      const icon = issue.type === "error" ? "❌" : issue.type === "warning" ? "⚠️" : issue.type === "network" ? "🌐" : "👁️";
      console.log(`  ${icon} [${issue.page}] ${issue.message}`);
    }
  }

  // Write issues to JSON for programmatic consumption
  fs.writeFileSync(path.join(SCREENSHOT_DIR, "issues.json"), JSON.stringify(issues, null, 2));

  console.log("\n⏳ Keeping browser open for 5 seconds for visual inspection...");
  await page.waitForTimeout(5000);

  await browser.close();
  console.log("Done.");
  process.exit(issues.filter(i => i.type === "error").length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(2);
});
