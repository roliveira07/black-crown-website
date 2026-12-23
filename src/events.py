"""Event package pages -> docs/events/<slug>/index.html. Run after build.py."""
import json, html, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build, contact, extras, nav, seo
R=build.R; co=build.co; pr=build.pr; P={r['id']:r for r in pr['routes']}; e=html.escape
usd=lambda g: int(g*pr['usd_rate']+0.5); base=co['domain'].rstrip('/')
EV,ES=P['event']['v'],P['event']['s']; HV,HS=P['half']['v'],P['half']['s']; DV,DS=P['day']['v'],P['day']['s']
EVENTS=[
 dict(slug='baftas',name='BAFTA Film Awards',dates='Sunday 21 February 2027',venue='London',
  intro='A chauffeur for BAFTA night: no hunting for a taxi in evening dress. We drop you as close to the venue as road closures allow and collect you when your evening ends.',
  incl=['Pickup from your London hotel or home','Drop-off as close to the venue as road closures allow','Chauffeur on standby during the ceremony','Collection afterwards, or on to dinner or a party'],
  tip='Only need part of the evening? Book by the hour from £{hour} an hour, minimum 4 hours.'),
 dict(slug='royal-ascot',name='Royal Ascot',dates='Tuesday 15 – Saturday 19 June 2027',venue='Ascot Racecourse, Berkshire',
  intro='Arrive at Royal Ascot without the train crowds or the car-park queue. Your chauffeur drops you at the gate, waits through the racing and has you on your way back to London while others are still looking for their car.',
  incl=['Pickup from your London hotel or home, any time in the morning','Drop-off and collection at the racecourse','Chauffeur waits on site all day','Chilled water, umbrellas and a garment bag for your outfit change','Return to London in the evening, or on to dinner'],
  tip='Gates open around 10:30. For the Royal Enclosure, leave central London by 10:00.'),
 dict(slug='wimbledon',name='Wimbledon',dates='Monday 28 June – Sunday 11 July 2027',venue='All England Lawn Tennis Club, London SW19',
  intro='Wimbledon in comfort: door-to-door from your hotel, with no Tube crowds on a summer afternoon and a cool car waiting when play ends, however late it runs.',
  incl=['Pickup from your London hotel','Drop-off as close to the gates as traffic rules allow','Chauffeur on standby nearby all day','Collection when play ends, even after a five-set match','Hourly booking available for a single session'],
  tip='For one session only, an hourly booking (from £{hour} per hour, minimum 4 hours) can cost less than the full event day.'),
 dict(slug='goodwood',name='Goodwood',dates='Members\' Meeting 10–11 April · Festival of Speed 15–18 July · Revival 17–19 September 2027',venue='Goodwood, Chichester, West Sussex',
  intro='Goodwood is about 65 miles from London. Spend the day at the Festival of Speed or the Revival, not in traffic on the A3 and A286: your chauffeur drives, parks and waits.',
  incl=['Pickup from London early morning','Drop-off at your enclosure or car park','Chauffeur waits on site all day','Room to change into Revival period dress','Return to London in the evening'],
  tip='Book early for the Festival of Speed: roads around Goodwood are busiest Friday to Sunday.'),
 dict(slug='silverstone',name='British Grand Prix, Silverstone',dates='Friday 2 – Sunday 4 July 2027',venue='Silverstone Circuit, Northamptonshire',
  intro='Silverstone draws record crowds on Grand Prix weekend. A chauffeur from London means no queuing for car parks, no driving home tired, and a car that\'s ready when you are.',
  incl=['Pickup from London early morning','Drop-off at your gate or hospitality entrance','Chauffeur waits for the day','Return to London after the race or the evening concert','Multi-day bookings for the whole weekend'],
  tip='Traffic peaks on race day: we plan a very early departure and a timed exit.'),
 dict(slug='weddings',name='Weddings',dates='Any date, all year',venue='London and the Home Counties',
  intro='A Mercedes V-Class for the wedding party, or an S-Class for the couple. Immaculately presented, on time to the minute, and a calm chauffeur on the most important day.',
  incl=['Bride or groom to the ceremony','Couple from ceremony to reception','Guest shuttles in the V-Class (up to 6 per trip)','Ribbons on request','Half-day or full-day booking'],
  tip='Half day £{half} or full day £{day} in a V-Class (S-Class £{half_s} / £{day_s}). Book 3 months ahead for summer Saturdays.'),
]
HR,HRS=P['hour']['v'],P['hour']['s']
BYHOUR=f'Event days are charged by the hour, with a 10-hour minimum: £{HR} an hour in a V-Class (£{EV}) and £{HRS} an hour in an S-Class (£{ES}). Each extra hour is charged at the same rate. Tours, days out and shorter visits are by the hour too, with a 4-hour minimum.'
F={'hour':P['hour']['v'],'half':HV,'day':DV,'half_s':HS,'day_s':DS}
def price_rows(ev):
    if ev['slug']=='weddings': rows=[('Half day (5 hours)',HV,HS),('Full day (10 hours)',DV,DS)]
    else: rows=[(f'{ev["name"]} event day, from London (10 hours)',EV,ES)]
    return ''.join(f'<tr><td>{e(l)}</td><td class=n>£{v}<small>approx. ${usd(v)}</small></td><td class=n>£{s}<small>approx. ${usd(s)}</small></td></tr>' for l,v,s in rows), rows
def page(ev):
    url=f"{base}/events/{ev['slug']}/"; rows,raw=price_rows(ev)
    q1=f"How much is a chauffeur for {ev['name']}?"; a1=(f"A Mercedes V-Class for the {ev['name']} day from London is £{EV} for 10 hours (about ${usd(EV)}), including waiting all day and parking logistics, then £{HR} for each extra hour. An S-Class is £{ES}, then £{HRS} an hour." if ev['slug']!='weddings' else f"Half day £{HV} or full day £{DV} in a Mercedes V-Class; S-Class £{HS} / £{DS}. Fixed prices, chauffeur included.")
    q2=f"When is {ev['name']} 2027?" if ev['slug']!='weddings' else "How far ahead should we book a wedding car?"
    a2=f"{ev['name']} 2027: {ev['dates']}, {'in' if ev['venue']=='London' else 'at'} {ev['venue']}." if ev['slug']!='weddings' else "Three months ahead for summer Saturdays; earlier dates are usually fine with a few weeks' notice."
    faq=[(q1,a1),(q2,a2)]
    ld={"@context":"https://schema.org","@graph":[
      {"@type":"Service","name":f"Chauffeur for {ev['name']}","provider":{"@id":base+"/#business","@type":"LocalBusiness","name":co['name']},"areaServed":"London",
       "offers":[{"@type":"Offer","name":f"{l} (Mercedes {car})","price":x,"priceCurrency":"GBP"} for l,v,s in raw for x,car in ((v,'V-Class'),(s,'S-Class'))]},
      {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in faq]}]}
    msg=f"Event booking request ({ev['name']}):\nDate:\nPickup:\nPassengers:"
    others=''.join(f'<a href="../{o["slug"]}/index.html">{o["name"]}</a>' for o in EVENTS if o is not ev)
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{seo.head('/events/'+ev['slug']+'/')}
<link rel="canonical" href="{url}"><link rel="stylesheet" href="../../styles.css"><style>.crumb{{font-size:13px;opacity:.7;margin-top:8px}}.crumb a{{color:inherit}}.portnav{{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}}.portnav a{{border:1px solid var(--muted);padding:8px 14px;border-radius:2px;min-height:44px;display:inline-flex;align-items:center;text-decoration:none;color:var(--fg);font-size:14px}}</style>
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en', '/events/'+ev['slug']+'/')}</header>
<div class=crumb><a href="../../index.html">Home</a> › <a href="../index.html">Events</a> › {e(ev['name'])}</div>
<div class=hero><div class=kicker>{e(ev['dates'])}</div><h1>Chauffeur for {e(ev['name'])}</h1><p class=sub>{e(ev['intro'])}</p>
<div class=btns><a class=btn href="{contact.href(msg)}">Reserve your date by email</a></div></div>
<section><h2>Price</h2><div class=tw><table><tr><th>Package</th><th>V-Class (up to 6)</th><th>S-Class (up to 3)</th></tr>{rows}</table></div>{'' if ev['slug']=='weddings' else f'<p>{e(BYHOUR)}</p>'}<p>{e(ev['tip'].format(**F))}</p></section>
<section><h2>What's included</h2><ul>{''.join(f'<li>{e(i)}</li>' for i in ev['incl'])}</ul><p>Venue: {e(ev['venue'])}.</p></section>
<section><h2>Questions</h2>{''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q,a in faq)}</section>
<section id=book><h2>Reserve your date</h2><p>Event days book up early. Send your date, pickup address and number of passengers and we confirm the price.</p>
<p><a class=btn href="{contact.href(msg)}">Book by email</a></p>{contact.address()}<div class=portnav>Other events: {others}</div></section>
<footer>© {co['name']} · {e(co['licence'])} · {e(build.ct['en']['footer'])} · Event entry tickets not included</footer></div></body></html>"""
def hub():
    cards=''.join(f'<div class=card><h3>{e(o["name"])}</h3><p>{e(o["dates"])}</p><p><a href="{o["slug"]}/index.html">Details and price →</a></p></div>' for o in EVENTS)
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">{seo.head('/events/')}<link rel="canonical" href="{base}/events/">
<link rel="stylesheet" href="../styles.css"></head><body>
<div class=wrap><header><a class=logo href="../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en', '/events/')}</header>
<div class=hero><div class=kicker>Events 2027</div><h1>The British season, chauffeured</h1><p class=sub>A Mercedes and a chauffeur for the whole day: dropped at the gate, collected when you are ready. Event days by the hour: £{HR} in a V-Class, 10 hours minimum (£{EV}).</p></div>
<section><div class=cards>{cards}</div></section>{extras.questions('events','en')}<footer>© {co['name']} · {e(co['licence'])}</footer></div></body></html>"""
out=R/'docs'/'events'
for ev in EVENTS:
    d=out/ev['slug']; d.mkdir(parents=True,exist_ok=True); (d/'index.html').write_text(page(ev))
(out/'index.html').write_text(hub())
sm=(R/'docs/sitemap.xml').read_text()
if '/events/' not in sm: (R/'docs/sitemap.xml').write_text(sm.replace('</urlset>',''.join(f'<url><loc>{base}/events/{s}</loc></url>' for s in ['']+[x['slug']+'/' for x in EVENTS])+'</urlset>'))
ll=(R/'docs/llms.txt').read_text()
if 'Event pages' not in ll: (R/'docs/llms.txt').write_text(ll+'\n## Event pages (2027)\n'+''.join(f'- {x["name"]} ({x["dates"]}): {base}/events/{x["slug"]}/\n' for x in EVENTS))
print('events:',[x['slug'] for x in EVENTS])
