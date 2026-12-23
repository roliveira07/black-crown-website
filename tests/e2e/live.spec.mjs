// The site as it goes live: the contact details it shows (and the ones it must not), on the domain in data/company.json.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { company, buildVariant, sitemapPaths, watchErrors, EMAIL_ONLY, WITH_PHONE } from './helpers.mjs';

const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
/** Every text file of a built site: {'pt/index.html': '...', 'llms.txt': '...'}. */
const textFiles = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true }).map(String)
  .map((f) => f.split(path.sep).join('/')).filter((f) => /\.(html|css|txt|xml|webmanifest|svg)$|CNAME$/.test(f)).sort().map((f) => [f, readFileSync(path.join(dir, f), 'utf8')]));
const hits = (files, re) => Object.entries(files).flatMap(([f, s]) => (s.match(re) ? [`${f}: ${s.match(re)[0]}`] : []));
const count = (s, re) => (s.match(re) || []).length;
const PLACEHOLDER = /example\.(com|org)|0000\s?000000|github\.io/i;
const ANY_WHATSAPP = /whatsapp|wa\.me/i;
// Always in the privacy notice: we do message clients on WhatsApp. It is the only WhatsApp mention allowed on the site.
const DISCLOSURE = '<li>If we message each other on WhatsApp, Meta processes your number and our messages to deliver them</li>';
const PRIVACY = 'legal/privacy/index.html';
const withoutDisclosure = (files) => ({ ...files, [PRIVACY]: files[PRIVACY].replace(DISCLOSURE, '') }); // removes one copy only
const ANY_PHONE = /href="tel:|"telephone"/i;

test.describe('contact details', () => {
  test.skip(({ viewport }) => viewport.width < 1000, 'file checks, not layout');

  test('docs/ has no placeholder contact details and no github.io address', () => {
    const files = textFiles(DOCS);
    expect(Object.keys(files).length).toBeGreaterThan(62);
    expect(hits(files, PLACEHOLDER)).toEqual([]);
  });

  test('docs/ has no wa.me link and no WhatsApp button or mention: the privacy notice line is the only one', () => {
    const files = textFiles(DOCS);
    expect(hits(withoutDisclosure(files), ANY_WHATSAPP)).toEqual([]);
    expect(files['llms.txt']).toContain(`- Email: ${company.email}`);
    expect(files['index.html']).toContain(`"email": "${company.email}"`);
    if (!company.phone) expect(hits(files, ANY_PHONE)).toEqual([]);
  });

  test('every contact button is an email', () => {
    const files = textFiles(DOCS);
    const mailButton = new RegExp(`<a class=btn href="mailto:${company.email.replaceAll('.', '\\.')}["?]`, 'g');
    const buttons = Object.values(files).reduce((n, f) => n + count(f, mailButton), 0);
    expect(buttons, '51 landing pages with two, the three cruise guides four between them; the home pages use the form and a plain address').toBe(51 * 2 + 4);
  });

  test('there is no WhatsApp switch: the field is gone and putting one back changes nothing', () => {
    expect(company).not.toHaveProperty('whatsapp');
    expect(textFiles(buildVariant({ ...EMAIL_ONLY, whatsapp: '+44 7700 900123' }))).toEqual(textFiles(buildVariant(EMAIL_ONLY)));
  });

  test('a phone number, once set, is published without bringing WhatsApp back', () => {
    const set = textFiles(buildVariant(WITH_PHONE));
    for (const f of ['index.html', 'pt/index.html', 'es/index.html']) expect(set[f]).toContain(`"telephone": "${WITH_PHONE.phone}"`);
    expect(hits(withoutDisclosure(set), ANY_WHATSAPP)).toEqual([]);
  });

  test('the privacy notice says Meta processes WhatsApp messages, once', () => {
    expect(textFiles(DOCS)[PRIVACY].split(DISCLOSURE)).toHaveLength(2);
  });

  test('the privacy notice says what the booking form really does', () => {
    const notice = (o) => textFiles(buildVariant(o))[PRIVACY];
    expect(notice(EMAIL_ONLY)).toContain('opens your own email app');
    expect(notice(EMAIL_ONLY)).toContain('email address and phone number');
    expect(notice({ ...EMAIL_ONLY, booking_endpoint: 'https://booking.invalid/exec' })).toContain('only to our booking system');
  });
});

// Pages set to /docs on the custom domain: docs/ served at the root, docs/404.html for anything missing (server.mjs, second port).
const ROOT = `http://127.0.0.1:${Number(process.env.E2E_PORT || 4173) + 1}`;

test('docs/ carries the custom domain and .nojekyll, and a build keeps both', () => {
  expect(company.domain).toBe('https://blackcrownchauffeurs.co.uk');
  expect(readFileSync(new URL('../../docs/CNAME', import.meta.url), 'utf8')).toBe('blackcrownchauffeurs.co.uk');
  expect(readFileSync(new URL('../../docs/.nojekyll', import.meta.url), 'utf8')).toBe('');
  const built = readdirSync(buildVariant(EMAIL_ONLY));
  for (const f of ['CNAME', '.nojekyll', '404.html']) expect(built).toContain(f);
});

test('every sitemap page is served at the domain root', async ({ request }) => {
  test.skip((test.info().project.use.viewport?.width ?? 0) < 1000, 'not layout');
  for (const p of sitemapPaths) expect((await request.get(`${ROOT}/${p}`)).status(), p).toBe(200);
  expect(sitemapPaths).not.toContain('404.html');
});

test('404 page: branded at any depth, noindex, root-absolute paths, a way home', async ({ page, request }) => {
  const errors = watchErrors(page);
  const res = await page.goto(`${ROOT}/pt/no/such/page`);
  expect(res.status()).toBe(404);
  await expect(page).toHaveURL(`${ROOT}/pt/no/such/page`);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel=canonical]')).toHaveCount(0);
  const refs = await page.evaluate(() => [...document.querySelectorAll('[href], [src]')].map((el) => el.getAttribute('href') ?? el.getAttribute('src'))
    .filter((ref) => ref !== '#main')); // the skip link stays on the page
  expect(refs.length).toBeGreaterThan(10);
  await expect(page.locator('header nav.menu a')).toHaveText(['Quote', 'Airports', 'Cruise', 'Events', 'FAQ']);
  await expect(page.locator('header nav.menu a[aria-current]')).toHaveCount(0);
  for (const ref of refs) {
    expect(ref).toMatch(/^\/(?!\/)/);
    expect((await request.get(ROOT + ref.replace(/#.*/, ''))).status(), ref).toBe(200);
  }
  expect((await page.locator('.logo svg').boundingBox()).width).toBeGreaterThan(100);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Jost');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(errors.filter((e) => !/status of 404/.test(e)), 'only the page itself is a 404').toEqual([]);
  await page.getByRole('link', { name: 'Go to the homepage' }).click();
  await expect(page).toHaveURL(`${ROOT}/`);
});

for (const [from, to] of [
  ['/docs', '/'], ['/docs/', '/'], ['/docs/index.html', '/index.html'],
  ['/docs/cruise/dover/', '/cruise/dover/'], ['/docs/pt/airports/heathrow/index.html?a=1&b=2#book', '/pt/airports/heathrow/index.html?a=1&b=2#book'],
  ['/docs/no-such-page', '/no-such-page'], // still missing: the 404 page, no loop
  ['/docsearch', '/docsearch'], ['/pt/docs/x', '/pt/docs/x'], // only a leading /docs/
  // never another site
  ['/docs//evil.com', '/evil.com'], ['/docs///evil.com/x', '/evil.com/x'], ['/docs/\\evil.com', '/evil.com'], ['/docs/\\/evil.com', '/evil.com'],
  ['/docs/%2F%2Fevil.com', '/%2F%2Fevil.com'], ['/docs/%5C%5Cevil.com', '/%5C%5Cevil.com'], ['/docs/https://evil.com', '/https://evil.com'],
  ['/docs/@evil.com', '/@evil.com'], ['/docs/docs//evil.com', '/evil.com'], ['/docs/?//evil.com', '/?//evil.com'],
]) {
  test(`old link ${from} lands on ${to}, on this site`, async ({ page }) => {
    const away = [];
    await page.route((url) => url.origin !== ROOT, (route) => { away.push(route.request().url()); return route.abort(); });
    await page.goto(ROOT + from, { waitUntil: 'commit' });
    await expect(page).toHaveURL((url) => url.href === ROOT + to);
    await page.waitForLoadState();
    expect(page.url()).toBe(ROOT + to);
    expect(away).toEqual([]);
  });
}
