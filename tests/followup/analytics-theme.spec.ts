import { expect, test } from "@playwright/test";
import { mockShell } from "./fixtures";

for (const theme of ["light", "dark"]) {
  test(`9-box cells and integration headings remain readable in ${theme} mode`, async ({ page }) => {
    await mockShell(page);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.route("**/api/v1/review-cycles?*", (route) => route.fulfill({ json: {
      success: true, data: { data: [{ id: "cycle-1", name: "Test cycle", status: "completed" }], total: 1 },
    } }));
    await page.route("**/api/v1/analytics/nine-box?*", (route) => route.fulfill({ json: {
      success: true, data: { totalEmployees: 1, boxes: {
        Star: { count: 1, employees: [{ id: 7, name: "Test Employee", department: "Engineering", rating: 4.5, potential: 5 }] },
      } },
    } }));
    await page.route("**/api/v1/analytics/potential-assessments?*", (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.route("**/api/v1/users?*", (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.goto("/analytics/nine-box");
    await page.getByRole("combobox", { name: "Review cycle" }).selectOption("cycle-1");
    const cells = page.locator(".nine-box-cell");
    await expect(cells).toHaveCount(9);
    // Check actual computed colors, including hover, because global dark
    // overrides can defeat otherwise-correct component utility classes.
    const checkContrast = async () => {
      const ratios = await cells.evaluateAll((elements) => {
        const luminance = (color: string) => {
          const rgb = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((v) => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        };
        return elements.map((cell) => {
          const bg = luminance(getComputedStyle(cell).backgroundColor);
          const fg = luminance(getComputedStyle(cell.firstElementChild!).color);
          return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
        });
      });
      for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
    };
    await checkContrast();
    await cells.first().hover();
    await checkContrast();
    await page.getByRole("button", { name: /Star/ }).click();
    await expect(page.getByRole("cell", { name: "4.5", exact: true })).toBeVisible();

    await page.route("**/api/v1/integrations/outbox**", (route) => route.fulfill({ status: 500, json: {
      success: false, requestId: "test-request-id", error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" },
    } }));
    await page.goto("/settings/integration-operations");
    const heading = page.getByRole("heading", { name: "Delivery events" });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS("color", theme === "dark" ? "rgb(249, 250, 251)" : "rgb(3, 7, 18)");
    await expect(page.getByText("Unable to load integration health counters. (test-request-id)", { exact: true })).toBeVisible();
    await expect(page.getByText("Unable to load integration delivery events. (test-request-id)", { exact: true })).toBeVisible();
  });
}

test("a failed grid request shows a retry instead of zero employees", async ({ page }) => {
  await mockShell(page);
  await page.route("**/api/v1/review-cycles?*", (route) => route.fulfill({ json: {
    success: true, data: { data: [{ id: "cycle-1", name: "Test cycle", status: "completed" }], total: 1 },
  } }));
  let failed = true;
  await page.route("**/api/v1/analytics/nine-box?*", (route) => route.fulfill(failed ? {
    status: 500, json: { success: false, error: { message: "Unavailable" } },
  } : { json: { success: true, data: { totalEmployees: 0, boxes: {} } } }));
  await page.route("**/api/v1/analytics/potential-assessments?*", (route) => route.fulfill({ json: { success: true, data: [] } }));
  await page.route("**/api/v1/users?*", (route) => route.fulfill({ json: { success: true, data: [] } }));
  await page.goto("/analytics/nine-box");
  await page.getByRole("combobox", { name: "Review cycle" }).selectOption("cycle-1");
  await expect(page.getByRole("alert")).toContainText("Unable to load the 9-box grid.", { timeout: 20000 });
  await expect(page.locator(".nine-box-cell")).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".nine-box-cell")).toHaveCount(9);
  await expect(page.getByText(/No employees mapped for this cycle/)).toBeVisible();
});
