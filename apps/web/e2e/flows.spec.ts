import { expect, test } from "@playwright/test";

// The three flows every release must keep working: sign up, write a first letter, subscribe.
// Needs E2E_EMAIL and E2E_PASSWORD for an existing confirmed test account (sign-up creates a new one when E2E_EMAIL_DOMAIN is set).

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test("sign up shows the 18+ confirmation and checks it", async ({ page }) => {
  const domain = process.env.E2E_EMAIL_DOMAIN;
  test.skip(!domain, "E2E_EMAIL_DOMAIN not set");
  await page.goto("/login?mode=signup");
  await page.getByLabel(/email/i).fill(`e2e+${Date.now()}@${domain}`);
  await page.getByLabel(/password/i).fill(`E2e-${Date.now()}-pass`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /create account|sign up/i }).click();
  await expect(page.getByText(/check your email|your cases/i)).toBeVisible();
});

test.describe("signed in", () => {
  test.skip(!email || !password, "E2E_EMAIL / E2E_PASSWORD not set");
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(email!);
    await page.getByLabel(/password/i).fill(password!);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.waitForURL(/\/app/);
  });

  test("write a first letter on the sample case", async ({ page }) => {
    await page.goto("/app/cases");
    await page.getByRole("link").filter({ hasText: /sample|example/i }).first().click();
    await page.getByRole("link", { name: /letter/i }).first().click();
    await expect(page.getByRole("heading", { name: /your letter/i })).toBeVisible();
  });

  test("subscribe reaches Stripe checkout", async ({ page }) => {
    await page.goto("/app/upgrade");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /premium|start|subscribe/i }).first().click();
    await page.waitForURL(/checkout\.stripe\.com/, { timeout: 30_000 });
  });
});
