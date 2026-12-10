import { test, expect } from "@playwright/test";
test.use({ baseURL: "http://localhost:5177", viewport: { width: 1920, height: 1080 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(process.env.TEST_USER_EMAIL || "ananya@technova.in");
  await page.locator('input[type="password"]').fill(process.env.TEST_USER_PASSWORD || "Welcome@123");
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard");
});
test("live reviews retain edit actions and fit desktop, dark and mobile", async ({ page }) => {
  await page.goto("/my/reviews");
  await expect(page.locator(".reviews-heading h1")).toHaveText("My Reviews");
  await expect(page.locator(".review-row").first()).toBeVisible();
  await expect(page.locator(".review-reference").first()).toBeVisible();
  await expect(page.locator(".review-action").first()).toHaveAttribute("href", /\/reviews\/[^/]+\/edit$/);
  await expect(page.locator(".reviews-workspace")).not.toContainText("myReviews.");
  await page.screenshot({ path: "test-results/my-reviews-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Dark theme", exact: true }).click();
  await expect(page.locator(".reviews-panel")).toHaveCSS("background-color", "rgb(17, 30, 27)");
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/my-reviews-dark.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.locator(".review-action").first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator(".review-action").first()).toBeFocused();
  await expect(page.locator(".review-action").first()).toHaveCSS("outline-style", "solid");
  await page.screenshot({ path: "test-results/my-reviews-mobile.png", fullPage: true });
});
test("server filters, pagination, URL state and anonymous reviews stay correct", async ({ page }) => {
  const row = (id: string, status: string) => ({ id, cycle_id: "cycle-abcdef12", employee_id: 12, reviewer_id: null, reviewer_anonymous: true, type: "peer", status, overall_rating: status === "submitted" ? 4 : null, created_at: "2026-11-02T12:00:00Z", submitted_at: null });
  await page.route("**/api/v1/reviews?*", async route => {
    const query = new URL(route.request().url()).searchParams;
    const status = query.get("status") || "submitted";
    const current = Number(query.get("page") || 1);
    const total = query.get("employee_id") ? 1 : status === "pending" ? 11 : status === "draft" ? 2 : 1;
    await route.fulfill({ json: { success: true, data: { data: [row(status + current, status)], page: current, perPage: Number(query.get("perPage")), total, totalPages: query.get("perPage") === "1" ? total : Math.ceil(total / 10) } } });
  });
  await page.goto("/my/reviews");
  await expect(page.locator(".reviews-heading")).toContainText("13 reviews to complete");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator(".review-action")).toHaveAttribute("href", "/reviews/pending2/edit");
  await page.locator(".reviews-summary-card.draft").click();
  await expect(page).toHaveURL(/status=draft/);
  await expect(page.locator(".review-action")).toHaveText("Continue review");
  await page.reload();
  await expect(page.locator(".reviews-filter select")).toHaveValue("draft");
  await page.locator(".reviews-summary-card.submitted").click();
  await expect(page.locator(".review-action")).toHaveAttribute("href", "/reviews/submitted1");
  await expect(page.locator(".review-rating")).toHaveText("4/5");
  await page.getByRole("button", { name: "Reviews About Me", exact: true }).click();
  await expect(page.locator(".review-identity")).toContainText("by Anonymous peer");
  await expect(page.locator(".review-action")).toHaveCount(0);
  await expect(page.locator(".review-identity")).not.toContainText("Reviewer #");
});
test("failed review requests retry without losing filters", async ({ page }) => {
  let fail = true;
  await page.route("**/api/v1/reviews?*", async route => {
    if (fail) return route.fulfill({ status: 500, json: { success: false } });
    await route.fulfill({ json: { success: true, data: { data: [], total: 0, page: 1, perPage: 10, totalPages: 0 } } });
  });
  await page.goto("/my/reviews?status=draft");
  await expect(page.locator(".reviews-empty[role=alert]")).toBeVisible();
  fail = false;
  await page.locator(".reviews-empty").getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".reviews-empty h3")).toHaveText("No reviews in this view");
  await expect(page.locator(".reviews-filter select")).toHaveValue("draft");
  await page.getByRole("button", { name: "Show all reviews", exact: true }).click();
  await expect(page).toHaveURL(/status=all/);
});

