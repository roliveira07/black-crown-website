"""Builds the static site into docs/ (served by GitHub Pages). Run: python3 src/build.py"""
import json, html, pathlib
import seo  # titles and meta descriptions (data/seo.json)
import nav  # the menu every page shares
import quote_section  # the homepage quote and request form
R = pathlib.Path(__file__).resolve().parent.parent
co = json.load(open(R/'data/company.json')); pr = json.load(open(R/'data/prices.json')); ct = json.load(open(R/'data/content.json'))
e = html.escape
# .logo svg margin-left: -0.0571 x its width cancels the lock-up's built-in left margin, so the ink lines up with the content
# edge. 0.0571 = leftmost ink at x=70.0 of the SVG's 1226.4-unit viewBox (brand/logo/lockup-horizontal-ivory.svg, measured by
# rendering it in Chromium). tests/e2e/brand.spec.mjs measures the rendered ink itself, so a new lock-up file fails that test.
# Every font shorthand that takes its family from a var() is followed by the same family as a plain font-family longhand:
# a var() in a shorthand is only parsed once the value is substituted, and an engine that drops it there falls back to its
# default font. The longhand keeps the brand family in that case; where the shorthand works, the two say the same thing.
# html text-size-adjust 100%: mobile WebKit must not autosize text (iOS does in landscape; Playwright's iPhone WebKit
# autosized the long home pages and then reported an unstyled body in getComputedStyle).
BRAND_CSS = """:root{--bg:var(--bc-ivory);--fg:var(--bc-black);--accent:var(--bc-black);--muted:var(--bc-line);--display:var(--bc-font-display);--body:var(--bc-font-body)}
*{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{margin:0;background:var(--bc-ivory);color:var(--bc-black);font:400 16px/1.6 var(--bc-font-body);font-family:var(--bc-font-body);-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px}:focus-visible{outline:2px solid currentColor;outline-offset:3px}::selection{background:var(--bc-black);color:var(--bc-ivory)}
.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
.top{background-color:var(--bc-black);background-image:var(--bc-hero-dark);color:var(--bc-ivory);--fg:var(--bc-ivory);--accent:var(--bc-ivory);--muted:var(--bc-graphite-900)}.top>.wrap{position:relative}
header{display:flex;align-items:center;padding:16px 0;flex-wrap:wrap;gap:8px 24px}
.logo{display:block;line-height:0;padding:8px 0}.logo svg{--w:184px;display:block;width:var(--w);height:auto;margin-left:calc(var(--w) * -0.0571)}
/* Between pages the header stays put and the rest cross-fades; no motion for readers who ask for less. */
@view-transition{navigation:auto}header{view-transition-name:site-header}@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}}
.menu{display:flex;align-items:center;flex-wrap:wrap;gap:0 20px;margin-left:auto}@media(min-width:960px){header,.menu{flex-wrap:nowrap;white-space:nowrap}}
.skip{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.skip:focus{clip:auto;width:auto;height:auto;left:16px;top:16px;z-index:10;padding:12px 16px;background:var(--bc-ivory);color:var(--bc-black)}.menu a,.lang a{color:inherit;text-decoration:none;font:500 12px/16px var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;padding:14px 0;display:inline-block}
.menu a{min-width:44px}.lang{display:flex}.lang a{min-width:44px;text-align:center;padding:14px 4px}.menu a[aria-current],.lang a[aria-current]{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:6px}
.hero{position:relative;z-index:1;padding:56px 0 72px}.top{overflow:hidden}
/* Hero cars (data/company.json brand.cars; brand/cars/README.md). Depth: the V-Class sits behind, higher and to the right;
   the S-Class in front, lower and to the left. Widths 58% / 70% put the S-Class front wheel at least as large as the
   V-Class's on screen. From 1200px the slot is 450px wide and reaches 40px into the right gutter, keeping >= 64px clear
   of the hero text (56% of 1040 = 582px). Depth rules: brand/cars/README.md; checks: tests/e2e/cars.spec.mjs. */
.cars{position:absolute;right:20px;top:calc(50% + 34px);transform:translateY(-50%);width:min(34vw,440px);aspect-ratio:5/2;pointer-events:none}
.car{position:absolute;isolation:isolate;animation:bc-drive 1.4s cubic-bezier(.16,.84,.3,1) both}.car img{display:block;width:100%;height:auto}
.car::after{content:"";position:absolute;z-index:-1;left:4%;right:4%;bottom:-5%;height:14%;background:radial-gradient(closest-side,rgba(0,0,0,.7),rgba(0,0,0,0));filter:blur(6px)}
.car-v{width:58%;right:0;top:0}.car-s{width:70%;left:0;bottom:0;animation-delay:.25s}.top .wrap:has(.cars) h1{font-size:clamp(34px,4.2vw,50px)}
@media(min-width:1200px){.cars{right:-40px;width:450px}}
@keyframes bc-drive{from{transform:translateX(100vw)}to{transform:none}}@media(prefers-reduced-motion:reduce){.car{animation:none}}
@media(min-width:861px){.top .hero{max-width:680px}.top .hero .sub{max-width:600px}.top .wrap:has(.cars) .hero{max-width:min(600px,56%)}}@media(max-width:860px){.hero{padding-top:24px}.hero:has(+.cars){padding-bottom:8px}.cars{position:relative;right:auto;top:auto;transform:none;width:100%;max-width:360px;margin:8px 0 40px}}
.kicker{font:500 12px/1.5 var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase}
h1{font:400 clamp(34px,5.6vw,58px)/1.12 var(--bc-font-display);font-family:var(--bc-font-display);margin:14px 0 18px}h2{font:400 clamp(26px,3.6vw,38px)/1.2 var(--bc-font-display);font-family:var(--bc-font-display);margin:0 0 14px}
.sub{max-width:640px;font-size:18px;color:var(--bc-ink-muted)}.top .sub{color:inherit;opacity:.88}.btns{display:flex;gap:12px;flex-wrap:wrap;margin-top:28px}
.btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;min-height:48px;padding:12px 24px;border:1px solid var(--bc-black);border-radius:2px;background:var(--bc-black);color:var(--bc-ivory);text-decoration:none;font:500 13px/1.3 var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;cursor:pointer}
.btn.ghost{background:transparent;color:var(--bc-black)}.btn:focus-visible{outline-color:var(--bc-black)}.top .btn:focus-visible{outline-color:var(--bc-ivory)}.btn:disabled{opacity:.5;cursor:default}.top .btn{background:var(--bc-ivory);color:var(--bc-black);border-color:var(--bc-ivory)}.top .btn.ghost{background:transparent;color:var(--bc-ivory)}
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;border-bottom:1px solid var(--bc-line);padding:24px 0;font-size:14px}
section{padding:64px 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid var(--bc-line)}th{font:500 12px/1.4 var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;color:var(--bc-ink-muted)}td.n{text-align:right;white-space:nowrap}td.n small{display:block;color:var(--bc-ink-muted)}
.tw{overflow-x:auto}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px}.card{border:1px solid var(--bc-line);border-radius:2px;padding:24px}.card h3{font:500 18px/1.3 var(--bc-font-body);font-family:var(--bc-font-body);margin:0 0 8px}
details{border-bottom:1px solid var(--bc-line)}summary{cursor:pointer;font-weight:500;padding:12px 0;min-height:44px}details p{margin:0 0 16px}.crumb a{display:inline-block;padding:12px 0}
.card p>a:only-child,td>a,footer a,.alt a{display:inline-block;padding:10px 0;min-height:44px}footer a{padding:12px 0}
.hero.home{padding:20px 0 40px}.hero.home h1{margin:10px 0 12px}.hero.home .btns{margin-top:18px}
@media(max-width:959px){header{row-gap:0}.lang{margin-left:auto}.menu{order:1;width:100%;margin:0}}
@media(max-width:640px){.logo svg{--w:150px}.menu{gap:0 16px}}@media(max-width:389px){.menu{gap:0 8px}}@media(max-width:359px){header{column-gap:8px}.logo svg{--w:134px}.menu{gap:0 6px}.menu a{letter-spacing:.08em}}
@media(max-width:359px){th,td{padding-left:4px;padding-right:4px}th{letter-spacing:.04em}}
footer{padding:40px 0;font-size:13px;color:var(--bc-ink-muted);border-top:1px solid var(--bc-line)}
"""
# Site stylesheet: colours and fonts come only from the brand tokens (docs/brand/tokens.css, linked before this file).
CSS = BRAND_CSS + quote_section.CSS
def answer(a, link=None):
    """A homepage FAQ answer: (visible HTML, the same words as plain text for the structured data)."""
    if not link: return e(a), a
    path, text = link
    return f'{e(a)} <a href="{path}index.html">{e(text)}</a>.', f'{a} {text}.'
def page(L):
    c = ct[L]
    answers = [(item[0], *answer(*item[1:])) for item in c['faq'] + ([c['faq_eclass']] if quote_section.ECLASS else [])]
    faq = ''.join(f"<details><summary>{e(q)}</summary><p>{shown}</p></details>" for q, shown, _ in answers)
    why = ''.join(f"<div class=card><h3>{e(h)}</h3><p>{e(p)}</p></div>" for h, p in c['why'])
    trust = ''.join(f"<div>✓ {e(t)}</div>" for t in c['trust'])
    base = co['domain'].rstrip('/'); url = base + ('/' if L == 'en' else f'/{L}/')
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "LocalBusiness", "@id": base + "/#business", "name": co['name'], "url": base + "/", **({"telephone": co['phone']} if co['phone'] else {}), "email": co['email'],
         "areaServed": co['areas'], "knowsLanguage": ["en", "pt", "es"], "priceRange": "££", "openingHours": "Mo-Su 00:00-23:59"},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": text}} for q, _, text in answers]}]}
    alt = ''.join(f'<link rel="alternate" hreflang="{l}" href="{base + ("/" if l == "en" else f"/{l}/")}">' for l in co['languages'])
    pre = '' if L == 'en' else '../'
    return f"""<!doctype html><html lang="{L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{seo.head('/' if L == 'en' else f'/{L}/')}<link rel="canonical" href="{url}">{alt}
<link rel="stylesheet" href="{pre}styles.css"><script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="{pre}index.html"></a>{nav.menu(L, '/' if L == 'en' else f'/{L}/')}</header>
<div class="hero home"><div class=kicker>{e(c['hero_kicker'])}</div><h1>{e(c['hero'])}</h1><p class=sub>{e(c['hero_sub_eclass' if quote_section.ECLASS else 'hero_sub'])}</p>
<div class=btns><a class=btn href="#quote">{e(c['cta'])}</a></div></div>
{quote_section.section(L, co, pr)}
<div class=trust>{trust}</div>
<section id=cruise><h2>{e(c['cruise_h'])}</h2><p class=sub>{e(c['cruise_p'])}</p></section>
<section id=why><h2>{e(c['why_h'])}</h2><div class=cards>{why}</div></section>
<section id=faq><h2>{e(c['faq_h'])}</h2>{faq}</section>
<footer>© {co['name']} · {e(co.get('licence_local', {}).get(L, co['licence']))} · {e(c['footer'])} · <a href="mailto:{co['email']}">{co['email']}</a></footer></div>
</body></html>"""
def main():
    out = R/'docs'
    (out/'styles.css').write_text(CSS)
    for L in co['languages']:
        p = out/('index.html' if L == 'en' else f'{L}/index.html'); p.parent.mkdir(parents=True, exist_ok=True); p.write_text(page(L))
    base = co['domain'].rstrip('/')
    (out/'robots.txt').write_text(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n")
    (out/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(f'<url><loc>{base}/{"" if l=="en" else l+"/"}</loc></url>' for l in co['languages']) + '</urlset>')
    llms = [f"# {co['name']}", "", f"> Private Mercedes V-Class and S-Class chauffeur service in London. Licensed, insured, vetted chauffeurs. Bookings in English, Portuguese and Spanish; Portuguese- and Spanish-speaking chauffeurs on request.", "", "## Fixed prices (GBP, per vehicle, all-inclusive)"]
    llms += [f"- {r['name']['en']}: V-Class £{r['v']}, S-Class £{r['s']}" for r in pr['routes']]
    llms += ["", "## Booking", f"- Email: {co['email']}", "", "## Policies", "- 90 minutes free airport waiting; flight and ship tracking; meet & greet inside arrivals", "- Free cancellation >24 h; 50% 12-24 h; 100% <12 h or no-show"]
    (out/'llms.txt').write_text('\n'.join(llms) + '\n')
    (out/'.nojekyll').write_text('')
    print('built', [str(p.relative_to(R)) for p in out.rglob('*') if p.is_file()])
if __name__=='__main__': main()
