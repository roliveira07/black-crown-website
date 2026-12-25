"""The one quote-and-request section on the three homepages: journey, car, price, the client's details, then the email.
Copy: data/content.json "quote". Places, which route covers which journey and which cars are offered: data/quote.json.
Fares: data/prices.json. The stop and night supplements: data/quote.json.
The calculation is quote-calc.js and the page behaviour quote-ui.js; both are written into the page, so the quote fetches nothing.
The cars in the cards are drawn by roll.js from the pictures in brand/roll/, fetched after the page has loaded."""
import hashlib, html, json, pathlib
SRC = pathlib.Path(__file__).resolve().parent; R = SRC.parent
ct = json.load(open(R/'data/content.json')); Q = json.load(open(R/'data/quote.json'))
e = html.escape
# maxlength of the typed fields. The request posted to booking_endpoint must fit LIMITS in backend/Code.gs.
FORM_MAX = {'name': 80, 'email': 120, 'phone': 30, 'from_other': 150, 'to_other': 150, 'from_address': 150, 'to_address': 150,
            'stop': 150, 'event_name': 80, 'flight': 40, 'notes': 300}
STOPS_PER_LEG = 3
ECLASS = Q['eclass']  # the third car, offered without a price
ROLL = json.load(open(R/'brand/roll/cars.json'))
# The pictures are published in a folder named after their contents (postbuild.py), so a browser never mixes old and new.
ROLL_DIR = 'brand/roll/' + hashlib.sha256(b''.join(f.name.encode() + f.read_bytes() for f in sorted((R/'brand/roll').glob('*.webp')))).hexdigest()[:8] + '/'

def _in(name, L):
    return name if isinstance(name, str) else name[L]

def _places(L):
    """{id: {en, name, short, travel, required}} for the script: English name for the email, page-language name to show."""
    return {p['id']: {'en': _in(p['name'], 'en'), 'name': _in(p['name'], L), 'short': _in(p.get('short', p['name']), L),
                      'travel': bool(g.get('travel')), 'required': bool(p.get('address_required'))}
            for g in Q['groups'] for p in g['places']}

def _option(value, text, selected=False):
    return f'<option value="{e(value)}"{" selected" if selected else ""}>{e(text)}</option>'

def _place_options(L):
    return ''.join(f'<optgroup label="{e(g["name"][L])}">' + ''.join(_option(p['id'], _in(p['name'], L)) for p in g['places']) + '</optgroup>'
                   for g in Q['groups'])

def _err(key):
    return f'<p class=err id=e-{key} hidden></p>'

def _field(key, label, control, cls='', optional='', hidden=False):
    note = f' <span class=opt>({e(optional)})</span>' if optional else ''
    return (f'<div class="f {cls}" data-f={key}{" hidden" if hidden else ""}><label for=q-{key}>{e(label)}{note}</label>'
            f'{control}{_err(key)}</div>')

def _select(key, options):
    return f'<select id=q-{key} name={key}>{options}</select>'

def _input(key, attrs=''):
    cap = f' maxlength={FORM_MAX[key]}' if key in FORM_MAX else ''
    return f'<input id=q-{key} name={key}{cap}{attrs}>'

def _when(key, kind, hint):
    # iOS shows nothing in an empty date or time box, so there the script shows this hint over it (never a value)
    return f'<span class=when>{_input(key, f" type={kind} required")}<span class=hint aria-hidden=true>{e(hint)}</span></span>'

def _place(end, label, t, L):
    options = _option('', t['choose']) + _place_options(L) + _option('other', t['other'])
    other = _field(f'{end}_other', t['address'], _input(f'{end}_other'), 'sub2', hidden=True)
    return f'<div class="place place-{end}">{_field(end, label, _select(end, options), "f-place")}{other}</div>'

def _trip_tabs(t):
    tabs = ''.join(f'<label class=tab><input type=radio name=trip value={k}{" checked" if k == "oneway" else ""}><span>{e(v)}</span></label>'
                   for k, v in t['trips'].items() if k in Q['trips'])
    return f'<fieldset class=tabs><legend class=vh>{e(t["legend"])}</legend>{tabs}</fieldset>'

def _popular(t, places):
    arrow = ' → '
    chips = ''.join(f'<button type=button class="chip{" wide" if i > 1 else ""}" data-from={a} data-to={b}>'
                    f'{e(places[a]["short"] + arrow + places[b]["short"])}</button>' for i, (a, b) in enumerate(Q['popular']))
    return f'<div class=pop role=group aria-label="{e(t["popular"])}"><span class=qlab aria-hidden=true>{e(t["popular"])}</span>{chips}</div>'

def _vehicles(t):
    def card(key, model, seats):
        # the canvas is decorative (the card names the car); a car without pictures (the E-Class) gets no empty place
        car = f'<span class=stage><canvas data-roll={key} aria-hidden=true></canvas></span>' if key in ROLL else ''
        price = f'<span class=vprice>{e(t["price_by_email"])}</span>' if key == 'e' else ''  # no list price: say so on the card
        return (f'<label class=veh><input type=radio name=vehicle value="{model}"{" checked" if key == "v" else ""}>'
                f'<span class="vcard{"" if car else " plain"}">{car}<span class=vname>{e(t["cars"][key])}</span>'
                f'<span class=vseats>{e(t["upto"].format(n=seats))}</span>{price}</span></label>')
    cards = card('s', 'S-Class', 3) + card('v', 'V-Class', 6) + (card('e', 'E-Class', 3) if ECLASS else '')
    small = t['small_note_eclass' if ECLASS else 'small_note']
    return (f'<fieldset class=vehicles><legend class=vh>{e(t["vehicle"])}</legend><div class=vgrid>{cards}</div>'
            f'<p class=small-note hidden>{e(small)}</p></fieldset>')

def _stops(leg, legend, t, L):
    options = _option('address', t['on_way']) + _place_options(L)
    rows = ''.join(
        f'<div class=stop hidden><div class="f f-place"><label for=s{leg}-{n}>{e(t["stop"])} {n}</label><select id=s{leg}-{n}>{options}</select></div>'
        f'<div class="f f-place"><label for=a{leg}-{n}>{e(t["address"])}</label><input id=a{leg}-{n} maxlength={FORM_MAX["stop"]}>{_err(f"a{leg}-{n}")}</div>'
        f'<button type=button class="plain remove" aria-label="{e(t["remove_stop"])} {n}">{e(t["remove_stop"])}</button></div>'
        for n in range(1, STOPS_PER_LEG + 1))
    return f'<fieldset class=stops data-leg={leg}><legend>{e(legend)}</legend>{rows}<button type=button class="plain add">{e(t["add_stop"])}</button></fieldset>'

def _extras(t, L):
    seats = ''.join(_option(str(n), str(n)) for n in range(7))
    return (f'<details class=extras><summary>{e(t["extras"])}</summary>{_stops(0, t["stops_out"], t, L)}{_stops(1, t["stops_back"], t, L)}'
            f'<div class=qrow>{_field("seats", t["seats"], _select("seats", seats), "f-seats")}</div></details>')

def _journey(t, L, places):
    hours = ''.join(_option(k, v) for k, v in t['hour_opts'].items())
    events = _option('', t['event_choose']) + ''.join(_option(k, v) for k, v in Q['event']['names'].items()) + _option('other', t['other_event'])
    pax = ''.join(_option(str(n), str(n), n == 2) for n in range(1, 7)) + _option('7+', t['pax_more'])
    cases = ''.join(_option(str(n), str(n), n == 2) for n in range(8)) + _option('8+', t['cases_more'])
    event = (f'<div class="place place-event" hidden>{_field("event", t["event"], _select("event", events), "f-place")}'
             f'{_field("event_name", t["event_name"], _input("event_name"), "sub2", hidden=True)}</div>')
    return ('<div class="qrow journey">'
            + _place('from', t['frm'], t, L)
            + f'<button type=button class="plain swap">{e(t["swap"])}</button>'
            + _place('to', t['to'], t, L)
            + _field('hours', t['hours'], _select('hours', hours), 'f-hours', hidden=True)
            + event
            + _field('date', t['date'], _when('date', 'date', t['hint_date']), 'f-date')
            + _field('time', t['time'], _when('time', 'time', t['hint_time']), 'f-time')
            + _field('rdate', t['rdate'], _when('rdate', 'date', t['hint_date']), 'f-date', hidden=True)
            + _field('rtime', t['rtime'], _when('rtime', 'time', t['hint_time']), 'f-time', hidden=True)
            + _field('pax', t['pax'], _select('pax', pax), 'f-num')
            + _field('cases', t['cases'], _select('cases', cases), 'f-num')
            + _popular(t, places) + '</div>')

def _panel(t):
    # screen readers hear only the price line or the message, from the one status line after the panel
    return (f'<div class=qpanel><div class=qlab id=qlab hidden>{e(t["price"])}</div><div id=qp class=qprice hidden></div>'
            f'<div id=qu class=qusd hidden></div><p id=qnight hidden>{e(t["night"])}</p><p id=qmsg>{e(t["incomplete"]["oneway"])}</p>'
            f'<p id=qtime hidden>{e(t["add_time"])}</p><p id=qcentral hidden>{e(t["central"])}</p>'
            f'<div id=qinc hidden><p>{e(t["included"])}</p><p>{e(t["licence"])}</p></div></div>'
            '<p id=qsay class=vh role=status></p>')

def _details(t, L):
    email_attrs = ' type=email required autocomplete=email pattern="[^\\s@]+@[^\\s@]+\\.[^\\s@]+"'
    opt = t['optional']
    return (f'<h3>{e(t["details"])}</h3><div class=qgrid>'
            + _field('name', t['name'], _input('name', ' required autocomplete=name'))
            + _field('email', t['email'], _input('email', email_attrs))
            + _field('phone', t['phone'], _input('phone', ' type=tel required autocomplete=tel'))
            + _field('from_address', t['from_address'], _input('from_address'), optional=opt, hidden=True)
            + _field('to_address', t['to_address'], _input('to_address'), optional=opt, hidden=True)
            + _field('flight', t['flight'], _input('flight'), optional=opt, hidden=True)
            + _field('notes', t['notes'], _input('notes'), 'f-notes', optional=opt)
            + '</div>'
            + '<input name=website tabindex=-1 autocomplete=off style="position:absolute;left:-9999px" aria-hidden=true>'
            + f'<input type=hidden name=lang value="{L}">')

def script_config(L, co, pr):
    """What the page's script is given."""
    c = ct[L]; t = c['quote']; extra = Q['supplements']
    return {
        'lang': L, 'email': co['email'], 'endpoint': co.get('booking_endpoint', ''), 'usdRate': pr['usd_rate'],
        'cfg': {'routes': {r['id']: {'v': r['v'], 's': r['s']} for r in pr['routes']}, 'stop': extra['extra_stop'], 'night': extra['night'],
                'pairs': Q['pairs'], 'via': Q['via'], 'event': Q['event'], 'hourly': Q['hourly']},
        'places': _places(L),
        't': {k: t[k] for k in ('trips', 'price', 'approx', 'incomplete', 'unpriced', 'group', 'add_time', 'add_return', 'errors', 'pax',
                                'cases', 'hour_opts', 'copied', 'copy_manual')},
        'en': dict(ct['en']['quote']['mail'], trips=ct['en']['quote']['trips']),
        'local': None if L == 'en' else t['mail'],
        'ok': c['f_ok'], 'err': c['f_err'].replace('{email}', co['email']), 'fallback': c['mail_fallback'].replace('{email}', co['email']),
    }

def section(L, co, pr):
    c = ct[L]; t = c['quote']; places = _places(L); mail = co['email']
    by_email = not co.get('booking_endpoint')  # what the form does: open an email, or post to the endpoint
    note = f'<p id=bfmail class=qnote>{e(c["mail_note"])}</p>' if by_email else ''
    button = (f'<button class=btn type=submit{" aria-describedby=bfmail" if by_email else ""}>'
              f'{e(c["mail_send"] if by_email else c["f_send"])}</button>')
    link = f'<a href="mailto:{mail}">{mail}</a>'
    # an email app can cut a long request short: the whole of it is shown to be copied
    copy = (f'<div id=bfcopy class=qcopy hidden><p>{e(t["copy_h"]).replace("{email}", link)}</p><pre id=bfrequest></pre>'
            f'<button type=button class="btn ghost" id=bfcopybtn>{e(t["copy"])}</button><p id=bfcopied role=status></p></div>') if by_email else ''
    data = json.dumps(script_config(L, co, pr), ensure_ascii=False).replace('</', '<\\/')
    js = (SRC/'quote-calc.js').read_text() + (SRC/'quote-ui.js').read_text()
    cars = json.dumps({'base': ('' if L == 'en' else '../') + ROLL_DIR, 'cars': ROLL}, separators=(',', ':'))
    roll = (SRC/'roll.js').read_text()
    return (f'<section id=quote aria-labelledby=qh2><span id=book class=anchor></span><span id=prices class=anchor></span>'
            f'<noscript><h2>{e(t["h"])}</h2><p class=alt>{e(t["nojs"])} <a href="mailto:{mail}">{mail}</a></p></noscript>'
            f'<form id=bf class=qf novalidate hidden><div class=qhead><h2 id=qh2>{e(t["h"])}</h2>{_trip_tabs(t)}</div>'
            f'{_journey(t, L, places)}{_vehicles(t)}{_extras(t, L)}{_panel(t)}{_details(t, L)}{note}{button}</form>'
            f'<div class=qafter><p id=bfmsg role=status hidden></p>{copy}<p class=alt><a href="mailto:{mail}">{e(c["f_email"])}: {mail}</a></p></div></section>\n'
            f'<script>(function(){{\nvar Q={data};\n{js}}})();</script>'
            f'<script>(function(){{\nvar R={cars};\n{roll}}})();</script>')

# Native controls, 16px inputs, targets of at least 44px, focus shown on ivory and on black. Brand tokens only.
CSS = """.anchor{display:block;height:0}#quote{padding:32px 0 48px}
.qf fieldset{border:0;margin:0;padding:0;min-width:0}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.qhead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;margin-bottom:16px}.qhead h2{margin:0}
.tabs{display:flex;flex-wrap:wrap;gap:6px}.tab,.veh{position:relative;display:block}
.tab input,.veh input{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;opacity:0;cursor:pointer}
.tab span{display:flex;align-items:center;justify-content:center;min-height:48px;padding:8px 18px;border:1px solid var(--bc-ink-muted);border-radius:2px;font-size:14px;line-height:1.3;text-align:center}
.tab input:checked+span{background:var(--bc-black);border-color:var(--bc-black);color:var(--bc-ivory)}
.tab input:focus-visible+span,.veh input:focus-visible+span,.keys .tab input:focus+span,.keys .veh input:focus+span{outline:2px solid var(--bc-black);outline-offset:3px}.tab input:checked:focus-visible+span,.keys .tab input:checked:focus+span{box-shadow:inset 0 0 0 2px var(--bc-ivory)}
.qrow{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px 8px}.f{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:14px}.f .opt{color:var(--bc-ink-muted)}
input,select{min-height:48px;height:52px;padding:12px;border-radius:2px;border:1px solid var(--bc-ink-muted);background-color:transparent;color:var(--bc-black);font:inherit;font-size:16px}
.f input,.f select{width:100%;min-width:0}[aria-invalid=true]{border:2px solid var(--bc-black)}.err{margin:0;font-size:13px;line-height:1.4;font-weight:500}
input[type=date],input[type=time]{-webkit-appearance:none;appearance:none;display:block;box-sizing:border-box;min-width:0;max-width:100%}
input::-webkit-date-and-time-value{text-align:left;margin:0;min-height:1.2em}
.when{display:block;position:relative;min-width:0}.hint{display:none;position:absolute;inset:0;overflow:hidden;white-space:nowrap;padding:0 13px;font-size:16px;line-height:52px;color:var(--bc-ink-muted);pointer-events:none}.ios .when.empty .hint{display:block}
.qrow>.f,.qrow>.place{flex:1 1 110px;min-width:0}.qrow>.place{flex:2 1 190px;display:flex;flex-direction:column;gap:12px}.qrow>.f-date{flex:1.3 1 150px}.qrow>.f-time{flex:1 1 132px}.qrow>.f-hours{flex:1.5 1 190px}.qrow>.f-seats{flex:0 1 160px}
.plain,.chip{min-height:44px;padding:8px 14px;border:1px solid var(--bc-line);border-radius:2px;background:transparent;color:var(--bc-black);font:400 14px/1.3 var(--bc-font-body);font-family:var(--bc-font-body);cursor:pointer}
.swap{margin-top:28px;min-height:52px}
.pop{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px}.pop .qlab{margin-right:8px}.chip{font-size:13px}
.vehicles{margin-top:20px!important}.vgrid{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:16px}
.vcard{display:flex;flex-direction:column;justify-content:flex-end;gap:2px;height:100%;padding:16px;border:1px solid var(--bc-line);border-radius:2px;line-height:1.35}
/* the car's place, as tall before the pictures arrive as after, edge to edge in the card */
.stage{display:block;flex:none;height:196px;margin:-14px -16px 4px;overflow:hidden}.stage canvas{display:block;width:100%;height:100%}
.veh input:checked+.vcard{border:2px solid var(--bc-black);padding:15px}.veh input:disabled{cursor:default}.veh input:disabled+.vcard{opacity:.5}
.vname{font:400 clamp(18px,2.6vw,26px)/1.2 var(--bc-font-display);font-family:var(--bc-font-display)}.vseats{font-size:13px;color:var(--bc-ink-muted)}.vprice{font-size:13px;font-weight:500}
/* a car without pictures: side by side, its note fills the picture's place so the names still line up; stacked, it goes last */
.vcard.plain .vprice{order:-1;flex:1;display:flex;align-items:center;justify-content:center}
.small-note{font-size:13px;margin:8px 0 0}
.extras{margin-top:16px;border:0}.extras summary{text-decoration:underline}.stops{margin:8px 0 16px!important}.stops legend{font-weight:500;padding:0 0 8px}
.stop{display:grid;grid-template-columns:1fr 1fr auto;align-items:start;gap:8px;margin-bottom:12px}.stop .remove{margin-top:28px;min-height:52px}.extras .qrow{margin-bottom:16px}
.qpanel{margin-top:20px;padding-top:16px;border-top:1px solid var(--bc-black)}.qpanel p{margin:6px 0 0;font-size:13px;color:var(--bc-ink-muted)}.qpanel #qmsg{font-size:18px;color:var(--bc-black)}
.qlab{font:500 12px/1.5 var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;color:var(--bc-ink-muted)}.qprice{font:400 48px/1.15 var(--bc-font-display);font-family:var(--bc-font-display)}.qusd{color:var(--bc-ink-muted);font-size:14px}.qnote{font-size:13px;color:var(--bc-ink-muted);margin:16px 0 0}
.qf h3{font:400 24px/1.2 var(--bc-font-display);font-family:var(--bc-font-display);margin:32px 0 12px}
.qgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));align-items:start;gap:14px}.qgrid .f-notes{grid-column:span 2}
.qf .btn[type=submit]{margin-top:16px}.qafter p{margin:12px 0 0;overflow-wrap:anywhere}
#bf:not(.ready)+.qafter{visibility:hidden}
.qcopy pre{margin:8px 0 12px;padding:12px;border:1px solid var(--bc-line);border-radius:2px;white-space:pre-wrap;overflow-wrap:anywhere;font:400 14px/1.5 var(--bc-font-body);font-family:var(--bc-font-body);-webkit-user-select:text;user-select:text}
@media(min-width:641px){.journey>.f-date{max-width:200px}.journey>.f-time{max-width:170px}.journey>.f-num{max-width:140px}}
@media(max-width:860px){.chip.wide{display:none}.vgrid{grid-auto-flow:row;gap:10px}.vcard.plain .vprice{order:0;flex:none;justify-content:flex-start}}
@media(max-width:860px){.stage{height:clamp(150px,calc(32vw + 10px),196px)}}
/* a phone on its side: the cards side by side and lower, so both cars and the price are nearer */
@media(orientation:landscape) and (max-height:500px){.vgrid{grid-auto-flow:column;gap:16px}.stage{height:clamp(110px,calc(16vw + 16px),196px)}.vcard.plain .vprice{order:-1;flex:1;justify-content:center}}
@media(max-width:640px){.tabs{display:grid;grid-template-columns:1fr 1fr;width:100%}
.journey>.place,.journey>.f-hours{flex-basis:100%}.journey>.f-date,.journey>.f-time,.journey>.f-num{flex:1 1 calc(50% - 4px)}
.swap{position:relative;z-index:1;margin:-4px 0 -26px auto;min-height:44px}.pop .qlab{display:none}.pop .chip{flex:1 1 calc(50% - 4px)}
.stop{grid-template-columns:1fr}.stop .remove{margin-top:0;justify-self:start}.qgrid{grid-template-columns:1fr}.qgrid .f-notes{grid-column:auto}.qf .btn[type=submit]{width:100%}}
@media(max-width:359px){.journey>.f-date,.journey>.f-time{flex-basis:100%}.vname{font-size:16px}}
"""
