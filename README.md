# Black Crown Executive Chauffeurs — website

Static site, built in-house, served free by GitHub Pages from `docs/`.

- `data/company.json` — name, contact, and which brand files the build uses
- `brand/` — the locked brand kit (logo lock-ups, icons, `tokens.css`, fonts), vendored from the OS repo; see `brand/README.md`
- Photos: only from a proper shoot of our own cars, with the son's confirmation recorded (date and who confirmed) in `brand/cars/README.md` before anything is committed here; this repository is public. No car photos are in it today (`brand.cars.enabled` is false).
- `data/prices.json` — fixed prices (mirror of the Black Crown price sheet)
- `data/content.json` — all copy in English, Portuguese and Spanish
- `data/quote.json` — the homepage quote: places, and which `prices.json` route covers which journey (no fares; the stop and night supplements)
- `src/build.py` — builds `docs/` (pages, structured data for Google/AI answers, sitemap, robots.txt, llms.txt)
- `src/quote_section.py`, `src/quote-calc.js`, `src/quote-ui.js` — the homepage quote and request form (see below)
- `src/roll.js`, `brand/roll/` — the two cars that roll into the quote's cards (see `brand/roll/README.md`, including the licence credit). The cards carry no price: it shows under them
- `src/cruise_guides.py` — two English-only guides for American cruise passengers, with their sources; amounts are placeholders filled from `prices.json`

Build: `./build.sh` (all pages, then `src/postbuild.py` applies the brand) · Test: `npm ci && npm run e2e` (Playwright, `tests/e2e/`; runs in CI on every change, see below) · Publish: push to GitHub, Settings → Pages → branch `main`, folder `/docs`, then add the custom domain. `docs/CNAME`, `docs/.nojekyll` and `docs/404.html` are written by the build; the 404 page also sends old `/docs/…` links to their new address.

CI (`.github/workflows/e2e.yml`, lane chosen by `tests/e2e/plan.mjs`):
- **main** (every push, and nightly): the full suite. A test that passes only on its retry is flaky and fails the run.
- **Other branches**: only the specs the change needs, from `tests/e2e/impact.json` (paths not in the map run everything), no retries; a spec you changed runs 3 times. Backend changes run the booking simulator plus pages.spec (it reads `backend/Code.gs`); a path the map doesn't know runs everything, simulator included. Preview locally: `node tests/e2e/plan.mjs --base origin/main` (add `--run` to run it).
- **One slice, by hand** (installs only that browser): `gh workflow run e2e.yml --ref <branch> -f project=iphone-se-webkit -f spec=tests/e2e/brand.spec.mjs` (also `-f grep=<title regex>`; any input can be left out). Watch it: `gh run watch $(gh run list --workflow e2e.yml --limit 1 --json databaseId -q '.[0].databaseId')`.

Homepage quote: one section holds the journey, the car, the price and the client's details, and ends in one button. A number is shown only when `prices.json` covers the journey (`data/quote.json` says which route; `src/quote-calc.js` is the whole calculation, tested in `tests/e2e/quote-calc.spec.mjs`); anything else says the price comes by email, and only the V-Class and S-Class have one. The E-Class is switched off: `"eclass": true` in `data/quote.json` adds it as a third car (in the hero too), always priced by email. Night is 23:00 to 05:00. By the hour and event day are priced from Central London only (`pickups` in `data/quote.json`). The email has one labelled line per field, ending `Format: BC1`, which the business reads: change the labels or their order only together with whatever parses them. `#quote`, `#book` and `#prices` all land on the section. Without JavaScript it shows the email address.

Header logo: written into every page as inline SVG by `src/postbuild.py`, so it is there on the first paint.

The extra-stop and night supplements are `supplements` in `data/quote.json`; fares are only in `data/prices.json`.

Contact details: `domain`, `email` and `phone` in `data/company.json`. Email is the only call to action: every contact button, and the homepage request form while there is no `booking_endpoint`, opens a prefilled email, so every job arrives where it can be registered. The site has no WhatsApp button by decision (the son, 21 Dec 2026); the privacy notice still names Meta because clients are messaged there. While `phone` is empty no number is published. Never put a made-up number there.

Menu: `src/nav.py` writes the one menu every page has (labels in `data/content.json`); `src/postbuild.py` adds the language links after it.

Roadmap: booking form → confirmations → review requests → AI quote assistant → dispatch. Data stays in `data/` so the same engine can serve other chauffeur companies later.
