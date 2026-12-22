"""Page titles and meta descriptions: data/seo.json is the source (reviewed by content and marketing).
Prices are written as placeholders, rendered from data/prices.json, so the price file stays the only source:
  {lhr.v} / {lhr.s}  V-Class / S-Class price    {usd(lhr.v)}  rounded dollars at usd_rate    {min(fab.v,bqh.v)}  the lower one"""
import json, html, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
PR = json.load(open(R/'data/prices.json')); P = {r['id']: r for r in PR['routes']}
SEO = {k: v for k, v in json.load(open(R/'data/seo.json')).items() if not k.startswith('_')}

def value(expr):
    m = re.fullmatch(r'usd\((.+)\)', expr)
    if m: return int(value(m.group(1)) * PR['usd_rate'] + 0.5)  # half up, like the homepage quote
    m = re.fullmatch(r'min\((.+),(.+)\)', expr)
    if m: return min(value(m.group(1)), value(m.group(2)))
    rid, cls = expr.rsplit('.', 1)
    return P[rid][cls]

def render(template):
    return re.sub(r'\{([^{}]+)\}', lambda m: str(value(m.group(1))), template)

def meta(path):
    """(title, description) for a page path such as '/pt/cruise/dover/'."""
    page = SEO[path]
    return render(page['title']), render(page['desc'])

def head(path):
    title, desc = meta(path)
    return (f'<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}">'
            f'<meta property="og:title" content="{html.escape(title)}">')
