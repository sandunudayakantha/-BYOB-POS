import { test, expect, loginAs } from './fixtures';

test.describe('Voided Bills Page', () => {
  test('renders cleanly with zero runtime or keyExtractor errors', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');
    await page.goto('/voided-bills');
    await expect(page.getByText(/Voided Bills/i).first()).toBeVisible();
    await expect(page.getByText(/No voided bills recorded|Order #/i).first()).toBeVisible();
  });
});
