// The locked brand is applied: lock-up logo (never live text), icons and manifest, tokens, fonts, no gold or bright colours.
import { test, expect } from '@playwright/test';
import { LIVE_BASE, sitemapPaths, pngPixels, findBodyPoint } from './helpers.mjs';

const BLACK = '#0B0B0C';
const SAMPLE = ['', 'pt/', 'es/', 'cruise/dover/', 'pt/events/goodwood/', 'es/airports/', 'legal/terms/'];
const IVORY_RGB = 'rgb(244, 241, 234)';
const BLACK_RGB = 'rgb(11, 11, 12)';
const JOST_STACK = /^"?Jost"?, "?Jost Fallback"?,/;

// The page itself is ivory with black Jost text, on every page and in every project (WebKit included). Read from the
// body's own computed style: on the home pages Playwright's iPhone WebKit once reported an unstyled body here.
// Read through a locator: WebKit's getComputedStyle(document.body) via page.evaluate returned a stale, unstyled body on the home pages while ivory was painted (debug run 50770134529).
test('body is ivory, black and set in the Jost stack on every page', async ({ page }) => {
  test.setTimeout(180_000);
  for (const p of sitemapPaths) {
    await page.goto(p || './');
    const b = await page.locator('body').evaluate((body) => {
      const cs = getComputedStyle(body);
      return { bg: cs.backgroundColor, fg: cs.color, font: cs.fontFamily };
    });
    expect.soft(b.bg, `/${p} body background`).toBe(IVORY_RGB);
    expect.soft(b.fg, `/${p} body text colour`).toBe(BLACK_RGB);
    expect.soft(b.font, `/${p} body font`).toMatch(JOST_STACK);
  }
});

// What users see: the colour actually painted behind the body (a screenshot pixel where only transparent boxes sit
// over the body) is ivory, in every project.
for (const p of ['', 'pt/']) {
  test(`painted body background is ivory on /${p}`, async ({ page }) => {
    await page.goto(p || './');
    const point = await page.evaluate(findBodyPoint);
    expect(point, `/${p}: a spot that shows the body background`).not.toBeNull();
    const pixel = pngPixels(await page.screenshot({ scale: 'css' }))(point.x, point.y);
    expect(pixel, `/${p} painted body background at ${JSON.stringify(point)}`).toBe(IVORY_RGB);
  });
}

// The logo is part of the page, not a second request, so it is there on the first paint (son, 22 Dec: it "glitched"
// for a split second when changing page). Every image request is refused here, and the ivory lock-up is still painted.
for (const p of ['', 'airports/', 'pt/cruise/dover/', 'legal/terms/']) {
  test(`/${p} logo is painted with every image request refused`, async ({ page }) => {
    await page.route(/\.(svg|png|webp|jpe?g)$/, (r) => r.abort());
    await page.goto(p || './');
    const box = await page.locator('header a.logo').boundingBox();
    const shot = await page.screenshot({ clip: box, scale: 'css' });
    const pixel = pngPixels(shot);
    let ivory = 0;
    for (let y = 0; y < shot.readUInt32BE(20); y++) for (let x = 0; x < shot.readUInt32BE(16); x++) if (/^rgb\(2[0-4]\d, 2[0-4]\d, 2[0-4]\d\)$/.test(pixel(x, y))) ivory++;
    expect(ivory, 'ivory pixels in the logo box').toBeGreaterThan(100);
    await expect(page.locator('header a.logo')).toHaveAccessibleName('Black Crown');
    await expect(page.locator('header img')).toHaveCount(0);
  });
}

// Between pages the header stays where it is (a cross-document view transition), except for readers who prefer less motion.
for (const [reducedMotion, expected] of [['no-preference', true], ['reduce', false]]) {
  test(`moving between pages with motion "${reducedMotion}" ${expected ? 'keeps the header still' : 'has no transition'}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'pagereveal is checked in Chromium');
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => addEventListener('pagereveal', (e) => { window.__transition = !!e.viewTransition; }));
    await page.goto('./');
    await page.locator('header nav.menu a').nth(1).click();
    await page.waitForURL(/airports/);
    await expect.poll(() => page.evaluate(() => window.__transition)).toBe(expected);
    expect(await page.locator('header').evaluate((h) => getComputedStyle(h).viewTransitionName)).toBe('site-header');
  });
}

// The menu never changes face after it is first drawn: with slow fonts it keeps what it painted first.
for (const delay of [30, 800]) {
  test(`menu text does not swap when the fonts arrive ${delay}ms late`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'first-paint timing is checked in Chromium');
    await page.route(/\.woff2$/, async (r) => { await new Promise((done) => setTimeout(done, delay)); await r.continue(); });
    await page.addInitScript(() => {
      const widths = () => [...document.querySelectorAll('header nav.menu a')].map((a) => a.getBoundingClientRect().width);
      new PerformanceObserver((list) => { if (list.getEntriesByName('first-contentful-paint').length) window.__first = widths(); })
        .observe({ type: 'paint', buffered: true });
    });
    await page.goto('./');
    await page.waitForFunction(() => window.__first);
    await page.waitForTimeout(delay + 300);
    const [first, later] = await page.evaluate(() => [window.__first, [...document.querySelectorAll('header nav.menu a')].map((a) => a.getBoundingClientRect().width)]);
    expect(later).toEqual(first);
  });
}

// Text autosizing off: mobile browsers must not enlarge text on their own (iOS Safari does it in landscape, and
// iPhone WebKit's autosizing left the long home pages with an unstyled body in getComputedStyle).
test('text autosizing is off (text-size-adjust 100% on html)', async ({ page }) => {
  await page.goto('./');
  const css = await page.evaluate(async () => (await fetch('styles.css')).text());
  expect(css).toMatch(/html\{[^}]*-webkit-text-size-adjust:100%[^}]*\}/);
  expect(css).toMatch(/html\{[^}]*(?<!-webkit-)text-size-adjust:100%[^}]*\}/);
});

/** Width and height from a PNG header. */
const pngSize = (buf) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];

for (const p of SAMPLE) {
  test.describe(`brand on /${p}`, () => {
    test.beforeEach(async ({ page }) => { await page.goto(p || './'); await page.evaluate(() => document.fonts.ready); });

    test('header is one row at desktop widths, logo aligned with the content', async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) < 1024, 'desktop layout only');
      const g = await page.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        // the leftmost ink of the lock-up (independent of the ratio in the CSS)
        const inkLeft = Math.min(...[...document.querySelectorAll('header .logo path')].map((path) => path.getBoundingClientRect().left));
        return { header: box('header').height, logo: box('header .logo'), nav: box('header nav'), lang: box('header .lang'), h1: box('h1'), inkLeft };
      });
      expect(g.header, 'header height').toBeLessThanOrEqual(100);
      if (p === 'pt/' && page.viewportSize().width === 1280) {
        const lines = await page.locator('.hero h1').evaluate((h) => h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight));
        expect(lines, 'PT headline lines at 1280').toBeLessThanOrEqual(3.05);
      }
      for (const part of [g.nav, g.lang].filter(Boolean)) expect(Math.abs(part.top + part.height / 2 - (g.logo.top + g.logo.height / 2))).toBeLessThan(8);
      expect(Math.abs(g.inkLeft - g.h1.left), 'logo ink starts where the content starts').toBeLessThanOrEqual(1);
    });

    test('focus ring shows on buttons against what is behind them', async ({ page }) => {
      const rings = await page.evaluate(() => {
        const opaque = (c) => c && !/rgba\(.*, 0\)$/.test(c) && c !== 'transparent';
        const behind = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (opaque(c)) return c; } return 'rgb(255, 255, 255)'; };
        return [...document.querySelectorAll('.btn')].filter((b) => b.offsetParent !== null).map((b) => {
          b.focus({ focusVisible: true });
          const cs = getComputedStyle(b);
          return { btn: b.textContent.trim().slice(0, 30), visible: b.matches(':focus-visible'), style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), colour: cs.outlineColor, behind: behind(b) };
        });
      });
      if (['', 'pt/', 'es/'].includes(p)) expect(rings.length).toBeGreaterThan(0);
      for (const r of rings) {
        expect(r.visible, r.btn).toBeTruthy();
        expect(r.style, r.btn).toBe('solid');
        expect(r.width, r.btn).toBeGreaterThanOrEqual(2);
        expect(r.colour, `${r.btn}: ring same colour as the background behind it`).not.toBe(r.behind);
      }
    });

    test('header uses the horizontal lock-up, not live text', async ({ page }) => {
      const logo = page.locator('header a.logo svg');
      await expect(logo).toHaveCount(1);
      await expect(logo).toHaveAttribute('role', 'img');
      await expect(logo).toHaveAttribute('aria-label', 'Black Crown');
      expect(await logo.locator('path').count(), 'mark and wordmark').toBe(2);
      const box = await logo.boundingBox();
      expect(box.width, 'lock-up minimum size').toBeGreaterThanOrEqual(120);
      expect(box.width / box.height, 'lock-up proportions').toBeCloseTo(1226.4 / 266, 1);
      expect((await page.locator('header a.logo').innerText()).trim()).toBe('');
      expect(await page.locator('header').innerText()).not.toMatch(/BLACK CROWN/i);
      // ivory lock-up sits on the black band
      expect(await page.locator('.top').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(11, 11, 12)');
    });

    test('favicons, apple-touch icon, manifest and theme colour', async ({ page, request, baseURL }) => {
      const head = await page.evaluate(() => ({
        icons: [...document.querySelectorAll('link[rel=icon]')].map((l) => [l.href, l.type, l.sizes.value]),
        apple: document.querySelector('link[rel=apple-touch-icon]')?.href,
        manifest: document.querySelector('link[rel=manifest]')?.href,
        theme: document.querySelector('meta[name=theme-color]')?.content,
        og: document.querySelector('meta[property="og:image"]')?.content,
      }));
      expect(head.theme).toBe(BLACK);
      expect(head.icons.map((i) => i[0].split('/').pop())).toEqual(['favicon.ico', 'favicon.svg']);
      expect(head.icons[1][1]).toBe('image/svg+xml');
      for (const [href] of head.icons) expect((await request.get(href)).status()).toBe(200);
      const apple = await request.get(head.apple);
      expect(apple.status()).toBe(200);
      expect(pngSize(await apple.body())).toEqual([180, 180]);

      const res = await request.get(head.manifest);
      expect(res.status()).toBe(200);
      const man = JSON.parse(await res.text());
      expect(man.theme_color).toBe(BLACK);
      expect(man.background_color).toBe(BLACK);
      expect(man.icons.map((i) => [i.sizes, i.purpose])).toEqual([['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
      for (const icon of man.icons) {
        expect(icon.src.startsWith('/'), 'manifest paths must be relative on GitHub Pages').toBeFalsy();
        const r = await request.get(new URL(icon.src, head.manifest).href);
        expect(r.status()).toBe(200);
        expect(pngSize(await r.body()).join('x')).toBe(icon.sizes);
      }

      expect(head.og).toBe(LIVE_BASE + 'og-image-1200x630.png');
      const og = await request.get(new URL(head.og.slice(LIVE_BASE.length), baseURL).href);
      expect(og.status()).toBe(200);
      expect(pngSize(await og.body())).toEqual([1200, 630]);
    });

    test('tokens and fonts: Jost body, Tenor Sans headings, Jost caps nav', async ({ page }) => {
      const t = await page.evaluate(() => {
        const cs = (s) => getComputedStyle(document.querySelector(s));
        const nav = document.querySelector('header .lang a') || document.querySelector('header nav a');
        // What the text is really drawn in, in any engine: a probe that inherits the element's font family and weight (at a
        // fixed large size, so small caps labels can be told apart too) must be as wide as the same probe set to the brand
        // stack, and as wide as the web font itself (font-display optional + preload: the web font is drawn, not its fallback).
        // Two controls keep the probe honest: the brand stack must differ from plain monospace (one of its faces is really
        // drawn) and the element's own font must differ from a non-brand serif (the probe can tell fonts apart).
        const width = (el, family) => {
          const s = document.createElement('span');
          s.textContent = 'Hamburgefonstiv Wimbledon 0123';
          s.style.cssText = 'position:absolute;white-space:nowrap;visibility:hidden;font-size:40px;letter-spacing:0;text-transform:none' + (family ? `;font-family:${family}` : '');
          el.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w;
        };
        const drawn = (el, stack) => ({ own: width(el, ''), brand: width(el, `${stack}, monospace`), mono: width(el, 'monospace'),
          web: width(el, `${stack.split(',')[0]}, monospace`), plain: width(el, '"Times New Roman", serif') });
        const main = [...document.querySelectorAll('main p')].find((x) => x.getClientRects().length) || document.body; // a paragraph on screen
        return {
          drawn: {
            body: drawn(main, '"Jost", "Jost Fallback"'),
            h1: drawn(document.querySelector('h1'), '"Tenor Sans", "Tenor Sans Fallback"'),
            // a caps label that is on screen (on phones the menu links of some pages are folded away)
            ...(nav.getClientRects().length ? { nav: drawn(nav, '"Jost", "Jost Fallback"') } : {}),
          },
          token: getComputedStyle(document.documentElement).getPropertyValue('--bc-black').trim(),
          h1: cs('h1').fontFamily, h1w: cs('h1').fontWeight,
          nav: [getComputedStyle(nav).fontFamily, getComputedStyle(nav).fontWeight, getComputedStyle(nav).textTransform, getComputedStyle(nav).letterSpacing, getComputedStyle(nav).fontSize],
          jost: document.fonts.check('400 16px Jost') && document.fonts.check('500 16px Jost'),
          tenor: document.fonts.check('400 40px "Tenor Sans"'),
          loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
        };
      });
      // The page itself first, so a broken body style is the failure you read, not a font symptom of it. Body read through a
      // locator (WebKit stale getComputedStyle(document.body), debug run 50770134529).
      Object.assign(t, await page.locator('body').evaluate((body) => {
        const cs = getComputedStyle(body);
        return { body: cs.fontFamily, bodyBg: cs.backgroundColor, bodyFg: cs.color };
      }));
      expect(t.bodyBg, 'body background is ivory').toBe(IVORY_RGB);
      expect(t.bodyFg, 'body text is black').toBe(BLACK_RGB);
      expect(t.body, 'body font is the Jost stack').toMatch(JOST_STACK);
      expect(t.token).toBe(BLACK);
      for (const [el, d] of Object.entries(t.drawn)) {
        expect(Math.abs(d.brand - d.mono), `${el}: a brand face (web font or its fallback) is drawn, not the generic`).toBeGreaterThan(2);
        expect(Math.abs(d.own - d.plain), `${el}: the probe tells the brand font from a plain serif`).toBeGreaterThan(2);
        expect(d.own, `${el} is drawn in the brand font stack`).toBeCloseTo(d.brand, 1);
        expect(d.own, `${el} is drawn in the web font itself`).toBeCloseTo(d.web, 1);
      }
      expect(t.h1).toMatch(/^"?Tenor Sans"?,/);
      expect(t.nav[0]).toMatch(JOST_STACK);
      expect(t.h1w).toBe('400');
      expect(t.nav.slice(1, 3)).toEqual(['500', 'uppercase']);
      expect(parseFloat(t.nav[3]) / parseFloat(t.nav[4])).toBeCloseTo(0.16, 2);
      expect(t.jost && t.tenor).toBeTruthy();
      expect(t.loaded).toEqual(expect.arrayContaining(['Jost', 'Tenor Sans']));
    });

    test('no graphite mark in the hero (the header lock-up is the logo); no gold or bright colours; text in black, ivory or ink muted', async ({ page }) => {
      await expect(page.locator('.hero-mark, .bc-mark-graphite')).toHaveCount(0);

      const found = await page.evaluate(() => {
        const rgb = (s) => [...s.matchAll(/rgba?\(([^)]+)\)/g)].map((m) => m[1].split(/[ ,/]+/).filter(Boolean).map(Number));
        const chroma = ([r, g, b, a = 1]) => (a === 0 ? 0 : (Math.max(r, g, b) - Math.min(r, g, b)) / 255);
        const bright = []; const textColours = new Set(); const gradients = [];
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor', 'outlineColor', 'backgroundImage']) {
            for (const c of rgb(cs[prop])) if (chroma(c) > 0.12) bright.push(`${el.tagName}.${el.className} ${prop} ${cs[prop]}`);
          }
          if (cs.backgroundImage.includes('gradient') && !el.classList.contains('top')) gradients.push(el.tagName + '.' + el.className);
          const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (ownText && el.offsetParent !== null) textColours.add(cs.color.replace(/rgba?\((\d+), (\d+), (\d+).*/, '$1,$2,$3'));
        }
        return { bright, textColours: [...textColours], gradients };
      });
      expect(found.bright, 'gold or bright accent colours').toEqual([]);
      expect(found.gradients, 'gradients only on the dark hero band').toEqual([]);
      const allowed = ['11,11,12', '244,241,234', '92,90,85']; // black, ivory, ink muted
      expect(found.textColours.filter((c) => !allowed.includes(c)), 'text colours').toEqual([]);
    });
  });
}

test('the brand files the site ships are the vendored kit', async ({ request, baseURL }) => {
  for (const f of ['favicon-16.svg', 'favicon-32.svg', 'brand/tokens.css', 'fonts/jost-latin-400-normal.woff2', 'fonts/jost-latin-500-normal.woff2', 'fonts/tenor-sans-latin-400-normal.woff2']) {
    expect((await request.get(new URL(f, baseURL).href)).status(), f).toBe(200);
  }
  expect(await (await request.get(new URL('brand/tokens.css', baseURL).href)).text()).not.toContain('bc-mark-graphite'); // no mark on the site
  const css = await (await request.get(new URL('styles.css', baseURL).href)).text();
  expect(css).not.toMatch(/Syncopate|'Inter'|fonts\.googleapis|gold/i);
  expect(css).not.toMatch(/#[0-9a-f]{6}\b/i); // colours come from tokens.css only
});

// optional + preload: Jost and Tenor Sans are in place before first paint or not used at all, so text never reflows late.
// The fallback faces (size-adjusted local Arial) and the font stacks come only from the kit's tokens.css.
test('every Jost and Tenor Sans @font-face uses font-display optional; fallbacks come from the kit', async ({ page }) => {
  await page.goto('./');
  const f = await page.evaluate(() => {
    const faces = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSFontFaceRule)
      .map((r) => ({ family: r.style.getPropertyValue('font-family').replace(/["']/g, '').trim(), display: r.style.getPropertyValue('font-display'),
        sheet: r.parentStyleSheet.href.split('/').pop(), adjust: r.style.getPropertyValue('size-adjust') }));
    const root = getComputedStyle(document.documentElement);
    return { faces, body: root.getPropertyValue('--bc-font-body'), display: root.getPropertyValue('--bc-font-display') };
  });
  const web = f.faces.filter((x) => /^(Jost|Tenor Sans)$/.test(x.family));
  expect(web.map((x) => x.family).sort()).toEqual(['Jost', 'Jost', 'Tenor Sans']);
  for (const x of web) expect(x.display, `${x.family} font-display`).toBe('optional');
  const fallback = f.faces.filter((x) => /Fallback$/.test(x.family));
  expect(fallback.map((x) => [x.family, x.sheet])).toEqual([['Jost Fallback', 'tokens.css'], ['Tenor Sans Fallback', 'tokens.css']]);
  expect(f.body).toMatch(/^\s*"Jost", "Jost Fallback",/);
  expect(f.display).toMatch(/^\s*"Tenor Sans", "Tenor Sans Fallback",/);
});

// Tenor Sans Fallback (108%) is sized so a heading takes the same width whether or not the web fonts arrive.
// We compare each heading's one-line width, not its line count: where a line ends is all-or-nothing, and the /es/ h1
// at 375px has about 4px (1%) to spare on its last line, so the line count flips with the local font the fallback
// resolves to (Liberation Sans here, Arial or another metric twin elsewhere) while the widths stay close (largest gap 3.8%, "Instant fixed quote").
for (const p of ['', 'pt/', 'es/']) {
  test(`/${p} h1 and h2 take the same width at 375px with the web fonts blocked`, async ({ browser }) => {
    const measure = async (block) => {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 667 } });
      const page = await ctx.newPage();
      if (block) await page.route(/\.woff2$/, (r) => r.abort());
      await page.goto(p || './');
      await page.evaluate(() => document.fonts.ready);
      const out = await page.evaluate(() => ({
        faces: Object.fromEntries([...document.fonts].map((f) => [f.family.replace(/"/g, ''), f.status])),
        heads: [...document.querySelectorAll('h1, h2')].filter((h) => h.getClientRects().length).map((h) => {
          const s = document.createElement('span');
          s.textContent = h.textContent; s.style.cssText = 'position:absolute;white-space:nowrap;visibility:hidden';
          h.appendChild(s); const w = s.getBoundingClientRect().width; s.remove();
          return { name: `${h.tagName} "${h.textContent.trim().slice(0, 40)}"`, width: w };
        }),
      }));
      await ctx.close();
      return out;
    };
    const web = await measure(false), blocked = await measure(true);
    test.skip(blocked.faces['Tenor Sans Fallback'] !== 'loaded',
      'no Arial-metric local font (Arial, Liberation Sans or Arimo) on this machine for the fallback face: install fonts-liberation');
    expect(web.faces['Tenor Sans'], 'web-font render uses Tenor Sans').toBe('loaded');
    expect(blocked.faces['Tenor Sans'], 'fonts really blocked').not.toBe('loaded');
    expect(web.heads.length).toBeGreaterThan(1);
    expect(blocked.heads.map((h) => h.name)).toEqual(web.heads.map((h) => h.name));
    for (const [i, h] of web.heads.entries()) {
      const ratio = blocked.heads[i].width / h.width;
      expect(Math.abs(ratio - 1), `${h.name}: fallback width ${(ratio * 100).toFixed(1)}% of Tenor Sans`).toBeLessThanOrEqual(0.05);
    }
  });
}
