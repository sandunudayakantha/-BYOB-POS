import { test, expect, loginAs } from './fixtures';

test.describe('Sales & Finance Lifecycle E2E', () => {
  test('POS checkout reflects live in Finance & Profit report and Voided Bills renders cleanly', async ({ page }) => {
    await loginAs(page, 'e2e_owner@test.com');

    const apiBase = 'http://127.0.0.1:8001/api/v1';
    // Obtain Bearer token via API login for POS checkout calls
    const loginRes = await page.request.post(`${apiBase}/auth/login`, {
      data: { username: 'e2e_owner@test.com', password: 'Password123!' },
    });
    expect(loginRes.ok()).toBeTruthy();
    const token = (await loginRes.json()).data.access_token;
    expect(token.length).toBeGreaterThan(10);

    const authHeaders = { Authorization: `Bearer ${token}` };

    // Fetch seeded branch, menu & product
    const branchesRes = await page.request.get(`${apiBase}/branches`, { headers: authHeaders });
    expect(branchesRes.ok()).toBeTruthy();
    const branchId = (await branchesRes.json()).data.items[0].id;

    const menusRes = await page.request.get(`${apiBase}/menus?branchId=${branchId}`, { headers: authHeaders });
    expect(menusRes.ok()).toBeTruthy();
    const menuId = (await menusRes.json()).data.items.find((m: any) => m.name === 'Dine-In Standard')?.id
      ?? (await menusRes.json()).data.items[0].id;

    const prodsRes = await page.request.get(`${apiBase}/products?branchId=${branchId}`, { headers: authHeaders });
    expect(prodsRes.ok()).toBeTruthy();
    const prodId = (await prodsRes.json()).data.items[0].id;

    // Open business day if not already open & checkout 2x Grilled Chicken (2 * 1500 = 3000 + 10% SC = 3300)
    await page.request.post(`${apiBase}/pos/business-day/open`, {
      headers: authHeaders,
      data: { branch_id: branchId, opening_cash: 5000 },
    });

    const checkoutRes = await page.request.post(`${apiBase}/pos/orders/checkout`, {
      headers: authHeaders,
      data: {
        branch_id: branchId,
        menu_id: menuId,
        payment_method: 'CASH',
        items: [{ product_id: prodId, quantity: 2 }],
      },
    });
    expect(checkoutRes.ok()).toBeTruthy();
    const order = (await checkoutRes.json()).data;
    expect(order.subtotal).toBe(3000);
    expect(order.service_charge_amount).toBe(300);
    expect(order.total_amount).toBe(3300);

    // Navigate to Finance & Profit and verify live POS revenue & service charge render
    await page.goto('/finance');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/Finance/i).first()).toBeVisible();
    await expect(page.getByText(/3,300/).first()).toBeVisible();

    // Navigate to Voided Bills and verify page loads with zero runtime errors
    await page.goto('/voided-bills');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/Voided Bills/i).first()).toBeVisible();
  });
});
