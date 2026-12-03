import { test, expect } from "@playwright/test";
const user = { empcloudUserId: 7, empcloudOrgId: 1, role: "employee", firstName: "Test", lastName: "User", email: "test@example.com", orgName: "Test", performanceProfileId: null };
async function mockSession(page: import("@playwright/test").Page, active = true) {
  const state = { active, refreshes: 0, failure: 0 };
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    let data: unknown = { data: [], total: 0, page: 1, perPage: 20 };
    if (url.pathname.endsWith("/auth/refresh-token")) {
      state.refreshes++;
      const status = state.failure || (state.active ? 200 : 401);
      return route.fulfill({ status, json: status === 200 ? { success: true, data: { accessToken: "memory-only-token" } } : { success: false } });
    }
    if (url.pathname.endsWith("/auth/login")) { state.active = true; data = { user, tokens: { accessToken: "memory-only-token" } }; }
    else if (url.pathname.endsWith("/auth/logout")) { state.active = false; data = {}; }
    else if (url.pathname.endsWith("/auth/me")) data = user;
    else if (url.pathname.endsWith("/protected-test")) {
      return route.fulfill({ status: route.request().headers().authorization === "Bearer memory-only-token" ? 200 : 401, json: { success: true, data: {} } });
    }
    else if (url.pathname.endsWith("/unread-count")) data = { count: 0 };
    else if (url.pathname.includes("overview")) data = { pendingReviews: 0, totalGoals: 0, completedGoals: 0, goalCompletionRate: 0, feedbackCount: 0 };
    await route.fulfill({ json: { success: true, data, meta: { total: 0, page: 1, perPage: 20, totalPages: 0 } } });
  });
  return state;
}
async function session(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const path = "/src/lib/auth-store.ts";
    const { useAuthStore } = await import(/* @vite-ignore */ path);
    const state = useAuthStore.getState();
    return { authenticated: state.isAuthenticated, user: state.user, token: state.accessToken, stored: localStorage.getItem("access_token") };
  });
}
test("login and reload restore identity without browser token storage", async ({ page }) => {
  await mockSession(page, false);
  await page.goto("/login");
  await page.locator('input[type="email"]').fill("test@example.com");
  await page.locator('input[type="password"]').fill("Password123!");
  await page.locator('button[type="submit"]').click();
  await expect.poll(async () => (await session(page)).authenticated).toBe(true);
  expect((await session(page)).stored).toBeNull();
  await page.reload();
  await expect.poll(async () => (await session(page)).authenticated).toBe(true);
  expect((await session(page)).user.id).toBe(7);
  expect((await session(page)).stored).toBeNull();
});
test("purges legacy tokens and never trusts stored identity", async ({ page }) => {
  await mockSession(page, false);
  await page.addInitScript(() => { localStorage.setItem("access_token", "legacy-token"); localStorage.setItem("refresh_token", "legacy-refresh"); localStorage.setItem("user", JSON.stringify({ role: "super_admin" })); });
  await page.goto("/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  expect((await session(page)).authenticated).toBe(false);
  expect((await session(page)).stored).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("refresh_token"))).toBeNull();
});
test("allows retry when cookie restoration temporarily fails", async ({ page }) => {
  const state = await mockSession(page); state.failure = 503;
  await page.goto("/login");
  await expect(page.getByRole("alert")).toContainText("Unable to restore");
  state.failure = 0;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect.poll(async () => (await session(page)).authenticated).toBe(true);
});
test("shares refresh failures and does not resurrect a cleared session", async ({ page }) => {
  const state = await mockSession(page);
  await page.goto("/login");
  await expect.poll(async () => (await session(page)).authenticated).toBe(true);
  state.failure = 503;
  const before = state.refreshes;
  const results = await page.evaluate(async () => {
    const path = "/src/lib/session.ts"; const mod = await import(/* @vite-ignore */ path);
    const pending = [mod.refreshSession(), mod.refreshSession(), mod.refreshSession()];
    return (await Promise.allSettled(pending)).map((item) => item.status);
  });
  expect(results).toEqual(["rejected", "rejected", "rejected"]);
  expect(state.refreshes - before).toBe(1);
  state.failure = 0;
  const token = await page.evaluate(async () => {
    const path = "/src/lib/session.ts"; const mod = await import(/* @vite-ignore */ path);
    const pending = mod.refreshSession(); mod.setAccessToken(null);
    await pending.catch(() => {}); return mod.getAccessToken();
  });
  expect(token).toBeNull();
});
test("logout revokes the cookie session and clears memory", async ({ page }) => {
  const state = await mockSession(page);
  await page.goto("/login");
  await expect.poll(async () => (await session(page)).authenticated).toBe(true);
  await page.evaluate(async () => { const path = "/src/lib/auth-store.ts"; const mod = await import(/* @vite-ignore */ path); mod.useAuthStore.getState().logout(); });
  await expect(page.locator('input[type="email"]')).toBeVisible();
  expect(state.active).toBe(false);
  expect((await session(page)).stored).toBeNull();
});

test("renders stored letter XSS payloads as inert text", async ({ page }) => {
  await mockSession(page);
  const payload = '<img src=x onerror="window.xssExecuted=true"><script>window.xssExecuted=true</script>';
  await page.route("**/api/v1/letters/my?**", (route) => route.fulfill({ json: { success: true, data: {
    data: [{ id: "letter-1", type: "appraisal", content: payload, created_at: "2026-12-01T00:00:00Z", sent_at: null, cycle_id: null }],
    total: 1, page: 1, perPage: 20, totalPages: 1,
  } } }));
  await page.goto("/my/letters");
  await page.getByRole("button", { name: /Appraisal.*Appraisal/ }).click();
  await expect(page.locator(".whitespace-pre-wrap")).toHaveText(payload);
  await expect(page.locator('.whitespace-pre-wrap img, .whitespace-pre-wrap script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).xssExecuted)).toBeUndefined();
});
