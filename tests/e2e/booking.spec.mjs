// Booking form on the homepages: validation, honeypot, WhatsApp fallback and the booking endpoint POST.
// Fixture data is obviously fake (example.com, an Ofcom drama number, a made-up flight).
import { test, expect } from '@playwright/test';
import { company, content } from './helpers.mjs';

const FAKE = {
  name: 'Test Passenger', email: 'test.passenger@example.com', phone: '07700 900123', date: '2027-03-01', time: '09:30',
  from: 'Test Terminal 5', to: 'Test Hotel W1', pax: '2', flight: 'XX0000', notes: 'E2E test booking',
};
const FIELDS = ['name', 'email', 'phone', 'date', 'time', 'from', 'to', 'pax', 'flight', 'vehicle', 'notes', 'website', 'lang'];
const ENDPOINT = 'https://booking.invalid/exec'; // .invalid never resolves; the test answers it

async function fill(page) {
  for (const [k, v] of Object.entries(FAKE)) await page.fill(`#bf [name=${k}]`, v);
  await page.selectOption('#bf [name=vehicle]', 'V-Class');
}
/** Serves the page with a booking endpoint configured, as if data/company.json had one. */
async function withEndpoint(page, url) {
  await page.route(url, async (route) => {
    const res = await route.fetch();
    const html = await res.text();
    expect(html).toContain('ep=""');
    await route.fulfill({ response: res, body: html.replace('ep=""', `ep="${ENDPOINT}"`) });
  });
}

test('the site is built with no booking endpoint (WhatsApp fallback) until one is configured', () => {
  expect(company.booking_endpoint).toBe('');
});

for (const lang of ['en', 'pt', 'es']) {
  const path = lang === 'en' ? './' : `${lang}/`;
  const pagePattern = lang === 'en' ? /\/docs\/(index\.html)?$/ : new RegExp(`/docs/${lang}/(index\\.html)?$`);

  test.describe(`booking form (${lang})`, () => {
    test('required fields block an empty submit', async ({ page }) => {
      await page.goto(path);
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
      await page.goto(path);
      const hp = page.locator('#bf [name=website]');
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(hp).toHaveAttribute('aria-hidden', 'true');
      await expect(hp).toHaveAttribute('autocomplete', 'off');
      await expect(hp).not.toBeInViewport();
      await expect(page.locator('#bf input[type=hidden][name=lang]')).toHaveValue(lang);
    });

    test('with no endpoint, submit opens WhatsApp with the request text', async ({ page }) => {
      await page.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>wa</title>' }));
      await page.goto(path);
      await fill(page);
      const [req] = await Promise.all([page.waitForRequest(/^https:\/\/wa\.me\//), page.click('#bf button[type=submit]')]);
      const url = new URL(req.url());
      expect(url.pathname).toBe(`/${company.whatsapp}`);
      const text = url.searchParams.get('text');
      const c = content[lang];
      const LABEL = { name: 'f_name', email: 'f_mail', phone: 'f_phone', date: 'f_date', time: 'f_time', from: 'f_from', to: 'f_to', pax: 'f_pax', flight: 'f_flight', notes: 'wa_notes' };
      // one labelled line per field, header and labels in the page language; the vehicle as the visitor saw it
      expect(text.split('\n')).toEqual([c.wa_form,
        ...['name', 'email', 'phone', 'date', 'time', 'from', 'to', 'pax', 'flight'].map((k) => `${c[LABEL[k]]}: ${FAKE[k]}`),
        `${c.f_vehicle}: ${c.q_v}`, `${c.wa_notes}: ${FAKE.notes}`]);
      if (lang !== 'en') expect(text.match(/\b(Booking|request|Name|Phone|Date|Time|Pickup|Destination|Passengers|Flight|Vehicle|Notes|V-Class)\b/)?.[0] ?? null).toBeNull();
    });

    test('with an endpoint, submit POSTs the form fields and shows the confirmation', async ({ page }) => {
      await withEndpoint(page, pagePattern);
      let body = null;
      await page.route(ENDPOINT, (r) => { body = r.request().postData(); return r.fulfill({ status: 200, body: 'ok' }); });
      await page.goto(path);
      await fill(page);
      await page.click('#bf button[type=submit]');
      await expect(page.locator('#bfmsg')).toBeVisible();
      await expect(page.locator('#bf')).toBeHidden();
      const sent = new URLSearchParams(body);
      expect([...sent.keys()]).toEqual(FIELDS);
      for (const [k, v] of Object.entries(FAKE)) expect(sent.get(k)).toBe(v);
      expect(sent.get('vehicle')).toBe('V-Class');
      expect(sent.get('website')).toBe('');
      expect(sent.get('lang')).toBe(lang);
    });

    test('with an endpoint that fails, the form stays and says so', async ({ page }) => {
      await withEndpoint(page, pagePattern);
      await page.route(ENDPOINT, (r) => r.abort('failed'));
      await page.goto(path);
      await fill(page);
      await page.click('#bf button[type=submit]');
      await expect(page.locator('#bfmsg')).toBeVisible();
      await expect(page.locator('#bf')).toBeVisible();
      await expect(page.locator('#bf button[type=submit]')).toBeEnabled();
    });
  });
}

// WhatsApp messages pre-filled on PT/ES cruise and airport pages use the page language, with the same fields as EN.
const WA = {
  pt: { labels: ['Navio:', 'Data:', 'Passageiros e malas:', 'Destino:'], air: ['Data e hora:', 'Voo / comboio:', 'Passageiros e malas:', 'Destino:'], event: ['Data:', 'Recolha:', 'Passageiros:'] },
  es: { labels: ['Barco:', 'Fecha:', 'Pasajeros y equipaje:', 'Destino:'], air: ['Fecha y hora:', 'Vuelo / tren:', 'Pasajeros y equipaje:', 'Destino:'], event: ['Fecha:', 'Recogida:', 'Pasajeros:'] },
};
const EN_LABELS = /\b(Cruise|Ship|Date|Flight|Passengers|Destination|Transfer|request|train|cases|suitcases|Event|booking|Pickup)\b/;
for (const lang of ['pt', 'es']) {
  for (const [kind, path] of [['labels', `${lang}/cruise/southampton/`], ['labels', `${lang}/cruise/dover/`], ['air', `${lang}/airports/heathrow/`], ['air', `${lang}/airports/st-pancras/`],
    ...['royal-ascot', 'wimbledon', 'goodwood', 'silverstone', 'weddings'].map((ev) => ['event', `${lang}/events/${ev}/`])]) {
    test(`/${path} WhatsApp text is in ${lang} with the EN fields`, async ({ page }) => {
      await page.goto(path);
      const texts = await page.locator('a[href^="https://wa.me/"]').evaluateAll((as) => as.map((a) => new URL(a.href).searchParams.get('text')));
      expect(texts.length).toBeGreaterThan(0);
      for (const t of texts) {
        expect(t.match(EN_LABELS)?.[0] ?? null, t).toBeNull();
        for (const label of WA[lang][kind]) expect(t, t).toContain(`\n${label}`);
      }
    });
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
