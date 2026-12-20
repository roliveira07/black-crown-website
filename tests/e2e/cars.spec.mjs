// Homepage hero: the V-Class and S-Class silhouettes drive in from the right once, land inside the screen,
// never cause horizontal scroll or layout shift, and stand still when the reader prefers reduced motion.
import { test, expect } from '@playwright/test';
import { company } from './helpers.mjs';

const HOMES = ['', 'pt/', 'es/'];
const ENABLED = company.brand.cars.enabled; // off until real photos exist (brand/cars/README.md)

test('with the cars switched off, nothing of them ships', async ({ page, request, baseURL }) => {
  test.skip(ENABLED, 'cars are switched on');
  for (const p of HOMES) {
    await page.goto(p || './');
    await expect(page.locator('.cars, .car')).toHaveCount(0);
    await expect(page.locator('.hero h1')).toBeVisible(); // plain studio-lit hero
  }
  for (const f of [company.brand.cars.v.src, company.brand.cars.s.src]) expect((await request.get(new URL('brand/' + f, baseURL).href)).status(), f).toBe(404);
});
const finished = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

for (const p of HOMES) {
  test.describe(`cars on /${p}`, () => {
    test.skip(!ENABLED, 'cars are switched off in data/company.json until real photos exist');
    test('both cars arrive once, V-Class first, and land inside the screen', async ({ page }) => {
      await page.goto(p || './');
      const v = page.locator('.cars img.car-v'), s = page.locator('.cars img.car-s');
      await expect(page.locator('.cars')).toHaveAttribute('aria-hidden', 'true');
      expect(await v.getAttribute('src')).toMatch(/brand\/cars\/v-class\.svg$/);
      expect(await s.getAttribute('src')).toMatch(/brand\/cars\/s-class\.svg$/);
      for (const car of [v, s]) {
        await expect(car).toHaveAttribute('alt', '');
        expect(await car.evaluate((i) => i.decode().then(() => i.naturalWidth > 0))).toBeTruthy();
      }
      const anim = await page.evaluate(() => ['.car-v', '.car-s'].map((sel) => {
        const a = document.querySelector(sel).getAnimations()[0]; const t = a.effect.getTiming();
        return { name: a.animationName, duration: t.duration, delay: t.delay, iterations: t.iterations, easing: getComputedStyle(document.querySelector(sel)).animationTimingFunction };
      }));
      for (const a of anim) {
        expect(a.name).toBe('bc-drive');
        expect(a.duration).toBeGreaterThanOrEqual(1200);
        expect(a.duration).toBeLessThanOrEqual(1600);
        expect(a.iterations).toBe(1);
        expect(a.easing).toMatch(/cubic-bezier|ease-out/);
      }
      expect(anim[1].delay).toBeGreaterThan(anim[0].delay); // S-Class lands a beat after the V-Class

      await finished(page);
      const g = await page.evaluate(() => {
        const r = (sel) => document.querySelector(sel).getBoundingClientRect().toJSON();
        return { v: r('.car-v'), s: r('.car-s'), top: r('.top'), w: window.innerWidth, transform: getComputedStyle(document.querySelector('.car-s')).transform };
      });
      expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(g.transform); // landed: no offset left
      for (const box of [g.v, g.s]) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(g.w);
        expect(box.top).toBeGreaterThanOrEqual(g.top.top);
        expect(box.bottom).toBeLessThanOrEqual(g.top.bottom);
        expect(box.width).toBeGreaterThan(100);
      }
      // the S-Class sits in front: lower, overlapping the V-Class
      expect(g.s.bottom).toBeGreaterThan(g.v.bottom);
      expect(Math.min(g.v.right, g.s.right) - Math.max(g.v.left, g.s.left)).toBeGreaterThan(0);
      expect(Math.min(g.v.bottom, g.s.bottom) - Math.max(g.v.top, g.s.top)).toBeGreaterThan(0);
    });

    test('no horizontal scroll and no layout shift while they drive in', async ({ page }) => {
      await page.addInitScript(() => {
        window.__cls = 0; window.__overflow = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
        const tick = () => { const o = document.documentElement.scrollWidth - window.innerWidth; if (o > window.__overflow) window.__overflow = o; if (performance.now() < 3000) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      await page.goto(p || './');
      const trustBefore = await page.locator('.trust').evaluate((e) => e.getBoundingClientRect().top);
      await finished(page);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__overflow), 'horizontal overflow during the animation').toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => window.__cls), 'cumulative layout shift').toBeLessThan(0.01);
      expect(await page.locator('.trust').evaluate((e) => e.getBoundingClientRect().top)).toBe(trustBefore);
    });

    test('reduced motion: the cars are already in place and nothing moves', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(p || './', { waitUntil: 'domcontentloaded' });
      const st = await page.evaluate(() => [...document.querySelectorAll('.car')].map((c) => ({ anims: c.getAnimations().length, transform: getComputedStyle(c).transform })));
      expect(st).toEqual([{ anims: 0, transform: 'none' }, { anims: 0, transform: 'none' }]);
      // pixels, not just CSS: catches motion inside the images too (an <img> SVG can ignore the page's reduced-motion)
      await page.evaluate(() => Promise.all([...document.querySelectorAll('.car')].map((i) => i.decode())));
      const cars = page.locator('.cars');
      await page.waitForTimeout(100); const early = await cars.screenshot({ animations: 'allow' });
      await page.waitForTimeout(700); const late = await cars.screenshot({ animations: 'allow' });
      expect(early.equals(late), 'frames at ~100 ms and ~800 ms differ').toBeTruthy();
    });

    test('with motion allowed the frames do differ (so the reduced-motion check can tell)', async ({ page }) => {
      await page.goto(p || './', { waitUntil: 'domcontentloaded' });
      const cars = page.locator('.cars');
      await page.waitForTimeout(100); const early = await cars.screenshot({ animations: 'allow' });
      await page.waitForTimeout(700); const late = await cars.screenshot({ animations: 'allow' });
      expect(early.equals(late)).toBeFalsy();
    });
  });
}

test('only the homepages have the cars', async ({ page }) => {
  for (const p of ['cruise/dover/', 'pt/airports/heathrow/', 'legal/terms/']) {
    await page.goto(p);
    await expect(page.locator('.cars')).toHaveCount(0);
  }
});
