# Black Crown booking system: setup (about 10 minutes, free)

Runs inside a Google Sheet in Rui's Gmail account ([owner email]). No software to buy.

## One-time setup
1. Signed in as [owner email], create a new Google Sheet called **Black Crown bookings**.
2. In the sheet: **Extensions → Apps Script**. Delete the sample code and paste in everything from `Code.gs`.
3. At the top of the code, fill in `DEFAULT_CHAUFFEUR_PHONE` (Rui's mobile). Leave `REVIEW_LINK` empty until the Google Business Profile is verified. Save.
4. Choose the function **setup** in the toolbar and click **Run**. Google asks for permission (to edit the sheet and send email as Rui): click **Allow**. A **Bookings** tab with all the columns appears.
5. **Deploy → New deployment → type: Web app.** Execute as: **Me**. Who has access: **Anyone**. Click **Deploy** and copy the **Web app URL**.
6. Send that URL to Claude: it goes into `data/company.json` as `booking_endpoint`, and the website form starts using it. Until then the form falls back to WhatsApp.

## Day to day
| When | What Rui does | What happens automatically |
|---|---|---|
| A request arrives | Gets an email alert; opens the sheet | Client instantly gets "we received your request" in their language (EN/PT/ES) |
| Price agreed | Types the price in **Price £**, sets **Status = Confirmed** | Client gets the booking confirmation |
| Before the trip | Optional: fills **Chauffeur**, **Chauffeur phone**, **Car & plate** (e.g. partner driver) | From 15:00 the day before, client gets the reminder with chauffeur details |
| After the trip | Sets **Status = Completed** | About 3 hours after pickup, direct clients get the Google review request (once REVIEW_LINK is set) |

Trade-partner and agency jobs can be added as rows by hand with **Source = Trade partner / Agency**: they get confirmations and reminders but never a review request.

Limits: a free Gmail account can send about 100 emails a day, far more than needed.
