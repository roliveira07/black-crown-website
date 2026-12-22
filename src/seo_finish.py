"""Search data for every page, run last: the breadcrumb trail, fuller business details on the homepages, and a true
"last changed" date for each page in the sitemap. Reads the finished docs/, so no page builder has to know about it."""
import datetime, hashlib, html, json, os, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent; D = R/'docs'
co = json.load(open(R/'data/company.json')); ct = json.load(open(R/'data/content.json')); base = co['domain'].rstrip('/')
LD = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
text = lambda s: html.unescape(re.sub(r'<[^>]+>', '', s)).strip()

def trail(path, h):
    """[(name, url)] from the visible breadcrumb; the overview pages have none, so theirs is Home > their menu label."""
    m = re.search(r'<div class=crumb>(.*?)</div>', h, re.S)
    if m:
        names = [text(x) for x in m.group(1).split('›')]; parts = path.strip('/').split('/')
        home = f'/{parts[0]}/' if parts[0] in co['languages'] else '/'
        return list(zip(names, [home, '/'.join(path.split('/')[:-2]) + '/', path]))
    m = re.fullmatch(r'/(?:(\w\w)/)?(airports|cruise|events)/', path)
    if not m: return []
    L = m.group(1) or 'en'; cur = re.search(r'<a [^>]*aria-current="?page"?[^>]*>([^<]+)</a>', h[h.index('<nav'):])
    first = next(p for p in sorted((D/path.strip('/')).iterdir()) if p.is_dir())  # its breadcrumb has the word for Home
    home = trail(f'{path}{first.name}/', (first/'index.html').read_text())[0]
    return [home, (text(cur.group(1)), path)]

def business(node):
    node.update(logo=f'{base}/icon-512.png', image=f'{base}/{co["brand"]["og_image"]}', currenciesAccepted='GBP',
                address={"@type": "PostalAddress", "addressLocality": "London", "addressCountry": "GB"})

def finish(path, h):
    m = LD.search(h); data = json.loads(m.group(2)) if m else {"@context": "https://schema.org", "@graph": []}
    graph = data['@graph']; types = [n['@type'] for n in graph]
    for n in graph:
        if n.get('@id') == base + '/#business' and n['@type'] == 'LocalBusiness': business(n)
    crumbs = trail(path, h)
    if crumbs and 'BreadcrumbList' not in types:
        graph.append({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": base + to}
                                                                     for i, (n, to) in enumerate(crumbs, 1)]})
    if not graph: return h
    out = json.dumps(data, ensure_ascii=False)
    if m: return h[:m.start(2)] + out + h[m.end(2):]
    return h.replace('</head>', f'<script type="application/ld+json">{out}</script></head>', 1)

# A page's date moves only when its words change (title, description, main text), not when the design does. The dates are
# kept in docs/lastmod.json (docs/, so CI's 'docs/ must match the build' covers it): the same content gives the same sitemap.
def fingerprint(h):
    main = re.sub(r'<(style|script)\b.*?</\1>', '', h[h.index('<h1'):h.index('</main>')], flags=re.S)
    words = re.search(r'<title>(.*?)</title>', h).group(1) + re.search(r'name="description" content="(.*?)"', h).group(1) + text(main)
    return hashlib.sha256(re.sub(r'\s+', ' ', words).encode()).hexdigest()[:16]

store = D/'lastmod.json'; old = json.loads(store.read_text()) if store.exists() else {}
today = os.environ.get('SITE_DATE') or datetime.datetime.now(datetime.timezone.utc).date().isoformat(); new = {}
sm = (D/'sitemap.xml').read_text()
for loc in re.findall(r'<loc>([^<]+)</loc>', sm):
    path = loc[len(base):]; f = D/path.strip('/')/'index.html'; h = finish(path, f.read_text()); f.write_text(h)
    mark = fingerprint(h); was = old.get(path)
    new[path] = was if was and was[0] == mark else [mark, today]
sm = re.sub(r'<lastmod>[^<]*</lastmod>', '', sm)
sm = re.sub(r'<loc>([^<]+)</loc>', lambda m: f'{m.group(0)}<lastmod>{new[m.group(1)[len(base):]][1]}</lastmod>', sm)
(D/'sitemap.xml').write_text(sm)
store.write_text('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in new.items()) + '\n}\n')
print('search data:', len(new), 'pages')
