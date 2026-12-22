import { test as base, expect, type Page } from '@playwright/test';

/**
 * Extended Playwright test with a Global Runtime Guard:
 * Fails any test if an uncaught JS error, console.error, or HTTP >= 500 occurs.
 */
export const test = base.extend<{ _runtimeGuard: void }>({
  _runtimeGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];

      page.on('pageerror', (err) => {
        errors.push(`PAGEERROR: ${err.message}`);
      });

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // Ignore intentional 401/400/403 network console logs from negative tests
          if (text.includes('status of 400') || text.includes('status of 401') || text.includes('status of 403') || text.includes('status of 409')) {
            return;
          }
          errors.push(`CONSOLE.ERROR: ${text}`);
        }
      });

      page.on('response', (res) => {
        if (res.status() >= 500) {
          errors.push(`HTTP ${res.status()}: ${res.url()}`);
        }
      });

      await use();

      expect(errors, `Runtime errors detected:\n${errors.join('\n')}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function loginAs(page: Page, username: string, password = 'Password123!') {
  await page.goto('/login');
  await page.getByPlaceholder(/Email address/i).fill(username);
  await page.getByPlaceholder(/Password/i).fill(password);
  await page.getByRole('button', { name: /sign in|login/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
}
