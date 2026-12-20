import { expect, test } from "@playwright/test";

// Smoke tests for the prerendered pages and the controls that move between them. Cache
// Components keep earlier pages hidden in the DOM after a navigation, so these use getByRole,
// which skips hidden elements.

test("the home page shows the Red Line's Ashmont branch from end to end", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Red Line");
  // The trip runs between the line's two terminals.
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Alewife to Ashmont");
  await expect(page.getByRole("combobox", { name: "Line" })).toContainText("Red Line Ashmont");
});

test("picking the Braintree branch loads its page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Line" }).click();
  await page.getByRole("option", { name: "Braintree branch" }).click();
  await page.waitForURL(/\/red-braintree\/south\/\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Alewife to Braintree");
});

test("reversing the direction loads the other way's page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /reverse to show/ }).click();
  await page.waitForURL(/\/red-ashmont\/north\//);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Ashmont to Alewife");
});

test("an unknown route is a 404", async ({ page }) => {
  const response = await page.goto("/purple/north/2026-01-01");
  expect(response?.status()).toBe(404);
});

test("the daily rebuild endpoint refuses requests without the cron secret", async ({ request }) => {
  expect((await request.get("/api/rebuild")).status()).toBe(401);
  expect((await request.get("/api/rebuild", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});

test("nothing is wider than the screen", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});

test("station names are shown in full, not cut off", async ({ page }) => {
  await page.goto("/");
  const cut = await page
    .getByRole("listitem")
    .evaluateAll((items) =>
      items
        .map((item) => item.querySelector("span"))
        .filter((name): name is HTMLSpanElement => !!name && name.scrollWidth > name.clientWidth)
        .map((name) => name.textContent),
    );
  expect(cut).toEqual([]);
});
