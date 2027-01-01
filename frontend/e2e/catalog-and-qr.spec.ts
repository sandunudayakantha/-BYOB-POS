import { test, expect, loginAs } from './fixtures';

test.describe('Catalog, Featured & Public QR Menu E2E', () => {
  test('owner manages catalog/QR pages and customer opens public /q/:token menu with zero errors', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');

    // Smoke-check all Catalog & QR admin pages
    for (const route of ['/catalog', '/menus', '/featured', '/qr-codes']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toBeEmpty();
    }

    // Create a real QR code via API for the seeded Dine-In Standard menu
    const apiBase = 'http://127.0.0.1:8001/api/v1';
    const loginRes = await page.request.post(`${apiBase}/auth/login`, {
      data: { username: 'e2e_owner@test.com', password: 'Password123!' },
    });
    expect(loginRes.ok()).toBeTruthy();
    const token = (await loginRes.json()).data.access_token;
    const authHeaders = { Authorization: `Bearer ${token}` };

    const branchId = (await (await page.request.get(`${apiBase}/branches`, { headers: authHeaders })).json()).data.items[0].id;
    const menus = (await (await page.request.get(`${apiBase}/menus?branchId=${branchId}`, { headers: authHeaders })).json()).data.items;
    const dineInMenu = menus.find((m: any) => m.name === 'Dine-In Standard') ?? menus[0];

    const qrRes = await page.request.post(`${apiBase}/qr`, {
      headers: authHeaders,
      data: { branch_id: branchId, menu_id: dineInMenu.id, table_name: 'Table E2E-9', is_active: true },
    });
    expect(qrRes.ok()).toBeTruthy();
    const qrToken = (await qrRes.json()).data.token;
    expect(qrToken).toBeTruthy();

    // Verify QR shows up on /qr-codes page
    await page.goto('/qr-codes');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Table E2E-9').first()).toBeVisible();

    // Log out so we open the public menu completely unauthenticated
    await page.getByRole('button', { name: /Logout/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // Invalid token returns 404 from API
    const badRes = await page.request.get(`${apiBase}/public/menu/INVALID_E2E_TOKEN_000`);
    expect(badRes.status()).toBe(404);

    // Valid public QR menu renders live with zero auth, zero JS errors, zero HTTP 500s
    await page.goto(`/q/${qrToken}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('E2E Bistro').first()).toBeVisible();
    await expect(page.getByText('Grilled Chicken').first()).toBeVisible();
    await expect(page.getByText(/1,500|1500/).first()).toBeVisible();
  });
});
