"""Privacy notice + booking terms -> docs/legal/{privacy,terms}/index.html"""
import pathlib, sys, html
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build, nav, seo
R=build.R; co=build.co; e=html.escape
NAME=co['name']; EMAIL=co['email']; LIC=co['licence']
LIC_MID=LIC[:1].lower()+LIC[1:]  # mid-sentence: lower-case the first letter only (keeps "Hertsmere Borough Council")
REG=co['registered']  # a limited company's website has to show these
COMPANY=f"<p>This website belongs to {e(REG['name'])}, registered in {e(REG['place'])}, company number {e(REG['number'])}. Registered office: {e(REG['office'])}.</p>"
# Visitors reach us by email only, but the notice says that Meta handles WhatsApp messages: we do message clients there.
# Its last line says what the booking form really does.
FORM_USE=('The booking form sends your details only to our booking system.' if co.get('booking_endpoint') else
 'The booking form opens your own email app with your details filled in; they reach us when you send that email.')
PRIVACY=f"""<h1>Privacy notice</h1><p class=sub>Last updated 22 December 2026. This notice explains what personal information {NAME} collects when you book or enquire, why, and your rights.</p>
<h2>Who we are</h2><p>{NAME} is run by Rui Oliveira, a {e(LIC_MID)}. We are the controller of your personal information. Contact us about anything in this notice at <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
<h2>What we collect</h2><ul><li>Your name, email address and phone number</li><li>Journey details: dates, times, pickup and drop-off addresses, flight or ship numbers, number of passengers and luggage</li><li>Anything you tell us in notes, such as a child seat or accessibility need</li><li>Payment and invoice records (card payments are processed by our payment provider; we never see or store full card numbers)</li><li>Messages you send us</li></ul>
<h2>Why we use it, and our lawful basis</h2><table><tr><th>Purpose</th><th>Lawful basis</th></tr>
<tr><td>Quoting, confirming and carrying out your journey; sending confirmations, reminders and chauffeur details</td><td>Contract: we need it to provide the service you ask for</td></tr>
<tr><td>Invoicing and keeping accounts</td><td>Legal obligation (tax and accounting law)</td></tr>
<tr><td>Licensing and safety records required of a private hire operator</td><td>Legal obligation</td></tr>
<tr><td>One email after your trip asking for a review</td><td>Legitimate interests. You can opt out at any time by replying "stop"</td></tr></table>
<p>We do not sell your information, and we do not send marketing newsletters.</p>
<h2>Who we share it with</h2><ul><li>The chauffeur carrying out your journey, including vetted partner chauffeurs when we use one, who receive only what they need for your trip</li><li>Service providers that host our email, booking sheet, messages and invoices: Google (Gmail and Google Sheets), Invoice2go and our card payment provider</li><li>Cloudflare, which forwards email sent to our address to our Gmail inbox, and GitHub, which hosts this website and logs visitors' IP addresses for security</li><li>If we message each other on WhatsApp, Meta processes your number and our messages to deliver them</li><li>Our accountant, and authorities such as HMRC or the licensing council when the law requires it</li></ul>
<p>Some of these providers store data outside the UK, including in the United States. They do so under safeguards recognised by UK law, such as the UK–US Data Bridge or the UK International Data Transfer Agreement.</p>
<h2>How long we keep it</h2><p>Booking and invoice records are kept for 6 years after the end of the financial year, as tax law requires. Enquiries that do not become bookings are deleted within 12 months.</p>
<h2>Your rights</h2><p>You can ask us for a copy of your information, to correct it, to delete it, to restrict or object to how we use it, or to receive it in a portable format. Email <a href="mailto:{EMAIL}">{EMAIL}</a>; we reply within one month.</p>
<p>If you are unhappy with how we handle your information, you can complain to the Information Commissioner's Office at <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk</a>.</p>
<h2>This website</h2><p>This website does not use cookies, analytics or advertising trackers. Fonts are served from our own site. {FORM_USE}</p>
<p>Car pictures: the S-Class 3D model by SipanBareyan and the V-Class 3D model by Car2022, both on Sketchfab, licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, modified.</p>
<h2>Company details</h2>{COMPANY}"""
TERMS=f"""<h1>Booking terms</h1><p class=sub>Last updated 23 December 2026. These terms apply to every journey booked with {NAME}. By confirming a booking you agree to them.</p>
<h2>1. Bookings</h2><p>A booking is confirmed only when we send you a written confirmation, by email or by message, with the date, time, route, vehicle and price. Please check it and tell us straight away if anything is wrong.</p>
<h2>2. Prices</h2><p>Prices are fixed for the journey confirmed and include parking, airport drop-off charges, the Congestion Charge, meet and greet, and the free waiting time below. They are per vehicle, not per person. Extra stops, extra waiting, night journeys (23:00–05:00) and changes to the route are charged as set out in our price list.</p>
<h2>3. Waiting time</h2><p>We track flights and ships, so delays do not count against you. Free waiting is 90 minutes from the actual landing time at airports, including private jet terminals, 60 minutes from the actual docking time at ports, and 15 minutes from the booked time elsewhere. After that, waiting is charged at £15 per 15 minutes. If we cannot reach you after 120 minutes of waiting at an airport or private jet terminal, 90 minutes at a port, or 45 minutes elsewhere, the booking is treated as a no-show.</p>
<h2>4. Payment</h2><p>Payment is due as stated in your confirmation: in advance, on the day by card, or by invoice for account clients. Account invoices are payable within 14 days.</p>
<h2>5. Cancellations and changes</h2><table><tr><th>When you cancel</th><th>Charge</th></tr><tr><td>More than 24 hours before pickup</td><td>Free</td></tr><tr><td>12 to 24 hours before pickup</td><td>50% of the fare</td></tr><tr><td>Less than 12 hours before pickup, or no-show</td><td>100% of the fare</td></tr></table>
<p>We will always try to accommodate changes. A change that alters the journey may change the price; we confirm any new price before the journey.</p>
<h2>6. Passengers and luggage</h2><ul><li>The number of passengers may not exceed the seats in the vehicle: up to 6 in the Mercedes V-Class and 3 in the S-Class or E-Class.</li><li>Children must use a suitable child or booster seat, which we provide free when requested at booking.</li><li>Tell us about large or unusual luggage when booking. The V-Class takes up to 7 large cases.</li><li>Smoking, vaping and illegal substances are not allowed in our vehicles. We may refuse to carry anyone who is abusive, violent or under the influence to the point of being a risk.</li><li>A cleaning charge of up to £150 applies if a vehicle is soiled and must be taken out of service.</li></ul>
<h2>7. If something goes wrong</h2><p>If our vehicle breaks down or we are delayed by events outside our control (severe weather, road closures, accidents), we will arrange a replacement vehicle or partner chauffeur as quickly as possible. Where we cannot complete your journey, you pay only for the part completed. Nothing in these terms limits our liability for death or personal injury caused by our negligence, or any liability that cannot be limited by law.</p>
<h2>8. Lost property</h2><p>We check every vehicle after each journey. Items found are kept for 30 days; we can return them by courier at your cost.</p>
<h2>9. Partner chauffeurs</h2><p>On rare occasions, to keep your booking, we may assign a vetted partner chauffeur with an equivalent licensed vehicle. Your price and booking terms stay the same. If you choose a Mercedes E-Class, a vetted partner chauffeur provides it in a licensed vehicle.</p>
<h2>10. Licensing</h2><p>We operate as a {e(LIC_MID)}. All vehicles and chauffeurs are licensed and insured for private hire.</p>
<h2>11. Complaints and law</h2><p>Please tell us about any problem at <a href="mailto:{EMAIL}">{EMAIL}</a> and we will reply within 5 working days. These terms are governed by the law of England and Wales.</p>
<h2>12. Company details</h2>{COMPANY}"""
def page(title, body, slug):
    mark=co['brand'].get('mark','')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">{seo.head('/legal/'+slug+'/')}<meta name="robots" content="index,follow"><link rel="canonical" href="{co['domain'].rstrip('/')}/legal/{slug}/">
<link rel="stylesheet" href="../../styles.css"><style>.legal h2{{font-size:22px;margin:32px 0 8px}}.legal{{max-width:760px;padding:40px 0}}.legal table{{margin:12px 0}}</style></head><body>
<div class=wrap><header><a class=logo href="../../index.html">{mark}<span>BLACK CROWN</span></a>{nav.menu('en','/legal/'+slug+'/')}</header>
<main class=legal>{body}</main><footer>© {NAME} · {e(LIC)}</footer></div></body></html>"""
for slug,title,body in [('privacy','Privacy notice',PRIVACY),('terms','Booking terms',TERMS)]:
    d=R/'docs'/'legal'/slug; d.mkdir(parents=True,exist_ok=True); (d/'index.html').write_text(page(title,body,slug))
print('legal pages ok')
