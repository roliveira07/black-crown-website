# Black Crown booking system: setup (about 10 minutes, free)

Runs inside a Google Sheet in the owner's business Google account. No software to buy.

## One-time setup
1. Signed in to the business Google account, create a new Google Sheet called **Black Crown bookings**.
2. In the sheet: **Extensions → Apps Script**. Delete the sample code and paste in everything from `Code.gs`.
3. At the top of the code, fill in `DEFAULT_CHAUFFEUR_PHONE`: a mobile that reaches whoever is driving on the day. Clients see it as the chauffeur's mobile when no chauffeur phone is on the booking. Leave `REVIEW_LINK` empty until the Google Business Profile is verified. Save.
4. Choose the function **setup** in the toolbar and click **Run**. Google asks for permission (to edit the sheet and send email from this account): click **Allow**. **Bookings** and **Partners** tabs with all the columns appear.
5. **Deploy → New deployment → type: Web app.** Execute as: **Me**. Who has access: **Anyone**. Click **Deploy** and copy the **Web app URL**.
6. Send that URL to Claude: it goes into `data/company.json` as `booking_endpoint`, and the website form starts using it. Until then the form opens the visitor's email app.

## Day to day
| When | What the owner does | What happens automatically |
|---|---|---|
| A request arrives | Gets an email alert; opens the sheet | Client instantly gets "we received your request" in their language (EN/PT/ES) |
| Price agreed | Types the price in **Price £**, sets **Status = Confirmed** | Client gets the booking confirmation |
| Before the trip | Optional: fills **Chauffeur**, **Chauffeur phone**, **Car & plate** (e.g. partner driver) | From 15:00 the day before, client gets the reminder with chauffeur details |
| After the trip | Sets **Status = Completed** | About 3 hours after pickup, direct clients get the Google review request (once REVIEW_LINK is set) |

**Passing a job to a partner chauffeur:** in the **Partners** tab, list each partner once (first name as the client should see it, never a company name; phone, car and plate, licence, MOT and insurance expiry dates, signed agreement). The first row is the owner's: keep its name as **Owner** (the client's reminder then gives the chauffeur's mobile without a name) and fill in the phone, car and plate, and expiry dates before assigning any job to it. No reminder goes out until the booking has a chauffeur phone (or `DEFAULT_CHAUFFEUR_PHONE` is set); if it is still missing from 15:00 the day before, the owner gets one email about it. The **Chauffeur** column is a first name only, never a company. On a booking, pick the partner in **Assigned partner** and type what you pay them in **Partner rate £**: their name, phone and car fill in automatically for the client's reminder, and **Margin £** shows what Black Crown keeps. Every morning at 08:00, the owner gets an email if anyone's licence, MOT or insurance expires within 30 days.

Trade-partner and agency jobs can be added as rows by hand with **Source = Trade partner / Agency**: they get confirmations and reminders but never a review request.

Limits: a free Gmail account can send about 100 emails a day, far more than needed.

## After updating the code
1. Paste the new Code.gs over the old one and save.
2. Run `setup()` once and approve any new permissions (otherwise every email will fail).
3. Deploy → Manage deployments → edit → Version: New version → Deploy. The web app URL stays the same.
4. In the Partners tab, fill in your own row (name, phone, car and plate, expiry dates).
