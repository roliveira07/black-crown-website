// The cars in the homepage quote's cards: each rolls in once from the right and parks, with turning wheels.
// quote_section.py writes this into the page with R = {base: folder of the pictures, cars: brand/roll/cars.json}.
// Pictures per car (<key> = s or v): <key>00…27 the body under 28 positions of the light (<key>00 is the parked one),
// <key>b0 and <key>b1 what is behind each wheel's spokes, <key>w the spokes. Nothing is fetched until the page has loaded
// and the cards are near the screen, and the parked cars' pictures (b0, b1, w, 00) come first. The roll happens only if
// every picture is in within WAIT of a card being on screen; if one is slow, stalled or lost, the cars are shown parked
// and do not roll. Reduced motion or data saver: the parked cars only (four pictures a car).
// data-state on each canvas: none, then rolling, parked or failed (empty space; the card works without it).
var TIME = 2800, DISTANCE = 7.6, EASE = 2.15, LIGHT = 1.6; // ms, metres travelled, braking curve, pace of the light
var GROUND = 13, HEADROOM = 8; // CSS px under the tyres (for their shadow) and, at the least, over the roof
var WAIT = 2500, LOST = 20000; // ms a card on screen waits for the roll; ms after which a picture counts as lost

var canvases = Array.prototype.slice.call(document.querySelectorAll('canvas[data-roll]'));
if (!canvases.length || !window.IntersectionObserver) return;
var still = matchMedia('(prefers-reduced-motion:reduce)').matches || !!(navigator.connection && navigator.connection.saveData);
var cars = canvases.map(function (cv) { return { cv: cv, key: cv.dataset.roll, geo: R.cars[cv.dataset.roll], seen: false }; });
var ready = false; // every picture of every car is in
var parking = still; // there is no roll (any more): a car is shown parked as soon as its own pictures are in
var waiting; // the timer behind WAIT

function setState(car, state) { car.cv.dataset.state = state; }

function load(name) {
  return new Promise(function (done) {
    var i = new Image(), lost = setTimeout(function () { done(null); }, LOST);
    i.onload = function () { clearTimeout(lost); done(i); };
    i.onerror = function () { clearTimeout(lost); done(null); };
    i.src = R.base + name + '.webp';
  });
}

/** A soft ellipse of shadow. */
function pool(x, cx, cy, rx, ry, alpha) {
  x.save(); x.translate(cx, cy); x.scale(rx, ry);
  var g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(18,18,20,' + alpha + ')');
  g.addColorStop(.55, 'rgba(18,18,20,' + alpha * .45 + ')');
  g.addColorStop(1, 'rgba(18,18,20,0)');
  x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
}

/** CSS px per metre, one figure for both cars so their sizes stay true to each other: the most every card has room for
 * (the car's widest, 90% of the card's width, and the card's height less the ground and the headroom). */
function scale() {
  return Math.min.apply(null, cars.map(function (car) {
    var c = car.geo, stage = car.cv.parentElement; // c.m: the picture's width in metres
    return Math.min(c.max, stage.clientWidth * .9, (stage.clientHeight - GROUND - HEADROOM) * c.w / c.h) / c.m;
  }));
}

/** The car as it is t ms into the roll; dt is how long this frame is on screen (the spokes blur over it). */
function draw(car, t, dt) {
  var cv = car.cv, c = car.geo, x = cv.getContext('2d'), stage = cv.parentElement;
  var dpr = Math.min(3, window.devicePixelRatio || 1), cw = stage.clientWidth, ch = stage.clientHeight;
  if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  var ppm = scale() * dpr, w = ppm * c.m, h = w * c.h / c.w;
  var go = ((cv.width + w) / 2 + 6 * dpr) / ppm; // metres from just off the card to the parking place
  function left(at) { return go * Math.pow(1 - Math.max(0, Math.min(1, at / TIME)), EASE); }
  var m = left(t), X = (cv.width - w) / 2 + m * ppm, Y = cv.height - h - GROUND * dpr;
  x.clearRect(0, 0, cv.width, cv.height);
  x.imageSmoothingQuality = 'high';

  // the pool on the ground, the darkness under the floor between the wheels, then a tight contact patch at each tyre
  pool(x, X + w / 2, Y + h, w * .54, h * .060, .50);
  var a0 = c.wheels[0].cx * w, a1 = c.wheels[1].cx * w, fade = x.createLinearGradient(0, Y + h * .86, 0, Y + h);
  fade.addColorStop(0, 'rgba(14,14,16,0)'); fade.addColorStop(.35, 'rgba(14,14,16,.42)'); fade.addColorStop(1, 'rgba(14,14,16,.60)');
  var away = cv.width * 2; // blurred as a shadow cast from off the canvas: Safari has no canvas filter
  x.save(); x.shadowColor = 'rgb(14,14,16)'; x.shadowBlur = 3.2 * dpr; x.shadowOffsetX = away; x.translate(-away, 0);
  x.fillStyle = fade; x.beginPath(); x.moveTo(X + a0, Y + h * .86); x.lineTo(X + a1, Y + h * .86);
  x.lineTo(X + a1 + w * .02, Y + h * .995); x.lineTo(X + a0 - w * .02, Y + h * .995); x.fill(); x.restore();
  c.wheels.forEach(function (a) { pool(x, X + a.cx * w, Y + h - .5 * dpr, w * .050, h * .022, .95); });

  // the light belongs to the room: where the car is picks the reflection
  var f = (c.n - 1) * Math.pow(Math.min(1, m / DISTANCE), 1 / LIGHT), i = Math.min(c.n - 1, Math.floor(f)), u = f - i;
  x.drawImage(car.frames[i], X, Y, w, h);
  if (u > .01 && car.frames[i + 1]) { x.globalAlpha = u; x.drawImage(car.frames[i + 1], X, Y, w, h); x.globalAlpha = 1; }

  // wheels: angle = distance / tyre radius (c.rt, metres)
  var angle = m / c.rt, swept = (left(t - dt * .7) - m) / c.rt, copies = Math.max(1, Math.min(16, Math.ceil(swept / .035)));
  var o = car.spokes || (car.spokes = document.createElement('canvas')), ox = o.getContext('2d');
  c.wheels.forEach(function (a, n) {
    var r = a.r * w, s = Math.ceil(r * 2);
    if (o.width !== s || o.height !== s) o.width = o.height = s;
    ox.imageSmoothingQuality = 'high';
    ox.globalCompositeOperation = 'source-over'; ox.clearRect(0, 0, s, s);
    ox.globalCompositeOperation = 'lighter'; ox.globalAlpha = 1 / copies;
    for (var j = 0; j < copies; j++) {
      ox.save(); ox.translate(s / 2, s / 2); ox.rotate(angle + swept * (copies > 1 ? j / (copies - 1) : 0));
      ox.drawImage(car.wheel, -r, -r, 2 * r, 2 * r); ox.restore();
    }
    ox.globalAlpha = 1; ox.globalCompositeOperation = 'source-atop';
    var shade = ox.createLinearGradient(0, 0, s * .25, s);
    shade.addColorStop(0, 'rgba(10,10,12,0)'); shade.addColorStop(.5, 'rgba(10,10,12,.08)'); shade.addColorStop(1, 'rgba(10,10,12,.32)');
    ox.fillStyle = shade; ox.fillRect(0, 0, s, s);
    x.drawImage(car.back[n], X + a.cx * w - r, Y + a.cy * h - r, 2 * r, 2 * r);
    x.drawImage(o, X + a.cx * w - s / 2, Y + a.cy * h - s / 2);
  });
}

function park(car) {
  car.frames.length = 1; // only the parked picture is needed again (redrawn when the window changes)
  car.started = car.parked = true;
  draw(car, TIME, 16);
  setState(car, 'parked');
}

function parkAll() {
  parking = true;
  cars.forEach(function (car) { if (car.frames && !car.parked) park(car); });
}

/** One shared start for every car on screen that hasn't moved; one alone on screen goes alone. */
function start() {
  var due = cars.filter(function (car) { return car.seen && !car.started; });
  if (parking || !due.length) return;
  if (!ready) { waiting = waiting || setTimeout(function () { if (!ready) parkAll(); }, WAIT); return; }
  due.forEach(function (car) { car.started = true; setState(car, 'rolling'); });
  var begun, last;
  requestAnimationFrame(function tick(now) {
    if (begun === undefined) begun = last = now;
    var t = Math.min(TIME, now - begun);
    if (t < TIME) {
      due.forEach(function (car) { draw(car, t, Math.max(8, now - last)); });
      last = now;
      requestAnimationFrame(tick);
    } else due.forEach(park);
  });
}

function pictures(car, parts) { return Promise.all(parts.map(function (part) { return load(car.key + part); })); }

/** First what the parked cars need, so there is something to show if the rest is slow; then the other light positions. */
function fetchAll() {
  Promise.all(cars.map(function (car) {
    return pictures(car, ['b0', 'b1', 'w', '00']).then(function (got) {
      if (got.indexOf(null) >= 0) { setState(car, 'failed'); parkAll(); return; } // the other car is not left empty
      car.back = got.slice(0, 2); car.wheel = got[2]; car.frames = [got[3]];
      if (parking) park(car);
    });
  })).then(function () {
    if (parking) return;
    Promise.all(cars.map(function (car) {
      var rest = [];
      for (var i = 1; i < car.geo.n; i++) rest.push((i < 10 ? '0' : '') + i);
      return pictures(car, rest).then(function (got) {
        if (!parking) car.frames = car.frames.concat(got);
        return got.indexOf(null) < 0;
      });
    })).then(function (whole) {
      if (parking) return;
      if (whole.indexOf(false) >= 0) { parkAll(); return; } // no roll with a picture missing
      ready = true;
      start();
    });
  });
}

function begin() {
  var near = new IntersectionObserver(function (entries) {
    if (!entries.some(function (e) { return e.isIntersecting; })) return;
    near.disconnect();
    fetchAll();
  }, { rootMargin: '400px 0px' });
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { cars[canvases.indexOf(e.target)].seen = e.intersectionRatio >= .39; });
    start();
  }, { threshold: [0, .4] });
  canvases.forEach(function (cv) { near.observe(cv); seen.observe(cv); });
  // a parked car is redrawn when the window changes (zoom, rotating a phone) or its card changes size
  function redraw() { cars.forEach(function (car) { if (car.parked) draw(car, TIME, 16); }); }
  addEventListener('resize', redraw);
  if (window.ResizeObserver) {
    var sized = new ResizeObserver(redraw);
    canvases.forEach(function (cv) { sized.observe(cv.parentElement); });
  }
}

if (document.readyState === 'complete') begin();
else addEventListener('load', begin, { once: true });
