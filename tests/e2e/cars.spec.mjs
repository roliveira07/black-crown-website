// Two kinds of cars on the homepage. Below: the rendered cars that roll into the quote's cards (src/roll.js, brand/roll/).
// First, the hero slot: photos of our V-Class and S-Class drive in from the right once, land inside the screen with the
// S-Class in front, never cause horizontal scroll or layout shift, and stand still when the reader prefers reduced motion.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { company, blockExternal, setJourney, watchErrors } from './helpers.mjs';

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

// ---------- the cars in the quote's cards
const PICTURE = /\/brand\/roll\/[0-9a-f]{8}\/[sv](?:\d\d|b0|b1|w)\.webp$/;
const PARKED_ONLY = ['00', 'b0', 'b1', 'w'].flatMap((part) => [`s${part}.webp`, `v${part}.webp`]).sort();
const canvases = (page) => page.locator('#bf canvas[data-roll]');
const toCards = (page) => page.locator('#bf .vgrid').evaluate((e) => e.scrollIntoView({ block: 'center' }));
const states = (page) => canvases(page).evaluateAll((cs) => cs.map((c) => c.dataset.state ?? ''));
const expectStates = (page, s, v) => expect.poll(() => states(page)).toEqual([s, v]);
/** Per canvas (S then V): the share of solid pixels (0 = empty space). */
const painted = (page) => canvases(page).evaluateAll((cs) => cs.map((c) => {
  const { width: w, height: h } = c; const d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 250) n++;
  return n / (w * h);
}));
/** Every data-state change, with the batch it arrived in: changes made in one go share a batch. */
const logStates = (page) => page.addInitScript(() => {
  window.__states = []; let batch = 0;
  new MutationObserver((ms) => { batch++; for (const m of ms) window.__states.push([m.target.dataset.roll, m.target.dataset.state, batch]); })
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-state'] });
});
const stateLog = (page) => page.evaluate(() => window.__states);
/** Stops the page's clock: the 2.5 s wait, the roll and the load timeout only move when the test runs them. */
const pauseClock = async (page) => { await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000); };
/** Scrolls to the cards and waits until the browser has reported them as on screen, which is when the 2.5 s wait starts
 * (a later observer hears after the page's own). */
const onScreen = async (page) => {
  await toCards(page);
  await page.evaluate(() => new Promise((done) => { new IntersectionObserver((_, o) => { o.disconnect(); done(); }).observe(document.querySelector('#bf .vgrid')); }));
};
/** Holds the pictures whose address matches until the returned function is called. */
async function hold(page, address) {
  let release; const held = new Promise((r) => { release = r; });
  await page.route(address, async (route) => { await held; await route.continue().catch(() => {}); });
  return release;
}
/** The names of the car pictures asked for so far. */
function pictureRequests(page) {
  const names = [];
  page.on('request', (r) => { if (PICTURE.test(r.url())) names.push(r.url().split('/').pop()); });
  return names;
}

for (const p of HOMES) {
  test(`/${p} quote cards: both cars are drawn and parked, from files fetched after the page has loaded`, async ({ page }) => {
    const errors = watchErrors(page);
    await blockExternal(page);
    const asked = pictureRequests(page);
    let early;
    page.once('load', () => { early = asked.length; });
    await pauseClock(page);
    await page.goto(p || './');
    await toCards(page);
    await expectStates(page, 'rolling', 'rolling');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    for (const share of await painted(page)) expect(share).toBeGreaterThan(0.15);
    expect(asked).toHaveLength(62);
    expect(early, 'pictures asked for by the load event').toBe(0);
    expect(await page.content()).not.toContain('data:image/webp');
    for (const c of await canvases(page).all()) await expect(c).toHaveAttribute('aria-hidden', 'true');
    // nothing is written under the cars: a card holds its name and seats
    expect(await page.locator('#bf .vcard').evaluateAll((cs) => cs.map((c) => [...c.children].map((e) => e.className))))
      .toEqual([['stage', 'vname', 'vseats'], ['stage', 'vname', 'vseats'], ['vname', 'vseats', 'vprice']]);
    expect(errors).toEqual([]);
  });
}

test.describe('cars in the quote cards', () => {
  test.beforeEach(async ({ page }) => { await blockExternal(page); });

  test('nothing is fetched until the cards are near the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 260 });
    const asked = pictureRequests(page);
    await pauseClock(page);
    await page.goto('./', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    expect(asked).toEqual([]);
    await toCards(page);
    await expect.poll(() => asked.length).toBe(62);
    expect(asked.slice(0, 8).sort(), 'the parked cars come first').toEqual(PARKED_ONLY);
  });

  test('both cars start together, when the slower one has its pictures, and are not shown parked first', async ({ page }) => {
    const release = await hold(page, /\/s05\.webp$/);
    let vDone = 0;
    page.on('requestfinished', (r) => { if (PICTURE.test(r.url()) && /\/v[^/]*$/.test(r.url())) vDone++; });
    await logStates(page);
    await pauseClock(page);
    await page.goto('./');
    await toCards(page);
    await expect.poll(() => vDone).toBe(31);
    expect(await states(page), 'the V-Class waits').toEqual(['', '']);
    release();
    await expectStates(page, 'rolling', 'rolling');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    const log = await stateLog(page);
    expect(log.map(([car, state]) => `${car} ${state}`)).toEqual(['s rolling', 'v rolling', 's parked', 'v parked']);
    expect(log[0][2], 'in the same frame').toBe(log[1][2]);
  });

  const rolled = async (page) => (await stateLog(page)).map(([car, state]) => `${car} ${state}`).sort();
  const EACH_ROLLED = ['s parked', 's rolling', 'v parked', 'v rolling'];

  test('a card alone on the screen starts alone; the other when it arrives', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 400 }); // upright, so stacked, and too short for both cars
    await logStates(page);
    await pauseClock(page);
    await page.goto('./', { waitUntil: 'load' });
    const stage = (n, block) => page.locator('#bf .stage').nth(n).evaluate((e, b) => e.scrollIntoView({ block: b }), block);
    await stage(0, 'end');
    await expectStates(page, 'rolling', '');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', '');
    await stage(1, 'start');
    await expectStates(page, 'parked', 'rolling');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    expect(await rolled(page)).toEqual(EACH_ROLLED);
  });

  test('on a sideways phone, where the cards are taller than the screen, both still roll', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 200 });
    await logStates(page);
    await pauseClock(page);
    await page.goto('./', { waitUntil: 'load' });
    expect(await states(page)).toEqual(['', '']);
    await toCards(page);
    await expectStates(page, 'rolling', 'rolling');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    expect(await rolled(page)).toEqual(EACH_ROLLED);
  });

  test('turned on its side while rolling, both cars still park whole', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await pauseClock(page);
    await page.goto('./');
    await toCards(page);
    await expectStates(page, 'rolling', 'rolling');
    await page.clock.runFor(800); // mid-roll
    await page.setViewportSize({ width: 844, height: 390 });
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    for (const share of await painted(page)) expect(share).toBeGreaterThan(0.08);
    expect(await canvases(page).evaluateAll((cs) => cs.map((c) => {
      const g = c.getContext('2d'); const { width: w, height: h } = c;
      return [[0, 0, w, 1], [0, 0, 1, h], [w - 1, 0, 1, h]].every((r) => g.getImageData(...r).data.every((v, i) => i % 4 !== 3 || v === 0));
    })), 'nothing touches the top or a side').toEqual([true, true]);
  });

  for (const [name, setUp] of [
    ['reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
    ['data saver', (page) => page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))],
  ]) {
    test(`${name}: the parked cars only, no movement, four pictures a car`, async ({ page }) => {
      await setUp(page);
      const asked = pictureRequests(page);
      await logStates(page);
      await page.goto('./');
      await toCards(page);
      await expectStates(page, 'parked', 'parked');
      expect((await stateLog(page)).map(([, state]) => state)).toEqual(['parked', 'parked']);
      expect(asked.sort()).toEqual(PARKED_ONLY);
      for (const share of await painted(page)) expect(share).toBeGreaterThan(0.15);
    });
  }

  test('with every picture failing, the cards stay empty and the quote works', async ({ page }) => {
    const crashes = []; page.on('pageerror', (e) => crashes.push(e.message));
    await page.route(PICTURE, (route) => route.abort());
    await page.goto('./');
    await toCards(page);
    await expectStates(page, 'failed', 'failed');
    for (const share of await painted(page)) expect(share).toBe(0);
    await setJourney(page, { from: 'lhr', to: 'london', vehicle: 'S-Class' });
    await expect(page.locator('#qp')).toHaveText(/^£\d+$/);
    expect(crashes).toEqual([]);
  });

  test('with one light position lost, both cars are shown parked at once, without rolling', async ({ page }) => {
    await page.route(/\/s05\.webp$/, (route) => route.abort());
    await logStates(page);
    await pauseClock(page); // no time passes, so this is not the 2.5 s wait
    await page.goto('./');
    await toCards(page);
    await expectStates(page, 'parked', 'parked');
    expect((await stateLog(page)).map(([, state]) => state)).toEqual(['parked', 'parked']);
    for (const share of await painted(page)) expect(share).toBeGreaterThan(0.15);
  });

  test('with one light position stalled, both cars are shown parked after 2.5 s and never roll', async ({ page }) => {
    const release = await hold(page, /\/s05\.webp$/);
    let done = 0;
    page.on('requestfinished', (r) => { if (PICTURE.test(r.url())) done++; });
    await logStates(page);
    await pauseClock(page);
    await page.goto('./');
    await onScreen(page);
    await expect.poll(() => done).toBe(61);
    await page.clock.runFor(2400);
    expect(await states(page), 'still waiting for the roll').toEqual(['', '']);
    await page.clock.runFor(200);
    await expectStates(page, 'parked', 'parked');
    release();
    await expect.poll(() => done).toBe(62);
    await page.clock.runFor(3000);
    expect((await stateLog(page)).map(([, state]) => state)).toEqual(['parked', 'parked']);
    for (const share of await painted(page)) expect(share).toBeGreaterThan(0.15);
  });

  for (const late of [true, false]) {
    test(`with the parked S-Class stalled ${late ? 'past the wait' : 'for good'}, the V-Class is shown and the quote works`, async ({ page }) => {
      const release = await hold(page, /\/s00\.webp$/);
      let done = 0; // counted here: the stopped clock also stops the page's own resource list
      page.on('requestfinished', (r) => { if (PICTURE.test(r.url())) done++; });
      await logStates(page);
      await pauseClock(page);
      await page.goto('./');
      await onScreen(page);
      await expect.poll(() => done).toBe(7);
      await page.clock.runFor(2600);
      await expectStates(page, '', 'parked');
      expect((await painted(page))[1]).toBeGreaterThan(0.15);
      await setJourney(page, { from: 'lhr', to: 'london' });
      await expect(page.locator('#qp')).toHaveText(/^£\d+$/);
      if (late) {
        release();
        await expectStates(page, 'parked', 'parked');
      } else {
        await page.clock.runFor(20000);
        await expectStates(page, 'failed', 'parked');
      }
      expect((await stateLog(page)).map(([, state]) => state)).not.toContain('rolling');
    });
  }

  test('the card keeps its height and nothing shifts when the cars arrive', async ({ page }) => {
    let release; const held = new Promise((r) => { release = r; });
    await page.route(PICTURE, async (route) => { await held; await route.continue(); });
    await page.addInitScript(() => {
      window.__cls = 0;
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      }
    });
    await pauseClock(page);
    await page.goto('./');
    await toCards(page);
    const boxes = () => page.locator('#bf .vcard, #bf .qpanel').evaluateAll((es) => es.map((e) => [e.offsetTop, e.offsetHeight]));
    const before = await boxes();
    release();
    await expectStates(page, 'rolling', 'rolling');
    await page.clock.runFor(3000);
    await expectStates(page, 'parked', 'parked');
    expect(await boxes()).toEqual(before);
    expect(await page.evaluate(() => window.__cls), 'layout shift').toBeLessThan(0.01); // always 0 in WebKit
  });

  // 844x390 is a phone turned on its side
  const SIZES = [320, 360, 390, 430, [568, 320], [667, 375], [844, 390], [932, 430], 600, 768, 820, 860, 861, 1024, 1280, 1920].map((s) => (Array.isArray(s) ? s : [s, 800]));

  test('at every width the parked cars touch no edge, keep their relative size, and nothing scrolls sideways', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await setJourney(page, { from: 'lhr', to: 'london' });
    await toCards(page);
    await expectStates(page, 'parked', 'parked');
    const metres = JSON.parse(readFileSync(new URL('../../brand/roll/cars.json', import.meta.url), 'utf8'));
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height }); // resized from the last size: the parked cars have to be redrawn
      await expect.poll(() => canvases(page).evaluateAll((cs) => cs.every((c) => Math.abs(c.width - c.clientWidth * Math.min(3, devicePixelRatio)) <= 2
        && Math.abs(c.height - c.clientHeight * Math.min(3, devicePixelRatio)) <= 2)), `redrawn at ${width}px`).toBe(true);
      const cars = await canvases(page).evaluateAll(async (cs) => Promise.all(cs.map(async (c) => {
        // the columns that hold solid pixels, on the canvas and on the car's own picture (each as a share of its width)
        const span = (ctx, w, h) => { const d = ctx.getImageData(0, 0, w, h).data; let l = w; let r = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 250) { if (x < l) l = x; if (x > r) r = x; }
          return r - l + 1; };
        const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.endsWith(`/${c.dataset.roll}00.webp`));
        const picture = new Image(); picture.src = url; await picture.decode();
        const own = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height }).getContext('2d');
        own.drawImage(picture, 0, 0);
        const g = c.getContext('2d'); const { width: w, height: h } = c;
        const clear = (x, y, dx, dy) => g.getImageData(x, y, dx, dy).data.every((v, i) => i % 4 !== 3 || v === 0);
        return { key: c.dataset.roll, card: c.clientWidth, edgesClear: clear(0, 0, w, 1) && clear(0, 0, 1, h) && clear(w - 1, 0, 1, h),
          // CSS px the whole picture is drawn across
          drawn: span(g, w, h) / (span(own, picture.width, picture.height) / picture.width) / Math.min(3, devicePixelRatio) };
      })));
      for (const car of cars) expect(car.edgesClear, `${car.key} touches the top or a side at ${width}px`).toBe(true);
      const [s, v] = cars.map((car) => car.drawn / metres[car.key].m); // CSS px per metre
      // each car fitted to its card on its own would differ by 2.8% (5.27 m and 5.12 m pictures at one width)
      expect(Math.abs(s / v - 1), `one scale for both cars at ${width}px`).toBeLessThan(0.015);
      // the V-Class gets its widest, or 90% of its card: the cards are tall enough never to be what holds it back
      expect(cars[1].drawn, `not needlessly small at ${width}px`).toBeGreaterThan(Math.min(metres.v.max, cars[1].card * 0.9) * 0.98 - 1); // 1px: a narrow card's solid edge rounds to a whole pixel
      const tops = await page.locator('#bf .vcard').evaluateAll((cs) => cs.map((c) => Math.round(c.getBoundingClientRect().top)));
      const sideBySide = width > 860 || (width > height && height <= 500); // wide screens, and phones on their side
      expect(tops[0] === tops[1], `cards ${sideBySide ? 'side by side' : 'stacked'} at ${width}x${height}`).toBe(sideBySide);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `sideways scroll at ${width}px`).toBeLessThanOrEqual(0);
    }
  });
});

// CC BY 4.0: the credit has to be published, and the son wants it off the homepage.
test('the 3D models are credited on the privacy page and not on the homepages', async ({ page }) => {
  await page.goto('legal/privacy/');
  const line = page.locator('main p', { hasText: 'Car pictures' });
  await expect(line).toHaveText('Car pictures: the S-Class 3D model by SipanBareyan and the V-Class 3D model by Car2022, both on Sketchfab, licensed CC BY 4.0, modified.');
  await expect(line.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/');
  for (const p of HOMES) {
    await page.goto(p || './');
    expect(await page.content()).not.toMatch(/SipanBareyan|Car2022|Sketchfab|creativecommons/);
  }
});
