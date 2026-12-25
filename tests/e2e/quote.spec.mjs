// The quote on the homepages, as a visitor uses it: it shows a number only when data/prices.json covers the journey, and
// that number; otherwise "a fixed price by email". The calculation's own tables are in quote-calc.spec.mjs.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { company, content, prices, quoteData, usd, inDays, setJourney, addStop, blockExternal, serveVariant, ECLASS_OFF, ALL_TRIPS, EXTRA_STOP,
  NIGHT } from './helpers.mjs';

const HOMES = ['en', 'pt', 'es'].map((lang) => [lang, lang === 'en' ? './' : `${lang}/`]);
const fare = (id, vehicle = 'v') => prices.routes.find((r) => r.id === id)[vehicle];
const cards = (page) => page.locator('#bf .vgrid'); // the car cards: they never carry a price
const vehicle = (page, model) => page.locator(`#bf [name=vehicle][value="${model}"]`);
const panel = (page) => page.locator('#bf .qpanel');

/** The English homepage built with "By the hour" and "Event" switched back on. */
async function withAllTrips(page) {
  await serveVariant(page, '', {}, { data: ALL_TRIPS });
  await page.goto('./');
}

/** The panel shows this total for the chosen vehicle. */
async function expectPrice(page, total, lang = 'en') {
  await expect(page.locator('#qp')).toHaveText(`£${total}`);
  await expect(page.locator('#qu')).toHaveText(`${content[lang].quote.approx} $${usd(total)}`);
  await expect(page.locator('#qmsg')).toBeHidden();
}
/** The panel shows each car's total when that car is chosen; the V-Class is chosen again afterwards. */
async function expectBothPrices(page, s, v) {
  await setJourney(page, { vehicle: 'S-Class' });
  await expectPrice(page, s);
  await setJourney(page, { vehicle: 'V-Class' });
  await expectPrice(page, v);
}
/** No number anywhere in the panel, and this message. */
async function expectNoPrice(page, message) {
  await expect(page.locator('#qp')).toBeHidden();
  await expect(page.locator('#qu')).toBeHidden();
  await expect(page.locator('#qinc')).toBeHidden();
  await expect(page.locator('#qmsg')).toHaveText(message);
  expect(await panel(page).innerText()).not.toMatch(/[£$]|—\s*$/);
}

test.describe('quote', () => {
  test.beforeEach(async ({ page }) => { await blockExternal(page); await page.goto('./'); });
  const t = content.en.quote;

  test('starts empty: two trip types, no price, no car priced', async ({ page }) => {
    await expect(page.locator('#bf .tab span')).toHaveText(['One way', 'Return']);
    await expect(page.locator('#bf [name=trip][value=oneway]')).toBeChecked();
    await expect(vehicle(page, 'V-Class')).toBeChecked();
    await expect(page.locator('#bf .vname')).toHaveText(['S-Class', 'V-Class', 'E-Class']);
    await expectNoPrice(page, t.incomplete.oneway);
    await expect(page.locator('#qlab')).toBeHidden();
    await setJourney(page, { from: 'lhr' });
    await expectNoPrice(page, t.incomplete.oneway);
  });

  test('the pickers hold the grouped places and "Somewhere else"', async ({ page }) => {
    for (const end of ['from', 'to']) {
      const groups = await page.locator(`#bf [name=${end}] optgroup`).evaluateAll((gs) => gs.map((g) => [g.label, [...g.children].map((o) => o.textContent)]));
      expect(groups.map((g) => g[0])).toEqual(['Airports', 'London', 'Cruise ports', 'Rail', 'Private jets', 'Days out']);
      expect(groups.flatMap((g) => g[1])).toEqual(quoteData.groups.flatMap((g) => g.places.map((p) => p.name.en ?? p.name)));
      await expect(page.locator(`#bf [name=${end}] option`).last()).toHaveText('Somewhere else');
    }
    await expect(page.locator('#bf [name=pax] option')).toHaveText(['1', '2', '3', '4', '5', '6', '7 or more']);
    await expect(page.locator('#bf [name=cases] option')).toHaveText(['0', '1', '2', '3', '4', '5', '6', '7', '8 or more']);
  });

  test('a priced journey shows the price of the chosen car under the cards', async ({ page }) => {
    await setJourney(page, { from: 'lhr', to: 'london', date: inDays(30), time: '09:00' });
    await expectPrice(page, fare('lhr'));
    await expect(page.locator('#qlab')).toHaveText('Your fixed price');
    await expect(page.locator('#qinc p')).toHaveText([t.included, t.licence]);
    await expect(page.locator('#qcentral')).toHaveText(t.central);
    await expect(page.locator('#qcentral')).toBeVisible();
    await expect(page.locator('#qtime')).toBeHidden();
    await expect(page.locator('#qnight')).toBeHidden();
    await setJourney(page, { vehicle: 'S-Class' });
    await expectPrice(page, fare('lhr', 's'));
    await setJourney(page, { from: 'southampton', to: 'lhr' });
    await expectPrice(page, fare('sou-lhr', 's'));
    await expect(page.locator('#qcentral')).toBeHidden();
  });

  test('every priced pair shows the price in prices.json, both ways', async ({ page }) => {
    for (const [a, b, id] of quoteData.pairs) {
      for (const [from, to] of [[a, b], [b, a]]) {
        await setJourney(page, { from: '', to: '' });
        await setJourney(page, { from, to });
        await expectBothPrices(page, fare(id, 's'), fare(id));
      }
    }
  });

  test('popular journeys fill both ends: two on phones, five on a desktop', async ({ page }) => {
    const chips = page.locator('#bf .chip:visible');
    const wide = page.viewportSize().width > 860;
    const names = ['Heathrow → London', 'Southampton → London', 'Gatwick → London', 'Southampton → Heathrow', 'Stansted → London'];
    await expect(chips).toHaveText(wide ? names : names.slice(0, 2));
    const ids = ['lhr', 'sou', 'lgw', 'sou-lhr', 'stn'];
    for (let i = 0; i < (wide ? 5 : 2); i++) { await chips.nth(i).click(); await expectPrice(page, fare(ids[i])); }
  });

  test('the place chosen at one end is off at the other, and Swap turns the journey round', async ({ page }) => {
    await setJourney(page, { from: 'lhr' });
    await expect(page.locator('#bf [name=to] option[value=lhr]')).toBeDisabled();
    await expect(page.locator('#bf [name=to] option[value=london]')).toBeEnabled();
    await expect(page.locator('#bf [name=to] option[value=other]')).toBeEnabled();
    await setJourney(page, { to: 'other', toOther: 'Test Village' });
    await page.getByRole('button', { name: 'Swap' }).click();
    await expect(page.locator('#bf [name=from]')).toHaveValue('other');
    await expect(page.locator('#bf [name=from_other]')).toHaveValue('Test Village');
    await expect(page.locator('#bf [name=to]')).toHaveValue('lhr');
  });

  test('somewhere else, days out and listed pairs without a price are priced by email', async ({ page }) => {
    await expect(page.locator('#bf [name=from_other]')).toBeHidden();
    await setJourney(page, { from: 'other', to: 'london' });
    await expect(page.getByLabel('Address or town').first()).toBeVisible();
    await expect(page.locator('#bf [name=from_other]')).toHaveAttribute('maxlength', '150');
    await expectNoPrice(page, t.unpriced);
    for (const [from, to] of [['windsor', 'london'], ['lhr', 'lgw'], ['dover', 'lgw'], ['wembley', 'london']]) {
      await setJourney(page, { from: '', to: '' });
      await setJourney(page, { from, to });
      await expectNoPrice(page, t.unpriced);
    }
  });

  test('more than 3 passengers or 3 cases means the V-Class; 7 or 8 means a group price by email', async ({ page }) => {
    await setJourney(page, { from: 'lhr', to: 'london', vehicle: 'S-Class' });
    for (const over of [{ pax: '4' }, { pax: '2', cases: '4' }]) {
      await setJourney(page, over);
      await expect(vehicle(page, 'V-Class')).toBeChecked();
      await expect(vehicle(page, 'S-Class')).toBeDisabled();
      await expect(page.locator('#bf .small-note')).toHaveText(t.small_note_eclass);
      await expectPrice(page, fare('lhr'));
    }
    await setJourney(page, { pax: '3', cases: '3' });
    await expect(vehicle(page, 'S-Class')).toBeEnabled();
    await expect(page.locator('#bf .small-note')).toBeHidden();
    for (const over of [{ pax: '7+' }, { pax: '2', cases: '8+' }]) {
      await setJourney(page, over);
      await expectNoPrice(page, `${t.group} ${t.unpriced}`);
    }
  });

  test('a typed field is emptied when the choice it was typed under changes: list, chip or trip type', async ({ page }) => {
    await withAllTrips(page);
    const value = (name) => page.locator(`#bf [name=${name}]`);
    const clean = async (name) => {
      await expect(value(name)).toHaveValue('');
      await expect(value(name)).not.toHaveAttribute('aria-invalid');
      await expect(value(name)).not.toHaveAttribute('aria-describedby');
    };
    // the list: only the end that changed
    await setJourney(page, { from: 'london', to: 'southampton' });
    await page.fill('#bf [name=from_address]', '1 Test Road');
    await setJourney(page, { to: 'lhr' });
    await expect(value('from_address')).toHaveValue('1 Test Road');
    await setJourney(page, { from: 'lgw' });
    await setJourney(page, { from: 'london' });
    await clean('from_address');
    // an error on the address goes with it
    await page.click('#bf [type=submit]');
    await expect(value('from_address')).toHaveAttribute('aria-invalid', 'true');
    await setJourney(page, { from: 'lgw' });
    await setJourney(page, { from: 'london' });
    await clean('from_address');
    // a chip
    await page.fill('#bf [name=from_address]', '1 Test Road');
    await page.getByRole('button', { name: 'Heathrow → London' }).click();
    await page.fill('#bf [name=to_address]', '2 Test Road');
    await page.getByRole('button', { name: 'Heathrow → London' }).click(); // same places: kept
    await expect(value('to_address')).toHaveValue('2 Test Road');
    await setJourney(page, { from: '', to: '' });
    await setJourney(page, { from: 'london' });
    await clean('from_address');
    // the trip type takes back the pickup it filled in, and the address with it
    await setJourney(page, { from: '', to: '' });
    await setJourney(page, { trip: 'hour' });
    await page.fill('#bf [name=from_address]', '1 Test Road');
    await setJourney(page, { trip: 'oneway' });
    await setJourney(page, { from: 'london' });
    await clean('from_address');
  });

  test('typed places, flight, event name and stop address also go with their choice', async ({ page }) => {
    await withAllTrips(page);
    const value = (name) => page.locator(`#bf [name=${name}]`);
    await setJourney(page, { from: 'other', fromOther: 'Test Village', to: 'london' });
    await setJourney(page, { from: 'lhr' });
    await setJourney(page, { from: 'other' });
    await expect(value('from_other')).toHaveValue('');
    // the flight belongs to the airport, port or station it was typed for, not to the other end
    await setJourney(page, { from: 'lhr', to: 'london' });
    await page.fill('#bf [name=flight]', 'XX0000');
    await setJourney(page, { to: 'southampton' });
    await expect(value('flight')).toHaveValue('XX0000');
    await setJourney(page, { from: 'lgw' });
    await expect(value('flight')).toHaveValue('');
    const row = await addStop(page, { address: 'Test Street' });
    await row.locator('select').selectOption('windsor');
    await row.locator('select').selectOption('address');
    await expect(row.locator('input')).toHaveValue('');
    await setJourney(page, { trip: 'event', event: 'other', eventName: 'Test Regatta' });
    await setJourney(page, { event: 'wimbledon' });
    await setJourney(page, { event: 'other' });
    await expect(value('event_name')).toHaveValue('');
  });

  test('Swap carries each address across with its place and clears both address errors', async ({ page }) => {
    const value = (name) => page.locator(`#bf [name=${name}]`);
    await setJourney(page, { from: 'london', to: 'lhr' });
    await page.fill('#bf [name=from_address]', '1 Test Road');
    await page.getByRole('button', { name: 'Swap' }).click();
    await expect(value('to_address')).toHaveValue('1 Test Road');
    await expect(value('from_address')).toHaveValue('');
    await setJourney(page, { from: '', to: '' });
    await setJourney(page, { from: 'london', to: 'southampton' });
    await page.click('#bf [type=submit]');
    await expect(value('from_address')).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Swap' }).click();
    for (const name of ['from_address', 'to_address']) await expect(value(name)).not.toHaveAttribute('aria-invalid');
    await expect(page.locator('#bf [data-f=to_address] .err')).toBeHidden();
    await expect(page.locator('#bf [data-f=from_address] .err')).toBeHidden();
  });

  test('the reading order follows the screen: popular journeys after To on a phone, last on wider screens', async ({ page }) => {
    const parts = () => page.locator('#bf .journey > *').evaluateAll((els) => els.filter((el) => el.offsetParent)
      .map((el) => ({ what: ['place-from', 'swap', 'place-to', 'pop'].find((c) => el.classList.contains(c)) ?? el.dataset.f, top: el.getBoundingClientRect().top })));
    for (const [width, expected] of [[390, ['place-from', 'swap', 'place-to', 'pop', 'date', 'time', 'pax', 'cases']],
      [1280, ['place-from', 'swap', 'place-to', 'date', 'time', 'pax', 'cases', 'pop']], [640, ['place-from', 'swap', 'place-to', 'pop', 'date', 'time', 'pax', 'cases']]]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => (await parts()).map((p) => p.what), `${width}px`).toEqual(expected);
    }
    await page.locator('#bf [name=to]').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#bf .chip').first()).toBeFocused();
  });

  test('screen readers are told the price or the message, and nothing else of the panel', async ({ page }) => {
    await expect(panel(page)).not.toHaveAttribute('role', /./);
    await expect(panel(page).locator('[role=status], [aria-live]')).toHaveCount(0);
    const said = page.locator('#bf [role=status]');
    await expect(said).toHaveCount(1);
    await expect(said).toHaveText(''); // nothing is announced just for opening the page
    expect((await said.boundingBox()).width).toBeLessThanOrEqual(1);
    await setJourney(page, { from: 'lhr', to: 'london' });
    await expect(said).toHaveText(`${t.price}: £${fare('lhr')}`);
    await setJourney(page, { to: 'oxford' });
    await expect(said).toHaveText(t.unpriced);
  });

  test('a return with the way out timed asks for the return time', async ({ page }) => {
    await setJourney(page, { trip: 'return', from: 'lgw', to: 'london' });
    await expect(page.locator('#qtime')).toHaveText(t.add_time);
    await setJourney(page, { time: '09:00' });
    await expect(page.locator('#qtime')).toHaveText('Add your return time.');
    await expect(page.locator('#qtime')).toBeVisible();
    await setJourney(page, { rtime: '10:00' });
    await expect(page.locator('#qtime')).toBeHidden();
    await setJourney(page, { time: '' });
    await expect(page.locator('#qtime')).toHaveText(t.add_time);
  });

  test('the car names line up across the cards: a row on wide screens, stacked on phones, 16px on the narrowest', async ({ page }) => {
    await setJourney(page, { from: 'lhr', to: 'london' });
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const names = await page.locator('#bf .vname').evaluateAll((ns) => ns.map((n) => [Math.round(n.getBoundingClientRect().top), getComputedStyle(n).fontSize, Math.round(n.getBoundingClientRect().left)]));
      expect(new Set(names.map((n) => n[width > 860 ? 0 : 2])).size, `${width > 860 ? 'tops' : 'left edges'} at ${width}px`).toBe(1);
      if (width === 320) expect(names.map((n) => n[1])).toEqual(['16px', '16px', '16px']);
    }
  });

  test('return doubles the fare; a night pickup and a missing time are said', async ({ page }) => {
    await setJourney(page, { from: 'lgw', to: 'london' });
    await expect(page.locator('#qtime')).toHaveText(t.add_time);
    await expect(page.locator('#qtime')).toBeVisible();
    await setJourney(page, { time: '22:59' });
    await expect(page.locator('#qtime')).toBeHidden();
    await expectPrice(page, fare('lgw'));
    await setJourney(page, { time: '23:00' });
    await expectPrice(page, fare('lgw') + NIGHT);
    await expect(page.locator('#qnight')).toHaveText(t.night);
    await expect(page.locator('#qnight')).toBeVisible();
    await expect(page.locator('#bf [name=rdate]')).toBeHidden();
    await setJourney(page, { trip: 'return' });
    await expect(page.locator('#bf [name=rdate]')).toBeVisible();
    await expect(page.locator('#bf [name=from]')).toHaveValue('lgw'); // kept
    await expect(page.locator('#qtime')).toBeVisible();
    await setJourney(page, { rtime: '05:00' });
    await expectPrice(page, 2 * fare('lgw') + NIGHT);
    await setJourney(page, { rtime: '04:59' });
    await expectPrice(page, 2 * fare('lgw') + 2 * NIGHT);
  });

  test('stops: up to three a leg, each address costs the stop fee, a removed one comes off', async ({ page }) => {
    await setJourney(page, { from: 'lhr', to: 'london', time: '09:00' });
    await expect(page.locator('#bf .stop:visible')).toHaveCount(0);
    for (let n = 1; n <= 3; n++) {
      await addStop(page, { address: `Test Street ${n}` });
      await expectPrice(page, fare('lhr') + n * EXTRA_STOP);
    }
    const out = page.locator('#bf .stops[data-leg="0"]');
    await expect(out.locator('button.add')).toBeHidden();
    await expect(page.locator('#bf .stops[data-leg="1"]')).toBeHidden(); // one way has no way back
    await out.getByRole('button', { name: 'Remove stop 1' }).click();
    await expectPrice(page, fare('lhr') + 2 * EXTRA_STOP);
    await expect(out.locator('.stop:visible input')).toHaveCount(2);
    expect(await out.locator('.stop:visible input').evaluateAll((is) => is.map((i) => i.value))).toEqual(['Test Street 2', 'Test Street 3']);
    await expect(out.locator('button.add')).toBeFocused();
    await setJourney(page, { trip: 'return', rtime: '09:00' });
    await addStop(page, { leg: 1, address: 'Test Street back' });
    await expectPrice(page, 2 * fare('lhr') + 3 * EXTRA_STOP);
  });

  test('a listed place as a stop is priced by email, except Stonehenge or Windsor between Southampton and London', async ({ page }) => {
    await setJourney(page, { from: 'southampton', to: 'london', time: '09:00' });
    const row = await addStop(page, { place: 'stonehenge' });
    await expect(row.locator('input')).toBeHidden();
    await expectPrice(page, fare('sou-tour'));
    await row.locator('select').selectOption('windsor');
    await expectPrice(page, fare('sou-tour'));
    await row.locator('select').selectOption('oxford');
    await expectNoPrice(page, t.unpriced);
    await row.locator('select').selectOption('windsor');
    await setJourney(page, { trip: 'return' });
    await expectNoPrice(page, t.unpriced);
  });

  test('by the hour: from Central London, each option at published prices; no stops', async ({ page }) => {
    await withAllTrips(page);
    await setJourney(page, { trip: 'hour', time: '10:00' });
    await expect(page.locator('#bf [name=from]')).toHaveValue('london');
    await expect(page.locator('#bf [name=to]')).toBeHidden();
    await expect(page.locator('#bf .chip').first()).toBeHidden();
    await expect(page.locator('#bf [name=hours] option')).toHaveText(Object.values(t.hour_opts));
    const expected = { 4: ['hour', 4], 5: ['half', 1], 6: ['hour', 6], 7: ['hour', 7], 8: ['hour', 8], 10: ['day', 1] };
    for (const [hours, [id, times]] of Object.entries(expected)) {
      await setJourney(page, { hours });
      await expectBothPrices(page, fare(id, 's') * times, fare(id) * times);
    }
    await setJourney(page, { hours: '11+' });
    await expectNoPrice(page, t.unpriced);
    await page.locator('#bf details.extras summary').click();
    await expect(page.locator('#bf .stops[data-leg="0"]')).toBeHidden();
    await expect(page.locator('#bf [name=seats]')).toBeVisible();
    await setJourney(page, { hours: '4', from: 'lhr' });
    await expectNoPrice(page, t.unpriced);
    await setJourney(page, { from: '' });
    await expectNoPrice(page, t.incomplete.hour);
  });

  test('switching trip keeps what was chosen, and drops only the pickup it filled in itself', async ({ page }) => {
    await withAllTrips(page);
    await setJourney(page, { trip: 'hour' });
    await setJourney(page, { trip: 'oneway' });
    await expect(page.locator('#bf [name=from]')).toHaveValue('');
    await setJourney(page, { from: 'london', to: 'lhr', pax: '3' });
    await setJourney(page, { trip: 'hour' });
    await setJourney(page, { trip: 'oneway' });
    await expect(page.locator('#bf [name=from]')).toHaveValue('london');
    await expect(page.locator('#bf [name=to]')).toHaveValue('lhr');
    await expect(page.locator('#bf [name=pax]')).toHaveValue('3');
  });

  test('event day: the four events from Central London; another event needs a name and has no price', async ({ page }) => {
    await withAllTrips(page);
    await setJourney(page, { trip: 'event' });
    await expectNoPrice(page, t.incomplete.event);
    await expect(page.locator('#bf [name=event] option')).toHaveText([t.event_choose, 'Royal Ascot', 'Wimbledon', 'Goodwood', 'Silverstone', 'Another event']);
    for (const event of ['royal-ascot', 'wimbledon', 'goodwood', 'silverstone']) { await setJourney(page, { event }); await expectPrice(page, fare('event')); }
    await expect(page.locator('#bf [name=event_name]')).toBeHidden();
    await setJourney(page, { event: 'other' });
    await expect(page.locator('#bf [name=event_name]')).toBeVisible();
    await expect(page.locator('#bf [name=event_name]')).toHaveAttribute('maxlength', '80');
    await expectNoPrice(page, t.unpriced);
  });
});

const E_CLASS = /E-Class|Classe E\b|Clase E\b/;
const HERO_SUB = {
  en: 'Mercedes E-Class, S-Class and V-Class, with a chauffeur waiting for you inside arrivals.',
  pt: 'Mercedes Classe E, Classe S e Classe V, com o motorista à sua espera nas chegadas.',
  es: 'Mercedes Clase E, Clase S y Clase V, con su chófer esperándole en llegadas.',
};
const INCLUDED = {
  pt: 'Inclui estacionamento, taxas de aeroporto, Congestion Charge e receção com placa. Preço por viatura.',
  es: 'Incluye aparcamiento, tasas de aeropuerto, Congestion Charge y recepción con cartel. Precio por vehículo.',
};

test('the page takes the stop and night supplements from data/quote.json', async ({ page }) => {
  // built with other supplements in the file: the page has to follow it
  await blockExternal(page);
  await serveVariant(page, '', {}, { data: { quote: { supplements: { extra_stop: 17, night: 23 } } } });
  await page.goto('./');
  await setJourney(page, { from: 'lhr', to: 'london', time: '23:30' });
  await addStop(page, { address: 'Test Street' });
  await expectPrice(page, fare('lhr') + 17 + 23);
});

// data/quote.json "eclass": true offers a third car. It never has a price.
test.describe('the E-Class', () => {
  for (const [lang, start] of HOMES) {
    test(`/${lang}: three cars, named in the hero, and the E-Class without a price`, async ({ page }) => {
      const t = content[lang].quote;
      await blockExternal(page);
      await serveVariant(page, lang === 'en' ? '' : `${lang}/`, {}, { data: ALL_TRIPS });
      await page.goto(start);
      await expect(page.locator('#bf .vname')).toHaveText([t.cars.s, t.cars.v, t.cars.e]);
      await expect(page.locator('.hero .sub')).toHaveText(content[lang].hero_sub_eclass);
      // the E-Class luggage figure is said once, in the FAQ, not beside the cars
      const [question, answer] = content[lang].faq_eclass;
      await expect(page.locator('#faq summary').last()).toHaveText(question);
      await expect(page.locator('#faq details p').last()).toHaveText(answer);
      // no empty place for a car we have no picture of; side by side, the three names still line up
      await expect(page.locator('#bf .stage')).toHaveCount(2);
      if (page.viewportSize().width > 860) {
        const tops = await page.locator('#bf .vname').evaluateAll((ns) => ns.map((n) => Math.round(n.getBoundingClientRect().top)));
        expect(new Set(tops).size).toBe(1);
      }
      await setJourney(page, { from: 'lhr', to: 'london', vehicle: 'E-Class' });
      await expect(vehicle(page, 'E-Class')).toBeChecked();
      await expectNoPrice(page, t.unpriced);
      await expect(page.locator('#qcentral')).toBeHidden(); // a note about a price, and there is none
      for (const trip of ['return', 'hour', 'event']) {
        await setJourney(page, { trip, event: trip === 'event' ? 'wimbledon' : undefined });
        await expect(cards(page)).not.toContainText('£');
        await expect(page.locator('#qp')).toBeHidden();
      }
      await setJourney(page, { pax: '4' });
      for (const model of ['S-Class', 'E-Class']) await expect(vehicle(page, model)).toBeDisabled();
      await expect(vehicle(page, 'V-Class')).toBeChecked();
      await expect(page.locator('#bf .small-note')).toHaveText(t.small_note_eclass);
    });
  }
});

for (const [lang, start] of HOMES) {
  test.describe(`quote section on ${lang}`, () => {
    test.beforeEach(async ({ page }) => { await blockExternal(page); await page.goto(start); });
    const t = content[lang].quote;

    test('prices and names are in the page language', async ({ page }) => {
      await expect(page.locator('#quote h2')).toHaveText(t.h);
      await expect(page.locator('#bf .tab span')).toHaveText([t.trips.oneway, t.trips.return]);
      await setJourney(page, { from: 'farnborough', to: 'london', time: '09:00' });
      await expectPrice(page, fare('fab'), lang);
      await expect(page.locator('#bf .vname')).toHaveText([t.cars.s, t.cars.v, t.cars.e]);
    });

    test('no price on the page until a journey is chosen: not in the copy, the FAQ or the structured data', async ({ page }) => {
      expect(await page.locator('body').innerText()).not.toMatch(/£\s?\d|\$\s?\d/);
      await page.locator('#faq details').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
      expect(await page.locator('#faq').innerText()).not.toMatch(/[£$]/);
      const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      expect(JSON.stringify(ld)).not.toMatch(/[£$]\s?\d|makesOffer|"price"/);
      expect(ld['@graph'].map((n) => n['@type'])).toEqual(['LocalBusiness', 'FAQPage']);
      const faq = ld['@graph'][1].mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
      const shown = await page.locator('#faq details').evaluateAll((ds) => ds.map((d) => [d.querySelector('summary').textContent, d.querySelector('p').textContent]));
      expect(faq).toEqual(shown);
      // the answers that dropped their figures send the reader to the section page instead
      const links = await page.locator('#faq p a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(links).toEqual(expect.arrayContaining(['airports/heathrow/index.html', 'cruise/southampton/index.html']));
    });

    test('the hero names the cars and its one button goes to the quote', async ({ page }) => {
      await expect(page.locator('.hero .sub')).toHaveText(HERO_SUB[lang]);
      await expect(page.locator('.hero .btn')).toHaveCount(1);
      await expect(page.locator('.hero .btn')).toHaveAttribute('href', '#quote');
      await expect(page.locator('#prices table, #quote table')).toHaveCount(0);
    });

    test('the E-Class switched off: not in the hero, the cards, the FAQ, the structured data or the code of the page', async ({ page }) => {
      await serveVariant(page, lang === 'en' ? '' : `${lang}/`, {}, { data: ECLASS_OFF });
      await page.goto(start);
      expect(await page.content()).not.toMatch(E_CLASS);
      await expect(page.locator('#bf [name=vehicle]')).toHaveCount(2);
      await setJourney(page, { from: 'lhr', to: 'london', pax: '4' });
      await expect(page.locator('#bf .small-note')).toHaveText(t.small_note);
    });

    test('the car cards carry the name and seats and no price; the price of the chosen car is below them', async ({ page }) => {
      await setJourney(page, { from: 'lhr', to: 'london', time: '09:00' });
      for (const [model, car, seats] of [['S-Class', 's', 3], ['V-Class', 'v', 6]]) {
        await setJourney(page, { vehicle: model });
        await expectPrice(page, fare('lhr', car), lang);
        // what a screen reader is told about the choice
        await expect(page.getByRole('radio', { name: `${t.cars[car]} ${t.upto.replace('{n}', seats)}`, exact: true })).toBeChecked();
      }
      expect((await cards(page).innerText()).split(/\n+/)).toEqual([t.cars.s, t.upto.replace('{n}', 3), t.cars.v, t.upto.replace('{n}', 6), t.cars.e, t.upto.replace('{n}', 3), t.price_by_email]);
      const bottom = await cards(page).evaluate((e) => e.getBoundingClientRect().bottom);
      expect(await page.locator('#qp').evaluate((e) => e.getBoundingClientRect().top)).toBeGreaterThan(bottom);
    });

    test('what the price includes is worded as agreed', async ({ page }) => {
      await setJourney(page, { from: 'lhr', to: 'london' });
      await expect(page.locator('#qinc p').first()).toHaveText(INCLUDED[lang] ?? t.included);
    });

    for (const anchor of ['quote', 'book', 'prices']) {
      test(`an old #${anchor} link lands on the quote`, async ({ page }) => {
        await page.goto(`${start === './' ? '' : start}index.html#${anchor}`);
        await expect(page.locator('#quote h2')).toBeInViewport();
        await expect(page.locator('#bf [name=from]')).toBeVisible();
      });
    }

    test('no sideways scroll at 320px, with everything open', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await setJourney(page, { trip: 'return', from: 'other', to: 'london' });
      await addStop(page, { address: 'Test Street' });
      await addStop(page, { leg: 1, address: 'Test Street' });
      await page.click('#bf [type=submit]');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const out = await page.locator('#quote *:visible').evaluateAll((els) => els.filter((el) => !el.closest('.vh') && el.getAttribute('name') !== 'website' && el.getBoundingClientRect().right > 320.5).map((el) => el.tagName + '.' + el.className));
      expect(out).toEqual([]);
    });

    test('controls are at least 44px and typed fields 16px', async ({ page }) => {
      await setJourney(page, { trip: 'return', from: 'other', to: 'london' });
      await addStop(page, { address: 'Test Street' });
      const bad = await page.locator('#bf').evaluate((f) => [...f.querySelectorAll('input:not([name=website]):not([type=hidden]), select, button, summary')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ what: `${el.tagName} ${el.name || el.textContent.trim()}`, h: el.getBoundingClientRect().height, w: el.getBoundingClientRect().width,
          font: el.matches('select, input:not([type=radio])') ? parseFloat(getComputedStyle(el).fontSize) : 16 }))
        .filter((x) => x.h < 43.5 || x.w < 43.5 || x.font < 16));
      expect(bad).toEqual([]);
    });
  });
}

test('keyboard focus shows on the trip types and the car cards', async ({ page }) => {
  await page.goto('./');
  for (const [name, start] of [['trip', 'oneway'], ['vehicle', 'V-Class']]) {
    await page.locator(`#bf [name=${name}][value="${start}"]`).focus();
    await page.keyboard.press('ArrowRight');
    const ring = await page.evaluate(() => {
      const cs = getComputedStyle(document.activeElement.nextElementSibling);
      return [document.activeElement.checked, cs.outlineStyle, parseFloat(cs.outlineWidth), cs.outlineColor];
    });
    expect(ring, name).toEqual([true, 'solid', 2, 'rgb(11, 11, 12)']);
  }
  // a tap or a click shows none
  for (const [name, value] of [['trip', 'return'], ['vehicle', 'S-Class']]) {
    const radio = page.locator(`#bf [name=${name}][value="${value}"]`);
    await radio.click();
    await expect(radio).toBeChecked();
    expect(await radio.evaluate((r) => getComputedStyle(r.nextElementSibling).outlineStyle), name).toBe('none');
  }
});

test('nothing is fetched from anywhere else while using the quote', async ({ page, baseURL }) => {
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith(new URL(baseURL).origin)) outside.push(r.url()); });
  await page.goto('./');
  await setJourney(page, { from: 'lhr', to: 'london', date: inDays(30), time: '09:00' });
  await page.click('#bf [type=submit]');
  expect(outside).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const [lang, start] of HOMES) {
    test(`/${lang} shows the email address in place of the form`, async ({ page }) => {
      await page.goto(start);
      await expect(page.locator('#bf')).toBeHidden();
      await expect(page.locator('#quote h2:visible')).toHaveText(content[lang].quote.h);
      // Playwright's text matching skips <noscript>, so read the element and what is rendered. WebKit's innerText leaves out
      // the space where the long address wraps, which nobody sees: the space is checked in the text of the page.
      const line = `${content[lang].quote.nojs} ${company.email}`;
      expect(await page.locator('#quote p.alt').first().textContent()).toBe(line);
      expect((await page.locator('#quote').innerText()).replace(/\s/g, '')).toContain(line.replace(/\s/g, ''));
      await expect(page.locator(`#quote a[href="mailto:${company.email}"]`).first()).toBeVisible();
    });
  }
});

// A slow connection paints the top of the page before the quote's script has arrived. Nothing under the hero may show
// and then be pushed down when the form appears.
const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const SCRIPT = '<script>(function(){';

/** Serves docs/, sending each homepage's script a while after the markup above it. */
async function slowServer() {
  const server = http.createServer((req, res) => {
    let file = path.join(DOCS, new URL(req.url, 'http://localhost').pathname);
    if (file.endsWith(path.sep)) file += 'index.html';
    let body;
    try { body = readFileSync(file); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    const at = body.indexOf(SCRIPT);
    if (!file.endsWith('.html') || at < 0) { res.end(body); return; }
    res.write(body.subarray(0, at));
    setTimeout(() => res.end(body.subarray(at)), 1500);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return server;
}

for (const [lang, start] of HOMES) {
  const at = start === './' ? '' : start;

  test(`/${lang} on a slow connection the email line waits for the form, so nothing jumps`, async ({ page }) => {
    const server = await slowServer();
    try {
      await page.addInitScript(() => {
        window.__cls = 0;
        if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
          new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
        }
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/${at}`, { waitUntil: 'commit' });
      const line = page.locator('.qafter p.alt');
      await line.waitFor({ state: 'attached' });
      await page.waitForTimeout(500); // long enough to paint what has arrived
      await expect(page.locator('#bf')).toBeHidden();
      expect(await line.evaluate((el) => getComputedStyle(el).visibility)).toBe('hidden');
      await page.waitForLoadState('load');
      await expect(page.locator('#bf')).toBeVisible();
      await expect(line).toBeVisible();
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__cls), 'layout shift').toBeLessThan(0.01); // always 0 in WebKit, which can't measure it
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  test(`/${lang} still has an email address on the page if the script never runs`, async ({ page }) => {
    await blockExternal(page);
    await page.route((url) => url.pathname.replace(/index\.html$/, '').endsWith(`/docs/${at}`), async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(SCRIPT, '<script type="text/plain">(function(){') });
    });
    await page.goto(start);
    await expect(page.locator('#bf')).toBeHidden();
    await expect(page.locator(`footer a[href="mailto:${company.email}"]`)).toBeVisible();
  });
}

// Date and time boxes. An iPhone showed them 26px wider and taller than the other fields: Safari adds padding and border
// on top of width and height while a date or time input keeps its native appearance. Neither Chromium nor Linux WebKit
// does that, so the computed style is what catches it here; only a real iPhone shows the effect.
test.describe('date and time boxes', () => {
  test.beforeEach(async ({ page }) => { await blockExternal(page); });
  const DATES = ['date', 'time', 'rdate', 'rtime'];
  const size = (page, name) => page.locator(`#bf [name=${name}]`).evaluate((n) => {
    const r = n.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width, height: r.height };
  });

  /** Every date and time box is as tall as a select and as wide as its column, and stays on the screen. */
  async function expectSameBoxes(page, width) {
    await page.setViewportSize({ width, height: 800 });
    const from = await size(page, 'from');
    const half = await size(page, 'pax');
    const column = width < 360 ? from : half; // under 360px date and time take a whole row each
    for (const name of DATES) {
      const box = await size(page, name);
      expect(box.height, `${name} height at ${width}px`).toBe(half.height);
      expect(Math.abs(box.width - column.width), `${name} width at ${width}px`).toBeLessThan(0.5);
      expect(box.right, `${name} right edge at ${width}px`).toBeLessThanOrEqual(from.right + 0.5);
      expect(box.left, `${name} left edge at ${width}px`).toBeGreaterThanOrEqual(from.left - 0.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${width}px`).toBeLessThanOrEqual(width);
  }

  for (const [lang, url] of HOMES) {
    test(`${lang}: no native appearance, and the same boxes as the selects at 320, 375, 390 and 430`, async ({ page }) => {
      await page.goto(url);
      await setJourney(page, { trip: 'return', from: 'lhr', to: 'london' });
      for (const name of DATES) {
        const style = await page.locator(`#bf [name=${name}]`).evaluate((n) => {
          const s = getComputedStyle(n);
          return { appearance: s.appearance, minWidth: s.minWidth, boxSizing: s.boxSizing };
        });
        expect(style, name).toEqual({ appearance: 'none', minWidth: '0px', boxSizing: 'border-box' });
      }
      for (const width of [320, 375, 390, 430]) {
        await expectSameBoxes(page, width);
        await setJourney(page, { date: inDays(30), time: '09:00', rdate: inDays(31), rtime: '18:30' });
        await expectSameBoxes(page, width);
        for (const name of DATES) await page.fill(`#bf [name=${name}]`, '');
      }
    });
  }

  test('a large intrinsic width inside the date and time inputs does not widen their boxes', async ({ page }) => {
    await page.goto('./');
    await setJourney(page, { trip: 'return', from: 'lhr', to: 'london' });
    await page.addStyleTag({ content: '#bf input::-webkit-datetime-edit{min-width:600px;min-height:90px}' });
    for (const width of [320, 375, 390, 430]) await expectSameBoxes(page, width);
  });

  /** Makes the page think it is, or is not, on iOS: only iOS knows -webkit-touch-callout. */
  const asIOS = (page, ios) => page.addInitScript((yes) => {
    const real = CSS.supports.bind(CSS);
    CSS.supports = (...args) => (args[0] === '-webkit-touch-callout' ? yes : real(...args));
  }, ios);
  const hint = (page, name) => page.locator(`#bf [data-f=${name}] .hint`);

  for (const [lang, url] of HOMES) {
    test(`${lang}: on iOS an empty date or time box says what to choose, until a value is set`, async ({ page }) => {
      await asIOS(page, true);
      await page.goto(url);
      await setJourney(page, { trip: 'return', from: 'lhr', to: 'london' });
      const t = content[lang].quote;
      const said = { date: t.hint_date, rdate: t.hint_date, time: t.hint_time, rtime: t.hint_time };
      const values = { date: inDays(30), time: '09:00', rdate: inDays(31), rtime: '18:30' };
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 800 });
        for (const name of DATES) {
          const input = page.locator(`#bf [name=${name}]`);
          await expect(hint(page, name)).toBeVisible();
          await expect(hint(page, name)).toHaveText(said[name]);
          await expect(hint(page, name)).toHaveAttribute('aria-hidden', 'true');
          await expect(input).toHaveValue('');
          await expect(input).toHaveAccessibleName(t[name]); // the label only: the hint is not read with it
          await input.scrollIntoViewIfNeeded();
          const fits = await hint(page, name).evaluate((n) => {
            const r = n.getBoundingClientRect(); const box = n.previousElementSibling.getBoundingClientRect();
            const tapped = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { cut: n.scrollWidth > n.clientWidth, tap: tapped === n.previousElementSibling,
              over: [r.left - box.left, r.top - box.top, r.right - box.right, r.bottom - box.bottom].map(Math.round) };
          });
          expect(fits, `${name} at ${width}px`).toEqual({ cut: false, tap: true, over: [0, 0, 0, 0] });
          await input.fill(values[name]);
          await expect(hint(page, name)).toBeHidden();
          await input.fill('');
          await expect(hint(page, name)).toBeVisible();
        }
      }
    });
  }

  test('no hint where the browser shows its own empty date and time', async ({ page }) => {
    await asIOS(page, false);
    await page.goto('./');
    await setJourney(page, { trip: 'return', from: 'lhr', to: 'london' });
    for (const name of DATES) {
      await expect(hint(page, name)).toHaveCount(1);
      await expect(hint(page, name)).toBeHidden();
    }
  });
});
