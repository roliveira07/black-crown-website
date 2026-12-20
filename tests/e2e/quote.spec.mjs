// The instant quote on the homepages shows exactly the prices in data/prices.json.
import { test, expect } from '@playwright/test';
import { prices, expectedQuote, usd, NO_RETURN } from './helpers.mjs';

const VEHICLES = ['v', 's'];

async function setQuote(page, { route, vehicle, hours = 4, stops = 0, ret = false, night = false }) {
  await page.selectOption('#qr', route);
  await page.selectOption('#qv', vehicle);
  if (route === 'hour') await page.fill('#qh', String(hours));
  await page.fill('#qs', String(stops));
  if (!NO_RETURN.includes(route)) await page.setChecked('#qt', ret);
  await page.setChecked('#qn', night);
}
async function expectShown(page, q) {
  const total = expectedQuote(q);
  await expect(page.locator('#qp')).toHaveText(`£${total}`);
  await expect(page.locator('#qu')).toHaveText(`≈ $${usd(total)}`);
}

test.describe('instant quote', () => {
  test.beforeEach(async ({ page }) => { await page.goto('./'); });

  test('every route and vehicle matches prices.json', async ({ page }) => {
    const options = await page.locator('#qr option').evaluateAll((os) => os.map((o) => o.value));
    expect(options).toEqual(prices.routes.map((r) => r.id));
    for (const r of prices.routes) {
      for (const vehicle of VEHICLES) {
        const q = { route: r.id, vehicle };
        await setQuote(page, q);
        await expectShown(page, q);
        expect(expectedQuote(q)).toBe(r.id === 'hour' ? 4 * r[vehicle] : r[vehicle]); // the test's own arithmetic
      }
    }
  });

  test('return doubles the fare, extra stops and night are added', async ({ page }) => {
    for (const r of prices.routes.filter((x) => !NO_RETURN.includes(x.id))) {
      for (const vehicle of VEHICLES) {
        for (const q of [
          { route: r.id, vehicle, ret: true },
          { route: r.id, vehicle, stops: 2 },
          { route: r.id, vehicle, night: true },
          { route: r.id, vehicle, ret: true, stops: 1, night: true },
        ]) { await setQuote(page, q); await expectShown(page, q); }
      }
    }
  });

  test('time-based hire has no return option', async ({ page }) => {
    for (const route of NO_RETURN) {
      await page.selectOption('#qr', route);
      await expect(page.locator('#qt')).toBeDisabled();
      await expect(page.locator('#qt')).not.toBeChecked();
    }
  });

  test('hourly hire is charged for at least 4 hours', async ({ page }) => {
    await page.selectOption('#qr', 'hour');
    await expect(page.locator('#qh')).toBeVisible();
    for (const vehicle of VEHICLES) {
      for (const hours of [1, 3, 4, 6, 10]) {
        const q = { route: 'hour', vehicle, hours };
        await setQuote(page, q);
        await expectShown(page, q);
      }
      await setQuote(page, { route: 'hour', vehicle, hours: 6, stops: 1, night: true });
      await expectShown(page, { route: 'hour', vehicle, hours: 6, stops: 1, night: true });
    }
    await page.selectOption('#qr', 'lhr');
    await expect(page.locator('#qh')).toBeHidden();
  });

  test('Book copies the quote into the booking form', async ({ page }) => {
    const q = { route: 'lgw', vehicle: 's', ret: true, stops: 1, night: true };
    await setQuote(page, q);
    await page.click('#qb');
    await expect(page.locator('#bf [name=vehicle]')).toHaveValue('S-Class');
    const route = prices.routes.find((r) => r.id === 'lgw').name.en;
    const notes = await page.locator('#bf [name=notes]').inputValue();
    expect(notes).toContain(route);
    expect(notes).toContain('(return)');
    expect(notes).toContain('+1 stop(s)');
    expect(notes).toContain('night');
    expect(notes.endsWith(`= £${expectedQuote(q)}`)).toBeTruthy();
    await expect(page.locator('#book')).toBeInViewport();
  });
});

for (const lang of ['pt', 'es']) {
  test(`${lang.toUpperCase()} homepage quote uses the same prices and ${lang} route names`, async ({ page }) => {
    await page.goto(`${lang}/`);
    const names = await page.locator('#qr option').allTextContents();
    expect(names).toEqual(prices.routes.map((r) => r.name[lang]));
    for (const q of [{ route: 'lhr', vehicle: 'v' }, { route: 'fab', vehicle: 's', ret: true }, { route: 'hour', vehicle: 'v', hours: 5 }]) {
      await setQuote(page, q);
      await expectShown(page, q);
    }
    await page.click('#qb');
    expect(await page.locator('#bf [name=notes]').inputValue()).toContain(prices.routes.find((r) => r.id === 'hour').name[lang]);
  });
}
