import { expect, test } from "@playwright/test";
import { mockShell, notification } from "./fixtures";

test("a failed mark-read action shows feedback and can be retried", async ({ page }) => {
  const state = await mockShell(page);
  state.notifications.push(notification({ link: null }));
  state.failMarkRead = true;
  await page.goto("/notifications");
  const markRead = page.getByRole("button", { name: "Mark as read", exact: true });
  await markRead.click();
  await expect(page.getByText("Could not mark this notification as read. Please try again.", { exact: true })).toBeVisible();
  expect(state.notifications[0].is_read).toBe(false);
  await expect(markRead).toBeEnabled();
  state.failMarkRead = false;
  await markRead.click();
  await expect(markRead).toHaveCount(0);
  expect(state.notifications[0].is_read).toBe(true);
});

test("a failed mark-all action shows feedback and can be retried", async ({ page }) => {
  const state = await mockShell(page);
  state.notifications.push(notification({ link: null }));
  state.failMarkAll = true;
  await page.goto("/notifications");
  const markAll = page.getByRole("button", { name: "Mark all read", exact: true });
  await markAll.click();
  await expect(page.getByText("Could not mark all notifications as read. Please try again.", { exact: true })).toBeVisible();
  expect(state.notifications[0].is_read).toBe(false);
  await expect(markAll).toBeEnabled();
  state.failMarkAll = false;
  await markAll.click();
  await expect(page.getByText("All notifications marked as read", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark as read", exact: true })).toHaveCount(0);
  expect(state.notifications[0].is_read).toBe(true);
});

test("a failed delete action preserves the notification and can be retried", async ({ page }) => {
  const state = await mockShell(page);
  state.notifications.push(notification({ link: null }));
  state.failDelete = true;
  await page.goto("/notifications");
  const remove = page.getByRole("button", { name: "Delete", exact: true });
  await remove.click();
  await expect(page.getByText("Could not delete this notification. Please try again.", { exact: true })).toBeVisible();
  await expect(page.getByText("Your review is ready", { exact: true })).toBeVisible();
  expect(state.notifications).toHaveLength(1);
  state.failDelete = false;
  await remove.click();
  await expect(page.getByText("No notifications.", { exact: true })).toBeVisible();
  expect(state.notifications).toHaveLength(0);
});

test("opening a notification still navigates and reports a failed read update", async ({ page }) => {
  const state = await mockShell(page);
  state.notifications.push(notification({ link: "/dashboard" }));
  state.failMarkRead = true;
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/notifications");
  await page.getByRole("button", { name: /Your review is ready/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Could not mark this notification as read. Please try again.", { exact: true })).toBeVisible();
  expect(state.notifications[0].is_read).toBe(false);
  expect(errors).toEqual([]);
});
