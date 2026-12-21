// Homepage hero: photos of our V-Class and S-Class drive in from the right once, land inside the screen with the
// S-Class in front, never cause horizontal scroll or layout shift, and stand still when the reader prefers reduced motion.
import { test, expect } from '@playwright/test';
import { company } from './helpers.mjs';

const HOMES = ['', 'pt/', 'es/'];
const ENABLED = company.brand.cars.enabled; // can be switched off in data/company.json (brand/cars/README.md)
const CARS = company.brand.cars;

test('the car photos ship as WebP and no placeholder SVGs ship', async ({ request, baseURL }) => {
  test.skip(!ENABLED, 'cars are switched off');
  for (const k of ['v', 's']) {
    expect(CARS[k].src).toMatch(/\.webp$/);
    const res = await request.get(new URL('brand/' + CARS[k].src, baseURL).href);
    expect(res.status(), CARS[k].src).toBe(200);
    expect(res.headers()['content-type']).toBe('image/webp');
    const b = await res.body();
    expect(b.subarray(0, 4).toString() + b.subarray(8, 12).toString()).toBe('RIFFWEBP');
  }
  for (const f of ['cars/v-class.svg', 'cars/s-class.svg']) expect((await request.get(new URL('brand/' + f, baseURL).href)).status(), f).toBe(404);
});

test('with the cars switched off, nothing of them ships', async ({ page, request, baseURL }) => {
  test.skip(ENABLED, 'cars are switched on');
  for (const p of HOMES) {
    await page.goto(p || './');
    await expect(page.locator('.cars, .car')).toHaveCount(0);
    await expect(page.locator('.hero h1')).toBeVisible(); // plain studio-lit hero
  }
  for (const f of ['cars/v-class.webp', 'cars/s-class.webp', 'cars/v-class.svg', 'cars/s-class.svg', ...[CARS.v.src, CARS.s.src].filter(Boolean)]) {
    expect((await request.get(new URL('brand/' + f, baseURL).href)).status(), f).toBe(404);
  }
});
const finished = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

for (const p of HOMES) {
  test.describe(`cars on /${p}`, () => {
    test.skip(!ENABLED, 'cars are switched off in data/company.json until real photos exist');
    test('both cars arrive once, V-Class first, and land inside the screen', async ({ page }) => {
      await page.goto(p || './');
      await expect(page.locator('.cars')).toHaveAttribute('aria-hidden', 'true');
      for (const k of ['v', 's']) {
        const img = page.locator(`.cars .car-${k} img`);
        expect(await img.getAttribute('src')).toBe((p ? '../' : '') + 'brand/' + CARS[k].src);
        await expect(img).toHaveAttribute('alt', '');
        await expect(img).toHaveAttribute('width', String(CARS[k].w));
        await expect(img).toHaveAttribute('height', String(CARS[k].h));
        await expect(img).toHaveAttribute('decoding', 'async');
        await expect(img).toHaveAttribute('fetchpriority', 'low');
        expect(await img.evaluate((i) => i.decode().then(() => [i.naturalWidth, i.naturalHeight]))).toEqual([CARS[k].w, CARS[k].h]);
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
        const sh = (sel) => { const cs = getComputedStyle(document.querySelector(sel), '::after'); return { filter: cs.filter, bg: cs.backgroundImage, z: cs.zIndex }; };
        const textRight = Math.max(...[...document.querySelectorAll('.hero h1, .hero .sub, .hero .btns')].map((e) => e.getBoundingClientRect().right));
        return { textRight, v: r('.car-v'), s: r('.car-s'), cars: r('.cars'), top: r('.top'), w: window.innerWidth, transform: getComputedStyle(document.querySelector('.car-s')).transform, shadows: [sh('.car-v'), sh('.car-s')] };
      });
      expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(g.transform); // landed: no offset left
      for (const box of [g.v, g.s]) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(g.w);
        expect(box.top).toBeGreaterThanOrEqual(g.top.top);
        expect(box.bottom).toBeLessThanOrEqual(g.top.bottom);
        expect(box.width).toBeGreaterThan(100);
      }
      // depth: the S-Class sits in front, lower and to the left, overlapping the V-Class
      expect(g.s.bottom).toBeGreaterThan(g.v.bottom);
      expect(g.s.left).toBeLessThan(g.v.left);
      expect(Math.min(g.v.right, g.s.right) - Math.max(g.v.left, g.s.left)).toBeGreaterThan(0);
      expect(Math.min(g.v.bottom, g.s.bottom) - Math.max(g.v.top, g.s.top)).toBeGreaterThan(0);
      // the front car's wheels are at least as large on screen as the rear car's (wheel = front-wheel diameter in source px)
      expect(g.s.width / CARS.s.w * CARS.s.wheel).toBeGreaterThanOrEqual(g.v.width / CARS.v.w * CARS.v.wheel);
      // depth by wheel contact points (brand.cars: wheelX/wheelBottom/wheelD = where the tyre facing the other car touches
      // the ground and its diameter, source px; V-Class: its front wheel, S-Class: its rear wheel)
      const contact = (box, c) => ({ x: box.left + c.wheelX * box.width / c.w, y: box.top + c.wheelBottom * box.height / c.h, r: c.wheelD * box.width / c.w / 2 });
      const cv = contact(g.v, CARS.v), cs = contact(g.s, CARS.s);
      expect((cs.y - cv.y) / g.cars.height, 'rear car contact >= 10% of the slot above the front car contact').toBeGreaterThanOrEqual(0.10);
      expect(Math.hypot(cv.x - cs.x, (cv.y - cv.r) - (cs.y - cs.r)) - cv.r - cs.r, 'clear space between the tyres').toBeGreaterThanOrEqual(16);
      // at >= 1200px, a 64px gutter between the hero text and the car slot
      if (g.w >= 1200) expect(g.cars.left - g.textRight).toBeGreaterThanOrEqual(64);
      // a soft, blurred elliptical floor shadow under each car
      for (const sh of g.shadows) {
        expect(sh.filter).toMatch(/blur\(\d/);
        expect(sh.bg).toMatch(/^radial-gradient/);
        expect(sh.z).toBe('-1');
      }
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
      await page.evaluate(() => Promise.all([...document.querySelectorAll('.car img')].map((i) => i.decode())));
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

test('car photos keep a transparent margin of at least 2% on every side', async ({ page }) => {
  test.skip(!ENABLED, 'cars are switched off');
  await page.goto('./');
  const margins = await page.evaluate(() => Promise.all([...document.querySelectorAll('.car img')].map(async (img) => {
    await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    let l = c.width, r = -1, t = c.height, b = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    return [l / c.width, (c.width - 1 - r) / c.width, t / c.height, (c.height - 1 - b) / c.height];
  })));
  for (const m of margins) for (const side of m) expect(side).toBeGreaterThanOrEqual(0.02);
});

test('only the homepages have the cars', async ({ page }) => {
  for (const p of ['cruise/dover/', 'pt/airports/heathrow/', 'legal/terms/']) {
    await page.goto(p);
    await expect(page.locator('.cars')).toHaveCount(0);
  }
});
