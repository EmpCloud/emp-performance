import { test, expect } from "@playwright/test";
import { mockShell } from "./fixtures";

const meeting = (id: string, status: string, date: string) => ({ id, status, title: `Conversation ${id}`, manager_id: 9, manager_name: "Taylor Morgan", employee_id: 7, scheduled_at: date, duration_minutes: 30 });
test("meeting groups describe status and each link retains date, time and duration", async ({ page }) => {
  await mockShell(page);
  await page.route("**/api/v1/meetings?*", route => route.fulfill({ json: { success: true, data: { data: [meeting("old", "scheduled", "2020-01-01T10:00:00Z"), meeting("done", "completed", "2099-12-31T10:00:00Z"), meeting("cancel", "cancelled", "2020-01-01T10:00:00Z")], total: 3, page: 1, totalPages: 1 } } }));
  await page.goto("/my/one-on-ones");
  const open = page.getByRole("region", { name: "Open meetings (1)", exact: true });
  const history = page.getByRole("region", { name: "Meeting history (2)", exact: true });
  await expect(open.getByText("Conversation old", { exact: true })).toBeVisible();
  await expect(history.getByText("Conversation done", { exact: true })).toBeVisible();
  await expect(history.locator(".meeting-status.cancelled")).toHaveText("Cancelled");
  await expect(open.locator(".meeting-duration")).toHaveText("30 min");
  await expect(open.getByRole("link")).toHaveAttribute("href", "/my/one-on-ones/old");
  await expect(open.locator(".meeting-schedule")).toContainText("2020");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("meeting request fields are labelled and submit the selected details", async ({ page }) => {
  await mockShell(page);
  await page.route("**/api/v1/users", route => route.fulfill({ json: { success: true, data: [{ id: 9, full_name: "Taylor Morgan", email: "taylor@example.test" }] } }));
  await page.route("**/api/v1/meetings?*", route => route.fulfill({ json: { success: true, data: { data: [], total: 0, page: 1, totalPages: 0 } } }));
  let payload: any;
  await page.route("**/api/v1/meetings/request", async route => {
    payload = route.request().postDataJSON();
    await route.fulfill({ json: { success: true, data: { id: "new" } } });
  });
  await page.goto("/my/one-on-ones");
  const toggle = page.locator(".meeting-request-button");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.getByLabel("Manager", { exact: false }).selectOption("9");
  await page.getByLabel("Topic / Title", { exact: true }).fill("Career development");
  await page.getByLabel("Date", { exact: false }).fill("2099-12-10");
  await page.getByLabel("Time", { exact: true }).fill("14:30");
  await page.getByLabel("Duration (min)", { exact: true }).selectOption("45");
  await page.getByRole("button", { name: "Send Request", exact: true }).click();
  await expect.poll(() => payload?.title).toBe("Career development");
  expect(payload.manager_id).toBe(9);
  expect(payload.duration_minutes).toBe(45);
  expect(new Date(payload.scheduled_at).getTime()).toBe(new Date("2099-12-10T14:30:00").getTime());
  await expect(page.getByRole("form", { name: "Request 1-on-1" })).toHaveCount(0);
});
