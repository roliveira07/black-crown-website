// The site as it goes live: the contact details it shows (and the ones it must not), on the domain in data/company.json.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { company, buildVariant, sitemapPaths, watchErrors, EMAIL_ONLY, WITH_NUMBERS, WA_DIGITS } from './helpers.mjs';

const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
/** Every text file of a built site: {'pt/index.html': '...', 'llms.txt': '...'}. */
const textFiles = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true }).map(String)
  .filter((f) => /\.(html|css|txt|xml|webmanifest|svg)$|CNAME$/.test(f)).sort().map((f) => [f, readFileSync(path.join(dir, f), 'utf8')]));
const hits = (files, re) => Object.entries(files).flatMap(([f, s]) => (s.match(re) ? [`${f}: ${s.match(re)[0]}`] : []));
const count = (s, re) => (s.match(re) || []).length;
const PLACEHOLDER = /example\.(com|org)|0000\s?000000|github\.io/i;
const ANY_WHATSAPP = /whatsapp|wa\.me/i;
// Always in the privacy notice, number or not: we do message clients on WhatsApp. The only WhatsApp mention allowed without a number.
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

  test('docs/ mentions WhatsApp and a phone number only if data/company.json has them', () => {
    const files = textFiles(DOCS);
    if (!company.whatsapp) expect(hits(withoutDisclosure(files), ANY_WHATSAPP)).toEqual([]);
    if (!company.phone) expect(hits(files, ANY_PHONE)).toEqual([]);
    expect(files['index.html']).toContain(`"email": "${company.email}"`);
    expect(files['llms.txt']).toContain(`- Email: ${company.email}`);
  });

  test('without numbers every contact button is an email; adding the numbers brings the same buttons back as WhatsApp', () => {
    const none = textFiles(buildVariant(EMAIL_ONLY)); const set = textFiles(buildVariant(WITH_NUMBERS));
    expect(hits(withoutDisclosure(none), ANY_WHATSAPP)).toEqual([]);
    expect(hits(none, ANY_PHONE)).toEqual([]);
    expect(Object.keys(set)).toEqual(Object.keys(none));
    const waButton = new RegExp(`<a class=btn href="https://wa\\.me/${WA_DIGITS}["?]`, 'g');
    const mailButton = new RegExp(`<a class=btn href="mailto:${company.email.replaceAll('.', '\\.')}["?]`, 'g');
    expect(hits(set, /wa\.me\/(?!447700900123[?"'\n])/), 'every WhatsApp link has the digits only').toEqual([]);
    let buttons = 0;
    for (const f of Object.keys(none)) {
      buttons += count(none[f], mailButton);
      expect(count(set[f], waButton), f).toBe(count(none[f], mailButton));
      expect(count(set[f], mailButton), f).toBe(0);
    }
    expect(buttons, '3 home pages with one button, 48 landing pages with two').toBe(3 + 48 * 2);
    for (const f of ['index.html', 'pt/index.html', 'es/index.html']) expect(set[f]).toContain(`"telephone": "${WITH_NUMBERS.phone}"`);
    expect(set['llms.txt']).toContain(`- WhatsApp: https://wa.me/${WA_DIGITS}`);
    expect(set['legal/terms/index.html'], 'the terms do not depend on the numbers').toBe(none['legal/terms/index.html']);
  });

  test('the privacy notice always says Meta processes WhatsApp messages, with or without a number on the site', () => {
    for (const files of [textFiles(DOCS), textFiles(buildVariant(EMAIL_ONLY)), textFiles(buildVariant(WITH_NUMBERS))]) {
      expect(files[PRIVACY].split(DISCLOSURE), 'once').toHaveLength(2);
    }
  });

  test('the privacy notice says what the booking form really does', () => {
    const notice = (o) => textFiles(buildVariant(o))['legal/privacy/index.html'];
    expect(notice(EMAIL_ONLY)).toContain('opens your own email app');
    expect(notice(WITH_NUMBERS)).toContain('opens WhatsApp');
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
  for (const ref of refs) {
    expect(ref).toMatch(/^\/(?!\/)/);
    expect((await request.get(ROOT + ref.replace(/#.*/, ''))).status(), ref).toBe(200);
  }
  expect(await page.locator('.logo img').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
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
