// Licence 375 and the cancellation terms are visible, and reachable from every language.
import { test, expect } from '@playwright/test';

test('booking terms show the licence and the cancellation table', async ({ page }) => {
  await page.goto('legal/terms/');
  await expect(page.locator('main')).toContainText('licence 375');
  const cancel = page.locator('h2', { hasText: 'Cancellations' });
  await expect(cancel).toBeVisible();
  const table = page.locator('h2:has-text("Cancellations") + table');
  await expect(table).toContainText('More than 24 hours before pickup');
  await expect(table).toContainText('Free');
  await expect(table).toContainText('50% of the fare');
  await expect(table).toContainText('100% of the fare');
});

test('privacy notice names the controller and the licence', async ({ page }) => {
  await page.goto('legal/privacy/');
  await expect(page.locator('main')).toContainText('licence 375');
  await expect(page.locator('main')).toContainText('controller');
});

// The legal pages are English only for now; PT and ES pages must still show the licence and link to them.
for (const start of ['', 'pt/', 'es/', 'pt/airports/heathrow/', 'es/cruise/southampton/']) {
  test(`/${start} footer shows licence 375 and links to the booking terms`, async ({ page }) => {
    await page.goto(start || './');
    await expect(page.locator('footer')).toContainText('licence 375');
    await page.locator('footer a[href$="legal/terms/index.html"]').click();
    await expect(page).toHaveURL(/\/legal\/terms\/index\.html$/);
    await expect(page.locator('h2', { hasText: 'Cancellations' })).toBeVisible();
  });
}
