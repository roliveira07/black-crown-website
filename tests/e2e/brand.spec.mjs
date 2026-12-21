// The locked brand is applied: lock-up logo (never live text), icons and manifest, tokens, fonts, no gold or bright colours.
import { test, expect } from '@playwright/test';
import { LIVE_BASE } from './helpers.mjs';

const BLACK = '#0B0B0C';
const SAMPLE = ['', 'pt/', 'es/', 'cruise/dover/', 'pt/events/goodwood/', 'es/airports/', 'legal/terms/'];

/** Width and height from a PNG header. */
const pngSize = (buf) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];

for (const p of SAMPLE) {
  test.describe(`brand on /${p}`, () => {
    test.beforeEach(async ({ page }) => { await page.goto(p || './'); await page.evaluate(() => document.fonts.ready); });

    test('header is one row at desktop widths, logo aligned with the content', async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) < 1024, 'desktop layout only');
      const g = await page.evaluate(async () => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        const img = document.querySelector('header .logo img'); await img.decode();
        // find the leftmost visible pixel of the rendered lock-up (independent of the ratio in the CSS)
        const r = img.getBoundingClientRect(), W = Math.round(r.width * 4), H = Math.round(r.height * 4);
        const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, W, H);
        const d = ctx.getImageData(0, 0, W, H).data; let min = W;
        for (let y = 0; y < H; y++) for (let x = 0; x < min; x++) if (d[(y * W + x) * 4 + 3] > 8) { min = x; break; }
        return { header: box('header').height, logo: box('header .logo'), nav: box('header nav'), lang: box('header .lang'), h1: box('h1'),
          inkLeft: r.left + min / 4 };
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
      const img = page.locator('header a.logo img');
      await expect(img).toHaveCount(1);
      expect(await img.getAttribute('src')).toMatch(/brand\/logo\/lockup-horizontal-ivory\.svg$/);
      await expect(img).toHaveAttribute('alt', 'Black Crown');
      expect(await img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBeTruthy();
      const box = await img.boundingBox();
      expect(box.width, 'lock-up minimum size').toBeGreaterThanOrEqual(120);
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

    test('tokens and fonts: Jost body, Tenor Sans headings, Jost caps nav', async ({ page, browserName }) => {
      const t = await page.evaluate(() => {
        const cs = (s) => getComputedStyle(document.querySelector(s));
        const nav = document.querySelector('header .lang a') || document.querySelector('header nav a');
        // What the text is really drawn in, in any engine: a probe that inherits the element's font family and weight (at a
        // fixed large size, so small caps labels can be told apart too) must be as wide as the same probe set to the brand
        // stack. The brand stack ends in monospace, so it is only wider or narrower than plain monospace if one of its faces
        // (the web font or its size-adjusted local fallback) is really drawn. We don't compare with the browser default: in
        // WebKit on Linux the default can be the very font the fallback face points at, which made that check meaningless.
        const width = (el, family) => {
          const s = document.createElement('span');
          s.textContent = 'Hamburgefonstiv Wimbledon 0123';
          s.style.cssText = 'position:absolute;white-space:nowrap;visibility:hidden;font-size:40px;letter-spacing:0;text-transform:none' + (family ? `;font-family:${family}` : '');
          el.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w;
        };
        const drawn = (el, stack) => ({ own: width(el, ''), brand: width(el, `${stack}, monospace`), mono: width(el, 'monospace'),
          // for the CI debug print only
          web: width(el, `${stack.split(',')[0]}, monospace`), plain: width(el, 'initial') });
        const main = document.querySelector('main p') || document.body;
        return {
          // TEMP (remove once WebKit is understood): what each engine really loaded and used
          debug: {
            faces: [...document.fonts].map((f) => [f.family.replace(/"/g, ''), f.weight, f.status, f.display ?? '?'].join(' ')),
            preloads: [...document.querySelectorAll('link[rel=preload][as=font]')].map((l) => l.href.split('/').pop()),
            requests: performance.getEntriesByType('resource').filter((r) => /\.woff2$/.test(r.name))
              .map((r) => `${r.name.split('/').pop()} via ${r.initiatorType} start ${Math.round(r.startTime)}ms end ${Math.round(r.responseEnd)}ms`),
            firstPaint: Math.round(performance.getEntriesByType('paint')[0]?.startTime ?? -1),
            computed: { body: getComputedStyle(document.body).fontFamily, mainP: getComputedStyle(main).fontFamily },
          },
          drawn: {
            body: drawn(main, '"Jost", "Jost Fallback"'),
            h1: drawn(document.querySelector('h1'), '"Tenor Sans", "Tenor Sans Fallback"'),
            // a caps label that is on screen (on phones the menu links of some pages are folded away)
            ...(nav.getClientRects().length ? { nav: drawn(nav, '"Jost", "Jost Fallback"') } : {}),
          },
          token: getComputedStyle(document.documentElement).getPropertyValue('--bc-black').trim(),
          body: cs('body').fontFamily, bodyBg: cs('body').backgroundColor, bodyFg: cs('body').color,
          h1: cs('h1').fontFamily, h1w: cs('h1').fontWeight,
          nav: [getComputedStyle(nav).fontFamily, getComputedStyle(nav).fontWeight, getComputedStyle(nav).textTransform, getComputedStyle(nav).letterSpacing, getComputedStyle(nav).fontSize],
          jost: document.fonts.check('400 16px Jost') && document.fonts.check('500 16px Jost'),
          tenor: document.fonts.check('400 40px "Tenor Sans"'),
          loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
        };
      });
      // TEMP CI debug print for WebKit, before any expect so it shows even when one fails.
      if (process.env.CI === 'true' && browserName === 'webkit') {
        console.log(`[fonts-debug] ${test.info().project.name} /${p} ${JSON.stringify({ ...t.debug, drawn: t.drawn })}`);
      }
      expect(t.token).toBe(BLACK);
      for (const [el, d] of Object.entries(t.drawn)) {
        expect(Math.abs(d.brand - d.mono), `${el}: a brand face (web font or its fallback) is drawn, not the generic`).toBeGreaterThan(2);
        expect(d.own, `${el} is drawn in the brand font stack`).toBeCloseTo(d.brand, 1);
      }
      // Playwright's WebKit with iPhone emulation reported "-webkit-standard" for body on the home pages while desktop
      // WebKitGTK 2.52 reports the brand stack; the drawn-width checks above are what count in WebKit.
      if (browserName !== 'webkit') {
        expect(t.body).toMatch(/^"?Jost"?,/);
        expect(t.h1).toMatch(/^"?Tenor Sans"?,/);
        expect(t.nav[0]).toMatch(/^"?Jost"?,/);
      }
      expect(t.h1w).toBe('400');
      expect(t.bodyBg).toBe('rgb(244, 241, 234)'); // ivory
      expect(t.bodyFg).toBe('rgb(11, 11, 12)');    // black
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
