"""Cruise port landing pages -> docs/cruise/<port>/index.html. Run after build.py."""
import json, html, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build, contact, extras, nav, seo
R=build.R; co=build.co; pr=build.pr; P={r['id']:r for r in pr['routes']}; e=html.escape
usd=lambda g: int(g*pr['usd_rate']+0.5); base=co['domain'].rstrip('/')
PORTS=[
 dict(slug='southampton',name='Southampton',h1='Southampton cruise transfers to London & Heathrow',
  desc='Private Mercedes V-Class from any Southampton cruise terminal to central London or Heathrow. Fixed price from £{sou}, ship tracking, meet at the terminal, room for all your luggage.',
  intro='Southampton is the UK\'s main cruise homeport, about 80 miles from central London. Your chauffeur tracks your ship, waits at your terminal and loads every case, so you go straight from the gangway to your hotel or your flight.',
  terminals=['City Cruise Terminal (Berth 101, Western Docks)','Horizon Cruise Terminal (Berth 102, Western Docks)','Mayflower Cruise Terminal (Berth 106, Western Docks)','Ocean Cruise Terminal (Berth 46, Eastern Docks)','QEII Cruise Terminal (Berth 38/39, Eastern Docks)'],
  routes=[('sou','Southampton ↔ central London'),('sou-lhr','Southampton ↔ Heathrow'),('sou-tour','Southampton ↔ London via Stonehenge or Windsor (up to 2 h stop)')],
  time='About 2 hours to central London and 1 h 30 to Heathrow, depending on traffic.',
  faq=[('How much is a private transfer from Southampton cruise terminal to London?','A Mercedes V-Class from any Southampton cruise terminal to central London is £{sou} fixed (about ${sou_usd}), for up to 6 passengers and 7 large suitcases. An S-Class is £{sou_s}.',('Southampton to London: train, coach, shuttle or car','../southampton-to-london/index.html')),
       ('Can we go straight from the ship to Heathrow?','Yes. Southampton to Heathrow is £{soulhr} in a V-Class. We plan the pickup around your disembarkation time and your flight.',('Southampton to Heathrow: price and flight timing','../southampton-to-heathrow/index.html')),
       ('Can we stop at Stonehenge or Windsor Castle on the way?','Yes, on the way to central London: £{tour} in a V-Class, with up to 2 hours there. Windsor Castle is closed Tuesdays and Wednesdays (checked December 2026; confirm before you book); 2 hours is tight for it. Book castle or Stonehenge tickets ahead; they are not included. Other routes are quoted by email.'),
       ('Which terminal will you meet us at?','Any of the five: City, Horizon, Mayflower, Ocean or QEII. Send us your ship name and date and we check the terminal and track the ship.'),
       ('What if disembarkation is delayed?','We track the ship and adjust. Waiting at the port is included for normal disembarkation delays.')]),
 dict(slug='dover',name='Dover',h1='Dover cruise port transfers to London',
  desc='Private chauffeur from Dover cruise port to central London. Mercedes V-Class from £{dov}, fixed price, ship tracking.',
  intro='Dover\'s cruise terminals sit beneath the White Cliffs, about 75 miles from central London. We meet you at the terminal, load your luggage and drive you directly to your hotel, airport or next stop.',
  terminals=['Cruise Terminal 1 (the restored Dover Marine station, Western Docks)','Cruise Terminal 2 (Western Docks)','WD4 (port-of-call berth, no indoor terminal)'],
  routes=[('dov','Dover ↔ central London'),('dov-lhr','Dover ↔ Heathrow')],
  time='About 2 hours to central London, depending on traffic. Gatwick and Canterbury on request.',
  faq=[('How much is a private transfer from Dover cruise terminal to London?','A Mercedes V-Class from Dover to central London is £{dov} fixed (about ${dov_usd}), for up to 6 passengers and 7 large suitcases. An S-Class is £{dov_s}.'),
       ('Can you take us from Dover to Heathrow or Gatwick?','Yes. Dover to Heathrow is £{dovlhr} in a V-Class or £{dovlhr_s} in an S-Class. For Gatwick, send us your flight time and we reply with a fixed price.'),
       ('Which terminal will you meet us at?','Usually Cruise Terminal 1 or 2. Some port-of-call ships use berth WD4, which has no indoor terminal. Send us your ship name and date and we confirm where to meet.')]),
 dict(slug='tilbury',name='Tilbury',h1='London Tilbury cruise terminal transfers',
  desc='Private chauffeur from London International Cruise Terminal, Tilbury, to central London and the airports. Mercedes V-Class from £{til}, fixed price.',
  intro='Tilbury is on the Thames in Essex, about an hour from central London, depending on traffic. A private car means no train changes with your luggage.',
  terminals=['London International Cruise Terminal, Ferry Road, Tilbury'],
  routes=[('til','Tilbury ↔ central London'),('til-lhr','Tilbury ↔ Heathrow')],
  time='About 1 hour to central London, depending on traffic. Gatwick, Stansted and City Airport on request.',
  faq=[('How much is a private transfer from Tilbury cruise terminal to central London?','A Mercedes V-Class from Tilbury to central London is £{til} fixed (about ${til_usd}), for up to 6 passengers and 7 large suitcases. An S-Class is £{til_s}.'),
       ('Can you take us from Tilbury to an airport?','Yes. Tilbury to Heathrow is £{tillhr} in a V-Class or £{tillhr_s} in an S-Class. For Gatwick, Stansted or London City, send us your flight time for a fixed quote.')]),
]
# add tilbury/dover ids if missing
def rid(name):
    for r in pr['routes']:
        if r['name']['en'].lower().startswith(name): return r
P.setdefault('til',rid('tilbury')); P.setdefault('dov',P.get('dov') or rid('dover'))
F={'sou':P['sou']['v'],'sou_s':P['sou']['s'],'sou_usd':usd(P['sou']['v']),'soulhr':P['sou-lhr']['v'],'tour':P['sou-tour']['v'],
   'dov':P['dov']['v'],'dov_s':P['dov']['s'],'dov_usd':usd(P['dov']['v']),'til':P['til']['v'],'til_s':P['til']['s'],'til_usd':usd(P['til']['v']),
   'dovlhr':P['dov-lhr']['v'],'dovlhr_s':P['dov-lhr']['s'],'tillhr':P['til-lhr']['v'],'tillhr_s':P['til-lhr']['s']}
f=lambda s: s.format(**F)
EXTRA_CSS='.crumb{font-size:13px;opacity:.7;margin-top:8px}.crumb a{color:inherit}.list{columns:2;gap:24px}@media(max-width:640px){.list{columns:1}}.portnav{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}.portnav a{border:1px solid var(--muted);padding:8px 14px;border-radius:2px;min-height:44px;display:inline-flex;align-items:center;text-decoration:none;color:var(--fg);font-size:14px}'
GUIDE='<p class=alt><a href="../american-visitors/index.html">Guide for American cruise passengers</a></p>'
def page(p):
    url=f"{base}/cruise/{p['slug']}/"
    rows=''.join(f"<tr><td>{e(lbl)}</td><td class=n>£{P[i]['v']}<small>approx. ${usd(P[i]['v'])}</small></td><td class=n>£{P[i]['s']}<small>approx. ${usd(P[i]['s'])}</small></td></tr>" for i,lbl in p['routes'])
    # an answer may be followed by a link: (question, answer[, (text, address)])
    faq=''.join(f"<details><summary>{e(f(q))}</summary><p>{e(f(a))}</p>"+''.join(f'<p class=alt><a href="{to}">{e(t)}</a></p>' for t,to in more)+"</details>" for q,a,*more in p['faq'])
    ld={"@context":"https://schema.org","@graph":[
      {"@type":"Service","name":p['h1'],"provider":{"@id":base+"/#business","@type":"LocalBusiness","name":co['name']},"areaServed":[p['name'],"London"],
       "offers":[{"@type":"Offer","name":f"{lbl} (Mercedes {car})","price":P[i][k],"priceCurrency":"GBP"} for i,lbl in p['routes'] for k,car in (('v','V-Class'),('s','S-Class'))]},
      {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":f(q),"acceptedAnswer":{"@type":"Answer","text":f(a)}} for q,a,*_ in p['faq']]},
      {"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":base+"/"},{"@type":"ListItem","position":2,"name":"Cruise transfers","item":base+"/cruise/"},{"@type":"ListItem","position":3,"name":p['name'],"item":url}]}]}
    others=''.join(f'<a href="../{q["slug"]}/index.html">{q["name"]}</a>' for q in PORTS if q is not p)
    mark=co['brand'].get('mark','')
    msg=f"Cruise transfer request ({p['name']}):\nShip:\nDate:\nPassengers & suitcases:\nDestination:"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{seo.head('/cruise/'+p['slug']+'/')}<link rel="canonical" href="{url}">
<link rel="stylesheet" href="../../styles.css"><style>{EXTRA_CSS}</style><script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en', '/cruise/'+p['slug']+'/')}</header>
<div class=crumb><a href="../../index.html">Home</a> › <a href="../index.html">Cruise transfers</a> › {p['name']}</div>
<div class=hero><div class=kicker>Cruise transfers · {p['name']}</div><h1>{e(p['h1'])}</h1><p class=sub>{e(p['intro'])}</p>
<div class=btns><a class=btn href="{contact.href(msg)}">Get a fixed quote by email</a></div></div>
<div class=trust><div>✓ We track your ship</div><div>✓ Meet you at the terminal</div><div>✓ Room for 6 passengers and 7 large cases</div><div>✓ Fixed price, no surge</div></div>
<section><h2>Fixed prices from {p['name']}</h2><p>Per vehicle, not per person. Includes parking, waiting for normal disembarkation and help with luggage. {e(p['time'])}</p>
<div class=tw><table><tr><th>Journey</th><th>V-Class (up to 6)</th><th>S-Class (up to 3)</th></tr>{rows}</table></div><p>{e(extras.HUB["stops"]["en"])}</p></section>
<section><h2>{p['name']} cruise terminals we cover</h2><ul class=list>{''.join(f'<li>{e(t)}</li>' for t in p['terminals'])}</ul></section>
<section><h2>Questions cruise passengers ask</h2>{faq}</section>
<section id=book><h2>Book your transfer</h2><p>Send your ship name, date, number of passengers and suitcases, and where you are going. We reply with a fixed price.</p>
<p><a class=btn href="{contact.href(msg)}">Book by email</a></p>{contact.address()}
<div class=portnav>Other ports: {others}</div>{GUIDE}</section>
<footer>© {co['name']} · {e(co['licence'])} · {e(build.ct['en']['footer'])}</footer></div></body></html>"""
def hub():
    cards=''.join(f'<div class=card><h3>{q["name"]}</h3><p>{e(f(q["desc"]))}</p><p><a href="{q["slug"]}/index.html">See {q["name"]} prices →</a></p></div>' for q in PORTS)
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">{seo.head('/cruise/')}
<link rel="canonical" href="{base}/cruise/"><link rel="stylesheet" href="../styles.css"></head><body>
<div class=wrap><header><a class=logo href="../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en', '/cruise/')}</header>
<div class=hero><div class=kicker>Cruise transfers</div><h1>Ship to door, in London</h1><p class=sub>Private Mercedes V-Class transfers from the cruise ports serving London, with your ship tracked and your luggage handled.</p></div>
{extras.ports('en',[(q['slug']+'/index.html',q['name'],q['routes'][0][0]) for q in PORTS])}
<section><div class=cards>{cards}</div><p class=alt><a href="southampton-to-london/index.html">Southampton to London: train, coach, shuttle or car</a></p><p class=alt><a href="southampton-to-heathrow/index.html">Southampton to Heathrow</a></p><p class=alt><a href="american-visitors/index.html">Guide for American cruise passengers</a></p></section>{extras.questions('cruise','en')}<footer>© {co['name']} · {e(co['licence'])}</footer></div></body></html>"""
out=R/'docs'/'cruise'
for p in PORTS:
    d=out/p['slug']; d.mkdir(parents=True,exist_ok=True); (d/'index.html').write_text(page(p))
(out/'index.html').write_text(hub())
# sitemap + homepage link
sm=(R/'docs/sitemap.xml').read_text()
add=''.join(f'<url><loc>{base}/cruise/{s}</loc></url>' for s in ['']+[p['slug']+'/' for p in PORTS])
if '/cruise/' not in sm: (R/'docs/sitemap.xml').write_text(sm.replace('</urlset>',add+'</urlset>'))
for L in ['index.html']:
    h=(R/'docs'/L).read_text()
    if 'class="btn ghost" href="cruise/index.html"' not in h:
        h=h.replace('</p></section>\n<section id=why>','</p><p><a class="btn ghost" href="cruise/index.html">Southampton, Dover &amp; Tilbury prices →</a></p></section>\n<section id=why>',1)
        (R/'docs'/L).write_text(h)
llms=(R/'docs/llms.txt').read_text()
if 'Cruise pages' not in llms: (R/'docs/llms.txt').write_text(llms+'\n## Cruise pages\n'+''.join(f'- {p["h1"]}: {base}/cruise/{p["slug"]}/\n' for p in PORTS))
print('cruise pages:',[p['slug'] for p in PORTS])
