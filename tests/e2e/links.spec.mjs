// Internal links, anchors and assets resolve; the header nav and the language switch go where they say.
import { test, expect } from '@playwright/test';
import { sitemapPaths, LIVE_BASE, blockExternal } from './helpers.mjs';

const EXTERNAL_OK = [/^mailto:/, /^https:\/\/wa\.me\//, /^https:\/\/ico\.org\.uk\//];

test.describe('links and assets', () => {
  test.skip(({ viewport }) => viewport.width < 1000, 'link resolution does not depend on the screen size');

  for (const p of sitemapPaths) {
    test(`all links resolve on /${p}`, async ({ page, request, baseURL }) => {
      await blockExternal(page);
      await page.goto(p || './');
      const refs = await page.evaluate(() => [
        ...[...document.querySelectorAll('a[href]')].map((a) => ['a', a.getAttribute('href'), a.href]),
        ...[...document.querySelectorAll('link[href]')].map((l) => [l.rel, l.getAttribute('href'), l.href]),
        ...[...document.querySelectorAll('img[src], script[src]')].map((e) => [e.tagName, e.getAttribute('src'), e.src]),
      ]);
      const origin = new URL(baseURL).origin;
      for (const [kind, raw, abs] of refs) {
        if (kind === 'canonical' || kind === 'alternate') {
          // absolute live URLs: must point at a page in the sitemap
          expect(abs.startsWith(LIVE_BASE), `${kind} ${raw}`).toBeTruthy();
          expect(sitemapPaths, `${kind} ${raw}`).toContain(abs.slice(LIVE_BASE.length));
          continue;
        }
        if (!abs.startsWith(origin)) {
          expect(EXTERNAL_OK.some((re) => re.test(abs)), `unexpected external link ${abs}`).toBeTruthy();
          continue;
        }
        expect(raw.startsWith('/'), `root-absolute path breaks under /black-crown-website/docs/: ${raw}`).toBeFalsy();
        const url = new URL(abs);
        const res = await request.get(url.origin + url.pathname);
        expect(res.status(), `${kind} ${raw} on /${p}`).toBe(200);
        if (url.hash.length > 1) {
          const html = await res.text();
          const id = decodeURIComponent(url.hash.slice(1));
          expect(new RegExp(`id=["']?${id}["'\\s>]`).test(html), `anchor ${raw} on /${p}`).toBeTruthy();
        }
      }
    });
  }
});

test('header nav takes you to the prices on the homepage', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 641, 'section links are hidden on phones; only the language switch shows');
  await page.goto('cruise/dover/');
  await page.locator('header nav > a').first().click();
  await expect(page).toHaveURL(/\/docs\/index\.html#prices$/);
  await expect(page.locator('#prices')).toBeInViewport();
});

for (const [start, lang, expected] of [
  ['cruise/dover/', 'pt', /\/docs\/pt\/cruise\/dover\/index\.html$/],
  ['pt/cruise/dover/', 'es', /\/docs\/es\/cruise\/dover\/index\.html$/],
  ['es/airports/heathrow/', 'en', /\/docs\/airports\/heathrow\/index\.html$/],
  ['events/goodwood/', 'es', /\/docs\/es\/events\/goodwood\/index\.html$/],
  ['', 'pt', /\/docs\/pt\/index\.html$/],
  ['es/', 'en', /\/docs\/index\.html$/],
]) {
  test(`language switch keeps the page: /${start} -> ${lang}`, async ({ page }) => {
    await page.goto(start || './');
    const link = page.locator('header .lang a', { hasText: new RegExp(`^${lang}$`, 'i') });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box.width, 'tap target').toBeGreaterThanOrEqual(44);
    expect(box.height, 'tap target').toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(page).toHaveURL(expected);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
  });
}
