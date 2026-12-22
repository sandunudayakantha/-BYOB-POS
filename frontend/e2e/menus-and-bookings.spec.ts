import { test, expect, loginAs } from './fixtures';

test.describe('Menus Service Charge & Hierarchical Bookings', () => {
  test('owner creates a Take-Away menu with service charge disabled', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');
    await page.goto('/menus');
    await page.getByRole('button', { name: /create menu|new menu/i }).first().click();

    await page.getByPlaceholder(/Dine-In Standard/i).fill('Take-Away E2E');
    const scCheckbox = page.getByLabel(/Apply Service Charge/i);
    if (await scCheckbox.isChecked()) {
      await scCheckbox.uncheck();
    }
    await page.getByRole('dialog').getByRole('button', { name: /^Create Menu$/i }).click();

    // Switch to List tab to verify No Service Charge badge
    const listTab = page.getByRole('button', { name: /list/i });
    if (await listTab.isVisible()) {
      await listTab.click();
    }
    await expect(page.getByText('Take-Away E2E')).toBeVisible();
    await expect(page.getByText('No Service Charge').first()).toBeVisible();
  });

  test('owner creates Floor -> Area -> Table and views grouped availability', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');
    await page.goto('/bookings');
    await page.getByRole('button', { name: /Add Floor/i }).click();
    await page.getByPlaceholder(/Royal VIP Room|Floor/i).first().fill('E2E Ground Floor');
    await page.getByRole('button', { name: /Create Space/i }).click();

    await page.getByRole('button', { name: /Floors & VIP Rooms/i }).click();
    await expect(page.getByText('E2E Ground Floor')).toBeVisible();

    await page.getByRole('button', { name: /Add Area/i }).first().click();
    await page.getByPlaceholder(/Royal VIP Room|Floor/i).first().fill('E2E Terrace');
    await page.getByRole('button', { name: /Create Space/i }).click();
    await expect(page.getByText('E2E Terrace')).toBeVisible();

    await page.getByRole('button', { name: /^Availability$/i }).click();
    await expect(page.getByRole('heading', { name: 'E2E Ground Floor' })).toBeVisible();
    await expect(page.getByText('↳ in E2E Ground Floor')).toBeVisible();
    await expect(page.getByText('E2E Terrace').first()).toBeVisible();
  });
});
