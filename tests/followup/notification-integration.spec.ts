import { expect, test } from "@playwright/test";
import { mockShell, notification } from "./fixtures";

for (const { width, height, rtl } of [
  { width: 320, height: 240, rtl: false },
  { width: 640, height: 320, rtl: true },
]) {
  test(`notification errors stay reachable at ${width}x${height} ${rtl ? "RTL" : "LTR"}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = await mockShell(page);
    state.notifications.push(notification());
    state.failPreview = true;
    state.failUnread = true;
    await page.goto("/dashboard");
    if (rtl) {
      await page.locator("button:has(svg.lucide-globe)").click();
      await page.getByRole("menu").locator('[lang="ar"]').click();
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    }
    await page.getByRole("button", { name: "Notifications (unread count unavailable)", exact: true }).click();
    await expect(page.getByText("Unable to load notifications.", { exact: true })).toBeVisible();

    const footer = page.getByRole("button", { name: "View all", exact: true });
    const bounds = await footer.locator("..").boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
    await expect(footer).toBeInViewport({ ratio: 1 });

    const retryCount = page.getByRole("button", { name: "Retry unread count", exact: true });
    await retryCount.scrollIntoViewIfNeeded();
    await expect(retryCount).toBeInViewport({ ratio: 1 });
    state.failUnread = false;
    await retryCount.click();
    await expect(page.getByText("Unread count unavailable.", { exact: true })).toHaveCount(0);

    state.failPreview = false;
    const retryFeed = page.getByRole("button", { name: "Retry notifications", exact: true });
    await retryFeed.scrollIntoViewIfNeeded();
    await retryFeed.click();
    await expect(page.getByRole("button", { name: /Your review is ready/ })).toBeVisible();
    await expect(footer).toBeInViewport({ ratio: 1 });
  });
}
