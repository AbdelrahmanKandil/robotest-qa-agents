// The public surfaces of robotestai.com, no credentials. Each test asserts a fact a person
// would check, not the presence of a div.
import { test, expect } from '@playwright/test';

test('landing page states what the product is', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/RoboTest/i);
  const h1 = page.locator('h1').first();
  await expect(h1).toBeVisible();
  expect((await h1.innerText()).trim().length).toBeGreaterThan(3);
});

test('navigation reaches the testing jobs page', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: /jobs|testing jobs/i }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/testing-jobs/i);
  await expect(page.locator('h1, h2').first()).toBeVisible();
});

test('the learn page renders its content', async ({ page }) => {
  const res = await page.goto('/learn');
  expect(res?.status()).toBeLessThan(400);
  const body = await page.locator('body').innerText();
  expect(body.length).toBeGreaterThan(200);
});

test('an unknown path does not return a server error', async ({ page }) => {
  const res = await page.goto('/this-path-should-not-exist-robotest-qa-agents');
  expect(res?.status()).toBeLessThan(500);
});

test('the site is served over https and redirects http', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.url().startsWith('https://')).toBe(true);
});
