import { expect, test, type Page } from "@playwright/test";
import { mockShell } from "./fixtures";

function review(index: number, status: "pending" | "draft" | "submitted" = "submitted") {
  return {
    id: `review-${index}`,
    reviewer_id: 7,
    employee_id: 1000 + index,
    type: "manager",
    status,
    overall_rating: null,
    created_at: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
    submitted_at: null,
  };
}

async function mockReviews(page: Page, options: {
  assigned?: ReturnType<typeof review>[];
  aboutMe?: ReturnType<typeof review>[];
  summaryGate?: Promise<void>;
  failedStatus?: string;
} = {}) {
  await mockShell(page);
  const requests: URLSearchParams[] = [];
  await page.route("**/api/v1/reviews?*", async route => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const status = params.get("status");
    if (status) {
      await options.summaryGate;
      if (status === options.failedStatus) {
        return route.fulfill({
          status: 503,
          json: { success: false, error: { code: "UNAVAILABLE", message: "Summary unavailable" } },
        });
      }
    }
    const isAssigned = params.get("reviewer_id") === "7";
    const source = isAssigned ? options.assigned ?? [] : options.aboutMe ?? [];
    const items = status ? source.filter(item => item.status === status) : source;
    const pageNumber = Number(params.get("page") ?? 1);
    const perPage = Number(params.get("perPage") ?? 20);
    return route.fulfill({
      json: {
        success: true,
        data: {
          data: items.slice((pageNumber - 1) * perPage, pageNumber * perPage),
          page: pageNumber,
          perPage,
          total: items.length,
          totalPages: Math.ceil(items.length / perPage),
        },
      },
    });
  });
  return requests;
}

test("both review lists paginate independently and retain the global pending and draft count", async ({ page }) => {
  const assigned = Array.from({ length: 55 }, (_, i) =>
    review(i + 1, i < 50 ? "submitted" : i < 53 ? "pending" : "draft"),
  );
  const aboutMe = Array.from({ length: 51 }, (_, i) => ({
    ...review(i + 1), id: `about-me-${i + 1}`, employee_id: 7, reviewer_id: 2000 + i,
  }));
  const requests = await mockReviews(page, { assigned, aboutMe });
  await page.goto("/my/reviews");

  const toComplete = page.getByRole("region", { name: "Reviews to Complete" });
  const aboutMeRegion = page.getByRole("region", { name: "Reviews About Me" });
  const summary = page.getByRole("status").filter({ hasText: "You have 5 reviews to complete." });
  await expect(summary).toBeVisible();
  await expect(toComplete.getByRole("link")).toHaveCount(50);
  await expect(toComplete.getByText("Page 1 of 2 (55 total)")).toBeVisible();
  await expect(aboutMeRegion.getByText("Page 1 of 2 (51 total)")).toBeVisible();
  await expect(toComplete.locator('a[href="/reviews/review-51/edit"]')).toHaveCount(0);

  await toComplete.getByRole("button", { name: "Next", exact: true }).click();
  await expect(toComplete.locator('a[href="/reviews/review-51/edit"]')).toBeVisible();
  await expect(toComplete.getByRole("link")).toHaveCount(5);
  await expect(toComplete.getByText("Page 2 of 2 (55 total)")).toBeVisible();
  await expect(aboutMeRegion.getByText("Page 1 of 2 (51 total)")).toBeVisible();
  await expect(summary).toBeVisible();

  await aboutMeRegion.getByRole("button", { name: "Next", exact: true }).click();
  await expect(aboutMeRegion.getByText("by Reviewer #2050", { exact: true })).toBeVisible();
  await expect(aboutMeRegion.getByText("by Reviewer #2000", { exact: true })).toHaveCount(0);
  await expect(aboutMeRegion.getByText("Page 2 of 2 (51 total)")).toBeVisible();
  await expect(toComplete.getByText("Page 2 of 2 (55 total)")).toBeVisible();
  await expect(summary).toBeVisible();

  await toComplete.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(toComplete.getByText("Page 1 of 2 (55 total)")).toBeVisible();
  await expect(aboutMeRegion.getByText("Page 2 of 2 (51 total)")).toBeVisible();
  await expect(summary).toBeVisible();
  expect(requests.filter(params => params.has("status")).map(params => ({
    reviewer: params.get("reviewer_id"), status: params.get("status"), perPage: params.get("perPage"),
  }))).toEqual(expect.arrayContaining([
    { reviewer: "7", status: "pending", perPage: "1" },
    { reviewer: "7", status: "draft", perPage: "1" },
  ]));
  expect(requests.every(params => Number(params.get("perPage")) <= 50)).toBe(true);
});

test("the header waits for a successful summary before reporting all caught up", async ({ page }) => {
  let releaseSummary!: () => void;
  const summaryGate = new Promise<void>(resolve => { releaseSummary = resolve; });
  await mockReviews(page, { assigned: [review(1)], summaryGate });
  await page.goto("/my/reviews");
  try {
    await expect(page.locator('a[href="/reviews/review-1"]')).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Loading…" })).toBeVisible();
    await expect(page.getByText("You are all caught up!", { exact: true })).toHaveCount(0);
  } finally {
    releaseSummary();
  }
  await expect(page.getByRole("status").filter({ hasText: "You are all caught up!" })).toBeVisible();
});

test("both review lists recover when a refreshed total removes their current page", async ({ page }) => {
  await page.clock.install();
  const assigned = Array.from({ length: 51 }, (_, i) => review(i + 1, i === 50 ? "pending" : "submitted"));
  const aboutMe = Array.from({ length: 51 }, (_, i) => ({
    ...review(i + 1), id: `about-me-${i + 1}`, employee_id: 7, reviewer_id: 2000 + i,
  }));
  const requests = await mockReviews(page, { assigned, aboutMe });
  await page.goto("/my/reviews");
  const toComplete = page.getByRole("region", { name: "Reviews to Complete" });
  const aboutMeRegion = page.getByRole("region", { name: "Reviews About Me" });
  await toComplete.getByRole("button", { name: "Next", exact: true }).click();
  await aboutMeRegion.getByRole("button", { name: "Next", exact: true }).click();
  await expect(toComplete.getByText("Page 2 of 2 (51 total)")).toBeVisible();
  await expect(aboutMeRegion.getByText("Page 2 of 2 (51 total)")).toBeVisible();

  assigned.pop();
  aboutMe.pop();
  await page.clock.fastForward(6 * 60_000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(toComplete.locator('a[href="/reviews/review-1"]')).toBeVisible();
  await expect(toComplete.getByRole("link")).toHaveCount(50);
  await expect(aboutMeRegion.getByText("by Reviewer #2000", { exact: true })).toBeVisible();
  await expect(toComplete.getByText("No reviews assigned to you.", { exact: true })).toHaveCount(0);
  await expect(aboutMeRegion.getByText("No reviews about you yet.", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "You are all caught up!" })).toBeVisible();
  expect(requests.filter(params => params.has("reviewer_id") && !params.has("status")).at(-1)?.get("page")).toBe("1");
  expect(requests.filter(params => params.has("employee_id")).at(-1)?.get("page")).toBe("1");
});

for (const failedStatus of ["pending", "draft"]) {
  test(`a failed ${failedStatus} summary does not report all caught up or a partial count`, async ({ page }) => {
    await mockReviews(page, {
      assigned: [review(1, "pending"), review(2, "draft")],
      failedStatus,
    });
    await page.goto("/my/reviews");
    await expect(page.locator('a[href="/reviews/review-1/edit"]')).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "Failed to load reviews. Please try again later." })).toBeVisible();
    await expect(page.getByText("You are all caught up!", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/You have \d+ reviews? to complete\./)).toHaveCount(0);
  });
}

test("saving and submitting a review refreshes both lists, their summary, and the dashboard count", async ({ page }) => {
  const item = { ...review(1, "pending"), employee_id: 7, type: "self" };
  const requests = await mockReviews(page, { assigned: [item], aboutMe: [item] });
  let saved = 0;
  let submitted = 0;
  let overviewRequests = 0;
  let summary = "An assessment ready to complete.";
  await page.route("**/api/v1/analytics/my-overview", async route => {
    overviewRequests++;
    await route.fulfill({ json: { success: true, data: {
      activeCycles: 0, pendingReviews: item.status === "submitted" ? 0 : 1,
      goalCompletionRate: 0, pipCount: 0, feedbackCount: 0, totalGoals: 0, completedGoals: 0,
    } } });
  });
  await page.route("**/api/v1/review-cycles/cycle-1", route =>
    route.fulfill({ json: { success: true, data: { id: "cycle-1", framework_id: null } } }),
  );
  await page.route("**/api/v1/reviews/review-1**", async route => {
    const request = route.request();
    if (request.method() === "PUT") {
      saved++;
      item.status = "draft";
      summary = request.postDataJSON().summary;
    } else if (request.method() === "POST" && request.url().endsWith("/submit")) {
      submitted++;
      item.status = "submitted";
      summary = request.postDataJSON().summary;
    }
    await route.fulfill({ json: { success: true, data: {
      ...item, cycle_id: "cycle-1", competency_ratings: [], overall_rating: 4, summary,
    } } });
  });

  await page.goto("/dashboard");
  const pendingCard = page.locator('a[href="/reviews/my"]').filter({ hasText: "My Pending Reviews" });
  await expect(pendingCard.getByText("1", { exact: true })).toBeVisible();
  await pendingCard.click();
  const toComplete = page.getByRole("region", { name: "Reviews to Complete" });
  const aboutMe = page.getByRole("region", { name: "Reviews About Me" });
  await expect(page.getByRole("status").filter({ hasText: "You have 1 review to complete." })).toBeVisible();
  await expect(aboutMe.getByText("Pending", { exact: true })).toBeVisible();
  await toComplete.locator('a[href="/reviews/review-1/edit"]').click();
  await page.getByPlaceholder("Provide an overall summary of the performance...").fill("Updated assessment.");
  await page.getByRole("button", { name: "Save Draft", exact: true }).click();
  await expect.poll(() => saved).toBe(1);
  await expect(page.getByRole("button", { name: "Save Draft", exact: true })).toBeEnabled();
  await page.goBack();
  await expect(toComplete.getByText("Draft", { exact: true })).toBeVisible();
  await expect(aboutMe.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "You have 1 review to complete." })).toBeVisible();
  await expect.poll(() => requests.filter(params => params.has("status")).length).toBe(4);

  await toComplete.locator('a[href="/reviews/review-1/edit"]').click();
  await page.getByRole("button", { name: "Submit Review", exact: true }).click();
  await expect.poll(() => submitted).toBe(1);
  await expect(page).toHaveURL(/\/reviews\/my$/);
  await expect(page.getByRole("status").filter({ hasText: "You are all caught up!" })).toBeVisible();
  await expect(toComplete.getByText("Submitted", { exact: true })).toBeVisible();
  await expect(aboutMe.getByText("Submitted", { exact: true })).toBeVisible();
  await expect(toComplete.locator('a[href="/reviews/review-1"]')).toBeVisible();
  await expect(toComplete.locator('a[href="/reviews/review-1/edit"]')).toHaveCount(0);

  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(pendingCard.getByText("0", { exact: true })).toBeVisible();
  expect(overviewRequests).toBe(2);
});
