// Shared data for the specs. Everything is read from the repo's data files and the built docs/, never typed in.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { expect } from '@playwright/test';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const json = (p) => JSON.parse(readFileSync(path.join(SITE, p), 'utf8'));

export const company = json('data/company.json');
export const prices = json('data/prices.json');
export const content = json('data/content.json');
export const seo = json('data/seo.json');
export const quoteData = json('data/quote.json');

/** Renders a seo.json template: {id.v}, {id.s}, {usd(id.v)}, {min(a.v,b.v)} from prices.json (independent of src/seo.py). */
export function renderSeo(template) {
  const P = Object.fromEntries(prices.routes.map((r) => [r.id, r]));
  const value = (x) => {
    let m = /^usd\((.+)\)$/.exec(x); if (m) return Math.round(value(m[1]) * prices.usd_rate);
    m = /^min\((.+),(.+)\)$/.exec(x); if (m) return Math.min(value(m[1]), value(m[2]));
    const [id, cls] = x.split(/\.(?=[vs]$)/); return P[id][cls];
  };
  return template.replace(/\{([^{}]+)\}/g, (_, x) => String(value(x)));
}
const variants = new Map();
/** Builds the site in a temporary folder with some data/company.json values changed (and, in `data`, values of other
 * data files, e.g. {quote: {eclass: true}} for data/quote.json); returns its docs/ folder. Once per worker. */
export function buildVariant(overrides, data = {}) {
  const key = JSON.stringify([overrides, data]);
  if (!variants.has(key)) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'bc-site-'));
    process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
    for (const f of ['src', 'data', 'brand', 'build.sh']) cpSync(path.join(SITE, f), path.join(dir, f), { recursive: true });
    mkdirSync(path.join(dir, 'docs'));
    for (const [name, values] of Object.entries({ ...data, company: overrides })) {
      writeFileSync(path.join(dir, `data/${name}.json`), JSON.stringify({ ...json(`data/${name}.json`), ...values }));
    }
    execFileSync('sh', ['build.sh'], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] });
    variants.set(key, path.join(dir, 'docs'));
  }
  return variants.get(key);
}
// Contact set-ups to build: email only, and with the optional phone number (an Ofcom drama number, never a real one).
export const EMAIL_ONLY = { phone: '', booking_endpoint: '' };
export const WITH_PHONE = { phone: '+44 7700 900123', booking_endpoint: '' };
/** The E-Class switch in data/quote.json (it ships on since 23 Dec), turned off. */
export const ECLASS_OFF = { quote: { eclass: false } };
/** All four trip types (data/quote.json "trips"): "By the hour" and "Event" ship switched off since 23 Dec. */
export const ALL_TRIPS = { quote: { trips: ['oneway', 'return', 'hour', 'event'] } };

/** Serves one homepage (e.g. '' or 'pt/') from a variant build, optionally edited on the way. */
export async function serveVariant(page, p, overrides, { data, edit = (h) => h } = {}) {
  const html = edit(readFileSync(path.join(buildVariant(overrides, data), p, 'index.html'), 'utf8'));
  await page.route((url) => url.pathname.replace(/index\.html$/, '').endsWith(`/docs/${p}`), (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
}

// ---------- the homepage quote and request form
/** A date `days` from now, YYYY-MM-DD, so date tests never age. */
export const inDays = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

/** Sets the journey part of the form the way a visitor would; only what is given is touched. */
export async function setJourney(page, { trip, from, to, fromOther, toOther, event, eventName, hours, date, time, rdate, rtime, pax, cases, vehicle }) {
  if (trip) await page.check(`#bf [name=trip][value=${trip}]`);
  for (const [name, value] of [['from', from], ['to', to], ['event', event], ['hours', hours], ['pax', pax], ['cases', cases]]) {
    if (value !== undefined) await page.selectOption(`#bf [name=${name}]`, value);
  }
  for (const [name, value] of [['from_other', fromOther], ['to_other', toOther], ['event_name', eventName], ['date', date], ['time', time], ['rdate', rdate], ['rtime', rtime]]) {
    if (value !== undefined) await page.fill(`#bf [name=${name}]`, value);
  }
  if (vehicle) await page.check(`#bf [name=vehicle][value="${vehicle}"]`);
}
/** Opens "Add a stop or child seats" and adds one stop to a leg (0 out, 1 back): a listed place id, or an address. */
export async function addStop(page, { leg = 0, place = 'address', address }) {
  const details = page.locator('#bf details.extras');
  if (!(await details.evaluate((d) => d.open))) await details.locator('summary').click();
  const group = page.locator(`#bf .stops[data-leg="${leg}"]`);
  await group.locator('button.add').click();
  const row = group.locator('.stop:not([hidden])').last();
  await row.locator('select').selectOption(place);
  if (address !== undefined) await row.locator('input').fill(address);
  return row;
}

export const LIVE_BASE = company.domain.replace(/\/$/, '') + '/';

// The quote's supplements for an extra stop and a night pickup.
export const { extra_stop: EXTRA_STOP, night: NIGHT } = quoteData.supplements ?? {};
/** What src/quote-calc.js is given on the page: the mapping in data/quote.json, fares from prices.json, the supplements. */
export function quoteRules() {
  const { pairs, via, event, hourly } = quoteData;
  return { routes: Object.fromEntries(prices.routes.map((r) => [r.id, { v: r.v, s: r.s }])), stop: EXTRA_STOP, night: NIGHT, pairs, via, event, hourly };
}

/** Sitemap URLs as paths relative to the site base, e.g. '', 'pt/', 'cruise/dover/'. */
export const sitemapPaths = [...readFileSync(path.join(SITE, 'docs/sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((m) => {
    expect(m[1].startsWith(LIVE_BASE) || m[1] + '/' === LIVE_BASE).toBeTruthy();
    return m[1].slice(LIVE_BASE.length);
  });

export const langOf = (p) => (/^(pt|es)\//.exec(p)?.[1] ?? 'en');

/** Collects console errors and uncaught page errors for a page. */
export function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  return errors;
}

/** Keeps tests offline: any request leaving 127.0.0.1 is answered locally instead of reaching the internet. */
export async function blockExternal(page) {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.fulfill({ status: 204, body: '' }));
}

export const usd = (gbp) => Math.round(gbp * prices.usd_rate);

/** Minimal PNG decoder (8-bit RGB/RGBA, not interlaced): returns (x, y) => 'rgb(r, g, b)'. Node built-ins only. */
export function pngPixels(buf) {
  let pos = 8; let w = 0; let h = 0; let type = 0; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); const kind = buf.toString('latin1', pos + 4, pos + 8); const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; if (data[8] !== 8 || data[12] !== 0) throw new Error('unsupported PNG'); }
    if (kind === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!bpp) throw new Error(`unsupported PNG colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)); const stride = w * bpp; const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const src = y * (stride + 1) + 1; const row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[row + i - bpp] : 0; const b = y ? px[row - stride + i] : 0; const c = y && i >= bpp ? px[row - stride + i - bpp] : 0;
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[row + i] = (raw[src + i] + pred) & 255;
    }
  }
  return (x, y) => { const o = y * stride + x * bpp; return `rgb(${px[o]}, ${px[o + 1]}, ${px[o + 2]})`; };
}

// Runs in the page (page.evaluate(findBodyPoint)): scrolls main's sections into view until a point 4px from the left edge shows only transparent
// boxes between it and body, so the painted colour there is the body background. Returns that point.
export function findBodyPoint() {
  const clear = (n) => { const cs = getComputedStyle(n); return cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.backgroundImage === 'none'; };
  for (const s of [...document.querySelectorAll('main > section, main')]) {
    s.scrollIntoView({ block: 'start' });
    for (let y = 10; y < innerHeight - 10; y += 20) {
      const el = document.elementFromPoint(4, y);
      if (!el) continue;
      const chain = [];
      let n = el; let ok = true;
      while (n && n !== document.body && n !== document.documentElement) { chain.push(n.tagName); if (!clear(n)) { ok = false; break; } n = n.parentElement; }
      if (ok) return { x: 4, y, section: s.id || s.tagName, chain: chain.join('<') || 'BODY', scrollY };
    }
  }
  return null;
}
