"""Event package pages -> docs/events/<slug>/index.html. Run after build.py."""
import json, html, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build
R=build.R; co=build.co; pr=build.pr; P={r['id']:r for r in pr['routes']}; e=html.escape
usd=lambda g: round(g*pr['usd_rate']); wa=co['whatsapp']; base=co['domain'].rstrip('/')
EV,ES=P['event']['v'],P['event']['s']; HV,HS=P['half']['v'],P['half']['s']; DV,DS=P['day']['v'],P['day']['s']
EVENTS=[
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
F={'hour':P['hour']['v'],'half':HV,'day':DV,'half_s':HS,'day_s':DS}
def price_rows(ev):
    if ev['slug']=='weddings': rows=[('Half day (5 hours)',HV,HS),('Full day (10 hours)',DV,DS)]
    else: rows=[(f'{ev["name"]} event day, from London',EV,ES)]
    return ''.join(f'<tr><td>{e(l)}</td><td class=n>£{v}<small>approx. ${usd(v)}</small></td><td class=n>£{s}<small>approx. ${usd(s)}</small></td></tr>' for l,v,s in rows), rows
def page(ev):
    url=f"{base}/events/{ev['slug']}/"; rows,raw=price_rows(ev)
    q1=f"How much is a chauffeur for {ev['name']}?"; a1=(f"A Mercedes V-Class for the {ev['name']} day from London is £{EV} fixed (about ${usd(EV)}), including waiting all day and parking logistics. An S-Class is £{ES}." if ev['slug']!='weddings' else f"Half day £{HV} or full day £{DV} in a Mercedes V-Class; S-Class £{HS} / £{DS}. Fixed prices, chauffeur included.")
    q2=f"When is {ev['name']} 2027?" if ev['slug']!='weddings' else "How far ahead should we book a wedding car?"
    a2=f"{ev['name']} 2027: {ev['dates']}, at {ev['venue']}." if ev['slug']!='weddings' else "Three months ahead for summer Saturdays; earlier dates are usually fine with a few weeks' notice."
    faq=[(q1,a1),(q2,a2)]
    ld={"@context":"https://schema.org","@graph":[
      {"@type":"Service","name":f"Chauffeur for {ev['name']}","provider":{"@id":base+"/#business","@type":"LocalBusiness","name":co['name']},"areaServed":"London",
       "offers":[{"@type":"Offer","name":l,"price":v,"priceCurrency":"GBP"} for l,v,s in raw]},
      {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in faq]}]}
    msg=f"Event booking request ({ev['name']}):%0ADate:%0APickup:%0APassengers:"
    others=''.join(f'<a href="../{o["slug"]}/index.html">{o["name"]}</a>' for o in EVENTS if o is not ev)
    mark=co['brand'].get('mark',''); fonts=co['brand'].get('fonts')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chauffeur for {e(ev['name'])} 2027 | {co['name']}</title><meta name="description" content="Private Mercedes chauffeur from London for {e(ev['name'])} 2027 ({e(ev['dates'])}). Fixed price, chauffeur waits all day.">
<link rel="canonical" href="{url}"><link href="https://fonts.googleapis.com/css2?family={fonts}&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../../styles.css"><style>.crumb{{font-size:13px;opacity:.7;margin-top:8px}}.crumb a{{color:inherit}}.portnav{{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}}.portnav a{{border:1px solid var(--muted);padding:8px 14px;border-radius:999px;text-decoration:none;color:var(--fg);font-size:14px}}</style>
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a><nav><a href="../../index.html#prices">Prices</a><a href="../../cruise/index.html">Cruise</a><a href="#book">Book</a></nav></header>
<div class=crumb><a href="../../index.html">Home</a> › <a href="../index.html">Events</a> › {e(ev['name'])}</div>
<div class=hero><div class=kicker>{e(ev['dates'])}</div><h1>Chauffeur for {e(ev['name'])}</h1><p class=sub>{e(ev['intro'])}</p>
<div class=btns><a class=btn href="https://wa.me/{wa}?text={msg}">Reserve your date on WhatsApp</a></div></div>
<section><h2>Fixed price</h2><div class=tw><table><tr><th>Package</th><th>V-Class (up to 6)</th><th>S-Class (up to 3)</th></tr>{rows}</table></div><p>{e(ev['tip'].format(**F))}</p></section>
<section><h2>What's included</h2><ul>{''.join(f'<li>{e(i)}</li>' for i in ev['incl'])}</ul><p>Venue: {e(ev['venue'])}.</p></section>
<section><h2>Questions</h2>{''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q,a in faq)}</section>
<section id=book><h2>Reserve your date</h2><p>Event days book up early. Send your date, pickup address and number of passengers and we confirm a fixed price.</p>
<p><a class=btn href="https://wa.me/{wa}?text={msg}">Book on WhatsApp</a> &nbsp; <a href="mailto:{co['email']}">or email {co['email']}</a></p><div class=portnav>Other events: {others}</div></section>
<footer>© {co['name']} · {e(co['licence'])} · Prices in GBP; USD approximate. Event entry tickets not included.</footer></div></body></html>"""
def hub():
    cards=''.join(f'<div class=card><h3>{e(o["name"])}</h3><p>{e(o["dates"])}</p><p><a href="{o["slug"]}/index.html">Details and price →</a></p></div>' for o in EVENTS)
    mark=co['brand'].get('mark',''); fonts=co['brand'].get('fonts')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Event chauffeur 2027: Ascot, Wimbledon, Goodwood, Silverstone | {co['name']}</title>
<meta name="description" content="Private Mercedes chauffeur from London for Royal Ascot, Wimbledon, Goodwood, the British Grand Prix and weddings in 2027. Event day from £{EV}."><link rel="canonical" href="{base}/events/">
<link href="https://fonts.googleapis.com/css2?family={fonts}&family=Inter:wght@400;600&display=swap" rel="stylesheet"><link rel="stylesheet" href="../styles.css"></head><body>
<div class=wrap><header><a class=logo href="../index.html">{mark}<span>BLACK CROWN</span></a><nav><a href="../index.html#prices">Prices</a><a href="../cruise/index.html">Cruise</a></nav></header>
<div class=hero><div class=kicker>Events 2027</div><h1>The British summer, chauffeured</h1><p class=sub>A Mercedes and a chauffeur for the whole day: dropped at the gate, collected when you are ready. Event day from £{EV} in a V-Class.</p></div>
<section><div class=cards>{cards}</div></section><footer>© {co['name']} · {e(co['licence'])}</footer></div></body></html>"""
out=R/'docs'/'events'
for ev in EVENTS:
    d=out/ev['slug']; d.mkdir(parents=True,exist_ok=True); (d/'index.html').write_text(page(ev))
(out/'index.html').write_text(hub())
sm=(R/'docs/sitemap.xml').read_text()
if '/events/' not in sm: (R/'docs/sitemap.xml').write_text(sm.replace('</urlset>',''.join(f'<url><loc>{base}/events/{s}</loc></url>' for s in ['']+[x['slug']+'/' for x in EVENTS])+'</urlset>'))
h=(R/'docs/index.html').read_text()
if 'events/index.html' not in h:
    h=h.replace('<a href="#why">','<a href="events/index.html">Events</a><a href="#why">',1); (R/'docs/index.html').write_text(h)
ll=(R/'docs/llms.txt').read_text()
if 'Event pages' not in ll: (R/'docs/llms.txt').write_text(ll+'\n## Event pages (2027)\n'+''.join(f'- {x["name"]} ({x["dates"]}): {base}/events/{x["slug"]}/\n' for x in EVENTS))
print('events:',[x['slug'] for x in EVENTS])
