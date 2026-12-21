"""Builds the static site into docs/ (served by GitHub Pages). Run: python3 src/build.py"""
import json, html, pathlib
import seo  # titles and meta descriptions (data/seo.json)
import contact  # WhatsApp or email buttons (data/company.json)
R = pathlib.Path(__file__).resolve().parent.parent
co = json.load(open(R/'data/company.json')); pr = json.load(open(R/'data/prices.json')); ct = json.load(open(R/'data/content.json'))
e = html.escape; P = {r['id']: r for r in pr['routes']}
usd = lambda g: round(g * pr['usd_rate'])
fill = {'lhr_v': P['lhr']['v'], 'lhr_s': P['lhr']['s'], 'lhr_usd': usd(P['lhr']['v']), 'sou_v': P['sou']['v'], 'soulhr_v': P['sou-lhr']['v'], 'fab_v': P['fab']['v'], 'fab_s': P['fab']['s']}
EXTRA_STOP=15; NIGHT=20
# With no booking_endpoint the form opens WhatsApp, or the visitor's email app when there is no WhatsApp number: one labelled
# line per field, labels from content.json (lang and the honeypot are left out). Neither path ever says the request was sent.
# Booking form maxlength: the same caps as LIMITS in backend/Code.gs (backend/test/simulate.js checks they match).
FORM_MAX = {'name': 80, 'email': 120, 'phone': 30, 'from': 500, 'to': 500, 'pax': 80, 'flight': 40, 'notes': 500}
WA_LABELS = {'name': 'f_name', 'email': 'f_mail', 'phone': 'f_phone', 'date': 'f_date', 'time': 'f_time', 'from': 'f_from', 'to': 'f_to', 'pax': 'f_pax', 'flight': 'f_flight', 'vehicle': 'f_vehicle', 'notes': 'wa_notes'}
# .logo img margin-left: -0.0571 x its width cancels the lock-up's built-in left margin, so the ink lines up with the content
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
header{display:flex;justify-content:space-between;align-items:center;padding:16px 0;flex-wrap:wrap;gap:8px 24px}
.logo{display:block;line-height:0;padding:8px 0}.logo img{--w:184px;display:block;width:var(--w);height:auto;margin-left:calc(var(--w) * -0.0571)}
nav{display:flex;align-items:center;flex-wrap:wrap;gap:0 20px}@media(min-width:1024px){header,nav{flex-wrap:nowrap;white-space:nowrap}}
.skip{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.skip:focus{clip:auto;width:auto;height:auto;left:16px;top:16px;z-index:10;padding:12px 16px;background:var(--bc-ivory);color:var(--bc-black)}nav a,.lang a{color:inherit;text-decoration:none;font:500 12px/16px var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;padding:14px 0;display:inline-block}
.lang{display:flex}.lang a{min-width:44px;text-align:center;padding:14px 4px}.lang a[aria-current]{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:6px}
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
form{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:20px}label{display:flex;flex-direction:column;font-size:14px;gap:6px}input,select{min-height:48px;height:52px;padding:12px;border-radius:2px;border:1px solid var(--bc-ink-muted);background:transparent;color:var(--bc-black);font:inherit;font-size:16px}input[type=checkbox]{min-height:0;width:20px;height:20px;accent-color:var(--bc-black)}
@media(max-width:640px){nav>a{display:none}.logo img{--w:150px}}
.qbox{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-top:16px}.chk{flex-direction:row!important;align-items:center;gap:10px!important;min-height:44px}.qout{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:20px;padding:24px;border:1px solid var(--bc-black);border-radius:2px}.qlab{font:500 12px/1.5 var(--bc-font-body);font-family:var(--bc-font-body);letter-spacing:var(--bc-tracking-caps);text-transform:uppercase;color:var(--bc-ink-muted)}.qprice{font:400 44px/1.15 var(--bc-font-display);font-family:var(--bc-font-display)}.qusd{color:var(--bc-ink-muted);font-size:14px}.qnote{font-size:13px;color:var(--bc-ink-muted)}
footer{padding:40px 0;font-size:13px;color:var(--bc-ink-muted);border-top:1px solid var(--bc-line)}
"""
# Site stylesheet: colours and fonts come only from the brand tokens (docs/brand/tokens.css, linked before this file).
CSS = BRAND_CSS
def page(L):
    c = ct[L]; f = lambda s: s.format(**fill) if '{' in s else s
    rows = ''.join(f"<tr><td>{e(r['name'][L])}</td><td class=n>£{r['v']}<small>{c['usd']} ${usd(r['v'])}</small></td><td class=n>£{r['s']}<small>{c['usd']} ${usd(r['s'])}</small></td></tr>" for r in pr['routes'])
    faq = ''.join(f"<details><summary>{e(f(q))}</summary><p>{e(f(a))}</p></details>" for q, a in c['faq'])
    why = ''.join(f"<div class=card><h3>{e(h)}</h3><p>{e(p)}</p></div>" for h, p in c['why'])
    trust = ''.join(f"<div>✓ {e(t)}</div>" for t in c['trust'])
    base = co['domain'].rstrip('/'); url = base + ('/' if L == 'en' else f'/{L}/')
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "LocalBusiness", "@id": base + "/#business", "name": co['name'], "url": base + "/", **({"telephone": co['phone']} if co['phone'] else {}), "email": co['email'],
         "areaServed": co['areas'], "knowsLanguage": ["en", "pt", "es"], "priceRange": "££", "openingHours": "Mo-Su 00:00-23:59",
         "makesOffer": [{"@type": "Offer", "name": r['name']['en'], "priceCurrency": "GBP", "price": r['v'],
                         "itemOffered": {"@type": "Service", "name": r['name']['en'] + " (Mercedes V-Class)"}} for r in pr['routes']]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": f(q), "acceptedAnswer": {"@type": "Answer", "text": f(a)}} for q, a in c['faq']]}]}
    alt = ''.join(f'<link rel="alternate" hreflang="{l}" href="{base + ("/" if l == "en" else f"/{l}/")}">' for l in co['languages'])
    pre = '' if L == 'en' else '../'
    wa = contact.WA; mail = lambda s: s.replace('{email}', co['email'])
    by_email = not co.get('booking_endpoint') and not wa  # what the form does: post to the endpoint, open WhatsApp, or open an email
    f_phone, f_err = (c['f_phone_whatsapp'], c['f_err_whatsapp']) if wa else (c['f_phone'], mail(c['f_err_email']))
    labels = {k: c[f] for k, f in WA_LABELS.items()} | {'phone': f_phone}
    note = f'<p id=bfmail style="grid-column:1/-1;margin:0">{e(c["mail_note"])}</p>' if by_email else ''
    if wa: open_js = f"window.location.href='https://wa.me/{wa}?text='+encodeURIComponent(W.head+'\\n'+t.join('\\n'));"
    else: open_js = (f"window.location.href='mailto:{co['email']}?subject='+encodeURIComponent(W.head.replace(/:$/,''))+'&body='+encodeURIComponent(t.join('\\r\\n'));"
                     f"m.textContent={json.dumps(mail(c['mail_fallback']), ensure_ascii=False)};m.style.display='block';")
    return f"""<!doctype html><html lang="{L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{seo.head('/' if L == 'en' else f'/{L}/')}<link rel="canonical" href="{url}">{alt}
<link rel="stylesheet" href="{pre}styles.css"><script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="{pre}index.html"></a><nav><a href="#prices">{e(c['nav'][0])}</a><a href="airports/index.html">{e(c['nav_airports'])}</a><a href="cruise/index.html">{e(c['nav'][2])}</a><a href="events/index.html">{e(c['nav_events'])}</a><a href="#book">{e(c['nav'][5])}</a></nav></header>
<div class=hero><div class=kicker>{e(c['hero_kicker'])}</div><h1>{e(c['hero'])}</h1><p class=sub>{e(c['hero_sub'])}</p>
<div class=btns><a class=btn href="{contact.href()}">{e(contact.label(c['cta'], L))}</a><a class="btn ghost" href="#prices">{e(c['cta2'])}</a></div></div>
<div class=trust>{trust}</div>
<section id=prices><h2>{e(c['prices_h'])}</h2><p>{e(c['prices_sub'])}</p><div class=tw><table><tr><th>{e(c['col_route'])}</th><th>{e(c['col_v'])}</th><th>{e(c['col_s'])}</th></tr>{rows}</table></div></section>
<section id=quote><h2>{e(c['q_h'])}</h2><p>{e(c['q_sub'])}</p>
<div class=qbox><label>{e(c['q_route'])}<select id=qr>{''.join(f'<option value="{r["id"]}">{e(r["name"][L])}</option>' for r in pr['routes'])}</select></label>
<label>{e(c['q_vehicle'])}<select id=qv><option value=v>{e(c['q_v'])}</option><option value=s>{e(c['q_s'])}</option></select></label>
<label id=qhl hidden>{e(c['q_hours'])}<input id=qh type=number min=4 value=4></label>
<label>{e(c['q_stops'])}<input id=qs type=number min=0 max=5 value=0></label>
<label class=chk><input id=qt type=checkbox> {e(c['q_return'])}</label><label class=chk><input id=qn type=checkbox> {e(c['q_night'])}</label></div>
<div class=qout><div><div class=qlab>{e(c['q_total'])}</div><div id=qp class=qprice>£—</div><div id=qu class=qusd></div></div><button class=btn type=button id=qb>{e(c['q_book'])}</button></div>
<p class=qnote>{e(c['q_note'])}</p></section>
<script>(function(){{var P={json.dumps({r['id']:[r['v'],r['s']] for r in pr['routes']})},HR="hour",X={{stop:{EXTRA_STOP},night:{NIGHT}}},R={pr['usd_rate']},N={json.dumps({r['id']:r['name'][L] for r in pr['routes']},ensure_ascii=False)};
function g(i){{return document.getElementById(i)}}
function calc(){{var r=g('qr').value,v=g('qv').value=='v'?0:1,b=P[r][v],h=Math.max(4,parseInt(g('qh').value||4));g('qhl').hidden=(r!==HR);var nr=['hour','half','day','event'].indexOf(r)>=0;g('qt').disabled=nr;if(nr)g('qt').checked=false;g('qt').parentNode.style.opacity=nr?.4:1;
var t=(r===HR?b*h:b)*(g('qt').checked?2:1)+X.stop*Math.max(0,parseInt(g('qs').value||0))+(g('qn').checked?X.night*(g('qt').checked?2:1):0);
g('qp').textContent='£'+t;g('qu').textContent='≈ $'+Math.round(t*R);return t}}
['qr','qv','qh','qs','qt','qn'].forEach(function(i){{g(i).addEventListener('input',calc);g(i).addEventListener('change',calc)}});calc();
g('qb').addEventListener('click',function(){{var t=calc(),f=document.getElementById('bf');if(!f)return;
f.querySelector('[name=vehicle]').value=g('qv').value=='v'?'V-Class':'S-Class';
f.querySelector('[name=notes]').value={json.dumps(c['q_summary'])}+': '+N[g('qr').value]+(g('qt').checked?' (return)':'')+(g('qr').value===HR?' '+g('qh').value+'h':'')+(parseInt(g('qs').value)>0?', +'+g('qs').value+' stop(s)':'')+(g('qn').checked?', night':'')+' = £'+t;
document.getElementById('book').scrollIntoView({{behavior:'smooth'}});}});}})();</script>
<section id=cruise><h2>{e(c['cruise_h'])}</h2><p class=sub>{e(c['cruise_p'])}</p></section>
<section id=why><h2>{e(c['why_h'])}</h2><div class=cards>{why}</div></section>
<section id=faq><h2>{e(c['faq_h'])}</h2>{faq}</section>
<section id=book><h2>{e(c['book_h'])}</h2><p>{e(c['book_p'])}</p>
<form id=bf><label>{e(c['f_name'])}<input name=name required autocomplete=name maxlength={FORM_MAX['name']}></label><label>{e(c['f_mail'])}<input name=email type=email required autocomplete=email maxlength={FORM_MAX['email']} pattern="[^\\s@]+@[^\\s@]+\\.[^\\s@]+"></label><label>{e(f_phone)}<input name=phone type=tel autocomplete=tel maxlength={FORM_MAX['phone']}></label><label>{e(c['f_date'])}<input name=date type=date required></label><label>{e(c['f_time'])}<input name=time type=time required></label><label>{e(c['f_from'])}<input name=from required maxlength={FORM_MAX['from']}></label><label>{e(c['f_to'])}<input name=to required maxlength={FORM_MAX['to']}></label><label>{e(c['f_pax'])}<input name=pax maxlength={FORM_MAX['pax']}></label><label>{e(c['f_flight'])}<input name=flight maxlength={FORM_MAX['flight']}></label><label>{e(c['f_vehicle'])}<select name=vehicle><option value="V-Class">{e(c['q_v'])}</option><option value="S-Class">{e(c['q_s'])}</option></select></label><label>{e(c['f_notes'])}<input name=notes maxlength={FORM_MAX['notes']}></label><input name=website tabindex=-1 autocomplete=off style="position:absolute;left:-9999px" aria-hidden=true><input type=hidden name=lang value="{L}">
{note}<button class=btn type=submit{' aria-describedby=bfmail' if by_email else ''}>{e(c['mail_send'] if by_email else c['f_send'])}</button></form><p id=bfmsg role=status style="display:none"></p><p class=alt><a href="mailto:{co['email']}">{e(c['f_email'])}: {co['email']}</a></p></section>
<footer>© {co['name']} · {e(co.get('licence_local', {}).get(L, co['licence']))} · {e(c['footer'])}</footer></div>
<script>(function(){{var f=document.getElementById('bf'),m=document.getElementById('bfmsg'),ep="{co.get('booking_endpoint','')}";
f.addEventListener('submit',function(ev){{ev.preventDefault();var d=new FormData(f);
if(!ep){{var t=[],W={json.dumps(dict(head=c['wa_form'], **labels), ensure_ascii=False)};d.forEach(function(v,k){{if(!v||!W[k])return;var el=f.elements[k];if(el.tagName==='SELECT')v=el.options[el.selectedIndex].text;t.push(W[k]+': '+v)}});{open_js}return;}}
var b=f.querySelector('button');b.disabled=true;
fetch(ep,{{method:'POST',mode:'no-cors',body:new URLSearchParams(d)}}).then(function(){{f.style.display='none';m.textContent={json.dumps(c['f_ok'])};m.style.display='block';}})
.catch(function(){{b.disabled=false;m.textContent={json.dumps(f_err)};m.style.display='block';}});}});}})();</script>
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
    llms += ["", "## Booking", *([f"- WhatsApp: {contact.href()}"] if contact.WA else []), f"- Email: {co['email']}", "", "## Policies", "- 60 minutes free airport waiting; flight and ship tracking; meet & greet inside arrivals", "- Free cancellation >24 h; 50% 12-24 h; 100% <12 h or no-show"]
    (out/'llms.txt').write_text('\n'.join(llms) + '\n')
    (out/'.nojekyll').write_text('')
    print('built', [str(p.relative_to(R)) for p in out.rglob('*') if p.is_file()])
if __name__=='__main__': main()
