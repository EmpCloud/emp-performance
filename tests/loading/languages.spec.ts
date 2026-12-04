import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

async function changeLanguage(page: import("@playwright/test").Page, language: string) {
  return page.evaluate(async (language) => {
    const modulePath = "/src/lib/i18n.ts";
    const { default: i18n } = await import(/* @vite-ignore */ modulePath);
    await i18n.changeLanguage(language);
    return { resolved: i18n.resolvedLanguage, translated: i18n.t("nav.changeLanguage") };
  }, language);
}

test("loads only selected languages and reuses loaded translations", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  expect(requests.some((url) => /locales\/(hi|es|fr|de|ar|pt|ja|zh)\.json/.test(url))).toBe(false);
  for (const language of ["es", "hi", "fr", "de", "ar", "pt", "ja", "zh", "en"]) {
    const result = await changeLanguage(page, language);
    expect(result.resolved).toBe(language);
    const translation = JSON.parse(readFileSync(`packages/client/src/locales/${language}.json`, "utf8"));
    expect(result.translated).toBe(translation.nav.changeLanguage);
    await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
  }
  const count = requests.length;
  await changeLanguage(page, "es");
  expect(requests.length).toBe(count);
});

test("restores a saved Arabic preference", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("emp-performance-language", "ar"));
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("uses bundled English when a translation download fails", async ({ page }) => {
  await page.route("**/locales/ar.json*", (route) => route.abort());
  await page.goto("/login");
  const result = await changeLanguage(page, "ar");
  expect(result.resolved).toBe("en");
  expect(result.translated).not.toBe("nav.changeLanguage");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

// Loading tests model a signed-out visitor without contacting a real backend.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/refresh-token", (route) => route.fulfill({ status: 401, json: { success: false } }));
});
