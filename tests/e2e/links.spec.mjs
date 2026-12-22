// Internal links, anchors and assets resolve; every page has the same menu with its section marked; the menu and the
// language switch go where they say.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { sitemapPaths, langOf, LIVE_BASE, blockExternal } from './helpers.mjs';

const EXTERNAL_OK = [/^mailto:/, /^https:\/\/ico\.org\.uk\//, /^https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/$/];
// The sources the cruise guides cite (src/cruise_guides.py), each exactly as written there.
const SOURCES = ['https://www.gov.uk/eta', 'https://www.princess.com/faq/pre-cruise/flight-guideline-ports',
  'https://www.which.co.uk/reviews/child-car-seats/article/child-car-seat-laws-uk-and-abroad',
  'https://www.gov.uk/child-car-seats-the-rules/when-a-child-can-travel-without-a-car-seat',
  'https://www.windsor.gov.uk/things-to-do/windsor-castle-p43983s',
  'https://www.english-heritage.org.uk/visit/places/stonehenge/plan-your-visit/questions-and-answers/',
  'https://www.londontoolkit.com/v1/travel/southampton_cruise_shuttles.htm', 'https://www.southernrailway.com/journey/london-terminals-to-southampton',
  // the airport facts (data/airports.json)
  ...Object.values(JSON.parse(readFileSync(new URL('../../data/airports.json', import.meta.url), 'utf8'))).flatMap((a) => (a.sources ?? []).map(([, url]) => url))];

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
          expect(EXTERNAL_OK.some((re) => re.test(abs)) || SOURCES.includes(abs), `unexpected external link ${abs}`).toBeTruthy();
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

// The menu, as the son asked for it (21 Dec): the same five items in the page's language on every page, "Quote" and "FAQ"
// going to the homepage sections, and the section you are in underlined like the current language.
const MENU = {
  en: ['Quote', 'Airports', 'Cruise', 'Events', 'FAQ'],
  pt: ['Orçamento', 'Aeroportos', 'Cruzeiros', 'Eventos', 'Perguntas'],
  es: ['Presupuesto', 'Aeropuertos', 'Cruceros', 'Eventos', 'Preguntas'],
};
const SECTIONS = ['airports', 'cruise', 'events']; // menu items 2, 3 and 4
const noIndex = (url) => url.replace(/index\.html(?=$|#)/, '');
for (const p of sitemapPaths) {
  test(`menu on /${p}: same items, right links, current section marked`, async ({ page, baseURL }) => {
    await blockExternal(page);
    await page.goto(p || './');
    const lang = langOf(p), prefix = lang === 'en' ? '' : `${lang}/`, rest = p.slice(prefix.length);
    const items = await page.locator('header nav.menu a').evaluateAll((as) => as.map((a) => {
      const cs = getComputedStyle(a);
      return { text: a.textContent, href: a.href, current: a.getAttribute('aria-current'), shown: a.getClientRects().length > 0,
        underline: cs.textDecorationLine, thickness: cs.textDecorationThickness, offset: cs.textUnderlineOffset };
    }));
    expect(items.map((i) => i.text)).toEqual(MENU[lang]);
    await expect(page.locator('header nav')).toHaveCount(1);
    const home = baseURL + prefix;
    expect(items.map((i) => noIndex(i.href))).toEqual(
      [`${home}#quote`, `${home}airports/`, `${home}cruise/`, `${home}events/`, `${home}#faq`]);
    for (const i of items) expect(i.shown, `${i.text} is on screen`).toBeTruthy();

    const section = SECTIONS.indexOf(rest.split('/')[0]);
    const expected = [null, null, null, null, null];
    if (section >= 0) expected[section + 1] = rest === `${SECTIONS[section]}/` ? 'page' : 'true';
    expect(items.map((i) => i.current)).toEqual(expected);
    for (const i of items) expect(i.underline, i.text).toBe(i.current ? 'underline' : 'none');
    for (const i of items.filter((x) => x.current)) expect([i.thickness, i.offset], 'the underline the language has').toEqual(['1px', '6px']);
  });
}

for (const [start, label, expected, target] of [
  ['cruise/dover/', 'Quote', /\/docs\/index\.html#quote$/, '#quote'],
  ['airports/heathrow/', 'FAQ', /\/docs\/index\.html#faq$/, '#faq'],
  ['pt/events/goodwood/', 'Orçamento', /\/docs\/pt\/index\.html#quote$/, '#quote'],
  ['es/cruise/', 'Preguntas', /\/docs\/es\/index\.html#faq$/, '#faq'],
  ['legal/terms/', 'Quote', /\/docs\/index\.html#quote$/, '#quote'],
  ['', 'Quote', /\/docs\/#quote$/, '#quote'], // on the homepage: a jump, not a reload
]) {
  test(`menu "${label}" on /${start} goes to the homepage ${target}`, async ({ page }) => {
    await page.goto(start || './');
    await page.locator('header nav.menu').getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(expected);
    await expect(page.locator(`${target} h2`).first()).toBeInViewport();
  });
}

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
    const current = page.locator('header .lang a[aria-current="page"]');
    await expect(current).toHaveCount(1);
    expect((await current.innerText()).toLowerCase()).toBe(await page.locator('html').getAttribute('lang'));
    expect(await current.evaluate((a) => getComputedStyle(a).textDecorationLine)).toBe('underline');
    for (const a of await page.locator('header .lang a:not([aria-current])').all()) {
      const l = (await a.innerText()).toLowerCase();
      await expect(a).toHaveAttribute('lang', l);
      await expect(a).toHaveAttribute('hreflang', l);
    }
    await link.click();
    await expect(page).toHaveURL(expected);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
  });
}

// Tap targets: everything a thumb uses is at least 44px tall (and lang links 44px wide).
for (const start of ['', 'pt/', 'cruise/', 'cruise/dover/', 'airports/', 'pt/airports/', 'es/airports/', 'pt/airports/heathrow/', 'events/', 'pt/events/', 'es/events/', 'es/events/goodwood/', 'legal/terms/']) {
  test(`tap targets are at least 44px on /${start}`, async ({ page }) => {
    await page.goto(start || './');
    const small = await page.evaluate(() => {
      const sel = 'header nav a, header .lang a, .btn, summary, .crumb a, .portnav a, .card p>a:only-child, td>a, footer a, #bf input:not([type=hidden]):not([name=website]), #bf select, #bf button';
      return [...document.querySelectorAll(sel)].filter((el) => el.offsetParent !== null).map((el) => {
        const r = el.getBoundingClientRect();
        return { what: el.tagName + ' ' + el.textContent.trim().slice(0, 30), h: r.height, w: r.width, lang: el.closest('.lang') !== null };
      }).filter((t) => t.h < 44 || (t.lang && t.w < 44));
    });
    expect(small).toEqual([]);
  });
}

// Every link, button and summary a thumb has to hit on its own (not a link inside a sentence) is at least 44px tall on a phone.
test.describe('standalone tap targets at 390px', () => {
  test.skip(({ viewport }) => viewport.width > 400, 'phone layout only');
  for (const p of sitemapPaths) {
    test(`/${p}`, async ({ page }) => {
      await page.goto(p || './');
      const small = await page.evaluate(() => {
        const inSentence = (el) => [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.replace(/[·|:\s]/g, '').length > 0);
        return [...document.querySelectorAll('a, button, summary')]
          .filter((el) => el.offsetParent !== null && !el.classList.contains('skip') && !inSentence(el))
          // largest single fragment: an inline link that wraps after a button has an empty first fragment, which inflates the union box
          .map((el) => ({ what: `${el.tagName} "${el.textContent.trim().slice(0, 40)}"`, h: Math.round(Math.max(...[...el.getClientRects()].map((r) => r.height))) }))
          .filter((t) => t.h < 44);
      });
      expect(small).toEqual([]);
    });
  }
});
