// Every sitemap URL loads, is in the right language, links its translations, and fits the screen.
import { test, expect } from '@playwright/test';
import { sitemapPaths, langOf, LIVE_BASE, watchErrors, blockExternal } from './helpers.mjs';
const SKIP = { en: 'Skip to content', pt: 'Saltar para o conteúdo', es: 'Saltar al contenido' };

const keyOf = (p) => p.replace(/^(pt|es)\//, '');

test('the sitemap lists all 62 pages', () => {
  expect(sitemapPaths.length).toBe(62);
  expect(new Set(sitemapPaths).size).toBe(sitemapPaths.length);
});

for (const p of sitemapPaths) {
  test(`renders /${p}`, async ({ page }) => {
    const errors = watchErrors(page);
    await blockExternal(page);
    const res = await page.goto(p || './');
    expect(res.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);

    await expect(page.locator('html')).toHaveAttribute('lang', langOf(p));
    expect((await page.title()).trim().length).toBeGreaterThan(10);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main#main')).toHaveCount(1);
    const skip = page.locator('body > a.skip');
    await expect(skip).toHaveAttribute('href', '#main');
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await expect(skip).toHaveText(SKIP[langOf(p)]);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', LIVE_BASE + p);

    // hreflang: every translation of this page in the sitemap is listed, including the page itself.
    const translations = sitemapPaths.filter((q) => keyOf(q) === keyOf(p));
    const alternates = await page.locator('link[rel=alternate][hreflang]').evaluateAll((ls) =>
      ls.map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]));
    if (translations.length > 1) {
      expect(alternates.sort()).toEqual(translations.map((q) => [langOf(q), LIVE_BASE + q]).sort());
    } else {
      expect(alternates).toEqual([]); // single-language page (legal): no alternates to point at
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'no horizontal scroll').toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

// Search snippets: homepage titles fit in 60 characters and descriptions in 155 (EN/PT/ES).
for (const p of ['', 'pt/', 'es/']) {
  test(`/${p} title ≤ 60 and description ≤ 155 characters`, async ({ page }) => {
    await page.goto(p || './');
    expect([...(await page.title())].length).toBeLessThanOrEqual(60);
    const desc = await page.locator('meta[name=description]').getAttribute('content');
    expect(desc.length).toBeGreaterThan(50);
    expect([...desc].length).toBeLessThanOrEqual(155);
  });
}

// Cruise pages make no response-time promise (we reply with a fixed price, no "within the hour").
for (const p of ['cruise/southampton/', 'cruise/dover/', 'cruise/tilbury/', 'pt/cruise/dover/', 'es/cruise/tilbury/']) {
  test(`/${p} has no response-time promise`, async ({ page }) => {
    await page.goto(p);
    const text = await page.locator('body').innerText();
    expect(text.match(/within the hour|dentro de uma hora|en menos de una hora/i)?.[0] ?? null).toBeNull();
  });
}
