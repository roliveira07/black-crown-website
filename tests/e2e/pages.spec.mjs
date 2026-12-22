import { readFileSync } from 'node:fs';
// Every sitemap URL loads, is in the right language, links its translations, and fits the screen.
import { test, expect } from '@playwright/test';
import { sitemapPaths, langOf, LIVE_BASE, watchErrors, blockExternal, seo, renderSeo, content, company, prices, usd } from './helpers.mjs';
const SKIP = { en: 'Skip to content', pt: 'Saltar para o conteúdo', es: 'Saltar al contenido' };

const keyOf = (p) => p.replace(/^(pt|es)\//, '');

test('the sitemap lists all 65 pages', () => {
  expect(sitemapPaths.length).toBe(65);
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

// Search snippets: every page's title and meta description are exactly the ones in data/seo.json (prices from
// prices.json), titles at most 60 characters and descriptions at most 155.
test('data/seo.json holds no literal price (prices come only from prices.json)', () => {
  const raw = readFileSync(new URL('../../data/seo.json', import.meta.url), 'utf8');
  expect(raw.match(/[£$](?!\{)/g), 'a £ or $ not followed by a {placeholder}').toBeNull();
  expect(raw.match(/\d+\s?(GBP|USD)\b/g), 'an amount in GBP/USD').toBeNull();
});
// The homepage quote rounds dollars half up (Math.round); the pages built in Python have to say the same figure.
test('every dollar figure beside a pound price is that price, rounded half up', () => {
  let seen = 0;
  const wrong = [];
  for (const p of sitemapPaths) {
    const html = readFileSync(new URL(`../../docs/${p}index.html`, import.meta.url), 'utf8');
    for (const [, gbp, dollars] of html.matchAll(/£(\d+)[^£$]{0,80}\$(\d+)/g)) {
      seen += 1;
      if (Number(dollars) !== usd(Number(gbp))) wrong.push(`/${p}: £${gbp} with $${dollars}`);
    }
  }
  expect(wrong).toEqual([]);
  expect(seen, 'the pattern still finds the figures').toBeGreaterThan(50);
});
test('data/seo.json covers exactly the sitemap', () => {
  expect(Object.keys(seo).filter((k) => !k.startsWith('_')).sort()).toEqual(sitemapPaths.map((p) => '/' + p).sort());
});
for (const p of sitemapPaths) {
  test(`/${p} title and description match data/seo.json and fit`, async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1000, 'markup check, not layout');
    await page.goto(p || './');
    const title = await page.title();
    const desc = await page.locator('meta[name=description]').getAttribute('content');
    expect(title).toBe(renderSeo(seo['/' + p].title));
    expect(desc).toBe(renderSeo(seo['/' + p].desc));
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
    expect([...title].length).toBeLessThanOrEqual(60);
    expect([...desc].length).toBeLessThanOrEqual(155);
    expect(desc.length).toBeGreaterThan(50);
    expect(title).not.toMatch(/\| Black Crown Executive Chauffeurs$/);
    expect(desc).not.toMatch(/[£$]\{|\{[a-z]/); // every placeholder rendered
  });
}

// No response-time promise anywhere: every page's full HTML (including the booking script's thank-you text) and every
// string in content.json: "within/in under N minutes|hours" in any language, and "shortly", "straight away" etc. when
// tied to replying/quoting/confirming. The London City journey-time line ("in the City or the West End within the hour")
// is about driving time and is allowed.
const REPLY = String.raw`\b(reply|replies|replying|respond\w*|quote|quotes|quoting|confirm\w*|responde\w*|damos|enviamos|confirmamos|cotiza\w*|orçamento)\b`;
const SOON = String.raw`\b(shortly|em breve|en breve)\b`;
const PROMISE = [
  /within the hour|dentro de uma hora|en menos de una hora/i,
  // any "within / in under N minutes|hours" in EN, PT or ES
  /\b(within|in under|em menos de|en menos de|dentro de)\s+\d+\s*(min|minutes|minutos|hours?|horas?)\b/i,
  // "shortly" / "em breve" / "en breve" only when tied to replying, quoting or confirming (either order)
  new RegExp(`${REPLY}[^.<"]{0,60}${SOON}|${SOON}[^.<"]{0,60}${REPLY}`, 'i'),
  /\b(reply|replies|respond|quote|quotes|confirm|confirms)\b[^.<"]{0,60}\b(straight away|right away|immediately)\b/i,
  /\b(respond\w*|damos|confirm\w*)\b[^.<"]{0,60}\b(de imediato|imediatamente)\b/i,
  /\b(respond\w*|damos|confirm\w*)\b[^.<"]{0,60}\b(al momento|inmediatamente)\b/i,
];
const JOURNEY_TIME = /you are in the City or the West End within the hour/g;
const promiseIn = (text) => PROMISE.map((re) => text.replace(JOURNEY_TIME, '').match(re)?.[0]).find(Boolean) ?? null;
test('content.json makes no response-time promise', () => {
  for (const [lang, strings] of Object.entries(content)) {
    for (const [k, v] of Object.entries(strings)) expect(promiseIn(JSON.stringify(v)), `${lang}.${k}`).toBeNull();
  }
});
test('booking backend email templates make no response-time promise', () => {
  const gs = readFileSync(new URL('../../backend/Code.gs', import.meta.url), 'utf8');
  const msg = gs.slice(gs.indexOf('var MSG'));
  expect(gs.indexOf('var MSG'), 'MSG block found in Code.gs').toBeGreaterThan(0);
  expect(promiseIn(msg)).toBeNull();
});
for (const p of sitemapPaths) {
  test(`/${p} makes no response-time promise`, async ({ request, baseURL }) => {
    const html = await (await request.get(new URL(p || './', baseURL).href)).text();
    expect(promiseIn(html)).toBeNull();
  });
}

// Fonts are preloaded and never swap in late, so text doesn't reflow after first paint (it did at 860/861px in PT/ES).
for (const p of ['', 'pt/', 'es/', 'pt/airports/heathrow/']) {
  test(`/${p} has no layout shift from font loading at tablet widths`, async ({ browser, browserName }) => {
    test.skip(browserName === 'webkit', 'no Layout Instability API in WebKit');
    for (const width of [641, 760, 860, 861, 1024]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await ctx.newPage();
      await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
      await page.goto(p || './');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__cls), `layout shift at ${width}px`).toBeLessThan(0.05);
      expect(await page.locator('link[rel=preload][as=font]').count()).toBe(3);
      await ctx.close();
    }
  });
}

// The home titles say what the business is (son, 21 Dec).
for (const [p, title] of [['', 'Black Crown Executive Chauffeurs | London'], ['pt/', 'Black Crown Executive Chauffeurs | Motoristas em Londres'],
  ['es/', 'Black Crown Executive Chauffeurs | Chóferes en Londres']]) {
  test(`/${p} tab title names the business`, async ({ page }) => {
    await page.goto(p || './');
    await expect(page).toHaveTitle(title);
  });
}

// Web fonts blocked (slow network, font-display optional gives up): the size-adjusted fallback faces from the kit keep the
// PT/ES menu on one row, and from 960px the whole header (logo, menu, languages) is one row.
for (const p of ['pt/', 'es/']) {
  test(`/${p} menu is one row on tablets and the header one row from 960px, with the web fonts blocked`, async ({ browser }) => {
    for (const width of [641, 860, 861, 959, 960, 1024]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await ctx.newPage();
      await page.route(/\.woff2$/, (r) => r.abort());
      await page.goto(p);
      await page.evaluate(() => document.fonts.ready);
      const h = await page.evaluate(() => {
        const items = (s) => [...document.querySelectorAll(s)].filter((a) => a.getClientRects().length);
        const tops = (s) => [...new Set(items(s).map((a) => Math.round(a.getBoundingClientRect().top)))];
        return { n: items('header nav a, header .lang a').length, menu: tops('header nav a'), all: tops('header nav a, header .lang a'),
          wrapped: items('header nav a, header .lang a').filter((a) => a.getClientRects().length > 1).length,
          loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) };
      });
      expect(h.loaded, 'web fonts really blocked').not.toContain('Jost');
      expect(h.n, 'menu and language links shown').toBe(8);
      expect(h.menu, `menu on one row at ${width}px`).toHaveLength(1);
      if (width >= 960) expect(h.all, `one header row at ${width}px`).toHaveLength(1);
      expect(h.wrapped, `no link wraps at ${width}px`).toBe(0);
      await ctx.close();
    }
  });
}

// ---------- the three English guides for cruise passengers (src/cruise_guides.py)
const HEATHROW = 'cruise/southampton-to-heathrow/';
const AMERICANS = 'cruise/american-visitors/';
const OPTIONS = 'cruise/southampton-to-london/';
const fare = (id, car = 'v') => prices.routes.find((r) => r.id === id)[car];
const money = (gbp) => `£${gbp} (≈ $${usd(gbp)})`;
const docs = (p) => readFileSync(new URL(`../../docs/${p}index.html`, import.meta.url), 'utf8');

for (const p of [HEATHROW, AMERICANS, OPTIONS]) {
  test.describe(`cruise guide /${p}`, () => {
    test.beforeEach(async ({ page }) => { await blockExternal(page); await page.goto(p); });

    test('is listed, English only, with its crumb, the Cruise menu item marked and an email to start', async ({ page }) => {
      expect(sitemapPaths).toContain(p);
      expect(readFileSync(new URL('../../docs/llms.txt', import.meta.url), 'utf8')).toContain(LIVE_BASE + p);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(0);
      await expect(page.locator('header .lang')).toHaveCount(0);
      await expect(page.locator('header nav.menu a[aria-current]')).toHaveText(['Cruise']);
      await expect(page.locator('.crumb a')).toHaveText(['Home', 'Cruise transfers']);
      await expect(page.locator(`a.btn[href^="mailto:${company.email}?subject="]`).first()).toBeVisible();
      await expect(page.locator('a[href$="legal/terms/index.html"]').first()).toBeVisible();
    });

    test('has FAQ structured data that says exactly what the page shows, and a breadcrumb', async ({ page }) => {
      const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())['@graph'];
      const faq = graph.find((n) => n['@type'] === 'FAQPage').mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
      const shown = await page.locator('#faq details').evaluateAll((ds) => ds.map((d) => [d.querySelector('summary').textContent, d.querySelector('p').textContent]));
      expect(shown.length).toBeGreaterThan(4);
      expect(faq).toEqual(shown);
      expect(graph.find((n) => n['@type'] === 'BreadcrumbList').itemListElement.at(-1).item).toBe(LIVE_BASE + p);
    });

    test('promises no free waiting from docking, and sends readers to the booking terms', () => {
      const html = docs(p);
      expect(html).not.toMatch(/60[\s-]?min|free waiting/i);
      // said in the list and in the answer on late ships, on the page whose copy had a waiting line
      const said = html.split('We agree your pickup time from the disembarkation time your cruise line gives you, and track the ship.').length - 1;
      expect(said).toBe(p === HEATHROW ? 3 : 0); // list, answer, and the answer again in the structured data
      if (p !== OPTIONS) expect(html).toContain('Princess may have updated its flight times since we read them, so check its page before you book.');
    });

    test('every pound figure comes from data/prices.json', () => {
      const allowed = new Set([...prices.routes.flatMap((r) => [r.v, r.s]), 20 /* UK ETA fee */]);
      const figures = [...docs(p).matchAll(/£(\d+)/g)].map((m) => Number(m[1]));
      expect(figures.length, 'the pattern still finds the figures').toBeGreaterThan(3);
      expect(figures.filter((n) => !allowed.has(n))).toEqual([]);
    });

    test('fits a 320px screen with every answer open', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.locator('details').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });
  });
}

test('the Heathrow guide prices the journey and the tour', async ({ page }) => {
  await page.goto(HEATHROW);
  const main = page.locator('main');
  await expect(main).toContainText(`It is £${fare('sou-lhr')} per car (≈ $${usd(fare('sou-lhr'))}) in a Mercedes V-Class`);
  await expect(main).toContainText(`is ${money(fare('sou-lhr', 's'))}`);
  await expect(main).toContainText(`£${fare('sou-tour')} in a V-Class (≈ $${usd(fare('sou-tour'))}) or £${fare('sou-tour', 's')} in an S-Class`);
  await expect(main).toContainText('You pay one price for the car, so the cost for each person falls as your group grows.');
});

test('the guide for Americans prices each port in both cars', async ({ page }) => {
  await page.goto(AMERICANS);
  const rows = page.locator('#ports tr:has(td)');
  await expect(rows).toHaveText(['sou', 'dov', 'til'].map((id, i) => new RegExp(
    `^${['Southampton', 'Dover', 'Tilbury'][i]}£${fare(id)}approx\\. \\$${usd(fare(id))}£${fare(id, 's')}approx\\. \\$${usd(fare(id, 's'))}$`)));
  await expect(page.locator('main')).toContainText(`Southampton to Heathrow is ${money(fare('sou-lhr'))} in a V-Class`);
  await expect(page.locator('#ports small').first()).toHaveCSS('display', 'block'); // the dollars sit under the pounds
  await expect(page.getByRole('link', { name: 'GOV.UK', exact: true })).toHaveAttribute('href', 'https://www.gov.uk/eta');
});

// Links to the guides from the pages a passenger is already on: [page, link text, guide]. PT and ES don't link to them.
test('the cruise and Heathrow pages link to the guides, in English only', () => {
  const H = 'southampton-to-heathrow', A = 'american-visitors';
  const links = [['cruise/', 'Southampton to Heathrow', H], ['cruise/', 'Guide for American cruise passengers', A],
    ['cruise/southampton/', 'Southampton to Heathrow: price and flight timing', H],
    ['cruise/', 'Southampton to London: train, coach, shuttle or car', 'southampton-to-london'],
    ['cruise/southampton/', 'Southampton to London: train, coach, shuttle or car', 'southampton-to-london'],
    ...['southampton', 'dover', 'tilbury'].map((port) => [`cruise/${port}/`, 'Guide for American cruise passengers', A]),
    ['airports/heathrow/', 'Sailing from Southampton?', H]];
  for (const [p, text, guide] of links) {
    const up = p === 'cruise/' ? '' : p.startsWith('airports/') ? '../../cruise/' : '../';
    expect(docs(p), `${p} -> ${guide}`).toContain(`<a href="${up}${guide}/index.html">${text}</a>`);
  }
  for (const p of sitemapPaths.filter((q) => /^(pt|es)\//.test(q))) expect(docs(p), p).not.toMatch(/southampton-to-(heathrow|london)|american-visitors/);
});

// Corrections of 22 December, in all three languages.
for (const [lang, wd4, berth] of [['', 'port-of-call berth, no indoor terminal', 'Berth 38/39'], ['pt/', 'cais de escala, sem terminal coberto', 'cais 38/39'],
  ['es/', 'muelle de escala, sin terminal cubierta', 'muelle 38/39']]) {
  test(`/${lang}cruise/ pages: WD4 at Dover, QEII berths 38/39, no distance for Tilbury, the Windsor closing days`, () => {
    expect(docs(`${lang}cruise/dover/`)).toContain(`<li>WD4 (${wd4})</li>`);
    expect(docs(`${lang}cruise/southampton/`)).toContain(`QEII Cruise Terminal (${berth}, Eastern Docks)`);
    expect(docs(`${lang}cruise/tilbury/`)).not.toMatch(/25 miles|40 km|deep-water|águas profundas|aguas profundas/);
    expect(docs(`${lang}cruise/southampton/`)).toMatch(/Windsor Castle is closed|Castelo de Windsor fecha|Castillo de Windsor cierra/);
  });
}

// A table wider than the screen scrolls inside its box, so the page itself never does: check the boxes.
for (const p of sitemapPaths.filter((q) => /^(?:(?:pt|es)\/)?cruise\//.test(q))) {
  test(`/${p} no table hides content at 320px`, async ({ page }) => {
    await blockExternal(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(p);
    await page.evaluate(() => document.fonts.ready);
    const hidden = await page.locator('table').evaluateAll((ts) => ts.map((t) => [t.closest('section')?.querySelector('h2')?.textContent ?? '',
      t.parentElement.scrollWidth - t.parentElement.clientWidth]).filter(([, px]) => px > 0));
    expect(hidden).toEqual([]);
  });
}

// ---------- search data (src/seo_finish.py), the airport facts (data/airports.json) and the overview questions (data/hubs.json)
const file = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const graphOf = (p) => JSON.parse(docs(p).match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1] ?? '{"@graph":[]}')['@graph'];
const LANDING = sitemapPaths.filter((p) => /^(?:(?:pt|es)\/)?(airports|cruise|events)\//.test(p));

test('every landing page has one breadcrumb trail, from its own homepage to itself', () => {
  expect(LANDING.length).toBeGreaterThan(55);
  for (const p of LANDING) {
    const trails = graphOf(p).filter((n) => n['@type'] === 'BreadcrumbList');
    expect(trails.length, p).toBe(1);
    const items = trails[0].itemListElement;
    const home = langOf(p) === 'en' ? '' : `${langOf(p)}/`;
    expect(items[0].item, p).toBe(LIVE_BASE + home);
    expect(items.at(-1).item, p).toBe(LIVE_BASE + p);
    for (const i of items) {
      expect(i.name.length, p).toBeGreaterThan(2);
      expect(sitemapPaths, `${p}: ${i.item}`).toContain(i.item.slice(LIVE_BASE.length));
    }
  }
});
test('PT and ES pages offer the same prices in their structured data as the EN page', () => {
  const offers = (p) => [...new Set(graphOf(p).filter((n) => n['@type'] === 'Service').flatMap((n) => n.offers.map((o) => o.price)))].sort();
  for (const p of LANDING.filter((q) => /^(pt|es)\//.test(q) && q.split('/').length > 3)) {
    expect(offers(p).length, p).toBeGreaterThan(0);
    expect(offers(p), p).toEqual(offers(keyOf(p)));
  }
});
test('journey times on the overview pages are the ones on each airport and port page', () => {
  const { times } = JSON.parse(file('data/hubs.json'));
  const numbers = (s) => s.match(/\d+(–\d+)?/)[0];
  const page = { lhr: 'heathrow', lgw: 'gatwick', stn: 'stansted', ltn: 'luton', lcy: 'london-city', stp: 'st-pancras', fab: 'farnborough', bqh: 'biggin-hill' };
  for (const [id, slug] of Object.entries(page)) expect(docs(`airports/${slug}/`), slug).toContain(`${numbers(times.en[id])} minutes`);
  for (const [id, port] of [['sou', 'southampton'], ['dov', 'dover'], ['til', 'tilbury']]) expect(docs(`cruise/${port}/`), port).toMatch(new RegExp(`About ${numbers(times.en[id])} hours?`));
  for (const lang of ['pt', 'es']) for (const id of Object.keys(times.en)) expect(numbers(times[lang][id]), `${lang} ${id}`).toBe(numbers(times.en[id]));
});
test('the homepages describe the business with a logo and a place, and claim no reviews', () => {
  for (const p of ['', 'pt/', 'es/']) {
    const b = graphOf(p)[0];
    expect(b.logo).toBe(`${LIVE_BASE}icon-512.png`);
    expect(b.address).toEqual({ '@type': 'PostalAddress', addressLocality: 'London', addressCountry: 'GB' });
    expect(b).not.toHaveProperty('aggregateRating');
  }
});
test('the sitemap gives every page its own last-changed date, never in the future', () => {
  const dates = JSON.parse(file('docs/lastmod.json'));
  const listed = [...file('docs/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc><lastmod>(\d{4}-\d\d-\d\d)<\/lastmod>/g)];
  expect(listed.length).toBe(sitemapPaths.length);
  for (const [, url, date] of listed) {
    expect(date).toBe(dates['/' + url.slice(LIVE_BASE.length)][1]);
    expect(date <= new Date().toISOString().slice(0, 10), url).toBeTruthy();
  }
});
test('each airport page says something of its own, with a source, in every language', () => {
  const facts = JSON.parse(file('data/airports.json'));
  const slugs = Object.keys(facts).filter((k) => facts[k].sources);
  expect(slugs.length).toBe(8);
  for (const lang of ['en', 'pt', 'es']) {
    const seen = slugs.flatMap((s) => facts[s][lang]);
    expect(new Set(seen).size, `${lang}: no line is used twice`).toBe(seen.length);
    expect(seen.join(' '), 'no amounts: prices live in prices.json').not.toMatch(/[£$]\s?\d/);
    for (const s of slugs) {
      expect(facts[s][lang].length).toBe(facts[s].en.length);
      const html = docs(`${lang === 'en' ? '' : `${lang}/`}airports/${s}/`);
      expect(html).toContain('<section id=arriving>');
      for (const [, url] of facts[s].sources) expect(html).toContain(`href="${url}"`);
    }
  }
});
test('the overview pages answer the same questions in every language, with every price filled in', () => {
  const hubs = JSON.parse(file('data/hubs.json'));
  for (const s of ['airports', 'cruise', 'events']) for (const lang of ['en', 'pt', 'es']) {
    expect(hubs[s][lang].length).toBe(hubs[s].en.length);
    const html = docs(`${lang === 'en' ? '' : `${lang}/`}${s}/`);
    expect(html.match(/<section id=questions>.*?<\/section>/s)[0].match(/<details>/g).length).toBe(hubs[s][lang].length);
    expect(html).not.toMatch(/\{[a-z]+\.[vs]\}/);
  }
});
for (const p of ['airports/', 'pt/airports/', 'es/airports/', 'airports/gatwick/', 'pt/events/', 'cruise/southampton-to-london/']) {
  test(`/${p} fits a 320px screen with every answer open and no table cut off`, async ({ page }) => {
    await blockExternal(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(p);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('details').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.locator('table').evaluateAll((ts) => ts.filter((t) => t.parentElement.scrollWidth > t.parentElement.clientWidth).length)).toBe(0);
  });
}
