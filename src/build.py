"""Builds the static site into docs/ (served by GitHub Pages). Run: python3 src/build.py"""
import json, html, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
co = json.load(open(R/'data/company.json')); pr = json.load(open(R/'data/prices.json')); ct = json.load(open(R/'data/content.json'))
e = html.escape; P = {r['id']: r for r in pr['routes']}
usd = lambda g: round(g * pr['usd_rate'])
fill = {'lhr_v': P['lhr']['v'], 'lhr_s': P['lhr']['s'], 'lhr_usd': usd(P['lhr']['v']), 'sou_v': P['sou']['v'], 'soulhr_v': P['sou-lhr']['v'], 'fab_v': P['fab']['v'], 'fab_s': P['fab']['s']}
EXTRA_STOP=15; NIGHT=20
def css(b):
  return f""":root{{--bg:{b['bg']};--fg:{b['fg']};--accent:{b['accent']};--muted:{b['muted']};--display:'{b['display']}',Georgia,serif;--body:'{b['body']}',system-ui,sans-serif}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 var(--body)}}
a{{color:var(--accent)}}.wrap{{max-width:1080px;margin:0 auto;padding:0 20px}}
header{{display:flex;justify-content:space-between;align-items:center;padding:18px 0;flex-wrap:wrap;gap:12px}}
.logo{{font:700 18px var(--display);letter-spacing:4px;color:var(--fg);text-decoration:none;display:flex;align-items:center;gap:12px}}.logo svg{{width:44px;height:44px}}
nav a{{color:var(--fg);opacity:.8;text-decoration:none;margin-left:18px;font-size:14px}}.lang a{{margin-left:10px;font-size:13px}}
.hero{{padding:72px 0 56px}}.kicker{{color:var(--accent);letter-spacing:4px;font-size:12px;text-transform:uppercase}}
h1{{font:500 {"clamp(26px,4.2vw,46px)" if b["display"]=="Syncopate" else "clamp(36px,6vw,64px)"}/1.15 var(--display);margin:12px 0 16px}}h2{{font:500 {"clamp(22px,3vw,30px)" if b["display"]=="Syncopate" else "clamp(28px,4vw,40px)"}/1.2 var(--display);margin:0 0 12px}}
.sub{{max-width:640px;opacity:.85;font-size:18px}}.btns{{display:flex;gap:12px;flex-wrap:wrap;margin-top:28px}}
.btn{{display:inline-block;padding:14px 22px;border-radius:6px;background:var(--accent);color:#111;text-decoration:none;font-weight:600;min-height:44px}}.btn.ghost{{background:transparent;color:var(--fg);border:1px solid var(--accent)}}
.trust{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;border-top:1px solid var(--muted);border-bottom:1px solid var(--muted);padding:18px 0;font-size:14px}}
section{{padding:64px 0}}table{{width:100%;border-collapse:collapse}}th,td{{text-align:left;padding:12px 8px;border-bottom:1px solid var(--muted)}}th{{font-size:13px;opacity:.7;font-weight:500}}td.n{{text-align:right;white-space:nowrap}}td.n small{{display:block;opacity:.6}}
.tw{{overflow-x:auto}}.cards{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px}}.card{{border:1px solid var(--muted);border-radius:10px;padding:20px}}.card h3{{font:600 20px var(--display);margin:0 0 6px;color:var(--accent)}}
details{{border-bottom:1px solid var(--muted);padding:14px 0}}summary{{cursor:pointer;font-weight:600}}
form{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:20px}}label{{display:flex;flex-direction:column;font-size:14px;gap:6px}}input,select{{padding:12px;border-radius:6px;border:1px solid var(--muted);background:#151517;color:var(--fg);font:inherit}}
@media(max-width:640px){{nav>a{{display:none}}}}
.qbox{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-top:16px}}.chk{{flex-direction:row!important;align-items:center;gap:8px!important}}.qout{{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:20px;padding:20px;border:1px solid var(--accent);border-radius:10px}}.qlab{{font-size:13px;opacity:.7}}.qprice{{font:700 40px var(--display)}}.qusd{{opacity:.7;font-size:14px}}.qnote{{font-size:13px;opacity:.7}}
footer{{padding:40px 0;font-size:13px;opacity:.7;border-top:1px solid var(--muted)}}
"""
CSS = css(co['brand'])
def page(L, brand=None, mark=None, word='BLACK CROWN', fonts=None, inline=False):
    mark = co['brand'].get('mark','') if mark is None else mark; fonts = fonts or co['brand'].get('fonts')
    c = ct[L]; f = lambda s: s.format(**fill) if '{' in s else s
    rows = ''.join(f"<tr><td>{e(r['name'][L])}</td><td class=n>£{r['v']}<small>{c['usd']} ${usd(r['v'])}</small></td><td class=n>£{r['s']}<small>{c['usd']} ${usd(r['s'])}</small></td></tr>" for r in pr['routes'])
    faq = ''.join(f"<details><summary>{e(f(q))}</summary><p>{e(f(a))}</p></details>" for q, a in c['faq'])
    why = ''.join(f"<div class=card><h3>{e(h)}</h3><p>{e(p)}</p></div>" for h, p in c['why'])
    trust = ''.join(f"<div>✓ {e(t)}</div>" for t in c['trust'])
    base = co['domain'].rstrip('/'); url = base + ('/' if L == 'en' else f'/{L}/')
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "LocalBusiness", "@id": base + "/#business", "name": co['name'], "url": base + "/", "telephone": co['phone'], "email": co['email'],
         "areaServed": co['areas'], "knowsLanguage": ["en", "pt", "es"], "priceRange": "££", "openingHours": "Mo-Su 00:00-23:59",
         "makesOffer": [{"@type": "Offer", "name": r['name']['en'], "priceCurrency": "GBP", "price": r['v'],
                         "itemOffered": {"@type": "Service", "name": r['name']['en'] + " (Mercedes V-Class)"}} for r in pr['routes']]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": f(q), "acceptedAnswer": {"@type": "Answer", "text": f(a)}} for q, a in c['faq']]}]}
    alt = ''.join(f'<link rel="alternate" hreflang="{l}" href="{base + ("/" if l == "en" else f"/{l}/")}">' for l in co['languages'])
    pre = '' if L == 'en' else '../'
    wa = co['whatsapp']
    return f"""<!doctype html><html lang="{L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(c['title'])}</title><meta name="description" content="{e(c['desc'])}"><link rel="canonical" href="{url}">{alt}
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family={fonts or 'Cormorant+Garamond:wght@500;600'}&family=Inter:wght@400;600&display=swap" rel="stylesheet">
{('<style>'+css(brand)+'</style>') if inline else f'<link rel="stylesheet" href="{pre}styles.css">'}<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="{pre}index.html">{mark}<span>{word}</span></a><nav>{''.join(f'<a href="#{i}">{e(n)}</a>' for i, n in zip(['prices','quote','cruise','why','faq','book'], c['nav']))}<span class=lang><a href="{pre}index.html">EN</a><a href="{pre}pt/index.html">PT</a><a href="{pre}es/index.html">ES</a></span></nav></header>
<div class=hero><div class=kicker>{e(c['hero_kicker'])}</div><h1>{e(c['hero'])}</h1><p class=sub>{e(c['hero_sub'])}</p>
<div class=btns><a class=btn href="https://wa.me/{wa}">{e(c['cta'])}</a><a class="btn ghost" href="#prices">{e(c['cta2'])}</a></div></div>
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
<form id=bf><label>{e(c['f_name'])}<input name=name required autocomplete=name></label><label>{e(c['f_mail'])}<input name=email type=email required autocomplete=email></label><label>{e(c['f_phone'])}<input name=phone type=tel autocomplete=tel></label><label>{e(c['f_date'])}<input name=date type=date required></label><label>{e(c['f_time'])}<input name=time type=time required></label><label>{e(c['f_from'])}<input name=from required></label><label>{e(c['f_to'])}<input name=to required></label><label>{e(c['f_pax'])}<input name=pax></label><label>{e(c['f_flight'])}<input name=flight></label><label>{e(c['f_vehicle'])}<select name=vehicle><option>V-Class</option><option>S-Class</option></select></label><label>{e(c['f_notes'])}<input name=notes></label><input name=website tabindex=-1 autocomplete=off style="position:absolute;left:-9999px" aria-hidden=true><input type=hidden name=lang value="{L}">
<button class=btn type=submit>{e(c['f_send'])}</button></form><p id=bfmsg role=status style="display:none"></p><p><a href="mailto:{co['email']}">{e(c['f_email'])}: {co['email']}</a></p></section>
<footer>© {co['name']} · {e(co['licence'])} · {e(c['footer'])}</footer></div>
<script>(function(){{var f=document.getElementById('bf'),m=document.getElementById('bfmsg'),ep="{co.get('booking_endpoint','')}";
f.addEventListener('submit',function(ev){{ev.preventDefault();var d=new FormData(f);
if(!ep){{var t=[];d.forEach(function(v,k){{if(v&&k!=='lang'&&k!=='website')t.push(v)}});window.location.href='https://wa.me/{wa}?text='+encodeURIComponent('Booking request:\\n'+t.join('\\n'));return;}}
var b=f.querySelector('button');b.disabled=true;
fetch(ep,{{method:'POST',mode:'no-cors',body:new URLSearchParams(d)}}).then(function(){{f.style.display='none';m.textContent={json.dumps(c['f_ok'])};m.style.display='block';}})
.catch(function(){{b.disabled=false;m.textContent={json.dumps(c['f_err'])};m.style.display='block';}});}});}})();</script>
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
    llms += ["", "## Booking", f"- WhatsApp: https://wa.me/{co['whatsapp']}", f"- Email: {co['email']}", "", "## Policies", "- 60 minutes free airport waiting; flight and ship tracking; meet & greet inside arrivals", "- Free cancellation >24 h; 50% 12-24 h; 100% <12 h or no-show"]
    (out/'llms.txt').write_text('\n'.join(llms) + '\n')
    (out/'.nojekyll').write_text('')
    print('built', [str(p.relative_to(R)) for p in out.rglob('*') if p.is_file()])
if __name__=='__main__': main()
