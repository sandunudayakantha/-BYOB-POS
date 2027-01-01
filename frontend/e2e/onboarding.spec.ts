import { test, expect, loginAs } from './fixtures';

test.describe('Full-Stack Tenant Onboarding Flow', () => {
  test('full onboarding: Super Admin provisions tenant -> Owner configures store -> Staff RBAC verified', async ({ page }) => {
    // 1. Super Admin provisions a brand-new Restaurant & Owner
    await loginAs(page, 'e2e_superadmin@test.com');
    await expect(page).toHaveURL(/\/admin/);

    await page.getByRole('link', { name: 'Restaurants' }).click();
    await expect(page).toHaveURL(/\/admin\/restaurants/);

    await page.getByRole('button', { name: /Onboard Restaurant/i }).click();
    const restDialog = page.getByRole('dialog');
    await restDialog.getByPlaceholder('e.g. Bella Italia Bistro').fill('Onboarded Cafe');
    await restDialog.getByPlaceholder('e.g. Mario Rossi').fill('Kasun Owner');
    await restDialog.getByPlaceholder('e.g. mario@bistro.com').fill('onboard_owner@cafe.com');
    await restDialog.getByPlaceholder('Min 6 characters').fill('Password123!');
    await restDialog.getByRole('button', { name: /Provision Restaurant/i }).click();

    await expect(page.getByText('Onboarded Cafe')).toBeVisible();
    await expect(page.getByText('onboard_owner@cafe.com')).toBeVisible();

    await page.getByRole('button', { name: /Logout/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. New Owner logs in and sets up Branch, Category, Product, Menu, Role & Staff
    await loginAs(page, 'onboard_owner@cafe.com', 'Password123!');

    // Branches
    await page.goto('/branches');
    await expect(page.getByRole('table').getByText('Main Branch')).toBeVisible();

    await page.getByRole('button', { name: /Create Branch/i }).click();
    const branchDialog = page.getByRole('dialog');
    await branchDialog.getByPlaceholder('e.g. Colombo Central Outlet').fill('Colombo Flagship');
    await branchDialog.getByPlaceholder('e.g. 123 Galle Road, Colombo 03').fill('123 Galle Road, Colombo 03');
    await branchDialog.getByPlaceholder('e.g. +94 11 234 5678').fill('+94 77 555 1234');
    await branchDialog.getByPlaceholder('e.g. 10').fill('10');
    await branchDialog.getByRole('button', { name: /Create Branch/i }).click();

    await expect(page.getByText('Colombo Flagship')).toBeVisible();

    // Catalog: Category & Product
    await page.goto('/catalog?tab=categories');
    await page.getByRole('button', { name: /Add Category/i }).click();
    const catDialog = page.getByRole('dialog');
    await catDialog.getByPlaceholder(/Rice, Kottu|Appetizers/i).fill('Hot Drinks');
    await catDialog.getByRole('button', { name: /Create Category/i }).click();
    await expect(page.getByText('Hot Drinks')).toBeVisible();

    await page.getByRole('button', { name: /Food Dishes/i }).click();
    await page.getByRole('button', { name: /Add Product/i }).click();
    const prodDialog = page.getByRole('dialog');
    await prodDialog.getByPlaceholder('e.g. Truffle Wagyu Burger').fill('Ceylon Espresso');
    const catSelect = prodDialog.locator('select').first();
    const currentCatVal = await catSelect.inputValue();
    if (!currentCatVal) {
      await catSelect.selectOption({ label: 'Hot Drinks' });
    }
    await prodDialog.getByRole('button', { name: /Add to Catalog/i }).click();
    await expect(page.getByText('Ceylon Espresso')).toBeVisible();

    // Base Menu
    await page.goto('/menus');
    await page.getByRole('button', { name: /create menu|new menu/i }).first().click();
    const menuDialog = page.getByRole('dialog');
    await menuDialog.getByPlaceholder(/Dine-In Standard/i).fill('Cafe Main Menu');
    await menuDialog.getByRole('button', { name: /^Create Menu$/i }).click();

    const listTab = page.getByRole('button', { name: /list/i });
    if (await listTab.isVisible()) {
      await listTab.click();
    }
    await expect(page.getByText('Cafe Main Menu')).toBeVisible();

    // Custom Role & Staff
    await page.goto('/users');
    await page.getByRole('button', { name: /Roles & Permissions/i }).click();
    await page.getByRole('button', { name: /Create Role/i }).click();
    const roleDialog = page.getByRole('dialog');
    await roleDialog.getByPlaceholder(/Accountant, Floor Manager/i).fill('Barista');
    await roleDialog.getByLabel(/POS Access/i).check();
    await roleDialog.getByRole('button', { name: /^Create Role$/i }).click();
    await expect(page.getByText('Barista')).toBeVisible();

    await page.getByRole('button', { name: /Staff & Approvers/i }).click();
    await page.getByRole('button', { name: /Add Staff \/ User/i }).click();
    const staffDialog = page.getByRole('dialog');
    await staffDialog.getByPlaceholder('e.g. Kasun Perera').fill('Nimal Barista');
    await staffDialog.getByPlaceholder(/kasun@restaurant/i).fill('barista_onboard');
    await staffDialog.getByPlaceholder('Minimum 6 characters').fill('Password123!');
    const roleSelect = staffDialog.locator('select').first();
    const baristaValue = await roleSelect.locator('option', { hasText: /Barista/i }).first().getAttribute('value');
    expect(baristaValue).toBeTruthy();
    await roleSelect.selectOption(baristaValue!);
    await staffDialog.getByRole('button', { name: /^Create User$/i }).click();

    await expect(page.getByText('Nimal Barista')).toBeVisible();
    await expect(page.getByText('barista_onboard')).toBeVisible();

    await page.getByRole('button', { name: /Logout/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // 3. Newly created Staff logs in & verifies RBAC boundaries
    await loginAs(page, 'barista_onboard', 'Password123!');
    await page.goto('/my-roster');
    await expect(page.getByText(/My Roster/i).first()).toBeVisible();

    await page.goto('/users');
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/\/users$/);

    await page.goto('/finance');
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/\/finance$/);
  });
});
