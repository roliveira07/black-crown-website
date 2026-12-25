// The request at the end of the homepage quote: errors tied to their fields, the honeypot, the "BC1" email (the format the
// business reads, docs/design 2026-12-21 §4) and the POST to the booking endpoint. Fixture data is obviously fake
// (example.com, an Ofcom drama number, a made-up flight).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { company, content, prices, serveVariant, EMAIL_ONLY, ALL_TRIPS, NIGHT, EXTRA_STOP, inDays, setJourney, addStop } from './helpers.mjs';

const FIELDS = ['name', 'email', 'phone', 'date', 'time', 'from', 'to', 'pax', 'flight', 'vehicle', 'notes', 'website', 'lang'];
const ENDPOINT = 'https://booking.invalid/exec'; // .invalid never resolves; the test answers it
const DATE = inDays(30);
const BACK = inDays(36);
const fare = (id, vehicle = 'v') => prices.routes.find((r) => r.id === id)[vehicle];

/** Keeps the address the form would open (the email app) in window.opened instead of leaving the page. */
const catchOpen = (html) => {
  expect(html.split('window.location.href=').length, 'one place opens the email app').toBe(2);
  return html.replace('window.location.href=', 'window.opened=');
};
async function openWithEmail(page, lang, data) {
  await serveVariant(page, lang === 'en' ? '' : `${lang}/`, EMAIL_ONLY, { data, edit: catchOpen });
  await page.goto(lang === 'en' ? './' : `${lang}/`);
}
const PHONE = '07700 900123';
const person = async (page, { name = 'Test Passenger', email = 'test.passenger@example.com', phone = PHONE } = {}) => {
  await page.fill('#bf [name=name]', name);
  await page.fill('#bf [name=email]', email);
  await page.fill('#bf [name=phone]', phone);
};
const submit = (page) => page.click('#bf button[type=submit]');
/** Presses the button and reads the email it would open: {to, subject, lines}. */
async function sent(page) {
  await submit(page);
  const href = await page.evaluate(() => window.opened);
  expect(href, 'an email was opened').toBeTruthy();
  const m = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(href);
  expect(m, href).not.toBeNull();
  expect(href, 'only encoded characters').toMatch(/^[\w:@.?=&%!~*'()-]+$/);
  return { to: m[1], subject: decodeURIComponent(m[2]), lines: decodeURIComponent(m[3]).split('\r\n') };
}
const oneWay = { from: 'lhr', to: 'london', date: DATE, time: '07:30' };

test('the site is built with no booking endpoint (email fallback) until one is configured', () => {
  expect(company.booking_endpoint).toBe('');
});

test.describe('errors', () => {
  const E = content.en.quote.errors;
  test.beforeEach(async ({ page }) => { await openWithEmail(page, 'en'); });
  const errorOf = async (page, name) => page.locator(`#bf [name=${name}]`).evaluate((c) => {
    if (c.getAttribute('aria-invalid') !== 'true') return null;
    const note = document.getElementById(c.getAttribute('aria-describedby'));
    return note && !note.hidden ? note.textContent : null;
  });
  const notSent = async (page) => expect(await page.evaluate(() => window.opened)).toBeUndefined();

  test('an empty request marks each missing field and focuses the first', async ({ page }) => {
    await submit(page);
    for (const [name, message] of [['from', E.from], ['to', E.to], ['date', E.date], ['time', E.time], ['name', E.name], ['email', E.email], ['phone', E.phone]]) {
      expect(await errorOf(page, name), name).toBe(message);
    }
    await expect(page.locator('#bf [aria-invalid=true]')).toHaveCount(7);
    await expect(page.locator('#bf [name=from]')).toBeFocused();
    await expect(page.locator('#bf [name=from]')).toBeInViewport();
    await setJourney(page, { from: 'lhr' });
    await expect(page.locator('#bf [name=from]')).not.toHaveAttribute('aria-invalid');
    await expect(page.locator('#bf [name=from]')).not.toHaveAttribute('aria-describedby');
    await notSent(page);
  });

  test('the first wrong field is brought into view where focus() does not scroll (iPhones), without motion if asked', async ({ page }) => {
    await page.evaluate(() => {
      const focus = HTMLElement.prototype.focus; const scroll = Element.prototype.scrollIntoView;
      HTMLElement.prototype.focus = function () { focus.call(this, { preventScroll: true }); };
      Element.prototype.scrollIntoView = function (how) { if (how?.behavior) window.behaviour = how.behavior; scroll.call(this, how); };
    });
    for (const [motion, behaviour] of [['no-preference', 'smooth'], ['reduce', 'auto']]) {
      await page.emulateMedia({ reducedMotion: motion });
      await submit(page); // the button is far below the first field
      await expect(page.locator('#bf [name=from]')).toBeInViewport();
      expect(await page.evaluate(() => window.behaviour), motion).toBe(behaviour);
    }
  });

  test('Central London needs the address; airports and ports do not', async ({ page }) => {
    await setJourney(page, oneWay);
    await person(page);
    await expect(page.locator('#bf [name=from_address]')).toBeVisible();
    await expect(page.locator('[data-f=from_address] .opt')).toBeVisible();
    await expect(page.locator('[data-f=to_address] .opt')).toBeHidden();
    await submit(page);
    expect(await errorOf(page, 'to_address')).toBe(E.to_address);
    await expect(page.locator('#bf [name=to_address]')).toBeFocused();
    await notSent(page);
    await setJourney(page, { from: '', to: '' });
    await setJourney(page, { from: 'london', to: 'southampton' });
    await submit(page);
    expect(await errorOf(page, 'from_address')).toBe(E.from_address);
    expect(await errorOf(page, 'to_address')).toBeNull();
  });

  test('dates: not in the past, and the return after the way out', async ({ page }) => {
    await setJourney(page, { trip: 'return', from: 'lhr', to: 'southampton', date: '2020-01-01', time: '10:00', rdate: '2020-01-02', rtime: '10:00' });
    await person(page);
    await submit(page);
    expect(await errorOf(page, 'date')).toBe(E.past);
    expect(await errorOf(page, 'rdate')).toBe(E.past);
    await setJourney(page, { date: DATE, rdate: DATE, rtime: '09:59' });
    await submit(page);
    expect(await errorOf(page, 'rdate')).toBe(E.order);
    await setJourney(page, { rtime: '' });
    await submit(page);
    expect(await errorOf(page, 'rtime')).toBe(E.time);
    await notSent(page);
    await setJourney(page, { rtime: '10:01' });
    expect((await sent(page)).lines).toContain('Return time: 10:01');
  });

  test('typed places: needed, and different', async ({ page }) => {
    await setJourney(page, { from: 'other', to: 'other', date: DATE, time: '10:00' });
    await person(page);
    await submit(page);
    expect(await errorOf(page, 'from_other')).toBe(E.typed);
    expect(await errorOf(page, 'to_other')).toBe(E.typed);
    await setJourney(page, { fromOther: 'Test Village', toOther: ' test village ' });
    await submit(page);
    expect(await errorOf(page, 'to_other')).toBe(E.same);
    await notSent(page);
  });

  test('event, event name, a stop with no address, and a bad email', async ({ page }) => {
    await openWithEmail(page, 'en', ALL_TRIPS);
    await setJourney(page, { trip: 'event', date: DATE, time: '10:00' });
    await person(page, { email: 'a@b' });
    await page.fill('#bf [name=from_address]', '1 Test Road');
    await submit(page);
    expect(await errorOf(page, 'event')).toBe(E.event);
    expect(await errorOf(page, 'email')).toBe(E.email_bad);
    await setJourney(page, { event: 'other' });
    await submit(page);
    expect(await errorOf(page, 'event_name')).toBe(E.event_name);
    await setJourney(page, { trip: 'oneway', from: 'lhr', to: 'london' });
    await addStop(page, {});
    await page.fill('#bf [name=to_address]', '2 Test Road');
    await page.fill('#bf [name=email]', 'test.passenger@example.com');
    await page.locator('#bf details.extras summary').click(); // closed again: the error opens it
    await submit(page);
    await expect(page.locator('#a0-1')).toBeFocused();
    await expect(page.locator('#a0-1')).toHaveAttribute('aria-invalid', 'true');
    await notSent(page);
  });

  test('every error message in all three languages is the page language\'s', async ({ page }) => {
    for (const lang of ['pt', 'es']) {
      await openWithEmail(page, lang);
      await submit(page);
      const shown = await page.locator('#bf .err:visible').allTextContents();
      const e = content[lang].quote.errors;
      expect(shown).toEqual([e.from, e.to, e.date, e.time, e.name, e.email, e.phone]);
    }
  });
});

test.describe('the BC1 email', () => {
  test('English: one labelled line per field in a fixed order, Format last', async ({ page }) => {
    await openWithEmail(page, 'en');
    await expect(page.locator('#bfmail')).toHaveText(content.en.mail_note); // said before the tap, not after
    await expect(page.locator('#bf button[type=submit]')).toHaveText('Continue by email');
    await expect(page.locator('#bf button[type=submit]')).toHaveAccessibleDescription(content.en.mail_note);
    await expect(page.locator('#bfconsent')).toBeVisible();
    await expect(page.locator('#bfmsg')).toBeHidden();
    await setJourney(page, { ...oneWay, pax: '3', cases: '3' });
    await person(page);
    await page.fill('#bf [name=from_address]', 'Terminal 5');
    await page.fill('#bf [name=to_address]', '1 Test Road, W1');
    await page.fill('#bf [name=flight]', 'XX0000');
    await page.fill('#bf [name=phone]', '07700 900123');
    const mail = await sent(page);
    expect(mail.to).toBe(company.email);
    expect(mail.subject).toBe(`Black Crown request | ${DATE} 07:30 | Heathrow > Central London`);
    expect(mail.lines).toEqual(['Trip: One way', 'From: Heathrow', 'From address: Terminal 5', 'To: Central London', 'To address: 1 Test Road, W1',
      `Date: ${DATE}`, 'Time: 07:30', 'Passengers: 3', 'Large cases: 3', 'Vehicle: V-Class', `Price shown: GBP ${fare('lhr')}`, 'Flight or ship: XX0000',
      'Name: Test Passenger', 'Email: test.passenger@example.com', 'Phone: 07700 900123', 'Language: EN', 'Format: BC1']);
    // nothing is claimed as sent, and nothing typed is lost
    await expect(page.locator('#bfmsg')).toHaveText(content.en.mail_fallback.replace('{email}', company.email));
    await expect(page.locator('#bfmsg')).not.toContainText(/\bsent\b|thank you/i);
    await expect(page.locator('#bf')).toBeVisible();
    await expect(page.locator('#bf [name=name]')).toHaveValue('Test Passenger');
  });

  test('Portuguese return with stops, child seats and notes: "English / local" labels and listed values', async ({ page }) => {
    await openWithEmail(page, 'pt');
    await setJourney(page, { trip: 'return', ...oneWay, rdate: BACK, rtime: '23:00' });
    await addStop(page, { address: 'Test Street 1' });
    await addStop(page, { place: 'windsor' });
    await addStop(page, { leg: 1, address: 'Test Street 2' });
    await page.selectOption('#bf [name=seats]', '1');
    await person(page);
    await page.fill('#bf [name=to_address]', '1 Test Road');
    await page.fill('#bf [name=notes]', 'a=b&body=c; £5 100% +1 #2?');
    const mail = await sent(page);
    expect(mail.subject).toBe(`Black Crown request | ${DATE} 07:30 | Heathrow > Central London (return)`);
    expect(mail.lines).toEqual(['Trip / Viagem: Return / Ida e volta', 'From / De: Heathrow', 'To / Para: Central London / Centro de Londres',
      'To address / Morada de destino: 1 Test Road', 'Stop 1 / Paragem 1: Test Street 1', 'Stop 2 / Paragem 2: Windsor',
      'Return stop 1 / Paragem de volta 1: Test Street 2', `Date / Data: ${DATE}`, 'Time / Hora: 07:30', `Return date / Data de volta: ${BACK}`,
      'Return time / Hora de volta: 23:00', 'Passengers / Passageiros: 2', 'Large cases / Malas grandes: 2', 'Child seats / Cadeiras de criança: 1',
      'Vehicle / Viatura: V-Class', 'Price shown / Preço apresentado: to be quoted / a confirmar', 'Name / Nome: Test Passenger',
      'Email / Email: test.passenger@example.com', 'Phone / Telefone: 07700 900123', 'Notes / Notas: a=b&body=c; £5 100% +1 #2?', 'Language / Idioma: PT', 'Format: BC1']);
  });

  test('a return price in the email is the price on screen, night and stops included', async ({ page }) => {
    await openWithEmail(page, 'en');
    await setJourney(page, { trip: 'return', ...oneWay, rdate: BACK, rtime: '23:00', vehicle: 'S-Class' });
    await addStop(page, { address: 'Test Street 1' });
    await person(page);
    await page.fill('#bf [name=to_address]', '1 Test Road');
    const total = 2 * fare('lhr', 's') + EXTRA_STOP + NIGHT;
    await expect(page.locator('#qp')).toHaveText(`£${total}`);
    const mail = await sent(page);
    expect(mail.lines).toContain(`Price shown: GBP ${total}`);
    expect(mail.lines).toContain('Vehicle: S-Class');
  });

  test('Spanish by the hour, E-Class switched on: hourly subject and labels, no destination', async ({ page }) => {
    await openWithEmail(page, 'es', ALL_TRIPS);
    await setJourney(page, { trip: 'hour', hours: '6', date: DATE, time: '09:00', vehicle: 'E-Class' });
    await person(page);
    await page.fill('#bf [name=from_address]', '1 Test Road');
    const mail = await sent(page);
    expect(mail.subject).toBe(`Black Crown hourly request | ${DATE} 09:00 | Central London, 6 hours`);
    expect(mail.lines).toEqual(['Trip / Viaje: By the hour / Por horas', 'From / Desde: Central London / Centro de Londres',
      'From address / Dirección de recogida: 1 Test Road', `Date / Fecha: ${DATE}`, 'Time / Hora: 09:00', 'Hours / Horas: 6',
      'Passengers / Pasajeros: 2', 'Large cases / Maletas grandes: 2', 'Vehicle / Vehículo: E-Class',
      'Price shown / Precio mostrado: to be quoted / por confirmar', 'Name / Nombre: Test Passenger', 'Email / Email: test.passenger@example.com',
      'Phone / Teléfono: 07700 900123',
      'Language / Idioma: ES', 'Format: BC1']);
  });

  // control characters (NUL, escape, delete, next line, line separator) and the separator the request uses
  const DIRTY = 'A\u0000B\u001b\u007fC\u0085D\u2028E|F';
  const CLEAN = 'A B C D E/F';
  const dirty = (page, name, value = DIRTY) => page.locator(`#bf [name=${name}]`).evaluate((c, v) => {
    c.value = v;
    c.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

  test('control characters and "|" typed into a field never reach the request', async ({ page }) => {
    await openWithEmail(page, 'en');
    await setJourney(page, { from: 'other', to: 'other', date: DATE, time: '10:00' });
    await dirty(page, 'from_other');
    await dirty(page, 'to_other', `Z ${DIRTY}`);
    await person(page);
    await dirty(page, 'name');
    await dirty(page, 'phone');
    await dirty(page, 'notes', 'x | Vehicle: S-Class');
    const mail = await sent(page);
    for (const line of [...mail.lines, mail.subject]) expect(line).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/);
    expect(mail.lines).toEqual(expect.arrayContaining([`From: ${CLEAN}`, `To: Z ${CLEAN}`, `Name: ${CLEAN}`, `Phone: ${CLEAN}`, 'Notes: x / Vehicle: S-Class']));
    expect(mail.lines.join('')).not.toContain('|');
    expect(mail.subject.split('|')).toHaveLength(3);
  });

  test('a near-maximum request is shown whole beside the fallback, to copy', async ({ page }) => {
    await openWithEmail(page, 'pt');
    const t = content.pt.quote;
    const max = (name) => page.locator(`#bf [name=${name}]`).evaluate((i) => i.maxLength);
    await setJourney(page, { trip: 'return', from: 'other', to: 'other', date: DATE, time: '07:30', rdate: BACK, rtime: '07:30' });
    await page.fill('#bf [name=from_other]', 'x'.repeat(await max('from_other')));
    await page.fill('#bf [name=to_other]', 'y'.repeat(await max('to_other')));
    for (const leg of [0, 1]) for (let i = 0; i < 3; i++) await addStop(page, { leg, address: 'z'.repeat(150) });
    for (const name of ['name', 'phone', 'notes']) await page.fill(`#bf [name=${name}]`, 'n'.repeat(await max(name)));
    await page.fill('#bf [name=email]', `${'e'.repeat((await max('email')) - 12)}@example.com`);
    await expect(page.locator('#bfcopy')).toBeHidden();
    const mail = await sent(page);
    const request = mail.lines.join('\n');
    expect(encodeURIComponent(request).length, 'longer than some email apps accept in a link').toBeGreaterThan(2000);
    await expect(page.locator('#bfmsg')).toBeVisible();
    await expect(page.locator('#bfcopy')).toBeVisible();
    await expect(page.locator('#bfcopy')).toContainText(company.email);
    expect(await page.locator('#bfrequest').textContent()).toBe(request);
    expect(await page.locator('#bfrequest').evaluate((p) => getComputedStyle(p).userSelect)).not.toBe('none');
    expect(mail.lines.filter((l) => l.includes('z'.repeat(150)))).toHaveLength(6);
    expect(mail.lines.at(-1)).toBe('Format: BC1');
    const button = page.getByRole('button', { name: t.copy });
    const clipboard = (value) => page.evaluate((how) => {
      const writeText = how === 'works' ? (text) => { window.copied = text; return Promise.resolve(); } : () => Promise.reject(new Error('no'));
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: how === 'none' ? undefined : { writeText } });
    }, value);
    await clipboard('works');
    await button.click();
    await expect(page.locator('#bfcopied')).toHaveText(t.copied);
    expect(await page.evaluate(() => window.copied)).toBe(request);
    for (const how of ['refused', 'none']) { // then the text is selected, to be copied by hand
      await page.evaluate(() => getSelection().removeAllRanges());
      await clipboard(how);
      await button.click();
      await expect(page.locator('#bfcopied')).toHaveText(t.copy_manual);
      expect(await page.evaluate(() => getSelection().toString())).toBe(request);
    }
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.fill('#bf [name=name]', 'Test Passenger'); // what is shown would now be out of date
    await expect(page.locator('#bfcopy')).toBeHidden();
    await expect(page.locator('#bfmsg')).toBeHidden();
  });

  test('event and typed places: the typed name stands in for the list, and left-over fields stay out', async ({ page }) => {
    await openWithEmail(page, 'en', ALL_TRIPS);
    await setJourney(page, { trip: 'event', event: 'royal-ascot', date: DATE, time: '10:00' });
    await person(page);
    await page.fill('#bf [name=from_address]', '1 Test Road');
    let mail = await sent(page);
    expect(mail.subject).toBe(`Black Crown event request | ${DATE} 10:00 | Royal Ascot`);
    expect(mail.lines).toContain('Event: Royal Ascot');
    expect(mail.lines).toContain(`Price shown: GBP ${fare('event')}`);
    await setJourney(page, { event: 'other', eventName: 'Test Regatta' });
    mail = await sent(page);
    expect(mail.subject).toBe(`Black Crown event request | ${DATE} 10:00 | Test Regatta`);
    expect(mail.lines).toContain('Event: Test Regatta');
    expect(mail.lines).toContain('Price shown: to be quoted');
    // flight number typed for an airport, then the trip changes to places that need none: it is not sent
    await setJourney(page, { trip: 'oneway', from: 'lhr', to: 'london' });
    await page.fill('#bf [name=flight]', 'XX0000');
    await setJourney(page, { from: 'other', fromOther: 'Test Village', to: 'other', toOther: 'Hôtel Test 100% +1' });
    mail = await sent(page);
    expect(mail.subject).toBe(`Black Crown request | ${DATE} 10:00 | Test Village > Hôtel Test 100% +1`);
    expect(mail.lines.filter((l) => /^(From|To|Flight|Event|Hours)/.test(l))).toEqual(['From: Test Village', 'To: Hôtel Test 100% +1']);
  });
});

test('honeypot is hidden from people and skipped by keyboard, in each language', async ({ page }) => {
  for (const lang of ['en', 'pt', 'es']) {
    await page.goto(lang === 'en' ? './' : `${lang}/`);
    const hp = page.locator('#bf [name=website]');
    await expect(hp).toHaveAttribute('tabindex', '-1');
    await expect(hp).toHaveAttribute('aria-hidden', 'true');
    await expect(hp).toHaveAttribute('autocomplete', 'off');
    await expect(hp).not.toBeInViewport();
    await expect(page.locator('#bf input[type=hidden][name=lang]')).toHaveValue(lang);
  }
});

test.describe('with a booking endpoint', () => {
  const variant = { ...EMAIL_ONLY, booking_endpoint: ENDPOINT };
  /** The booking sheet's caps, read from the backend itself. */
  const LIMITS = Object.fromEntries([...readFileSync(new URL('../../backend/Code.gs', import.meta.url), 'utf8')
    .match(/var LIMITS = \{([^}]*)\}/)[1].matchAll(/(\w+):(\d+)/g)].map((m) => [m[1], Number(m[2])]));

  for (const [lang, start] of [['en', './'], ['pt', 'pt/'], ['es', 'es/']]) {
    test(`/${lang}: POSTs the backend's fields and shows the confirmation`, async ({ page }) => {
      await serveVariant(page, lang === 'en' ? '' : `${lang}/`, variant);
      let body = null;
      await page.route(ENDPOINT, (r) => { body = r.request().postData(); return r.fulfill({ status: 200, body: 'ok' }); });
      await page.goto(start);
      await expect(page.locator('#bfmail')).toHaveCount(0);
      await expect(page.locator('#bf button[type=submit]')).not.toHaveAttribute('aria-describedby');
      await expect(page.locator('#bf button[type=submit]')).toHaveText(content[lang].f_send);
      await setJourney(page, oneWay);
      await person(page);
      await page.fill('#bf [name=to_address]', '1 Test Road');
      await submit(page);
      await expect(page.locator('#bfmsg')).toHaveText(content[lang].f_ok);
      await expect(page.locator('#bfmsg')).toBeVisible(); // said below the form, which goes away
      await expect(page.locator('#bf')).toBeHidden();
      const data = new URLSearchParams(body);
      expect([...data.keys()]).toEqual(FIELDS);
      expect(data.get('name')).toBe('Test Passenger');
      expect(data.get('date')).toBe(DATE);
      expect(data.get('time')).toBe('07:30');
      expect(data.get('from')).toBe('Heathrow');
      expect(data.get('to')).toBe(`${lang === 'en' ? 'Central London' : 'Centro de Londres'}, 1 Test Road`);
      expect(data.get('vehicle')).toBe('V-Class');
      expect(data.get('notes')).toContain(`GBP ${fare('lhr')}`);
      expect(data.get('website')).toBe('');
      expect(data.get('lang')).toBe(lang);
    });
  }

  test('the longest request fits the backend caps, so nothing is cut', async ({ page }) => {
    await serveVariant(page, 'pt/', variant);
    let body = null;
    await page.route(ENDPOINT, (r) => { body = r.request().postData(); return r.fulfill({ status: 200, body: 'ok' }); });
    await page.goto('pt/');
    const max = (name) => page.locator(`#bf [name=${name}]`).evaluate((i) => i.maxLength);
    const fill = async (name) => page.fill(`#bf [name=${name}]`, 'x'.repeat(await max(name)));
    await setJourney(page, { trip: 'return', from: 'other', to: 'other', date: DATE, time: '07:30', rdate: BACK, rtime: '07:30' });
    await fill('from_other');
    await page.fill('#bf [name=to_other]', 'y'.repeat(await max('to_other')));
    for (const leg of [0, 1]) for (let i = 0; i < 3; i++) await addStop(page, { leg, address: 'z'.repeat(150) });
    for (const name of ['name', 'phone', 'notes']) await fill(name);
    await page.fill('#bf [name=email]', `${'e'.repeat((await max('email')) - 12)}@example.com`);
    await submit(page);
    await expect(page.locator('#bfmsg')).toHaveText(content.pt.f_ok);
    const data = new URLSearchParams(body);
    for (const [k, v] of data) if (LIMITS[k]) expect(v.length, k).toBeLessThanOrEqual(LIMITS[k]);
    expect(data.get('notes').match(/z{150}/g)).toHaveLength(6);
  });

  test('an endpoint that fails leaves the form and says so', async ({ page }) => {
    await serveVariant(page, '', variant);
    await page.route(ENDPOINT, (r) => r.abort('failed'));
    await page.goto('./');
    await setJourney(page, oneWay);
    await person(page);
    await page.fill('#bf [name=to_address]', '1 Test Road');
    await submit(page);
    await expect(page.locator('#bfmsg')).toHaveText(content.en.f_err.replace('{email}', company.email));
    await expect(page.locator('#bf')).toBeVisible();
    await expect(page.locator('#bf button[type=submit]')).toBeEnabled();
  });
});

// Emails pre-filled on PT/ES cruise, airport and event pages use the page language, with the same fields as EN.
const FIELD_LINES = {
  pt: { labels: ['Navio:', 'Data:', 'Passageiros e malas:', 'Destino:'], air: ['Data e hora:', 'Voo / comboio:', 'Passageiros e malas:', 'Destino:'], event: ['Data:', 'Recolha:', 'Passageiros:'] },
  es: { labels: ['Barco:', 'Fecha:', 'Pasajeros y equipaje:', 'Destino:'], air: ['Fecha y hora:', 'Vuelo / tren:', 'Pasajeros y equipaje:', 'Destino:'], event: ['Fecha:', 'Recogida:', 'Pasajeros:'] },
};
const EN_LABELS = /\b(Cruise|Ship|Date|Flight|Passengers|Destination|Transfer|request|train|cases|suitcases|Event|booking|Pickup)\b/;
for (const lang of ['pt', 'es']) {
  for (const [kind, p] of [['labels', `${lang}/cruise/southampton/`], ['labels', `${lang}/cruise/dover/`], ['air', `${lang}/airports/heathrow/`], ['air', `${lang}/airports/st-pancras/`],
    ...['baftas', 'royal-ascot', 'wimbledon', 'goodwood', 'silverstone', 'weddings'].map((ev) => ['event', `${lang}/events/${ev}/`])]) {
    test(`/${p} email text is in ${lang} with the EN fields`, async ({ page }) => {
      await page.goto(p);
      const texts = await page.locator('a.btn[href^="mailto:"]').evaluateAll((as) => as.map((a) => {
        const q = new URL(a.href).searchParams;
        return `${q.get('subject')}\n${q.get('body').replaceAll('\r\n', '\n')}`;
      }));
      expect(texts, 'one button in the hero, one in the booking section').toHaveLength(2);
      for (const t of texts) {
        expect(t.match(EN_LABELS)?.[0] ?? null, t).toBeNull();
        for (const label of FIELD_LINES[lang][kind]) expect(t, t).toContain(`\n${label}`);
      }
    });
  }
}
