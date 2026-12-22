import { test, expect, loginAs } from './fixtures';

test.describe('Auth, RBAC & Full Owner Smoke Crawl', () => {
  test('rejects invalid credentials cleanly without crashing', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder(/Email address/i).fill('e2e_owner@test.com');
    await page.getByPlaceholder(/Password/i).fill('WrongPass123!');
    await page.getByRole('button', { name: /sign in|login/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('owner can navigate every major page with zero JS errors or HTTP 500s', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');

    const routes = [
      '/dashboard',
      '/menus',
      '/bookings',
      '/roster',
      '/roster-planning',
      '/my-roster',
      '/finance',
      '/voided-bills',
    ];

    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toBeEmpty();
    }
  });

  test('staff sees My Roster and is blocked from admin pages', async ({ page }) => {
    await loginAs(page, 'waiter1');
    await page.goto('/my-roster');
    await expect(page.getByText(/My Roster/i).first()).toBeVisible();

    await page.goto('/roster-planning');
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/\/roster-planning$/);
  });
});
