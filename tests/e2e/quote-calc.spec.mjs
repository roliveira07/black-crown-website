// The homepage price calculation (src/quote-calc.js), a pure function: table-driven, no browser. The expected route ids are
// typed here, independently of data/quote.json; the fares come from data/prices.json.
import { test, expect } from '@playwright/test';
import calc from '../../src/quote-calc.js';
import { prices, quoteData, quoteRules, EXTRA_STOP, NIGHT } from './helpers.mjs';

const { quoteFor, isNight } = calc;
const CFG = quoteRules();
const fare = (id) => { const r = prices.routes.find((x) => x.id === id); return { v: r.v, s: r.s }; };
const add = (id, extra = 0, times = 1) => ({ v: fare(id).v * times + extra, s: fare(id).s * times + extra });

/** A journey with the form's defaults; each case changes only what it is about. */
const journey = (over = {}) => ({ trip: 'oneway', from: 'london', to: 'lhr', event: '', hours: '4', pax: '2', cases: '2', time: '09:00', returnTime: '18:00', stops: [[], []], ...over });
function check(over, expected) {
  const got = quoteFor(journey(over), CFG);
  const label = JSON.stringify(over);
  for (const [k, v] of Object.entries(expected)) expect.soft(got[k], `${k} for ${label}`).toEqual(v);
}
const priced = (p, more = {}) => ({ state: 'priced', v: p.v, s: p.s, ...more });
const UNPRICED = { state: 'unpriced', v: null, s: null };

test.describe('quote calculation', () => {
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== 'desktop', 'pure function, once is enough'); });

  // Every priced pair in the business's list: Central London with an airport, port, St Pancras or private-jet airfield,
  // and Southampton with Heathrow.
  const PAIRS = [['london', 'lhr', 'lhr'], ['london', 'lgw', 'lgw'], ['london', 'stn', 'stn'], ['london', 'ltn', 'ltn'], ['london', 'lcy', 'lcy'],
    ['london', 'southampton', 'sou'], ['london', 'dover', 'dov'], ['london', 'tilbury', 'til'], ['london', 'stpancras', 'stp'],
    ['london', 'farnborough', 'fab'], ['london', 'bigginhill', 'bqh'], ['southampton', 'lhr', 'sou-lhr'],
    ['dover', 'lhr', 'dov-lhr'], ['tilbury', 'lhr', 'til-lhr'], ['london', 'lutonjet', 'ltn-jet'], ['london', 'stanstedjet', 'stn-jet']];

  test('the supplements are in data/quote.json', () => {
    expect(quoteData.supplements).toEqual({ extra_stop: 15, night: 20 });
  });

  test('every priced pair, in both directions, one way and return', () => {
    for (const [a, b, id] of PAIRS) {
      for (const [from, to] of [[a, b], [b, a]]) {
        check({ from, to }, priced(add(id), { night: 0, central: a === 'london', needTime: false }));
        check({ from, to, trip: 'return' }, priced(add(id, 0, 2), { night: 0 }));
      }
    }
  });

  test('every other pair of listed places, and somewhere else, has no price', () => {
    const ids = [...quoteData.groups.flatMap((g) => g.places.map((p) => p.id)), 'other'];
    const listed = new Set(PAIRS.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
    for (const from of ids) {
      for (const to of ids) if (from !== to && !listed.has(`${from}>${to}`)) check({ from, to }, UNPRICED);
    }
    check({ from: 'other', to: 'other' }, UNPRICED);
    check({ from: 'lhr', to: 'lhr' }, UNPRICED);
  });

  test('stops: an address on the way costs the stop fee on the leg it is on', () => {
    check({ stops: [['address'], []] }, priced(add('lhr', EXTRA_STOP)));
    check({ stops: [['address', 'address', 'address'], []] }, priced(add('lhr', 3 * EXTRA_STOP)));
    check({ trip: 'return', stops: [['address'], []] }, priced(add('lhr', EXTRA_STOP, 2)));
    check({ trip: 'return', stops: [['address'], ['address', 'address']] }, priced(add('lhr', 3 * EXTRA_STOP, 2)));
    check({ trip: 'oneway', stops: [[], ['address']] }, priced(add('lhr'))); // a way-back stop left over from Return
  });

  test('stops: a listed place as a stop has no price, except one Stonehenge or Windsor between Southampton and London, one way', () => {
    for (const stop of ['stonehenge', 'windsor']) {
      for (const [from, to] of [['southampton', 'london'], ['london', 'southampton']]) {
        check({ from, to, stops: [[stop], []] }, priced(add('sou-tour'), { central: true }));
        check({ from, to, stops: [[stop], []], time: '23:30' }, priced(add('sou-tour', NIGHT), { night: 1 }));
        check({ from, to, trip: 'return', stops: [[stop], []] }, UNPRICED);
        check({ from, to, trip: 'return', stops: [[], [stop]] }, UNPRICED);
        check({ from, to, stops: [[stop, 'address'], []] }, UNPRICED);
        check({ from, to, stops: [['stonehenge', 'windsor'], []] }, UNPRICED);
      }
      check({ from: 'southampton', to: 'lhr', stops: [[stop], []] }, UNPRICED);
      check({ from: 'lhr', to: 'london', stops: [[stop], []] }, UNPRICED);
    }
    check({ stops: [['oxford'], []] }, UNPRICED);
    check({ from: 'southampton', to: 'london', stops: [['bath'], []] }, UNPRICED);
  });

  test('night is 23:00 to 05:00: the edges', () => {
    for (const [time, night] of [['22:59', false], ['23:00', true], ['23:59', true], ['00:00', true], ['04:59', true], ['05:00', false], ['12:00', false], ['', false]]) {
      expect(isNight(time), time).toBe(night);
      if (time) check({ time }, priced(add('lhr', night ? NIGHT : 0), { night: night ? 1 : 0 }));
    }
    check({ trip: 'return', time: '23:00', returnTime: '12:00' }, priced(add('lhr', NIGHT, 2), { night: 1 }));
    check({ trip: 'return', time: '12:00', returnTime: '04:59' }, priced(add('lhr', NIGHT, 2), { night: 1 }));
    check({ trip: 'return', time: '02:00', returnTime: '23:30' }, priced(add('lhr', 2 * NIGHT, 2), { night: 2 }));
    check({ returnTime: '23:00' }, priced(add('lhr'), { night: 0 })); // one way ignores a return time
  });

  test('a missing time still prices, and says a time is needed', () => {
    check({ time: '' }, priced(add('lhr'), { needTime: true }));
    check({ trip: 'return', returnTime: '' }, priced(add('lhr', 0, 2), { needTime: true }));
    check({ returnTime: '' }, { needTime: false });
  });

  test('by the hour: each option, today\'s published prices only', () => {
    const hour = fare('hour');
    for (const n of [4, 6, 7, 8]) check({ trip: 'hour', hours: String(n) }, priced({ v: hour.v * n, s: hour.s * n }, { central: true }));
    check({ trip: 'hour', hours: '5' }, priced(add('half')));
    check({ trip: 'hour', hours: '10' }, priced(add('day')));
    check({ trip: 'hour', hours: '11+' }, UNPRICED);
    check({ trip: 'hour', hours: '9' }, UNPRICED); // not offered
    check({ trip: 'hour', hours: '6', time: '23:00' }, priced({ v: hour.v * 6 + NIGHT, s: hour.s * 6 + NIGHT }, { night: 1 }));
    check({ trip: 'hour', hours: '4', stops: [['address'], []] }, priced(add('hour', 0, 4))); // stops are part of the hire
    for (const from of ['lhr', 'southampton', 'bath', 'other']) check({ trip: 'hour', from }, UNPRICED);
    expect(Object.keys(CFG.hourly.options)).toEqual(expect.arrayContaining(['4', '5', '6', '7', '8', '10', '11+']));
    expect(Object.keys(CFG.hourly.options)).toHaveLength(7);
  });

  test('event day: the four named events from Central London', () => {
    for (const event of ['royal-ascot', 'wimbledon', 'goodwood', 'silverstone']) {
      check({ trip: 'event', event }, priced(add('event'), { central: true }));
      check({ trip: 'event', event, time: '04:00' }, priced(add('event', NIGHT), { night: 1 }));
      check({ trip: 'event', event, from: 'lhr' }, UNPRICED);
    }
    check({ trip: 'event', event: 'other' }, UNPRICED);
  });

  test('a group of 7 or more people, or 8 or more cases, has no price on any trip', () => {
    for (const trip of ['oneway', 'return', 'hour', 'event']) {
      for (const over of [{ pax: '7+' }, { cases: '8+' }]) check({ trip, event: 'wimbledon', ...over }, { state: 'group', v: null, s: null, small: false });
    }
  });

  test('S-Class and E-Class take up to 3 passengers and 3 large cases', () => {
    for (const [pax, cases, small] of [['3', '3', true], ['4', '3', false], ['3', '4', false], ['1', '0', true], ['6', '7', false]]) {
      check({ pax, cases }, { small, state: 'priced' });
    }
  });

  test('incomplete journeys ask for the missing part first', () => {
    check({ from: '', to: '' }, { state: 'incomplete', missing: 'from', v: null, s: null });
    check({ to: '' }, { state: 'incomplete', missing: 'to' });
    check({ trip: 'return', from: '' }, { state: 'incomplete', missing: 'from' });
    check({ trip: 'hour', from: '', to: '' }, { state: 'incomplete', missing: 'from' });
    check({ trip: 'hour', to: '' }, { state: 'priced' });
    check({ trip: 'event', event: '', to: '' }, { state: 'incomplete', missing: 'event' });
    check({ trip: 'event', event: 'wimbledon', from: '' }, { state: 'incomplete', missing: 'from' });
  });

  test('there is no E-Class price anywhere', () => {
    expect(Object.keys(quoteFor(journey(), CFG))).not.toContain('e');
    for (const r of prices.routes) expect(Object.keys(r)).not.toContain('e');
  });

  test('every route the mapping names exists in prices.json', () => {
    const ids = [...CFG.pairs.map((p) => p[2]), CFG.via.route, CFG.event.route, ...Object.values(CFG.hourly.options).map((o) => o.route).filter(Boolean)];
    for (const id of ids) expect(prices.routes.map((r) => r.id), id).toContain(id);
  });
});
