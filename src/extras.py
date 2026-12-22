"""Shared blocks for the landing pages: "Arriving at ..." (data/airports.json) and the questions on the overview pages
(data/hubs.json). Used by airports.py, cruise.py, events.py and landing_i18n.py, so EN, PT and ES say the same."""
import html, json, pathlib
import seo
R = pathlib.Path(__file__).resolve().parent.parent
AIR = json.load(open(R/'data/airports.json')); HUB = json.load(open(R/'data/hubs.json')); e = html.escape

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

def ports(L, rows):
    """Cruise overview table: rows of (address, name, price id)."""
    port, v, s, heading = HUB['port'][L]
    body = ''.join(f'<tr><td><a href="{to}">{e(n)}</a>{time(rid, L)}</td><td class=n>£{seo.P[rid]["v"]}</td><td class=n>£{seo.P[rid]["s"]}</td></tr>' for to, n, rid in rows)
    return f'<section><h2>{e(heading)}</h2><div class=tw><table><tr><th>{e(port)}</th><th>{e(v)}</th><th>{e(s)}</th></tr>{body}</table></div><p>{night(L)}</p></section>'

SRC_CSS = '.src{font-size:13px;color:var(--bc-ink-muted)}.src a{display:inline-block;padding:10px 0}'
