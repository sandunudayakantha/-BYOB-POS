import { test, expect, loginAs } from './fixtures';

test.describe('HRM Monthly Roster Planning & Mobile Self-Service', () => {
  test('owner opens next month with confirm dialog, deletes & recreates, then staff marks off on mobile', async ({ browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();

    await loginAs(adminPage, 'e2e_owner@test.com');
    await adminPage.goto('/roster-planning');

    // Jump to Next Month and open via ConfirmDialog
    await adminPage.getByRole('button', { name: 'Next Month' }).click();
    await adminPage.getByRole('button', { name: /Open for Staff/i }).click();
    await adminPage.getByRole('button', { name: 'Open Roster' }).click();
    await expect(adminPage.getByText('Success')).toBeVisible();
    await adminPage.getByRole('button', { name: 'Done' }).click();

    // Delete via ConfirmDialog
    const removeBtn = adminPage.getByRole('button', { name: /^Remove / }).first();
    await removeBtn.click();
    await adminPage.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(adminPage.getByText('Success')).toBeVisible();
    await adminPage.getByRole('button', { name: 'Done' }).click();

    // Recreate same next month (must NOT hit unique constraint error!)
    await adminPage.getByRole('button', { name: /Open for Staff/i }).click();
    await adminPage.getByRole('button', { name: 'Open Roster' }).click();
    await expect(adminPage.getByText('Success')).toBeVisible();
    await adminPage.getByRole('button', { name: 'Done' }).click();
    await adminCtx.close();

    // Staff logs in on mobile viewport (390x844)
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    await loginAs(mobilePage, 'waiter1');
    await mobilePage.goto('/my-roster');

    await expect(mobilePage.getByText(/OPEN/)).toBeVisible();
    await mobilePage.getByRole('button', { name: /^15\b/ }).click();
    await mobilePage.getByRole('button', { name: 'Save Marking' }).click();
    await expect(mobilePage.getByText(/1\s*\/\s*4/)).toBeVisible();
    await mobileCtx.close();
  });
});
