import { expect, test } from "@playwright/test";

test("the server's home page says what it is", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "This is a Kindwall server" })).toBeVisible();
});

test("unknown collection pages and walls say so", async ({ page }) => {
  await page.goto("/c/no-such-space");
  await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  await page.goto("/w/no-such-wall");
  await expect(page.getByRole("heading", { name: "This wall doesn't exist" })).toBeVisible();
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/walls");
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)walls$/);
});
