# Black Crown Executive Chauffeurs — website

Static site, built in-house, served free by GitHub Pages from `docs/`.

- `data/company.json` — name, contact, and which brand files the build uses
- `brand/` — the locked brand kit (logo lock-ups, icons, `tokens.css`, fonts), vendored from the OS repo; see `brand/README.md`
- Photos: only from a proper shoot of our own cars, with the son's confirmation recorded (date and who confirmed) in `brand/cars/README.md` before anything is committed here; this repository is public. No car photos are in it today (`brand.cars.enabled` is false).
- `data/prices.json` — fixed prices (mirror of the Black Crown price sheet)
- `data/content.json` — all copy in English, Portuguese and Spanish
- `src/build.py` — builds `docs/` (pages, structured data for Google/AI answers, sitemap, robots.txt, llms.txt)

Build: `./build.sh` (all pages, then `src/postbuild.py` applies the brand) · Test: `npm ci && npm run e2e` (Playwright, `tests/e2e/`; runs in CI on every change, see below) · Publish: push to GitHub, Settings → Pages → branch `main`, folder `/docs`, then add the custom domain. `docs/CNAME`, `docs/.nojekyll` and `docs/404.html` are written by the build; the 404 page also sends old `/docs/…` links to their new address.

CI (`.github/workflows/e2e.yml`, lane chosen by `tests/e2e/plan.mjs`):
- **main** (every push, and nightly): the full suite. A test that passes only on its retry is flaky and fails the run.
- **Other branches**: only the specs the change needs, from `tests/e2e/impact.json` (paths not in the map run everything), no retries; a spec you changed runs 3 times. Backend changes run the booking simulator plus pages.spec (it reads `backend/Code.gs`); a path the map doesn't know runs everything, simulator included. Preview locally: `node tests/e2e/plan.mjs --base origin/main` (add `--run` to run it).
- **One slice, by hand** (installs only that browser): `gh workflow run e2e.yml --ref <branch> -f project=iphone-se-webkit -f spec=tests/e2e/brand.spec.mjs` (also `-f grep=<title regex>`; any input can be left out). Watch it: `gh run watch $(gh run list --workflow e2e.yml --limit 1 --json databaseId -q '.[0].databaseId')`.

TODO (accounting): the quote surcharges (extra stop £15, night £20) are hard-coded in `src/build.py` and `tests/e2e/helpers.mjs`; move them into `data/prices.json` so the price file stays the only source.

Contact details: `domain`, `email`, `phone` and `whatsapp` in `data/company.json`. While `whatsapp` is empty the site never mentions WhatsApp: every contact button, and the booking form, opens a prefilled email instead. While `phone` is empty no number is published. Fill them in and rebuild, and the WhatsApp buttons come back; no code change. Never put a made-up number there.

Roadmap: booking form → confirmations → review requests → AI quote assistant → dispatch. Data stays in `data/` so the same engine can serve other chauffeur companies later.
