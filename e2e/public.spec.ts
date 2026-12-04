import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { quietMotion } from "./helpers";

test.beforeEach(async ({ page }) => {
  await quietMotion(page);
});

test("homepage navigation, contact, theme, and keyboard skip link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeAttached();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("main#content")).toBeFocused();

  await page.getByRole("link", { name: "Projects" }).first().click();
  await expect(page).toHaveURL(/\/projects/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/#contact");
  await expect(page.locator("#contact")).toBeVisible();
  await expect(page.locator('#contact a[href^="mailto:"]').first()).toBeVisible();

  const theme = page.getByRole("button", { name: /Switch to (dark|light) mode/ });
  await theme.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await theme.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("blog search and a published article", async ({ page }) => {
  await page.goto("/blog");
  await page.getByLabel("Search articles").fill("amazon");
  const article = page.getByRole("link", { name: /amazon/i }).first();
  await expect(article).toBeVisible();
  await article.click();
  await expect(page).toHaveURL(/\/blog\//);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("legacy PHP, database files, and backups are not public URLs", async ({ request }) => {
  const home = await request.get("/");
  expect(home.ok()).toBeTruthy();
  const csp = home.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).not.toContain("unsafe-eval");
  for (const path of [
    "/legacy/index.html",
    "/legacy/tools/invoice/index.php",
    "/legacy/tools/tempmail-config.php",
    "/tools/invoice/index.php",
    "/tools/tempmail-config.php",
    "/data/blog.db",
    "/blog.db",
    "/data/backups/blog.db",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }
});

test("privacy, terms, and an unknown URL", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/privacy/i);
  await page.goto("/terms");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/terms/i);
  const missing = await page.goto("/not-a-real-page-phase10");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("mobile menu opens and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools");
  const burger = page.locator(".nav-burger");
  await expect(burger).toBeVisible();
  await burger.click();
  await expect(burger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(burger).toHaveAttribute("aria-expanded", "false");
  await expect(burger).toBeFocused();
});

test("homepage has no serious axe violations in either theme", async ({ page }) => {
  await page.goto("/");
  const light = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(light.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([]);

  await page.getByRole("button", { name: /Switch to dark mode/ }).click();
  await page.waitForTimeout(800);
  const dark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(dark.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([]);
});
