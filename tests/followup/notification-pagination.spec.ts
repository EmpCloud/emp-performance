import { expect, test, type Page } from "@playwright/test";
import { mockShell, notification } from "./fixtures";

async function mockPaginatedNotifications(page: Page) {
  const state = await mockShell(page);
  state.notifications = Array.from({ length: 21 }, (_, index) => notification({
    id: `11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`,
    title: `Notification ${index + 1}`,
    link: null,
  }));
  const feed = {
    requests: [] as { page: number; unreadOnly: boolean }[],
    fail: false,
    beforeRequest: undefined as undefined | ((requestedPage: number) => Promise<void>),
  };
  // Override only notification operations: all other requests remain mocked by
  // mockShell. Model the server's filtering, pagination, and shrinking totals.
  await page.route("**/api/v1/notifications/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    if (path === "/notifications/feed") {
      const requestedPage = Number(url.searchParams.get("page") ?? 1);
      const perPage = Number(url.searchParams.get("perPage") ?? 20);
      const unreadOnly = url.searchParams.get("unreadOnly") === "true";
      feed.requests.push({ page: requestedPage, unreadOnly });
      await feed.beforeRequest?.(requestedPage);
      if (feed.fail) {
        return route.fulfill({ status: 503, json: { success: false, error: { code: "UNAVAILABLE", message: "Test feed unavailable" } } });
      }
      const items = state.notifications.filter(item => !unreadOnly || !item.is_read);
      return route.fulfill({ json: { success: true, data: {
        data: items.slice((requestedPage - 1) * perPage, requestedPage * perPage),
        page: requestedPage, perPage, total: items.length, totalPages: Math.ceil(items.length / perPage),
      } } });
    }
    if (request.method() === "DELETE") {
      state.notifications = state.notifications.filter(item => path !== `/notifications/${item.id}`);
      return route.fulfill({ json: { success: true, data: { message: "Deleted" } } });
    }
    return route.fallback();
  });
  return { state, feed };
}

async function openSecondPage(page: Page, unreadOnly = false) {
  await page.goto("/notifications");
  if (unreadOnly) await page.getByRole("button", { name: "Unread", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2 (21 total)", { exact: true })).toBeVisible();
  await expect(page.getByText("Notification 21", { exact: true })).toBeVisible();
}

test("deleting the last notification on page two returns to the remaining twenty", async ({ page }) => {
  const { state, feed } = await mockPaginatedNotifications(page);
  await openSecondPage(page);
  await page.getByTitle("Delete", { exact: true }).click();

  await expect(page.getByText("Notification 1", { exact: true })).toBeVisible();
  await expect(page.getByTitle("Delete", { exact: true })).toHaveCount(20);
  await expect(page.getByText("No notifications.", { exact: true })).toHaveCount(0);
  expect(state.notifications).toHaveLength(20);
  expect(feed.requests.at(-1)).toEqual({ page: 1, unreadOnly: false });
});

test("marking the last unread item on page two returns within the Unread filter", async ({ page }) => {
  const { state, feed } = await mockPaginatedNotifications(page);
  state.notifications.unshift(notification({ id: "already-read", title: "Already read", is_read: true }));
  await openSecondPage(page, true);
  await page.getByTitle("Mark as read", { exact: true }).click();

  await expect(page.getByText("Notification 1", { exact: true })).toBeVisible();
  await expect(page.getByTitle("Mark as read", { exact: true })).toHaveCount(20);
  await expect(page.getByText("Notification 21", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Already read", { exact: true })).toHaveCount(0);
  expect(feed.requests.at(-1)).toEqual({ page: 1, unreadOnly: true });
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByText("Already read", { exact: true })).toBeVisible();
  await expect(page.getByText("Page 1 of 2 (22 total)", { exact: true })).toBeVisible();
});

test("marking all unread notifications read resets an empty result to page one", async ({ page }) => {
  const { feed } = await mockPaginatedNotifications(page);
  await openSecondPage(page, true);
  await page.getByRole("button", { name: "Mark all read", exact: true }).click();
  await expect(page.getByText("No notifications.", { exact: true })).toBeVisible();
  await expect.poll(() => feed.requests.at(-1)).toEqual({ page: 1, unreadOnly: true });

  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByText("Notification 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Page 1 of 2 (21 total)", { exact: true })).toBeVisible();
});

test("a fresh response after an external deletion clamps the current page", async ({ page }) => {
  await page.clock.install();
  const { state, feed } = await mockPaginatedNotifications(page);
  await openSecondPage(page);
  state.notifications.pop();
  // The page query uses the app's five-minute freshness window. Returning to
  // the visible app after that window refetches changes made elsewhere.
  await page.clock.fastForward(6 * 60_000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

  await expect(page.getByText("Notification 1", { exact: true })).toBeVisible();
  await expect(page.getByTitle("Delete", { exact: true })).toHaveCount(20);
  expect(feed.requests.at(-1)).toEqual({ page: 1, unreadOnly: false });
});

test("loading the next page does not reset to page one before its response", async ({ page }) => {
  const { feed } = await mockPaginatedNotifications(page);
  let release!: () => void;
  const responseGate = new Promise<void>(resolve => { release = resolve; });
  feed.beforeRequest = requestedPage => requestedPage === 2 ? responseGate : Promise.resolve();
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect.poll(() => feed.requests.some(request => request.page === 2)).toBe(true);
  await expect(page.locator("main svg.animate-spin")).toBeVisible();
  expect(feed.requests.filter(request => request.page === 1)).toHaveLength(1);
  await expect(page.getByText("No notifications.", { exact: true })).toHaveCount(0);

  release();
  await expect(page.getByText("Notification 21", { exact: true })).toBeVisible();
  await expect(page.getByText("Page 2 of 2 (21 total)", { exact: true })).toBeVisible();
});

test("a failed refresh keeps the current page until a successful response confirms shrinkage", async ({ page }) => {
  const { feed } = await mockPaginatedNotifications(page);
  await openSecondPage(page);
  feed.fail = true;
  await page.getByTitle("Delete", { exact: true }).click();
  await expect(page.getByText("Failed to load notifications.", { exact: true })).toBeVisible();
  expect(feed.requests.filter(request => request.page === 1)).toHaveLength(1);
  await expect(page.getByText("Page 2 of 2 (21 total)", { exact: true })).toBeVisible();

  feed.fail = false;
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("Notification 1", { exact: true })).toBeVisible();
  await expect(page.getByTitle("Delete", { exact: true })).toHaveCount(20);
  expect(feed.requests.at(-1)).toEqual({ page: 1, unreadOnly: false });
});
