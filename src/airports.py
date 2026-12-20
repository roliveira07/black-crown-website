"""Airport, rail and private-aviation landing pages -> docs/airports/<slug>/index.html"""
import json, html, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build
R=build.R; co=build.co; pr=build.pr; P={r['id']:r for r in pr['routes']}; e=html.escape
usd=lambda g: round(g*pr['usd_rate']); wa=co['whatsapp']; base=co['domain'].rstrip('/')
A=[
 dict(slug='heathrow',rid='lhr',name='Heathrow',kind='airport',h1='Heathrow chauffeur to central London',terminals='Terminals 2, 3, 4 and 5',time='about 45–75 minutes to central London',
  intro='The most-booked journey in London, done properly: your chauffeur tracks your flight, waits inside the arrivals hall with your name, and takes you straight to your hotel in a Mercedes with room for the whole family\'s luggage.'),
 dict(slug='gatwick',rid='lgw',name='Gatwick',kind='airport',h1='Gatwick chauffeur to central London',terminals='North and South Terminals',time='about 75–100 minutes to central London',
  intro='Gatwick is further out than most visitors expect. A fixed-price chauffeur means no train changes with heavy cases and no surprises on the meter.'),
 dict(slug='stansted',rid='stn',name='Stansted',kind='airport',h1='Stansted chauffeur to central London',terminals='the single passenger terminal',time='about 75–90 minutes to central London',
  intro='From Stansted\'s arrivals hall to your door, with your flight tracked and a fixed price agreed in advance.'),
 dict(slug='luton',rid='ltn',name='Luton',kind='airport',h1='Luton Airport chauffeur to central London',terminals='the passenger terminal',time='about 60–80 minutes to central London',
  intro='Luton chauffeur transfers with meet and greet in arrivals, flight tracking and a fixed price.'),
 dict(slug='london-city',rid='lcy',name='London City',kind='airport',h1='London City Airport chauffeur',terminals='the single terminal',time='about 25–40 minutes to the West End',
  intro='London City is built for business travellers in a hurry. Your chauffeur is waiting as you clear arrivals, so you are in the City or the West End within the hour.'),
 dict(slug='st-pancras',rid='stp',name='St Pancras',kind='rail',h1='St Pancras Eurostar chauffeur',terminals='the Eurostar arrivals hall',time='about 15–30 minutes to most central hotels',
  intro='Arriving on the Eurostar with luggage? Your chauffeur meets you at the Eurostar arrivals exit and takes you directly to your hotel.'),
 dict(slug='farnborough',rid='fab',name='Farnborough',kind='private',h1='Farnborough Airport chauffeur (private jets)',terminals='the business aviation terminal',time='about 60–80 minutes to central London',
  intro='Discreet, punctual ground transport for private-jet passengers at Farnborough. Your chauffeur is briefed on your tail number and arrival slot, and the car is waiting the moment you clear the terminal.'),
 dict(slug='biggin-hill',rid='bqh',name='Biggin Hill',kind='private',h1='London Biggin Hill chauffeur (private jets)',terminals='the business aviation terminal',time='about 50–70 minutes to central London',
  intro='Biggin Hill is the closest business airport to central London. We meet you at the terminal and drive you straight to the city, with complete discretion.'),
]
def faq(a):
    v,s=P[a['rid']]['v'],P[a['rid']]['s']
    q=[(f"How much is a chauffeur from {a['name']} to central London?",f"A Mercedes V-Class from {a['name']} to central London is £{v} fixed (about ${usd(v)}), for up to 6 passengers and 7 large cases. An S-Class for up to 3 is £{s}. Parking, drop-off charges, meet and greet and waiting time are included.")]
    if a['kind']=='airport':
        q+=[(f"Where will the chauffeur meet me at {a['name']}?",f"Inside the arrivals hall at {a['terminals']}, holding a sign with your name. We send you the chauffeur's name and mobile number the day before."),
            ("What happens if my flight is delayed?","We track your flight and adjust the pickup at no cost. You get 60 minutes of free waiting from the time you actually land."),
            ("How long does the journey take?",f"Usually {a['time']}, depending on traffic.")]
    elif a['kind']=='rail':
        q+=[("Where will the chauffeur meet me?","At the Eurostar arrivals exit, holding a sign with your name. We track your train."),("How long does the journey take?",f"Usually {a['time']}.")]
    else:
        q+=[("Can you meet us at the aircraft or the FBO?","We meet you at the business aviation terminal exit, or as the airport allows. Send us the tail number and arrival time and we coordinate with the handling agent."),
            ("Do you sign NDAs?","Yes. Discretion is standard, and we sign a non-disclosure agreement on request."),
            ("How long does the journey take?",f"Usually {a['time']}, depending on traffic.")]
    return q
def page(a):
    url=f"{base}/airports/{a['slug']}/"; r=P[a['rid']]; qs=faq(a)
    ld={"@context":"https://schema.org","@graph":[{"@type":"Service","name":a['h1'],"provider":{"@id":base+"/#business","@type":"LocalBusiness","name":co['name']},"areaServed":[a['name'],"London"],
        "offers":[{"@type":"Offer","name":r['name']['en']+' (Mercedes V-Class)',"price":r['v'],"priceCurrency":"GBP"},{"@type":"Offer","name":r['name']['en']+' (Mercedes S-Class)',"price":r['s'],"priceCurrency":"GBP"}]},
        {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":x}} for q,x in qs]}]}
    trust={'airport':['Flight tracking','Meet inside arrivals','60 min free waiting','Fixed price, no surge'],'rail':['Train tracking','Meet at Eurostar arrivals','Help with luggage','Fixed price'],'private':['Tail number and slot tracked','Discreet, NDA on request','Immaculate S-Class or V-Class','Fixed price']}[a['kind']]
    msg=f"Transfer request ({a['name']}):%0ADate %26 time:%0AFlight / train:%0APassengers %26 cases:%0ADestination:"
    others=''.join(f'<a href="../{o["slug"]}/index.html">{o["name"]}</a>' for o in A if o is not a)
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(a['h1'])} | Fixed price from £{r['v']} | {co['name']}</title><meta name="description" content="{e(a['h1'])}: Mercedes V-Class £{r['v']} or S-Class £{r['s']}, fixed and all-inclusive. {e(trust[0])}, {e(trust[1].lower())}.">
<link rel="canonical" href="{url}"><link rel="stylesheet" href="../../styles.css"><style>.crumb{{font-size:13px;opacity:.7;margin-top:8px}}.crumb a{{color:inherit}}.portnav{{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}}.portnav a{{border:1px solid var(--muted);padding:8px 14px;border-radius:2px;min-height:44px;display:inline-flex;align-items:center;text-decoration:none;color:var(--fg);font-size:14px}}</style>
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a><nav><a href="../../index.html#prices">Prices</a><a href="../../cruise/index.html">Cruise</a><a href="../../events/index.html">Events</a><a href="#book">Book</a></nav></header>
<div class=crumb><a href="../../index.html">Home</a> › <a href="../index.html">Airports</a> › {e(a['name'])}</div>
<div class=hero><div class=kicker>{e(a['name'])} · Fixed price</div><h1>{e(a['h1'])}</h1><p class=sub>{e(a['intro'])}</p>
<div class=btns><a class=btn href="https://wa.me/{wa}?text={msg}">Get a fixed quote on WhatsApp</a><a class="btn ghost" href="../../index.html#book">Book online</a></div></div>
<div class=trust>{''.join(f'<div>✓ {e(t)}</div>' for t in trust)}</div>
<section><h2>Fixed price</h2><div class=tw><table><tr><th>Journey</th><th>V-Class (up to 6)</th><th>S-Class (up to 3)</th></tr><tr><td>{e(r['name']['en'])}</td><td class=n>£{r['v']}<small>approx. ${usd(r['v'])}</small></td><td class=n>£{r['s']}<small>approx. ${usd(r['s'])}</small></td></tr></table></div>
<p>Per vehicle, all-inclusive. Other destinations, return journeys and hourly bookings: ask for a fixed quote.</p></section>
<section><h2>Questions</h2>{''.join(f'<details><summary>{e(q)}</summary><p>{e(x)}</p></details>' for q,x in qs)}</section>
<section id=book><h2>Book</h2><p>Send your date, time, flight or train number, passengers and luggage, and destination.</p><p><a class=btn href="https://wa.me/{wa}?text={msg}">Book on WhatsApp</a></p><p class=alt><a href="../../index.html#book">or use the booking form</a></p><div class=portnav>Other airports: {others}</div></section>
<footer>© {co['name']} · {e(co['licence'])} · Prices in GBP; USD approximate.</footer></div></body></html>"""
def hub():
    rows=''.join(f'<tr><td><a href="{a["slug"]}/index.html">{e(a["name"])}</a></td><td class=n>£{P[a["rid"]]["v"]}</td><td class=n>£{P[a["rid"]]["s"]}</td></tr>' for a in A)
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>London airport chauffeur prices | {co['name']}</title>
<meta name="description" content="Fixed chauffeur prices from Heathrow, Gatwick, Stansted, Luton, London City, St Pancras, Farnborough and Biggin Hill to central London. Mercedes V-Class and S-Class."><link rel="canonical" href="{base}/airports/"><link rel="stylesheet" href="../styles.css"></head><body>
<div class=wrap><header><a class=logo href="../index.html">{mark}<span>BLACK CROWN</span></a><nav><a href="../cruise/index.html">Cruise</a><a href="../events/index.html">Events</a></nav></header>
<div class=hero><div class=kicker>Airports, rail and private jets</div><h1>London airport chauffeur prices</h1><p class=sub>Fixed, all-inclusive prices to central London. Flight tracking and meet and greet as standard.</p></div>
<section><div class=tw><table><tr><th>From</th><th>V-Class (up to 6)</th><th>S-Class (up to 3)</th></tr>{rows}</table></div></section><footer>© {co['name']} · {e(co['licence'])}</footer></div></body></html>"""
out=R/'docs'/'airports'
for a in A: d=out/a['slug']; d.mkdir(parents=True,exist_ok=True); (d/'index.html').write_text(page(a))
(out/'index.html').write_text(hub())
sm=(R/'docs/sitemap.xml').read_text()
if '/airports/' not in sm: (R/'docs/sitemap.xml').write_text(sm.replace('</urlset>',''.join(f'<url><loc>{base}/airports/{s}</loc></url>' for s in ['']+[a['slug']+'/' for a in A])+'</urlset>'))
h=(R/'docs/index.html').read_text()
if 'airports/index.html' not in h: (R/'docs/index.html').write_text(h.replace('<a href="events/index.html">Events</a>','<a href="airports/index.html">Airports</a><a href="cruise/index.html">Cruise</a><a href="events/index.html">Events</a>',1))
ll=(R/'docs/llms.txt').read_text()
if 'Airport pages' not in ll: (R/'docs/llms.txt').write_text(ll+'\n## Airport pages\n'+''.join(f'- {a["h1"]}: {base}/airports/{a["slug"]}/\n' for a in A))
print('airports:',[a['slug'] for a in A])
