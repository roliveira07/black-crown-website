// Shared data for the specs. Everything is read from the repo's data files and the built docs/, never typed in.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const json = (p) => JSON.parse(readFileSync(path.join(SITE, p), 'utf8'));

export const company = json('data/company.json');
export const prices = json('data/prices.json');
export const content = json('data/content.json');
export const seo = json('data/seo.json');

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
export const LIVE_BASE = company.domain.replace(/\/$/, '') + '/';

// Surcharges used by the instant quote. They are not in prices.json yet; values from knowledge/pricing.md (OS repo).
export const EXTRA_STOP = 15;
export const NIGHT = 20;
export const NO_RETURN = ['hour', 'half', 'day', 'event']; // time-based hire: no "return" option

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

/** Expected quote total, in pounds, from prices.json and the surcharges above. */
export function expectedQuote({ route, vehicle, hours = 4, stops = 0, ret = false, night = false }) {
  const r = prices.routes.find((x) => x.id === route);
  const base = vehicle === 'v' ? r.v : r.s;
  const isReturn = ret && !NO_RETURN.includes(route);
  const fare = (route === 'hour' ? base * Math.max(4, hours) : base) * (isReturn ? 2 : 1);
  return fare + EXTRA_STOP * stops + (night ? NIGHT * (isReturn ? 2 : 1) : 0);
}
export const usd = (gbp) => Math.round(gbp * prices.usd_rate);
