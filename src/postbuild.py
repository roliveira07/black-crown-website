"""Cross-cutting finish: brand (tokens, self-hosted fonts, logo lock-up, icons, manifest), legal links in every footer,
form consent line. Run last. Brand files come from brand/ (vendored kit); see brand/README.md."""
import pathlib, re, shutil, json, os, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from quote_section import ROLL_DIR  # where the homepage quote looks for its car pictures
R=pathlib.Path(__file__).resolve().parent.parent; D=R/'docs'; K=R/'brand'
co=json.load(open(R/'data/company.json')); b=co['brand']; base=co['domain'].rstrip('/')
ct=json.load(open(R/'data/content.json'))  # ui_* strings: skip link, consent line, footer links

# 1. Brand files into docs/: icons at the root, tokens + logo under docs/brand/, fonts under docs/fonts/.
for name in b['icons']: shutil.copy(K/'icons'/name, D/name)
man=json.loads((K/'icons/site.webmanifest').read_text())
for i in man['icons']: i['src']=i['src'].lstrip('/')  # relative to the manifest, so it works under /black-crown-website/docs/
man.update(start_url='./', scope='./', theme_color=b['theme_color'], background_color=b['theme_color'])
(D/'site.webmanifest').write_text(json.dumps(man, indent=1)+'\n')
# The header lock-up is written into each page (not an <img>), so it is there on the first paint and never pops in when
# changing page. The kit file's embedded metadata (a third of its size) is left out of the inline copy.
logo=re.sub(r'<metadata>.*?</metadata>', '', (K/b['header_logo']).read_text(), flags=re.S)
logo=logo.replace(' xmlns="http://www.w3.org/2000/svg"', '').replace(' xmlns:c2pa="http://c2pa.org/manifest"', '').strip()
assert logo.startswith('<svg ') and 'c2pa' not in logo, 'header logo layout changed: update the clean-up above'
logo=logo.replace('<svg ', f'<svg role="img" aria-label="{b["logo_alt"]}" width="184" height="40" ', 1)
(D/'brand').mkdir(exist_ok=True)
shutil.rmtree(D/'brand/logo', ignore_errors=True)
# The cars in the quote's cards (roll.js). The folder is named after the pictures; old ones are removed.
shutil.rmtree(D/'brand/roll', ignore_errors=True); (D/ROLL_DIR).mkdir(parents=True)
for f in (K/'roll').glob('*.webp'): shutil.copy(f, D/ROLL_DIR/f.name)
# Hero cars: off until real photos exist (brand/cars/README.md). Off = nothing under docs/brand/cars ships.
CARS=b['cars']['enabled']; shutil.rmtree(D/'brand/cars', ignore_errors=True)
if CARS:
    assert all(b['cars'][k]['src'] and b['cars'][k]['w'] and b['cars'][k]['h'] for k in ('v','s')), 'brand.cars enabled without photos (src/w/h)'
    (D/'brand/cars').mkdir(parents=True)
    for k in ('v','s'): shutil.copy(K/b['cars'][k]['src'], D/'brand'/b['cars'][k]['src'])
# The graphite-mark rule in the kit's tokens.css is not used on the site: drop it from the published copy (the kit keeps it).
tokens=re.sub(r'\n/\* Logo in metal:.*?\n\.bc-mark-graphite \{.*?\}\n', '\n', (K/b['brand_css']).read_text(), flags=re.S)
assert 'bc-mark-graphite' not in tokens, 'tokens.css layout changed: update the strip above'
(D/'brand/tokens.css').write_text(tokens)
(D/'fonts').mkdir(exist_ok=True); keep=set(); face=''
for family,file,weight in b['font_files']:
    shutil.copy(K/'fonts'/file, D/'fonts'/file); keep.add(file)
    # optional + preload (head below): the fonts are in place before first paint, and never swap in later (no reflow)
    face+=f"@font-face{{font-family:'{family}';font-weight:{weight};font-style:normal;font-display:optional;src:url(fonts/{file}) format('woff2')}}\n"
# Fallback faces ("Jost Fallback", "Tenor Sans Fallback") and their size-adjust live in the kit's tokens.css only.
for old in (D/'fonts').iterdir():
    if old.name not in keep: old.unlink()
css=(D/'styles.css').read_text()
if '@font-face' not in css: (D/'styles.css').write_text(face+css)

# 2. Every page: head links, logo lock-up, dark hero band, footer links, consent line.
def head(up):
    return (''.join(f'<link rel="preload" href="{up}fonts/{file}" as="font" type="font/woff2" crossorigin>' for _, file, _ in b['font_files'])
            + f'<link rel="stylesheet" href="{up}brand/tokens.css">'
            f'<link rel="icon" href="{up}favicon.ico" sizes="48x48"><link rel="icon" href="{up}favicon.svg" type="image/svg+xml">'
            f'<link rel="apple-touch-icon" href="{up}apple-touch-icon.png"><link rel="manifest" href="{up}site.webmanifest">'
            f'<meta name="theme-color" content="{b["theme_color"]}"><meta property="og:image" content="{base}/{b["og_image"]}">'
            '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')
LOGO=re.compile(r'<a class=logo href="([^"]*)">.*?</a>', re.S)
LANGS=co['languages']
def variants(f):
    """The same page in each language that exists: {'en': docs/x/index.html, 'pt': docs/pt/x/index.html, ...}."""
    parts=f.relative_to(D).parts; key=parts[1:] if parts[0] in LANGS[1:] else parts
    out={L: D.joinpath(*(key if L=='en' else (L,)+key)) for L in LANGS}
    return {L:p for L,p in out.items() if p.exists()}
def langs(f, h, cur):
    v=variants(f)
    if len(v)<2: return h
    if 'hreflang=' not in h:  # reciprocal alternates (PT/ES pages already list EN; EN subpages did not)
        url=lambda p: base+'/'+('' if p.parent==D else p.parent.relative_to(D).as_posix()+'/')
        alt=''.join(f'<link rel="alternate" hreflang="{L}" href="{url(p)}">' for L,p in v.items())
        h=re.sub(r'(<link rel="canonical" href="[^"]*">)', lambda m: m.group(1)+alt, h, count=1)
    if 'class=lang' not in h:  # language switch that keeps the reader on the same page
        sw=''.join(f'<a href="{os.path.relpath(p, f.parent).replace(os.sep, '/')}" hreflang="{L}" lang="{L}"'+(' aria-current="page"' if L==cur else '')+f'>{L.upper()}</a>' for L,p in v.items())
        h=h.replace('</header>',f'<div class=lang>{sw}</div></header>',1)
    return h
n=0
for f in D.rglob('*.html'):
    h=f.read_text(); depth=len(f.relative_to(D).parts)-1
    up='/' if f.name=='404.html' else '../'*depth  # the 404 page is served at any address, so its paths start at the root
    L=re.search(r'<html lang="(\w+)"', h).group(1); T=ct[L]
    h=langs(f, h, L)
    if 'rel="manifest"' not in h:
        h=re.sub(r'<link rel="stylesheet" href="[^"]*styles\.css">', lambda m: head(up)+m.group(0), h, count=1)
    h=LOGO.sub(lambda m: f'<a class=logo href="{m.group(1)}">{logo}</a>', h, count=1)
    if '<div class=top>' not in h:
        # header (+ breadcrumb + hero) sit in a full-width dark studio-lit band; the rest of the page is ivory
        h=h.replace('<div class=wrap><header>','<div class=top><div class=wrap><header>',1)
        m=re.search(r'(<div class=trust>|<section|<main)', h[h.index('</header>'):])
        main='' if m.group(1)=='<main' else '<main id=main>'
        home=CARS and f.parent in (D, D/'pt', D/'es')  # homepages: the two cars arrive in the hero (brand/cars/README.md)
        car=lambda k: (lambda c: f'<div class="car car-{k}"><img src="{up}brand/{c["src"]}" width="{c["w"]}" height="{c["h"]}" decoding="async" fetchpriority="low" alt=""></div>')(b['cars'][k])
        cars=f'<div class=cars aria-hidden="true">{car("v")}{car("s")}</div>' if home else ''
        i=h.index('</header>')+m.start(); h=h[:i]+cars+'</div></div><div class=wrap>'+main+h[i:]
        h=h.replace('<main class=legal>','<main id=main class=legal>',1) if not main else h.replace('<footer>','</main><footer>',1)
        h=h.replace('<body>',f'<body>\n<a class=skip href="#main">{T["ui_skip"]}</a>',1)
    if 'legal/privacy' not in h:
        en='' if L=='en' else ' hreflang="en"'  # the legal pages are English only
        h=h.replace('</footer>',f' · <a href="{up}legal/privacy/index.html"{en}>{T["ui_privacy"]}</a> · <a href="{up}legal/terms/index.html"{en}>{T["ui_terms"]}</a></footer>',1)
    if 'id=bf' in h and 'bfconsent' not in h:
        consent=T['ui_consent'].format(terms=f'{up}legal/terms/index.html', privacy=f'{up}legal/privacy/index.html')
        h=h.replace('<button class=btn type=submit',f'<p id=bfconsent style="grid-column:1/-1;font-size:13px;margin:0">{consent}</p><button class=btn type=submit',1)
    f.write_text(h); n+=1
sm=(D/'sitemap.xml').read_text()
if '/legal/' not in sm: (D/'sitemap.xml').write_text(sm.replace('</urlset>',f'<url><loc>{base}/legal/privacy/</loc></url><url><loc>{base}/legal/terms/</loc></url></urlset>'))
print('postbuild:',n,'pages')
