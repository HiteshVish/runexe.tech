import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { quietMotion } from "./helpers";

test.beforeEach(async ({ page }) => {
  await quietMotion(page);
});

test("admin login, mocked AI draft, edit, publish, delete, and logout", async ({ page }) => {
  test.info().annotations.push({
    type: "mock",
    description: "AI generation returns a local draft. Gemini and Cloudflare are not called. The database is /tmp/runexe-phase10-e2e.",
  });
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("e2e-admin@example.com");
  await page.getByLabel("Password").fill("e2e-admin-pass-12");
  await page.getByRole("button", { name: "Sign in to dashboard" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  const signedIn = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(signedIn.violations.filter((item) => item.impact === "serious" || item.impact === "critical")).toEqual([]);

  await page.getByLabel("What should this post be about?").fill("Phase 10 isolated draft");
  await page.getByRole("button", { name: "Generate researched draft" }).click();
  await expect(page).toHaveURL(/\/admin\/posts\/e2e-draft-\d+\/edit/, { timeout: 30_000 });

  const title = page
    .locator(".adm-card", { has: page.getByRole("heading", { name: "Metadata" }) })
    .locator("input")
    .first();
  await title.fill("Phase 10 published draft");
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const row = page.locator("tr", { hasText: "Phase 10 published draft" });
  await expect(row).toBeVisible();

  page.once("dialog", (dialog) => void dialog.accept());
  await row.getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);

  const loggedOut = page.waitForResponse(
    (response) => response.url().includes("/api/admin/logout") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Log out" }).click();
  expect((await loggedOut).status()).toBe(200);
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});
