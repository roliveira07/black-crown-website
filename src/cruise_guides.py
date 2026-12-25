"""Three English guides for cruise passengers -> docs/cruise/<slug>/index.html. Run after cruise.py.
English only, so no language alternates. Facts were checked on 22 December 2026; each page cites its sources.
Amounts in the copy are placeholders filled from data/prices.json: {sou.v} a price, {usd(sou.v)} in dollars.
Links are written [label](address), our own pages as '/cruise/dover/'."""
import json, html, re, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build, contact, nav, seo
R = build.R; co = build.co; base = co['domain'].rstrip('/'); e = html.escape
LINK = re.compile(r'\[([^\]]+)\]\(([^)]+)\)')

def value(expr):
    m = re.fullmatch(r'usd\((.+)\)', expr)
    if m: return int(value(m.group(1)) * seo.PR['usd_rate'] + 0.5)  # half up, like the homepage quote
    return seo.value(expr)

def render(text):
    return re.sub(r'\{([^{}]+)\}', lambda m: str(value(m.group(1))), text)

def md(text):
    """The copy as HTML."""
    def link(m):
        label, to = m.groups()
        return f'<a href="{"../.." + to + "index.html" if to.startswith("/") else to}">{label}</a>'
    return LINK.sub(link, e(render(text)))

def plain(text):
    """The same words without the links, for the structured data."""
    return LINK.sub(r'\1', render(text))

def p(*texts):
    return ''.join(f'<p>{md(t)}</p>' for t in texts)

def items(texts, tag='ul'):
    return f'<{tag}>' + ''.join(f'<li>{md(t)}</li>' for t in texts) + f'</{tag}>'

def table(ident, head, rows, prices=False):
    """prices: every column after the first holds price cells, styled as on the other landing pages."""
    cells = ''.join('<tr>' + ''.join(f'<td{" class=n" if prices and i else ""}>{c}</td>' for i, c in enumerate(row)) + '</tr>' for row in rows)
    return f'<div class=tw><table id={ident}><tr>{"".join(f"<th>{e(h)}</th>" for h in head)}</tr>{cells}</table></div>'

def fare(expr):
    """A price cell, as on the other landing pages."""
    return md(f'£{{{expr}}}') + f'<small>{md(f"approx. ${{usd({expr})}}")}</small>'

def button(label, msg):
    return f'<p><a class=btn href="{contact.href(msg)}">{e(label)}</a></p>{contact.address()}'

def section(heading, body, ident=''):
    return f'<section{" id=" + ident if ident else ""}><h2>{md(heading)}</h2>{body}</section>'

PRINCESS = 'https://www.princess.com/faq/pre-cruise/flight-guideline-ports'
TERMS = '[booking terms](/legal/terms/)'
UPDATED = 'Princess may have updated its flight times since we read them, so check its page before you book.'
WAITING = ('We agree your pickup time from the disembarkation time your cruise line gives you, and track the ship. '
           f'Waiting time is set out in our {TERMS}.')

# ---------- Southampton to Heathrow
MSG_HEATHROW = ('Cruise transfer request (Southampton to Heathrow):\nShip:\nDate:\nTerminal (if you know it):\nFlight:\n'
                'Passengers & suitcases:')
HEATHROW = dict(
    slug='southampton-to-heathrow', crumb='Southampton to Heathrow',
    h1='Southampton to Heathrow transfer for cruise passengers', intro='',
    sections=[
        section('How much is a transfer from Southampton cruise terminal to Heathrow?',
                p('It is £{sou-lhr.v} per car (≈ ${usd(sou-lhr.v)}) in a Mercedes V-Class, for up to 6 passengers and 7 large cases. '
                  'An S-Class, for up to 3 passengers, is £{sou-lhr.s} (≈ ${usd(sou-lhr.s)}). The drive takes about 1 hour 30 minutes, '
                  'depending on traffic. The same price applies from Heathrow to your ship. Night journeys (23:00 to 05:00) carry a supplement.',
                  'You pay one price for the car, so the cost for each person falls as your group grows.',
                  'How it works:')
                + items(['Email us your ship, date, terminal if you know it, flight, passengers and cases.',
                         'We confirm the price and pickup time in writing.',
                         'We track your ship, meet you at your terminal and drive you to your Heathrow terminal.'], 'ol')
                + button('Email us your ship and flight', MSG_HEATHROW)),
        section('What time should I book my flight home?',
                p(f'[Princess Cruises advises]({PRINCESS}) an international flight from Heathrow no earlier than 7 hours after the ship '
                  'arrives in Southampton. For Gatwick, it advises 7 hours 30 minutes.',
                  'This is Princess\'s guide, not our promise. Check your own cruise line\'s advice before you book.')),
        section('Arriving on the day the ship sails',
                p('For an international flight into Heathrow, Princess advises landing at least 5 hours before the ship leaves. For Gatwick, '
                  'it advises 5 hours 30 minutes.',
                  'Send us your flight number. We track the flight and meet you inside arrivals. Check your line\'s latest boarding time too. '
                  'A flight the day before gives you more room for delays.')),
        section('What is included',
                items(['A fixed price per car, not per person',
                       'Parking, airport drop-off charges and Congestion Charge where they apply',
                       'Ship or flight tracking',
                       'Meet and greet, and help with luggage',
                       WAITING,
                       'Child seats, free if you ask when booking'])),
        section('Can we stop at Windsor or Stonehenge?',
                p("Yes. Email us and we'll quote a stop on the way to Heathrow.",
                  'If you are going to central London instead, we have a fixed price: £{sou-tour.v} in a V-Class (≈ ${usd(sou-tour.v)}) '
                  'or £{sou-tour.s} in an S-Class, with up to 2 hours at Stonehenge or Windsor. Entry tickets are not included.')),
    ],
    faq_h='Questions cruise passengers ask',
    faq=[('Is the price per person or for the whole car?',
          'For the whole car. A V-Class takes up to 6 passengers and an S-Class up to 3.'),
         ('What time will you pick us up at the port?',
          'Send us the disembarkation time your cruise line gives you and your flight time. We confirm your pickup time in writing.'),
         ('What if the ship is late?', WAITING),
         ('Will all our bags fit?',
          'A V-Class takes up to 7 large cases. If you have more, or anything unusual, tell us before we confirm.'),
         ('Which Southampton terminal will you meet us at?',
          'City, Horizon, Mayflower, Ocean or QEII, whichever your ship uses. Send us your ship name and date, and check the terminal '
          'on your cruise documents.'),
         ('Can I cancel?',
          'Cancellation is free more than 24 hours before pickup. It costs 50% from 12 to 24 hours, and the full fare under 12 hours '
          'or for a no-show.')],
    after=section('Book your transfer',
                  p(f'Email {co["email"]} with your ship, date, flight, passengers and suitcases. Your booking is confirmed when we '
                    'confirm it in writing.')
                  + button('Email us your ship and flight', MSG_HEATHROW), 'book'),
    links=['[Southampton cruise transfers](/cruise/southampton/)', '[Guide for American cruise passengers](/cruise/american-visitors/)',
           '[Heathrow to central London](/airports/heathrow/)', '[Booking terms](/legal/terms/)'],
    note=f'Facts checked 22 December 2026. {UPDATED} Flight guidance: [Princess Cruises]({PRINCESS}). Prices in GBP; USD approximate.',
    service=('sou-lhr', 'Southampton ↔ Heathrow', ['Southampton', 'Heathrow']),
)

# ---------- the guide for Americans
AMERICANS = dict(
    slug='american-visitors', crumb='Guide for American cruise passengers',
    h1='A guide for Americans cruising from England',
    intro='US citizens generally need a UK ETA before a visit of up to 6 months. You also need to know which port you sail from and '
          'how you will get there with your luggage. Here is each step.',
    sections=[
        section('Get your UK ETA',
                p('Apply on [GOV.UK](https://www.gov.uk/eta) or the official UK ETA app. It cost £20 in December 2026. It lasts 2 years, '
                  'or until your passport expires. A decision usually comes within a day, but can take up to 3 working days.')),
        section('Check your port',
                p('Your cruise documents name the port and terminal. Fixed prices to or from central London, per car:')
                + table('ports', ['Port', 'V-Class, up to 6', 'S-Class, up to 3'],
                        [(name, fare(f'{rid}.v'), fare(f'{rid}.s')) for name, rid in (('Southampton', 'sou'), ('Dover', 'dov'), ('Tilbury', 'til'))], prices=True)
                + p('Southampton to Heathrow is £{sou-lhr.v} (≈ ${usd(sou-lhr.v)}) in a V-Class, Dover to Heathrow £{dov-lhr.v} '
                    '(≈ ${usd(dov-lhr.v)}) and Tilbury to Heathrow £{til-lhr.v} (≈ ${usd(til-lhr.v)}). Other journeys are quoted by email. '
                    'Night journeys (23:00 to 05:00) carry a supplement. Dollar figures are approximate.',
                    'Dover has Cruise Terminals 1 and 2. It also has WD4, a port-of-call berth with no indoor terminal. Tilbury is about '
                    'an hour from central London, depending on traffic.')),
        section('Time your flights',
                p(f'[Princess Cruises advises]({PRINCESS}) these times for international flights at Heathrow:')
                + table('flights', ['Port', 'Flying home: leave after the ship arrives', 'Flying in: land before the ship leaves'],
                        [('Southampton', 'at least 7 hours', 'at least 5 hours'), ('Dover', 'at least 8 hours', 'at least 5 hours')])
                + p('This is Princess\'s guide, not our promise. Check your own line\'s advice.')),
        section('Luggage and car size',
                p('A Mercedes V-Class takes up to 6 passengers and 7 large cases. An S-Class takes up to 3 passengers. Tell us about '
                  'every case and any large item when you book.')),
        section('Child seats',
                p(f'Ask when you book, and give each child\'s age. We provide seats free. Our {TERMS} require a suitable child or booster '
                  'seat. A seat approved only in the US [cannot be used in the UK]'
                  '(https://www.which.co.uk/reviews/child-car-seats/article/child-car-seat-laws-uk-and-abroad). See the [UK rules]'
                  '(https://www.gov.uk/child-car-seats-the-rules/when-a-child-can-travel-without-a-car-seat).')),
        section('Stops on the way',
                p('From Southampton to central London you can stop at Windsor or Stonehenge: £{sou-tour.v} in a V-Class '
                  '(≈ ${usd(sou-tour.v)}), with up to 2 hours there. Tickets are not included.')
                + items(['[Windsor Castle](https://www.windsor.gov.uk/things-to-do/windsor-castle-p43983s) is closed on Tuesdays and '
                         'Wednesdays, and can close at short notice. Book tickets ahead. Two hours is tight, so plan a shorter visit.',
                         '[Stonehenge](https://www.english-heritage.org.uk/visit/places/stonehenge/plan-your-visit/questions-and-answers/): '
                         'book a timed ticket ahead.'])),
        section('How to book',
                p(f'Email {co["email"]} with:')
                + items(['ship name, cruise line, date and port', 'flight number and time', 'hotel or other address',
                         'passengers, cases and children\'s ages', 'any stop you want'])
                + p('We confirm the price and pickup time in writing.')
                + button('Email us your cruise details',
                         'Cruise transfer request:\nShip and cruise line:\nDate and port:\nFlight number and time:\nHotel or other address:\n'
                         'Passengers, cases and children\'s ages:\nStops:'), 'book'),
    ],
    faq_h='Questions Americans ask',
    faq=[('Do Americans need a visa or ETA for a cruise from England?',
          'US citizens generally need a UK ETA for a visit of up to 6 months. Apply on GOV.UK or the official app before you travel.'),
         ('Which London port does my cruise leave from?',
          'Check your cruise documents. A "London" cruise may name Southampton, Dover or Tilbury, and they are different places. '
          'Send us the port and ship name.'),
         ('Can I pay in US dollars?',
          'Our prices are in pounds. The dollar figures are a guide only. Your confirmation says how and when to pay.'),
         ('Do you meet us at the ship?',
          'We track your ship and meet you at your terminal. For a Dover call at WD4, where there is no indoor terminal, we agree the '
          'meeting point with you.'),
         ('Can we go sightseeing with our luggage?',
          'Yes. Southampton to London with a stop at Windsor or Stonehenge has a fixed price. For any other route or port, ask us for a quote.'),
         ('Should I book a flight for the day the cruise ends?',
          'You can. Princess advises at least 7 hours after arrival at Southampton, or 8 at Dover, for international flights from '
          'Heathrow. Check your own line.')],
    after='',
    links=['[Southampton to Heathrow](/cruise/southampton-to-heathrow/)',
           '[Southampton](/cruise/southampton/), [Dover](/cruise/dover/) and [Tilbury](/cruise/tilbury/) transfers',
           '[Heathrow](/airports/heathrow/) and [Gatwick](/airports/gatwick/) to central London'],
    note=f'Facts checked 22 December 2026. {UPDATED} Rules, fees and opening days change: use the links above. '
         'Prices in GBP; USD approximate.',
    service=None,
)
# ---------- Southampton to London, every way
TOOLKIT = 'https://www.londontoolkit.com/v1/travel/southampton_cruise_shuttles.htm'
SOUTHERN = 'https://www.southernrailway.com/journey/london-terminals-to-southampton'
MSG_LONDON = ('Cruise transfer request (Southampton to London):\nShip:\nDate:\nPassengers & suitcases:\nHotel or address:')
OPTIONS = dict(
    slug='southampton-to-london', crumb='Southampton to London',
    h1='How to get from Southampton cruise port to London',
    intro='Four common ways are train, coach, shared shuttle or private car. The coach is usually the cheapest. The train itself is the '
          'quickest, but it leaves from the city, not the ship. A private car goes from your terminal to your hotel door.',
    sections=[
        section('The four ways compared',
                table('ways', ['Way', 'Time', 'From and to'],
                      [('Train', 'from about 1 h 20, plus a taxi', 'Southampton Central to London Waterloo'),
                       ('National Express coach', 'about 2 hours at the fastest, plus a taxi', 'Southampton coach station to Victoria Coach Station'),
                       ('Shared cruise shuttle', 'leaves the port at 8:30am, London from about 10:30am', 'The port to one of three central hotels'),
                       ('Private car', 'about 2 hours, depending on traffic', 'Your terminal to your door')])
                + p(f'Train, coach and shuttle details come from [London Toolkit]({TOOLKIT}). Timetables change, so check before you book.')),
        section('When the train makes sense',
                p('You travel light and your hotel is near Waterloo. The station is not at the port: '
                  f'[a short taxi ride]({SOUTHERN}) links Southampton Central with the cruise terminals. The trains have no luggage car, so '
                  'you lift your own cases on and off. The quickest trains go to Waterloo. Those to Victoria take about an hour longer.')),
        section('When the coach makes sense',
                p('Price matters most and you have one or two medium cases each. You need a taxi from the ship to the coach station, and '
                  'another from Victoria Coach Station if your hotel is not close by. Extra luggage costs more.')),
        section('When a shared shuttle makes sense',
                p('Your ship docks early and you have one large case each. It leaves from the port at a set time and stops at set hotels, '
                  'not at your door.')),
        section('When a private car makes sense',
                p('You are a family or a group, you have a lot of luggage, or you want to go straight to your door. One Mercedes V-Class takes '
                  'up to 6 passengers and 7 large cases for £{sou.v} (≈ ${usd(sou.v)}). That is per car, so the cost for each person falls as '
                  'your group grows. For one or two people, the train or coach will cost less.',
                  'An S-Class, for up to 3 passengers, is £{sou.s} (≈ ${usd(sou.s)}). Night journeys (23:00 to 05:00) carry a supplement.')
                + button('Email us your ship and hotel', MSG_LONDON)),
    ],
    faq_h='Questions cruise passengers ask',
    faq=[('Can a private car collect us at the cruise terminal?',
          'Yes. Send us your ship and date, and we meet you at the terminal it uses: City, Horizon, Mayflower, Ocean or QEII.'),
         ('How far is Southampton from London?',
          'About 80 miles. By car it takes about 2 hours to central London, depending on traffic.'),
         ('Can we see Stonehenge or Windsor on the way?',
          'By private car, yes. Southampton to central London with up to 2 hours at Stonehenge or Windsor is £{sou-tour.v} in a V-Class '
          '(≈ ${usd(sou-tour.v)}). Entry tickets are not included. Windsor Castle is closed Tuesdays and Wednesdays (checked December 2026).'),
         ('We are flying home from Heathrow. Should we go through London?',
          'No need. We drive from Southampton straight to Heathrow for £{sou-lhr.v} in a V-Class (≈ ${usd(sou-lhr.v)}).'),
         ('Do these ways work in the other direction, London to the ship?',
          'Yes. Our fixed price is the same from central London to your cruise terminal. Check the outbound times for the train, coach '
          'and shuttle, because they differ.')],
    after='',
    links=['[Southampton cruise transfers and prices](/cruise/southampton/)', '[Southampton to Heathrow](/cruise/southampton-to-heathrow/)',
           '[Guide for American cruise passengers](/cruise/american-visitors/)', '[Booking terms](/legal/terms/)'],
    note=f'Facts checked 22 December 2026. Sources: [London Toolkit]({TOOLKIT}) and [Southern]({SOUTHERN}). Prices in GBP; USD approximate.',
    service=('sou', 'Southampton ↔ central London', ['Southampton', 'London']),
)
PAGES = [HEATHROW, AMERICANS, OPTIONS]

CSS = ('.crumb{font-size:13px;opacity:.7;margin-top:8px}.crumb a{color:inherit}'
       'ul.more{list-style:none;padding:0;margin:0}.more a{display:inline-block;padding:10px 0;min-height:44px}'
       '.note{font-size:13px;color:var(--bc-ink-muted)}.note a{display:inline-block;padding:10px 0}')

def structured_data(g, url):
    graph = []
    if g['service']:
        rid, label, areas = g['service']
        graph.append({"@type": "Service", "name": g['h1'], "provider": {"@id": base + "/#business", "@type": "LocalBusiness", "name": co['name']},
                      "areaServed": areas, "offers": [{"@type": "Offer", "name": f"{label}, Mercedes {car}", "price": value(f'{rid}.{key}'),
                                                       "priceCurrency": "GBP"} for car, key in (('V-Class', 'v'), ('S-Class', 's'))]})
    graph.append({"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": plain(a)}}
                                                    for q, a in g['faq']]})
    crumbs = [("Home", base + "/"), ("Cruise transfers", base + "/cruise/"), (g['crumb'], url)]
    graph.append({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": to}
                                                                 for i, (n, to) in enumerate(crumbs, 1)]})
    return {"@context": "https://schema.org", "@graph": graph}

def page(g):
    path = f"/cruise/{g['slug']}/"
    mark = co['brand'].get('mark', '')
    intro = f'<p class=sub>{md(g["intro"])}</p>' if g['intro'] else ''
    faq = ''.join(f'<details><summary>{e(q)}</summary><p>{md(a)}</p></details>' for q, a in g['faq'])
    links = ''.join(f'<li>{md(t)}</li>' for t in g['links'])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
{seo.head(path)}<link rel="canonical" href="{base}{path}">
<link rel="stylesheet" href="../../styles.css"><style>{CSS}</style><script type="application/ld+json">{json.dumps(structured_data(g, base + path), ensure_ascii=False)}</script></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en', path)}</header>
<div class=crumb><a href="../../index.html">Home</a> › <a href="../index.html">Cruise transfers</a> › {e(g['crumb'])}</div>
<div class=hero><div class=kicker>Cruise transfers</div><h1>{e(g['h1'])}</h1>{intro}</div>
{''.join(g['sections'])}
{section(g['faq_h'], faq, 'faq')}
{g['after']}<section><ul class=more>{links}</ul><p class=note>{md(g['note'])}</p></section>
<footer>© {co['name']} · {e(co['licence'])} · {e(build.ct['en']['footer'])}</footer></div></body></html>"""

for g in PAGES:
    d = R/'docs'/'cruise'/g['slug']; d.mkdir(parents=True, exist_ok=True); (d/'index.html').write_text(page(g))
sm = (R/'docs/sitemap.xml').read_text()
if PAGES[0]['slug'] not in sm:
    (R/'docs/sitemap.xml').write_text(sm.replace('</urlset>', ''.join(f'<url><loc>{base}/cruise/{g["slug"]}/</loc></url>' for g in PAGES) + '</urlset>'))
llms = (R/'docs/llms.txt').read_text()
if PAGES[0]['slug'] not in llms:
    (R/'docs/llms.txt').write_text(llms + '\n## Guides for American cruise passengers\n'
                                   + ''.join(f'- {g["h1"]}: {base}/cruise/{g["slug"]}/\n' for g in PAGES))
print('cruise guides:', [g['slug'] for g in PAGES])
