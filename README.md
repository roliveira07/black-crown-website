# Black Crown Executive Chauffeurs — website

Static site, built in-house, served free by GitHub Pages from `docs/`.

- `data/company.json` — name, contact, brand colours & fonts (swap the brand here once the logo is chosen)
- `data/prices.json` — fixed prices (mirror of the Black Crown price sheet)
- `data/content.json` — all copy in English, Portuguese and Spanish
- `src/build.py` — builds `docs/` (pages, structured data for Google/AI answers, sitemap, robots.txt, llms.txt)

Build: `python3 src/build.py` · Publish: push to GitHub, Settings → Pages → branch `main`, folder `/docs`, then add the custom domain.

Placeholders to replace before going live: `domain`, `phone`, `whatsapp`, `email` in `data/company.json`.

Roadmap: booking form → confirmations → review requests → AI quote assistant → dispatch. Data stays in `data/` so the same engine can serve other chauffeur companies later.
