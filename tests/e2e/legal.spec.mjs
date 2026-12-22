// Licence 375 and the cancellation terms are visible, and reachable from every language.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('booking terms show the licence and the cancellation table', async ({ page }) => {
  await page.goto('legal/terms/');
  await expect(page.locator('main')).toContainText('licence 375');
  const cancel = page.locator('h2', { hasText: 'Cancellations' });
  await expect(cancel).toBeVisible();
  const table = page.locator('h2:has-text("Cancellations") + table');
  await expect(table).toContainText('More than 24 hours before pickup');
  await expect(table).toContainText('Free');
  await expect(table).toContainText('50% of the fare');
  await expect(table).toContainText('100% of the fare');
});

test('privacy notice names the controller and the licence', async ({ page }) => {
  await page.goto('legal/privacy/');
  await expect(page.locator('main')).toContainText('licence 375');
  await expect(page.locator('main')).toContainText('controller');
  // the services every visitor or enquiry passes through
  for (const provider of ['Google', 'Cloudflare', 'GitHub', 'Meta']) await expect(page.locator('h2:has-text("Who we share it with") + ul')).toContainText(provider);
});

// The legal pages are English only for now; PT and ES pages show the licence in their language and say the links are in English.
const FOOTER = {
  en: { licence: 'licence 375', terms: 'Booking terms', consent: 'By sending this request you agree to our booking terms' },
  pt: { licence: 'licença n.º 375', terms: 'Condições de reserva (em inglês)', consent: 'Ao enviar este pedido, aceita as nossas condições de reserva (em inglês)' },
  es: { licence: 'licencia n.º 375', terms: 'Condiciones de reserva (en inglés)', consent: 'Al enviar esta solicitud, acepta nuestras condiciones de reserva (en inglés)' },
};
for (const start of ['', 'pt/', 'es/', 'pt/airports/heathrow/', 'es/cruise/southampton/']) {
  const lang = /^(pt|es)\//.exec(start)?.[1] ?? 'en';
  test(`/${start} footer shows licence 375 in ${lang} and links to the booking terms`, async ({ page }) => {
    await page.goto(start || './');
    await expect(page.locator('footer')).toContainText(FOOTER[lang].licence);
    const terms = page.locator('footer a[href$="legal/terms/index.html"]');
    await expect(terms).toHaveText(FOOTER[lang].terms);
    if (lang !== 'en') await expect(terms).toHaveAttribute('hreflang', 'en');
    if (await page.locator('#bfconsent').count()) await expect(page.locator('#bfconsent')).toContainText(FOOTER[lang].consent);
    await terms.click();
    await expect(page).toHaveURL(/\/legal\/terms\/index\.html$/);
    await expect(page.locator('h2', { hasText: 'Cancellations' })).toBeVisible();
  });
}

// No English interface text left on PT/ES pages (the legal links say "(em inglês)" / "(en inglés)").
const ENGLISH = /\b(Privacy|Booking terms|By sending this request|Licensed private hire operator|Skip to content|Home)\b|>V-Class</;
for (const start of ['pt/', 'es/', 'pt/cruise/dover/', 'es/airports/heathrow/', 'pt/events/', 'es/events/goodwood/']) {
  test(`/${start} has no English interface text`, async ({ page }) => {
    await page.goto(start);
    const html = await page.locator('body').innerHTML();
    expect(html.match(ENGLISH)?.[0] ?? null).toBeNull();
  });
}

test('both legal pages give the company name, number, place of registration and registered office', async ({ page }) => {
  const r = JSON.parse(readFileSync(new URL('../../data/company.json', import.meta.url), 'utf8')).registered;
  for (const p of ['legal/terms/', 'legal/privacy/']) {
    await page.goto(p);
    const line = page.locator('main p', { hasText: 'This website belongs to' });
    for (const v of Object.values(r)) await expect(line).toContainText(v);
    await expect(line).not.toContainText(/licen[cs]e/i);
  }
});
