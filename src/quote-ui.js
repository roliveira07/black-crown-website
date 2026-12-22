// What the homepage quote does in the browser. quote_section.py writes this after quote-calc.js, inside one function, with
// Q (config and copy) before it. The request leaves as a labelled "BC1" email (or a POST when a booking endpoint is set).
var F = document.getElementById('bf'), T = Q.t, TRANSFER = ['oneway', 'return'];
var MODELS = { 'V-Class': 'v', 'S-Class': 's' }; // the cars with a fare in prices.json
var chosen = {}; // the choices that typed fields belong to
var said; // the price line or message last worked out
var autoFrom = false; // Central London was filled in for the visitor (by the hour, event day), not chosen
function $(id) { return document.getElementById(id); }
function el(name) { return F.elements[name]; }
function all(sel) { return Array.prototype.slice.call(F.querySelectorAll(sel)); }
function field(key) { return F.querySelector('[data-f=' + key + ']'); }
function trip() { return F.querySelector('[name=trip]:checked').value; }
function transfer() { return TRANSFER.indexOf(trip()) >= 0; }
function vehicle() { return F.querySelector('[name=vehicle]:checked').value; }
function stopRows(leg) { return all('.stops[data-leg="' + leg + '"] .stop'); }
function usedStops(leg) { return stopRows(leg).filter(function (row) { return !row.hidden; }); }

function journey() {
  return {
    trip: trip(), from: el('from').value, to: el('to').value, event: el('event').value, hours: el('hours').value,
    pax: el('pax').value, cases: el('cases').value, time: el('time').value, returnTime: el('rtime').value,
    stops: [0, 1].map(function (leg) { return usedStops(leg).map(function (row) { return row.querySelector('select').value; }); }),
  };
}

/** Today's date in London, YYYY-MM-DD. */
function today() {
  var p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
  return p.year + '-' + p.month + '-' + p.day;
}

// Text is only written when it changes, so the live region doesn't repeat itself.
function say(node, text) {
  if (node.textContent !== text) node.textContent = text;
  node.hidden = !text;
}

function layout() {
  var t = trip(), from = el('from'), to = el('to'), both = transfer();
  if (both && from.value === to.value && from.value && from.value !== 'other') to.value = '';
  // the place chosen at one end can't be chosen at the other
  [[from, to], [to, from]].forEach(function (pair) {
    Array.prototype.forEach.call(pair[0].options, function (o) {
      o.disabled = both && !!o.value && o.value !== 'other' && o.value === pair[1].value;
    });
  });
  F.querySelector('.place-to').hidden = !both;
  F.querySelector('.swap').hidden = !both;
  F.querySelector('.pop').hidden = !both;
  F.querySelector('.place-event').hidden = t !== 'event';
  field('hours').hidden = t !== 'hour';
  field('rdate').hidden = field('rtime').hidden = t !== 'return';
  field('from_other').hidden = from.value !== 'other';
  field('to_other').hidden = to.value !== 'other';
  field('event_name').hidden = el('event').value !== 'other';
  F.querySelector('.stops[data-leg="0"]').hidden = !both;
  F.querySelector('.stops[data-leg="1"]').hidden = t !== 'return';
  [0, 1].forEach(function (leg) {
    var rows = stopRows(leg);
    rows.forEach(function (row) { row.querySelector('input').closest('.f').hidden = row.querySelector('select').value !== 'address'; });
    F.querySelector('.stops[data-leg="' + leg + '"] .add').hidden = usedStops(leg).length === rows.length;
  });
  // an address is asked for where the list only gives a place; it is required in Central London
  var travel = false;
  [['from', from, true], ['to', to, both]].forEach(function (end) {
    var place = end[2] && Q.places[end[1].value], box = field(end[0] + '_address');
    box.hidden = !place;
    box.querySelector('.opt').hidden = !!(place && place.required);
    el(end[0] + '_address').required = !!(place && place.required);
    travel = travel || !!(place && place.travel);
  });
  field('flight').hidden = !travel;
}

function forget(control) { control.value = ''; clearError(control); }
/** A typed field belongs to the choice it was typed under: when that choice changes, it is emptied. */
function tidy() {
  ['from', 'to'].forEach(function (end) {
    var was = chosen[end], place = Q.places[was];
    chosen[end] = el(end).value;
    if (!was || was === chosen[end]) return;
    forget(el(end + '_address'));
    forget(el(end + '_other'));
    if (place && place.travel) forget(el('flight'));
  });
  if (chosen.event && chosen.event !== el('event').value) forget(el('event_name'));
  chosen.event = el('event').value;
}

function render() {
  var j = journey(), r = quoteFor(j, Q.cfg);
  // more than 3 passengers or large cases: only the V-Class will do
  all('[name=vehicle]').forEach(function (car) { car.disabled = !r.small && car.value !== 'V-Class'; });
  if (!r.small && vehicle() !== 'V-Class') F.querySelector('[name=vehicle][value=V-Class]').checked = true;
  F.querySelector('.small-note').hidden = r.small;
  var priced = r.state === 'priced';
  F.querySelector('[data-car=v]').textContent = priced ? '£' + r.v : '';
  F.querySelector('[data-car=s]').textContent = priced && r.small ? '£' + r.s : '';
  var total = priced && MODELS[vehicle()] ? r[MODELS[vehicle()]] : null, shown = total !== null;
  var message = shown ? ''
    : r.state === 'incomplete' ? T.incomplete[j.trip === 'event' && r.missing === 'from' ? 'hour' : j.trip]
      : r.state === 'group' ? T.group + ' ' + T.unpriced : T.unpriced;
  $('qlab').hidden = !shown;
  say($('qp'), shown ? '£' + total : '');
  say($('qu'), shown ? T.approx + ' $' + Math.round(total * Q.usdRate) : '');
  say($('qmsg'), message);
  $('qnight').hidden = !(shown && r.night);
  say($('qtime'), !(shown && r.needTime) ? '' : j.trip === 'return' && j.time && !j.returnTime ? T.add_return : T.add_time);
  $('qcentral').hidden = !r.central; // the cards show these prices whichever car is chosen
  $('qinc').hidden = !shown;
  // the status line: written only when it changes, and not for just opening the page
  var line = shown ? T.price + ': £' + total : message;
  if (said !== undefined && said !== line) $('qsay').textContent = line;
  said = line;
  return total;
}
/** Marks the empty date and time boxes, for the hint iOS needs. */
function hints() { all('.when').forEach(function (box) { box.classList.toggle('empty', !box.firstElementChild.value); }); }
function update() { layout(); tidy(); hints(); return render(); }

// ---------- errors, each tied to its field
function clearError(control) {
  var note = control.closest('.f') && control.closest('.f').querySelector('.err');
  control.removeAttribute('aria-invalid');
  control.removeAttribute('aria-describedby');
  if (note) { note.textContent = ''; note.hidden = true; }
}
function showError(control, message) {
  var note = control.closest('.f').querySelector('.err');
  note.textContent = message;
  note.hidden = false;
  control.setAttribute('aria-invalid', 'true');
  control.setAttribute('aria-describedby', note.id);
}

/** What is wrong, as [control, message], in the order of the page. */
function problems() {
  var j = journey(), E = T.errors, out = [], now = today();
  function need(name, message) { if (!clean(el(name).value)) { out.push([el(name), message]); return true; } return false; }
  if (!need('from', E.from) && j.from === 'other') need('from_other', E.typed);
  if (transfer()) {
    if (!need('to', E.to) && j.to === 'other' && !need('to_other', E.typed) && j.from === 'other'
        && el('from_other').value.trim().toLowerCase() === el('to_other').value.trim().toLowerCase()) out.push([el('to_other'), E.same]);
  }
  if (j.trip === 'event' && !need('event', E.event) && j.event === 'other') need('event_name', E.event_name);
  var date = el('date').value, back = el('rdate').value;
  if (!need('date', E.date) && date < now) out.push([el('date'), E.past]);
  need('time', E.time);
  if (j.trip === 'return') {
    if (!need('rdate', E.date)) {
      if (back < now) out.push([el('rdate'), E.past]);
      else if (date && j.time && j.returnTime && back + 'T' + j.returnTime <= date + 'T' + j.time) out.push([el('rdate'), E.order]);
    }
    need('rtime', E.time);
  }
  (transfer() ? (j.trip === 'return' ? [0, 1] : [0]) : []).forEach(function (leg) {
    usedStops(leg).forEach(function (row) {
      var address = row.querySelector('input');
      if (row.querySelector('select').value === 'address' && !address.value.trim()) out.push([address, E.typed]);
    });
  });
  need('name', E.name);
  if (!need('email', E.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el('email').value.trim())) out.push([el('email'), E.email_bad]);
  ['from', 'to'].forEach(function (end) {
    var control = el(end + '_address');
    if (control.required && !field(end + '_address').hidden) need(end + '_address', E[end + '_address']);
  });
  return out;
}

// ---------- the request
// Typed text stays on its own line of the request: control characters and line breaks become a space, and "|" (which
// separates the parts of the subject and the lines of a posted request) becomes "/".
function clean(text) { return String(text || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\|/g, '/').trim(); }
function both(en, local) { return local && local !== en ? en + ' / ' + local : en; }
function placeName(end, key) { return el(end).value === 'other' ? clean(el(end + '_other').value) : (Q.places[el(end).value] || {})[key] || ''; }
function placeValue(end) { return el(end).value === 'other' ? placeName(end) : both(placeName(end, 'en'), placeName(end, 'name')); }
function eventName() { return el('event').value === 'other' ? clean(el('event_name').value) : Q.cfg.event.names[el('event').value]; }
function address(end) { return field(end + '_address').hidden ? '' : clean(el(end + '_address').value); }

/** The body of the email: [label key, stop number or '', value], in the fixed BC1 order. Empty values are left out. */
function request(total) {
  var t = trip(), legs = transfer(), seats = el('seats').value;
  function stops(leg) {
    return usedStops(leg).map(function (row, i) {
      var id = row.querySelector('select').value;
      var value = id === 'address' ? clean(row.querySelector('input').value) : both(Q.places[id].en, Q.places[id].name);
      return [leg ? 'return_stop' : 'stop', i + 1, value];
    });
  }
  return [['trip', '', both(Q.en.trips[t], T.trips[t])], ['from', '', placeValue('from')], ['from_address', '', address('from')],
    ['to', '', legs ? placeValue('to') : ''], ['to_address', '', legs ? address('to') : '']]
    .concat(legs ? stops(0) : [], t === 'return' ? stops(1) : [])
    .concat([['date', '', el('date').value], ['time', '', el('time').value],
      ['rdate', '', t === 'return' ? el('rdate').value : ''], ['rtime', '', t === 'return' ? el('rtime').value : ''],
      ['hours', '', t === 'hour' ? el('hours').value : ''], ['event', '', t === 'event' ? eventName() : ''],
      ['pax', '', el('pax').value], ['cases', '', el('cases').value], ['seats', '', seats === '0' ? '' : seats], ['vehicle', '', vehicle()],
      ['price', '', total === null ? both(Q.en.tbq, Q.local && Q.local.tbq) : 'GBP ' + total],
      ['flight', '', field('flight').hidden ? '' : clean(el('flight').value)], ['name', '', clean(el('name').value)],
      ['email', '', clean(el('email').value)], ['phone', '', clean(el('phone').value)], ['notes', '', clean(el('notes').value)],
      ['lang', '', Q.lang.toUpperCase()]])
    .filter(function (line) { return line[2] !== ''; });
}
function written(line) {
  var n = line[1] ? ' ' + line[1] : '';
  return (Q.local ? Q.en[line[0]] + n + ' / ' + Q.local[line[0]] + n : Q.en[line[0]] + n) + ': ' + line[2];
}
function subject() {
  var t = trip(), when = el('date').value + ' ' + el('time').value;
  if (t === 'hour') return 'Black Crown hourly request | ' + when + ' | ' + placeName('from', 'en') + ', ' + el('hours').value + ' hours';
  if (t === 'event') return 'Black Crown event request | ' + when + ' | ' + eventName();
  return 'Black Crown request | ' + when + ' | ' + placeName('from', 'en') + ' > ' + placeName('to', 'en') + (t === 'return' ? ' (return)' : '');
}
function note(text) { var m = $('bfmsg'); m.textContent = text; m.hidden = false; }
/** After a change, what was said and shown about the last request is out of date. */
function stale() {
  $('bfmsg').hidden = true;
  if ($('bfcopy')) $('bfcopy').hidden = true;
}

function send(total) {
  var lines = request(total);
  if (!Q.endpoint) {
    var body = lines.map(written).concat('Format: BC1').join('\r\n');
    window.location.href='mailto:' + Q.email + '?subject=' + encodeURIComponent(subject()) + '&body=' + encodeURIComponent(body);
    note(Q.fallback);
    $('bfrequest').textContent = lines.map(written).concat('Format: BC1').join('\n');
    $('bfcopied').textContent = '';
    $('bfcopy').hidden = false;
    return;
  }
  var t = trip(), end = function (which) { return [placeName(which, 'name'), address(which)].filter(Boolean).join(', '); };
  var own = ['name', 'email', 'phone', 'date', 'time', 'vehicle', 'lang']; // these have their own column in the sheet
  var data = new URLSearchParams({
    name: clean(el('name').value), email: clean(el('email').value), phone: clean(el('phone').value), date: el('date').value,
    time: el('time').value, from: end('from'),
    to: transfer() ? end('to') : t === 'event' ? eventName() : T.trips.hour + ', ' + T.hour_opts[el('hours').value],
    pax: T.pax + ': ' + el('pax').value + ', ' + T.cases + ': ' + el('cases').value,
    flight: field('flight').hidden ? '' : clean(el('flight').value), vehicle: vehicle(),
    notes: lines.filter(function (l) { return own.indexOf(l[0]) < 0; }).map(written).join(' | '),
    website: el('website').value, lang: Q.lang,
  });
  var button = F.querySelector('[type=submit]');
  button.disabled = true;
  fetch(Q.endpoint, { method: 'POST', mode: 'no-cors', body: data })
    .then(function () { F.hidden = true; note(Q.ok); })
    .catch(function () { button.disabled = false; note(Q.err); });
}

// ---------- wiring
function changed(event) {
  var control = event.target;
  stale();
  clearError(control);
  if (control.tagName === 'SELECT' && control.closest('.stop') && control.value !== 'address') forget(control.closest('.stop').querySelector('input'));
  if (control.name === 'from' || control.name === 'to') { clearError(el('from')); clearError(el('to')); }
  if (['date', 'time', 'rtime'].indexOf(control.name) >= 0) clearError(el('rdate'));
  if (control.name === 'from') autoFrom = false;
  if (control.name === 'trip') {
    all('[aria-invalid]').forEach(clearError);
    if (!transfer() && !el('from').value) { el('from').value = 'london'; autoFrom = true; }
    else if (transfer() && autoFrom) { el('from').value = ''; autoFrom = false; }
  }
  update();
}
F.addEventListener('input', changed);
F.addEventListener('change', changed);
F.addEventListener('click', function (event) {
  var button = event.target.closest('button');
  if (!button || button.type !== 'button') return;
  stale();
  if (button.classList.contains('chip')) {
    el('from').value = button.getAttribute('data-from');
    el('to').value = button.getAttribute('data-to');
    autoFrom = false;
  } else if (button.classList.contains('swap')) {
    ['', '_other', '_address'].forEach(function (part) {
      var a = el('from' + part), b = el('to' + part), kept = a.value;
      Array.prototype.forEach.call(a.options || [], function (o) { o.disabled = false; });
      Array.prototype.forEach.call(b.options || [], function (o) { o.disabled = false; });
      a.value = b.value;
      b.value = kept;
    });
    // the typed fields went across with their places
    ['from', 'to'].forEach(function (end) { chosen[end] = el(end).value; clearError(el(end + '_address')); });
    autoFrom = false;
  } else if (button.classList.contains('add')) {
    var next = stopRows(button.closest('.stops').getAttribute('data-leg')).filter(function (row) { return row.hidden; })[0];
    next.hidden = false;
    update();
    next.querySelector('select').focus();
    return;
  } else if (button.classList.contains('remove')) {
    // later stops move up, and the last one shown is emptied and put away
    var group = button.closest('.stops'), rows = usedStops(group.getAttribute('data-leg')), at = rows.indexOf(button.closest('.stop'));
    rows.forEach(function (row) { clearError(row.querySelector('input')); });
    for (var i = at; i < rows.length - 1; i++) {
      rows[i].querySelector('select').value = rows[i + 1].querySelector('select').value;
      rows[i].querySelector('input').value = rows[i + 1].querySelector('input').value;
    }
    var last = rows[rows.length - 1];
    last.querySelector('select').value = 'address';
    last.querySelector('input').value = '';
    last.hidden = true;
    update();
    group.querySelector('.add').focus();
    return;
  }
  all('.journey [aria-invalid]').forEach(clearError);
  update();
});
F.addEventListener('submit', function (event) {
  event.preventDefault();
  stale();
  all('[aria-invalid]').forEach(clearError);
  var total = update(), wrong = problems();
  if (wrong.length) {
    wrong.forEach(function (p) { showError(p[0], p[1]); });
    var closed = wrong[0][0].closest('details');
    if (closed) closed.open = true;
    // iPhones don't scroll to a field focused by a script, so it is brought into view here
    wrong[0][0].focus({ preventScroll: true });
    wrong[0][0].scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  send(total);
});
if ($('bfcopybtn')) $('bfcopybtn').addEventListener('click', function () {
  var text = $('bfrequest'), status = $('bfcopied');
  function byHand() { // no clipboard: select it, to be copied
    var range = document.createRange(), selection = getSelection();
    range.selectNodeContents(text);
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = T.copy_manual;
  }
  if (navigator.clipboard) navigator.clipboard.writeText(text.textContent).then(function () { status.textContent = T.copied; }, byHand);
  else byHand();
});
// On a phone the popular journeys sit right after "To". They are moved there in the page, so the reading and keyboard
// order is the order on screen.
var narrow = matchMedia('(max-width:640px)');
function placePopular() {
  F.querySelector('.journey').insertBefore(F.querySelector('.pop'), narrow.matches ? F.querySelector('.place-to').nextSibling : null);
}
narrow.addEventListener('change', placePopular);
placePopular();
// Safari doesn't count a radio reached by keyboard as :focus-visible, so the form notes what was used last and the CSS
// shows the ring on trip types and car cards from that too. A tap or click takes it off.
document.addEventListener('keydown', function () { F.classList.add('keys'); }, true);
document.addEventListener('pointerdown', function () { F.classList.remove('keys'); }, true);
el('date').min = el('rdate').min = today();
if (window.CSS && CSS.supports('-webkit-touch-callout', 'none')) F.classList.add('ios'); // only iOS has it
F.classList.add('ready'); // the email line under the form waits for this, so it isn't painted first and then pushed down
F.hidden = false; // without JavaScript the form stays away and the email address shows instead
addEventListener('pageshow', update); // the browser may bring back what was typed
update();
