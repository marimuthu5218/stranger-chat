import { test, expect, BrowserContext, Page } from '@playwright/test';

async function completeOnboarding(page: Page, nickname: string, interestTag: string): Promise<void> {
  await page.goto('/age-check');
  await expect(page.getByText('18+ Community Guidelines & Safety Rules')).toBeVisible();
  await page.locator('#dob-month').selectOption('5');
  await page.locator('#dob-day').selectOption('15');
  await page.locator('#dob-year').fill('1995');
  await page.getByRole('button', { name: /I AM 18\+ \| CONTINUE/i }).click();
  await expect(page).toHaveURL(/\/entry$/);

  await page.locator('#nickname').fill(nickname);
  await page.locator('#custom-interest').fill(interestTag);
  await page.locator('#custom-interest').press('Enter');
  await page.getByRole('button', { name: /Enter StrangerChat/i }).click();
  await expect(page).toHaveURL(/\/match$/);
}

test.describe('StrangerChat End-to-End Platform Verification', () => {
  test('rejects underage visitor on 18+ age assurance screen', async ({ page }) => {
    await page.goto('/age-check');
    const minorYear = String(new Date().getUTCFullYear() - 15);
    await page.locator('#dob-month').selectOption('6');
    await page.locator('#dob-day').selectOption('10');
    await page.locator('#dob-year').fill(minorYear);
    await page.getByRole('button', { name: /I AM 18\+ \| CONTINUE/i }).click();
    await expect(page.getByText('Access Restricted (18+ Only)')).toBeVisible();
  });

  test('redirects unauthorized users away from protected routes and admin console', async ({ page }) => {
    await page.goto('/match');
    await expect(page).toHaveURL(/\/age-check$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
  });

  test('two adult guests match, exchange live messages, report, and skip to next stranger', async ({ browser }) => {
    const contextA: BrowserContext = await browser.newContext();
    const contextB: BrowserContext = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    const uniqueInterest = `e2e-${Date.now().toString().slice(-6)}`;
    await Promise.all([
      completeOnboarding(pageA, 'StrangerAlpha', uniqueInterest),
      completeOnboarding(pageB, 'StrangerBeta', uniqueInterest),
    ]);

    await Promise.all([
      pageA.getByRole('button', { name: /Find Stranger/i }).click(),
      pageB.getByRole('button', { name: /Find Stranger/i }).click(),
    ]);

    await expect(pageA).toHaveURL(/\/chat\/[0-9a-f]{24}$/);
    await expect(pageB).toHaveURL(/\/chat\/[0-9a-f]{24}$/);
    await expect(pageA.getByText(/Do not ask for gender/i)).toBeVisible();

    await pageA.locator('textarea').fill('Hello Beta from Playwright E2E!');
    await pageA.locator('textarea').press('Enter');
    await expect(pageB.getByText('Hello Beta from Playwright E2E!')).toBeVisible();

    await pageB.locator('textarea').fill('Loud and clear Alpha!');
    await pageB.locator('textarea').press('Enter');
    await expect(pageA.getByText('Loud and clear Alpha!')).toBeVisible();

    await pageA.getByRole('button', { name: /Report/i }).click();
    await pageA.getByRole('button', { name: /Submit Report/i }).click();
    await expect(pageA.getByText(/Report submitted/i)).toBeVisible();

    await expect(pageB.getByRole('button', { name: /Find Next Stranger/i })).toBeVisible();
    await pageB.getByRole('button', { name: /Find Next Stranger/i }).click();
    await expect(pageB).toHaveURL(/\/match$/);

    await contextA.close();
    await contextB.close();
  });
});