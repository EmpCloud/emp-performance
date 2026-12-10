import { test, expect } from "@playwright/test";

test.use({ baseURL: "http://localhost:5177", viewport: { width: 1920, height: 1080 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(process.env.TEST_USER_EMAIL || "ananya@technova.in");
  await page.locator('input[type="password"]').fill(process.env.TEST_USER_PASSWORD || "Welcome@123");
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard");
});

test("dashboard retains real metrics, navigation and responsive layout", async ({ page }) => {
  await expect(page.locator(".perf-hero h1")).toContainText("Ananya");
  await expect(page.locator(".perf-primary-action")).toHaveAttribute("href", "/reviews/my");
  await expect(page.locator(".perf-metric")).toHaveCount(4);
  await expect(page.locator(".perf-actions a")).toHaveCount(6);
  await expect(page.locator(".perf-actions a").nth(1)).toHaveAttribute("href", "/my/goals");
  await expect(page.locator(".perf-metric [role=status]")).toHaveCount(0);
  await expect(page.locator(".perf-completion [role=progressbar]")).toBeVisible();
  await page.screenshot({ path: "test-results/performance-dashboard-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Dark theme", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator(".perf-hero")).toHaveCSS("background-color", "rgb(17, 30, 27)");
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/performance-dashboard-dark.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: "test-results/performance-dashboard-mobile.png", fullPage: false });
});

test("activity range filters real timestamps and zero completion stays zero", async ({ page }) => {
  await page.route("**/api/v1/analytics/overview", route => route.fulfill({ json: { success: true, data: { activeCycles: 0, pendingReviews: 0, pipCount: 0, feedbackCount: 0, totalGoals: 0, completedGoals: 0, goalCompletionRate: 0 } } }));
  const recent = new Date().toISOString();
  const old = new Date(Date.now() - 20 * 86400000).toISOString();
  await page.route("**/api/v1/goals?*", route => route.fulfill({ json: { success: true, data: { data: [{ id: "new", title: "Current goal", status: "not_started", created_at: recent }, { id: "old", title: "Earlier goal", status: "completed", created_at: old }], total: 2 } } }));
  await page.route("**/api/v1/notifications/feed?*", route => route.fulfill({ json: { success: true, data: { data: [], total: 0 } } }));
  await page.reload();
  await expect(page.locator(".perf-completion [role=progressbar]")).toHaveAttribute("aria-valuenow", "0");
  await expect(page.getByText("Earlier goal", { exact: true })).toBeVisible();
  await page.locator("#dashboard-activity-range").selectOption("7");
  await expect(page.getByText("Earlier goal", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Current goal", { exact: true })).toBeVisible();
});

test("compact layout distinguishes recent statuses from total goals", async ({ page }) => {
  await page.route("**/api/v1/analytics/overview", route => route.fulfill({ json: { success: true, data: { activeCycles: 2, pendingReviews: 1, pipCount: 0, feedbackCount: 19, totalGoals: 18, completedGoals: 1, goalCompletionRate: 6 } } }));
  await page.route("**/api/v1/goals?*", route => route.fulfill({ json: { success: true, data: { data: [{ id: "goal", title: "Earlier goal", status: "completed", created_at: "2020-01-01T00:00:00Z" }], total: 18 } } }));
  await page.route("**/api/v1/notifications/feed?*", route => route.fulfill({ json: { success: true, data: { data: [], total: 0 } } }));
  await page.reload();
  await expect(page.locator(".perf-sample-explanation")).toContainText("all 18 goals");
  await expect(page.getByText("Recently updated goals: 1", { exact: true })).toBeVisible();
  await expect(page.locator(".perf-activity-empty")).toBeVisible();
  expect((await page.locator(".perf-hero").boundingBox())!.height).toBeLessThan(145);
  expect((await page.locator(".perf-activity-panel").boundingBox())!.height).toBeLessThan(240);
  await page.screenshot({ path: "test-results/performance-dashboard-compact.png", fullPage: true });
});
