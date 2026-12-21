// iPhone checks (iphone-se 375, iphone-15 393, phone 390): form fields never trigger Safari's zoom-on-focus, and the header
// (lock-up + language links) stays on one row on the smallest iPhone.
import { test, expect } from '@playwright/test';
import { sitemapPaths } from './helpers.mjs';

const FORM_PAGES = ['', 'pt/', 'es/'];
// The header on every language and on the deepest pages (longest paths and titles).
const HEADER_PAGES = ['', 'pt/', 'es/', 'es/airports/heathrow/', 'pt/events/goodwood/', 'legal/terms/'];

test('the form and header samples are real pages', () => {
  for (const p of [...FORM_PAGES, ...HEADER_PAGES]) expect(sitemapPaths, p).toContain(p);
});

for (const p of FORM_PAGES) {
  test(`/${p} form fields are at least 16px on phones (no iOS zoom on focus)`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone projects only');
    await page.goto(p || './');
    const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea')]
      .filter((e) => !['hidden', 'checkbox', 'radio'].includes(e.type) && e.getClientRects().length)
      .map((e) => [e.name || e.id, parseFloat(getComputedStyle(e).fontSize)])
      .filter(([, size]) => size < 16));
    expect(await page.locator('form input:visible').count(), 'the booking form is on the page').toBeGreaterThan(0);
    expect(small, 'fields under 16px').toEqual([]);
  });
}

for (const p of HEADER_PAGES) {
  test(`/${p} header fits on one row at 375px`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone projects only');
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(p || './');
    await page.evaluate(() => document.fonts.ready);
    const h = await page.evaluate(() => {
      const items = [...document.querySelectorAll('header a, header button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      const boxes = items.map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.className).trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right, lines: e.getClientRects().length }; });
      return { boxes, header: document.querySelector('header').getBoundingClientRect().height, scroll: document.documentElement.scrollWidth };
    });
    const switcher = await page.locator('header .lang a').count(); // legal pages are English only: no language links
    expect(h.boxes.length, 'logo and language links').toBe(1 + switcher);
    if (p !== 'legal/terms/') expect(switcher, 'EN, PT, ES links').toBe(3);
    // one row: every item overlaps every other vertically, none wraps, all inside the screen
    const lowestTop = Math.max(...h.boxes.map((b) => b.top)), highestBottom = Math.min(...h.boxes.map((b) => b.bottom));
    expect(lowestTop, 'header items share one row').toBeLessThan(highestBottom);
    for (const b of h.boxes) {
      expect(b.lines, `${b.t} wraps`).toBe(1);
      expect(b.left, `${b.t} off screen`).toBeGreaterThanOrEqual(0);
      expect(b.right, `${b.t} off screen`).toBeLessThanOrEqual(375);
    }
    expect(h.header, 'header height').toBeLessThanOrEqual(100);
    expect(h.scroll, 'no sideways scroll').toBeLessThanOrEqual(375);
  });
}
