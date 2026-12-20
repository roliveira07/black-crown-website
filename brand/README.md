# Brand kit (vendored)

Copied from the Black Crown OS repo `brand/` (logo locked 20 Dec 2026; colour "Graphite metal"). The rules are in that repo's `brand/BRAND.md`.
If the kit changes there, copy the changed files here and run `./build.sh`. Never edit `docs/` by hand.

- `logo/` lock-ups and symbol (SVG, wordmark already outlined)
- `icons/` favicons, app icons, `site.webmanifest`, `og-image-1200x630.png` (copied to the root of `docs/` by `src/postbuild.py`)
- `cars/` placeholder V-Class and S-Class silhouettes for the homepage hero animation (swap for real cut-out photos; see `cars/README.md`)
- `tokens/tokens.css` colours and fonts (copied to `docs/brand/tokens.css`)
- `fonts/` Tenor Sans 400, Jost 400/500 (latin, woff2, from @fontsource 5.3.1, SIL Open Font License 1.1, licence texts alongside)
