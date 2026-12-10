import { test, expect } from "@playwright/test";

test("login does not request the dashboard layout", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  expect(requests.some((url) => url.includes("DashboardLayout"))).toBe(false);
  await page.goto("/dashboard");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  expect(requests.some((url) => url.includes("DashboardLayout"))).toBe(true);
});

// Loading tests model a signed-out visitor without contacting a real backend.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/refresh-token", (route) => route.fulfill({ status: 401, json: { success: false } }));
});
