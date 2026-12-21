// Booking form on the homepages: validation, honeypot, email and WhatsApp fallbacks, and the booking endpoint POST.
// Fixture data is obviously fake (example.com, an Ofcom drama number, a made-up flight).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { company, content, buildVariant, EMAIL_ONLY, WITH_NUMBERS, WA_DIGITS } from './helpers.mjs';

const FAKE = {
  name: 'Test Passenger', email: 'test.passenger@example.com', phone: '07700 900123', date: '2027-03-01', time: '09:30',
  from: 'Test Terminal 5', to: 'Test Hotel W1', pax: '2', flight: 'XX0000', notes: 'E2E test booking',
};
const FIELDS = ['name', 'email', 'phone', 'date', 'time', 'from', 'to', 'pax', 'flight', 'vehicle', 'notes', 'website', 'lang'];
const ENDPOINT = 'https://booking.invalid/exec'; // .invalid never resolves; the test answers it

async function fill(page, data = FAKE) {
  for (const [k, v] of Object.entries(data)) await page.fill(`#bf [name=${k}]`, v);
  await page.selectOption('#bf [name=vehicle]', 'V-Class');
}
/** Serves one page (e.g. 'pt/') from a build with other contact details, optionally edited on the way. */
async function serveVariant(page, p, overrides, edit = (h) => h) {
  const html = edit(readFileSync(path.join(buildVariant(overrides), p, 'index.html'), 'utf8'));
  await page.route((url) => url.pathname.replace(/index\.html$/, '').endsWith(`/docs/${p}`), (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
}
/** Keeps the address the form would open (WhatsApp or the email app) in window.opened instead of leaving the page. */
const catchOpen = (html) => {
  expect(html.split('window.location.href=').length, 'one place opens WhatsApp or email').toBe(2);
  return html.replace('window.location.href=', 'window.opened=');
};
const LABEL = { name: 'f_name', email: 'f_mail', date: 'f_date', time: 'f_time', from: 'f_from', to: 'f_to', pax: 'f_pax', flight: 'f_flight' };
const ENGLISH = /\b(Booking|request|Name|Phone|Date|Time|Pickup|Destination|Passengers|Flight|Vehicle|Notes|V-Class)\b/;
/** The request text: one labelled line per field in the page language, the vehicle as the visitor saw it. */
const requestLines = (c, data, phoneLabel) => [
  ...['name', 'email', 'phone', 'date', 'time', 'from', 'to', 'pax', 'flight'].map((k) => `${k === 'phone' ? phoneLabel : c[LABEL[k]]}: ${data[k]}`),
  `${c.f_vehicle}: ${c.q_v}`, `${c.wa_notes}: ${data.notes}`];

test('the site is built with no booking endpoint (email or WhatsApp fallback) until one is configured', () => {
  expect(company.booking_endpoint).toBe('');
});

for (const lang of ['en', 'pt', 'es']) {
  const start = lang === 'en' ? './' : `${lang}/`;
  const file = lang === 'en' ? '' : `${lang}/`;
  const pagePattern = lang === 'en' ? /\/docs\/(index\.html)?$/ : new RegExp(`/docs/${lang}/(index\\.html)?$`);

  test.describe(`booking form (${lang})`, () => {
    test('required fields block an empty submit', async ({ page }) => {
      await page.goto(start);
      let left = false;
      page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) left = true; });
      await page.click('#bf button[type=submit]');
      const invalid = await page.locator('#bf :invalid').evaluateAll((els) => els.map((e) => e.name));
      expect(invalid).toEqual(['name', 'email', 'date', 'time', 'from', 'to']);
      await page.fill('#bf [name=email]', 'not-an-email');
      await page.click('#bf button[type=submit]');
      expect(await page.locator('#bf [name=email]').evaluate((e) => e.validity.typeMismatch)).toBeTruthy();
      expect(left).toBeFalsy();
      await expect(page).toHaveURL(pagePattern);
    });

    test('honeypot is hidden from people and skipped by keyboard', async ({ page }) => {
      await page.goto(start);
      const hp = page.locator('#bf [name=website]');
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(hp).toHaveAttribute('aria-hidden', 'true');
      await expect(hp).toHaveAttribute('autocomplete', 'off');
      await expect(hp).not.toBeInViewport();
      await expect(page.locator('#bf input[type=hidden][name=lang]')).toHaveValue(lang);
    });

    test('with no endpoint and no WhatsApp number, submit opens a prefilled email and never says it was sent', async ({ page }) => {
      const c = content[lang];
      // characters that would break a mailto link if they were not encoded
      const data = { ...FAKE, name: 'Test & Passenger', from: 'Test Terminal 5 #2?', to: 'Hôtel Test 100% +1', notes: 'a=b&body=c; £5' };
      await serveVariant(page, file, EMAIL_ONLY, catchOpen);
      await page.goto(start);
      await expect(page.locator('#bfmail')).toBeVisible(); // said before the tap, not after
      await expect(page.locator('#bfmail')).toHaveText(c.mail_note);
      await expect(page.locator('#bf button[type=submit]')).toHaveText(c.mail_send);
      await expect(page.locator('#bf button[type=submit]')).toHaveAccessibleDescription(c.mail_note);
      await expect(page.locator('#bfconsent')).toBeVisible();
      await expect(page.locator('#bfmsg')).toBeHidden();
      await fill(page, data);
      await page.click('#bf button[type=submit]');
      const href = await page.evaluate(() => window.opened);
      const m = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(href);
      expect(m, href).not.toBeNull();
      expect(m[1]).toBe(company.email);
      expect(decodeURIComponent(m[2])).toBe(c.wa_form.replace(/:$/, ''));
      expect(decodeURIComponent(m[3]).split('\r\n')).toEqual(requestLines(c, data, c.f_phone));
      expect(href, 'only encoded characters').toMatch(/^[\w:@.?=&%!~*'()-]+$/);
      if (lang !== 'en') expect(decodeURIComponent(href).match(ENGLISH)?.[0] ?? null).toBeNull();
      await expect(page.locator('#bfmsg')).toHaveText(c.mail_fallback.replace('{email}', company.email));
      await expect(page.locator('#bf')).toBeVisible();
      await expect(page.locator('#bf [name=name]')).toHaveValue(data.name); // nothing typed is lost
    });

    test('with no endpoint and a WhatsApp number, submit opens WhatsApp with the request text', async ({ page }) => {
      const c = content[lang];
      await serveVariant(page, file, WITH_NUMBERS, catchOpen);
      await page.goto(start);
      await expect(page.locator('#bfmail')).toHaveCount(0);
      await expect(page.locator('#bf button[type=submit]')).not.toHaveAttribute('aria-describedby');
      await expect(page.locator('#bf button[type=submit]')).toHaveText(c.f_send);
      await fill(page);
      await page.click('#bf button[type=submit]');
      const url = new URL(await page.evaluate(() => window.opened));
      expect(url.origin + url.pathname).toBe(`https://wa.me/${WA_DIGITS}`);
      const text = url.searchParams.get('text');
      expect(text.split('\n')).toEqual([c.wa_form, ...requestLines(c, FAKE, c.f_phone_whatsapp)]);
      if (lang !== 'en') expect(text.match(ENGLISH)?.[0] ?? null).toBeNull();
    });

    test('with an endpoint, submit POSTs the form fields and shows the confirmation', async ({ page }) => {
      await serveVariant(page, file, { ...EMAIL_ONLY, booking_endpoint: ENDPOINT });
      let body = null;
      await page.route(ENDPOINT, (r) => { body = r.request().postData(); return r.fulfill({ status: 200, body: 'ok' }); });
      await page.goto(start);
      await expect(page.locator('#bfmail')).toHaveCount(0);
      await expect(page.locator('#bf button[type=submit]')).not.toHaveAttribute('aria-describedby');
      await expect(page.locator('#bf button[type=submit]')).toHaveText(content[lang].f_send);
      await fill(page);
      await page.click('#bf button[type=submit]');
      await expect(page.locator('#bfmsg')).toHaveText(content[lang].f_ok);
      await expect(page.locator('#bf')).toBeHidden();
      const sent = new URLSearchParams(body);
      expect([...sent.keys()]).toEqual(FIELDS);
      for (const [k, v] of Object.entries(FAKE)) expect(sent.get(k)).toBe(v);
      expect(sent.get('vehicle')).toBe('V-Class');
      expect(sent.get('website')).toBe('');
      expect(sent.get('lang')).toBe(lang);
    });

    test('with an endpoint that fails, the form stays and says so', async ({ page }) => {
      await serveVariant(page, file, { ...EMAIL_ONLY, booking_endpoint: ENDPOINT });
      await page.route(ENDPOINT, (r) => r.abort('failed'));
      await page.goto(start);
      await fill(page);
      await page.click('#bf button[type=submit]');
      await expect(page.locator('#bfmsg')).toHaveText(content[lang].f_err_email.replace('{email}', company.email));
      await expect(page.locator('#bf')).toBeVisible();
      await expect(page.locator('#bf button[type=submit]')).toBeEnabled();
    });
  });
}

// Messages pre-filled (email, or WhatsApp once there is a number) on PT/ES cruise and airport pages use the page language, with the same fields as EN.
const WA = {
  pt: { labels: ['Navio:', 'Data:', 'Passageiros e malas:', 'Destino:'], air: ['Data e hora:', 'Voo / comboio:', 'Passageiros e malas:', 'Destino:'], event: ['Data:', 'Recolha:', 'Passageiros:'] },
  es: { labels: ['Barco:', 'Fecha:', 'Pasajeros y equipaje:', 'Destino:'], air: ['Fecha y hora:', 'Vuelo / tren:', 'Pasajeros y equipaje:', 'Destino:'], event: ['Fecha:', 'Recogida:', 'Pasajeros:'] },
};
const EN_LABELS = /\b(Cruise|Ship|Date|Flight|Passengers|Destination|Transfer|request|train|cases|suitcases|Event|booking|Pickup)\b/;
for (const lang of ['pt', 'es']) {
  for (const [kind, p] of [['labels', `${lang}/cruise/southampton/`], ['labels', `${lang}/cruise/dover/`], ['air', `${lang}/airports/heathrow/`], ['air', `${lang}/airports/st-pancras/`],
    ...['royal-ascot', 'wimbledon', 'goodwood', 'silverstone', 'weddings'].map((ev) => ['event', `${lang}/events/${ev}/`])]) {
    for (const [via, contact, sel] of [['email', EMAIL_ONLY, 'a.btn[href^="mailto:"]'], ['WhatsApp', WITH_NUMBERS, 'a.btn[href^="https://wa.me/"]']]) {
      test(`/${p} ${via} text is in ${lang} with the EN fields`, async ({ page }) => {
        await serveVariant(page, p, contact);
        await page.goto(p);
        const texts = await page.locator(sel).evaluateAll((as) => as.map((a) => {
          const q = new URL(a.href).searchParams;
          return a.protocol === 'mailto:' ? `${q.get('subject')}\n${q.get('body').replaceAll('\r\n', '\n')}` : q.get('text');
        }));
        expect(texts, 'one button in the hero, one in the booking section').toHaveLength(2);
        for (const t of texts) {
          expect(t.match(EN_LABELS)?.[0] ?? null, t).toBeNull();
          for (const label of WA[lang][kind]) expect(t, t).toContain(`\n${label}`);
        }
      });
    }
  }
}

// The browser stops the obvious mistakes before they reach the backend (which keeps the booking either way): the email
// pattern is a valid regex in the browser and rejects "a@b", and every text field has the backend's length cap.
test('email pattern rejects a@b and text fields carry maxlength', async ({ page }) => {
  await page.goto('./');
  const r = await page.evaluate(() => {
    const em = document.querySelector('#bf [name=email]');
    const check = (v) => { em.value = v; return em.checkValidity(); };
    return { bad: check('a@b'), spaced: check('a b@example.com'), good: check('test.passenger+e2e@example.co.uk'),
      max: Object.fromEntries([...document.querySelectorAll('#bf input')].filter((i) => !['hidden', 'date', 'time', 'checkbox'].includes(i.type) && i.name !== 'website').map((i) => [i.name, i.maxLength])) };
  });
  expect(r.bad, 'a@b').toBe(false);
  expect(r.spaced, 'a b@example.com').toBe(false);
  expect(r.good).toBe(true);
  expect(r.max).toEqual({ name: 80, email: 120, phone: 30, from: 500, to: 500, pax: 80, flight: 40, notes: 500 });
});
