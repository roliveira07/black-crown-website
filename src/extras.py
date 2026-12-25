"""Shared blocks for the landing pages: "Arriving at ..." (data/airports.json) and the questions on the overview pages
(data/hubs.json). Used by airports.py, cruise.py, events.py and landing_i18n.py, so EN, PT and ES say the same."""
import html, json, pathlib
import seo
R = pathlib.Path(__file__).resolve().parent.parent
AIR = json.load(open(R/'data/airports.json')); HUB = json.load(open(R/'data/hubs.json')); e = html.escape
USD_RATE = json.load(open(R/'data/prices.json', encoding='utf-8'))['usd_rate']

def arriving(slug, name, L):
    """What to know at this airport, with its source and the date it was checked."""
    a, ui = AIR[slug], AIR['ui'][L]
    src = ' · '.join(f'<a href="{e(u)}">{e(t)}</a>' for t, u in a['sources'])
    return (f'<section id=arriving><h2>{e(ui["h"].format(n=name))}</h2><ul>{"".join(f"<li>{e(t)}</li>" for t in a[L])}</ul>'
            f'<p class=src>{e(ui["checked"])} {src}.</p></section>')

def night(L):
    return e(AIR['ui'][L]['night'])

def questions(section, L):
    qs = ''.join(f'<details><summary>{e(q)}</summary><p>{e(seo.render(a))}</p></details>' for q, a in HUB[section][L])
    return f'<section id=questions><h2>{e(HUB["h"][L])}</h2>{qs}</section>'

def time(rid, L):
    """The journey time under a place name in an overview table."""
    return f'<br><small>{e(HUB["times"][L][rid])}</small>'

def jet_rows(L, at=None):
    """Private jet terminals that have a price but no page of their own: rows for the airport overview table,
    or (with `at`, an airport's price id) for that airport's page, which shows dollars as well."""
    def cell(v):
        usd = f'<small>{"approx." if L == "en" else "aprox."} ${int(v * USD_RATE + 0.5)}</small>' if at else ''
        return f'<td class=n>£{v}{usd}</td>'
    return ''.join(f'<tr><td>{e(j["name"][L])}<br><small>{e(j["at"][L])}</small></td>{cell(seo.P[j["rid"]]["v"])}{cell(seo.P[j["rid"]]["s"])}</tr>'
                   for j in HUB['jets'] if at in (None, j['rid'].split('-')[0]))

def other_jets(L):
    return f'<p>{e(HUB["other_jets"][L])}</p>'

def ports(L, rows):
    """Cruise overview table: rows of (address, name, price id)."""
    port, v, s, heading = HUB['port'][L]
    def table(title, body):
        return f'<h2>{e(title)}</h2><div class=tw><table><tr><th>{e(port)}</th><th>{e(v)}</th><th>{e(s)}</th></tr>{body}</table></div>'
    def row(to, n, rid, under=''):
        return f'<tr><td><a href="{to}">{e(n)}</a>{under}</td><td class=n>£{seo.P[rid]["v"]}</td><td class=n>£{seo.P[rid]["s"]}</td></tr>'
    london = ''.join(row(to, n, rid, time(rid, L)) for to, n, rid in rows)
    heathrow = ''.join(row(to, n, rid + '-lhr') for to, n, rid in rows)
    return (f'<section>{table(heading, london)}<p>{night(L)}</p></section>'
            f'<section id=heathrow>{table(HUB["to_lhr"][L], heathrow)}<p>{e(HUB["stops"][L])}</p></section>')

SRC_CSS = '.src{font-size:13px;color:var(--bc-ink-muted)}.src a{display:inline-block;padding:10px 0}'
