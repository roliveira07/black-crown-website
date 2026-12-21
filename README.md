# Black Crown Executive Chauffeurs — website

Static site, built in-house, served free by GitHub Pages from `docs/`.

- `data/company.json` — name, contact, and which brand files the build uses
- `brand/` — the locked brand kit (logo lock-ups, icons, `tokens.css`, fonts), vendored from the OS repo; see `brand/README.md`
- Photos: only from a proper shoot of our own cars, with the son's confirmation recorded (date and who confirmed) in `brand/cars/README.md` before anything is committed here; this repository is public. No car photos are in it today (`brand.cars.enabled` is false).
- `data/prices.json` — fixed prices (mirror of the Black Crown price sheet)
- `data/content.json` — all copy in English, Portuguese and Spanish
- `src/build.py` — builds `docs/` (pages, structured data for Google/AI answers, sitemap, robots.txt, llms.txt)

Build: `./build.sh` (all pages, then `src/postbuild.py` applies the brand) · Test: `npm ci && npm run e2e` (Playwright, `tests/e2e/`; runs in CI on every change) · Publish: push to GitHub, Settings → Pages → branch `main`, folder `/docs`, then add the custom domain.

TODO (accounting): the quote surcharges (extra stop £15, night £20) are hard-coded in `src/build.py` and `tests/e2e/helpers.mjs`; move them into `data/prices.json` so the price file stays the only source.

Placeholders to replace before going live: `domain`, `phone`, `whatsapp`, `email` in `data/company.json`.

Roadmap: booking form → confirmations → review requests → AI quote assistant → dispatch. Data stays in `data/` so the same engine can serve other chauffeur companies later.
