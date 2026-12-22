// The homepage price. Pure: no page, no clock. src/quote_section.py puts this file into each homepage and passes it the mapping
// (data/quote.json) with the fares (data/prices.json) and supplements (src/build.py). Tests: tests/e2e/quote-calc.spec.mjs.
// A number comes out only for what the price file covers; anything else is 'unpriced'. Only the V-Class and S-Class have fares.

/** Night supplement: pickup from 23:00 up to, not including, 05:00. time is 'HH:MM' or ''. */
function isNight(time) {
  return !!time && (time >= '23:00' || time < '05:00');
}

/**
 * j: {trip: 'oneway'|'return'|'hour'|'event', from, to, event, hours, pax, cases, time, returnTime,
 *     stops: [outward, back], each a list of 'address' or a place id}
 * Returns {state: 'incomplete'|'group'|'unpriced'|'priced', missing, v, s, small, night, central, needTime}:
 * v and s are pounds for the V-Class and S-Class, small says whether the party fits a saloon,
 * night is the number of legs with the supplement.
 */
function quoteFor(j, cfg) {
  const group = j.pax === '7+' || j.cases === '8+';
  const out = { state: 'unpriced', missing: '', v: null, s: null, small: !group && !(Number(j.pax) > 3 || Number(j.cases) > 3), night: 0, central: false, needTime: false };
  const transfer = j.trip === 'oneway' || j.trip === 'return';
  const missing = !j.from ? 'from' : transfer && !j.to ? 'to' : j.trip === 'event' && !j.event ? 'event' : '';
  if (missing) return { ...out, state: 'incomplete', missing };
  if (group) return { ...out, state: 'group' };

  const legs = transfer ? [{ time: j.time, stops: j.stops[0] }] : [{ time: j.time, stops: [] }];
  if (j.trip === 'return') legs.push({ time: j.returnTime, stops: j.stops[1] });
  const stops = legs.flatMap((l) => l.stops);
  let route = null; // id in prices.json
  let times = 1; // how often its fare is charged
  let stopFees = 0;

  if (transfer) {
    const joins = (a, b) => (a === j.from && b === j.to) || (a === j.to && b === j.from);
    const pair = cfg.pairs.find(([a, b]) => joins(a, b));
    const listed = stops.filter((s) => s !== 'address');
    const via = j.trip === 'oneway' && stops.length === 1 && cfg.via.stops.includes(stops[0]) && joins(...cfg.via.ends);
    if (via) route = cfg.via.route;
    else if (pair && !listed.length) { route = pair[2]; stopFees = cfg.stop * stops.length; }
    times = legs.length;
  } else if (j.trip === 'hour') {
    const option = cfg.hourly.pickups.includes(j.from) && cfg.hourly.options[j.hours];
    if (option && option.route) { route = option.route; times = option.times || 1; }
  } else if (cfg.event.pickups.includes(j.from) && cfg.event.names[j.event]) {
    route = cfg.event.route;
  }
  if (!route) return out;

  out.night = legs.filter((l) => isNight(l.time)).length;
  const total = (vehicle) => cfg.routes[route][vehicle] * times + stopFees + cfg.night * out.night;
  const central = j.from === 'london' || (transfer && j.to === 'london');
  return { ...out, state: 'priced', v: total('v'), s: total('s'), central, needTime: legs.some((l) => !l.time) };
}

if (typeof module !== 'undefined') module.exports = { quoteFor, isNight };
