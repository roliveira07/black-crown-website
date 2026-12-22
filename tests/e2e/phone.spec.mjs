// iPhone checks (iphone-se 375, iphone-15 393, phone 390): form fields never trigger Safari's zoom-on-focus; the lock-up and
// language links stay on one row, with the whole menu under them, down to 320px.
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
  test(`/${p} header: logo and languages on one row, the whole menu under them`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone projects only');
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(p || './');
      await page.evaluate(() => document.fonts.ready);
      const h = await page.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.className).trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, lines: e.getClientRects().length }; };
        const all = (s) => [...document.querySelectorAll(s)].map(box);
        return { first: all('header .logo, header .lang a'), menu: all('header nav.menu a'), header: document.querySelector('header').getBoundingClientRect().height, scroll: document.documentElement.scrollWidth };
      });
      const switcher = h.first.length - 1; // legal pages are English only: no language links
      if (p !== 'legal/terms/') expect(switcher, 'EN, PT, ES links').toBe(3);
      expect(h.menu.length, 'the five menu links').toBe(5);
      expect(Math.max(...h.first.map((b) => b.top)), `logo and languages share one row at ${width}px`).toBeLessThan(Math.min(...h.first.map((b) => b.bottom)));
      expect(Math.min(...h.menu.map((b) => b.top)), 'menu below them').toBeGreaterThanOrEqual(Math.max(...h.first.map((b) => b.bottom)) - 1);
      for (const b of [...h.first, ...h.menu]) {
        expect(b.lines, `${b.t} wraps`).toBe(1);
        expect(b.left, `${b.t} off screen`).toBeGreaterThanOrEqual(-10); // the lock-up's built-in margin is pulled left
        expect(b.right, `${b.t} off screen`).toBeLessThanOrEqual(width);
      }
      for (const b of h.menu) {
        expect(b.h, `${b.t} tap height`).toBeGreaterThanOrEqual(44);
        expect(b.w, `${b.t} tap width`).toBeGreaterThanOrEqual(44);
      }
      expect(h.header, `header height at ${width}px`).toBeLessThanOrEqual(190);
      expect(h.scroll, 'no sideways scroll').toBeLessThanOrEqual(width);
    }
  });
}

// English is short enough for one line on every phone: the last item never sits alone on a second one (design review, 21 Dec).
for (const p of ['', 'airports/', 'cruise/southampton/', 'legal/terms/']) {
  test(`/${p} English menu is one line from 320px, with and without the web fonts`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone projects only');
    for (const blocked of [false, true]) {
      if (blocked) await page.route(/\.woff2$/, (r) => r.abort());
      for (const width of [320, 359, 360, 375, 389, 390]) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto(p || './');
        await page.evaluate(() => document.fonts.ready);
        const tops = await page.locator('header nav.menu a').evaluateAll((as) => [...new Set(as.map((a) => Math.round(a.getBoundingClientRect().top)))]);
        expect(tops, `one line at ${width}px${blocked ? ', fonts blocked' : ''}`).toHaveLength(1);
      }
    }
  });
}

test('a menu link shows its focus ring from the keyboard', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone projects only');
  await page.goto('airports/');
  const link = page.locator('header nav.menu a').first();
  for (let i = 0; i < 6 && !(await link.evaluate((a) => a === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  const ring = await link.evaluate((a) => [getComputedStyle(a).outlineStyle, parseFloat(getComputedStyle(a).outlineWidth), getComputedStyle(a).outlineColor]);
  expect(ring).toEqual(['solid', 2, 'rgb(244, 241, 234)']);
});
