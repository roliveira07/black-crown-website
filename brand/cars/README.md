# Hero cars (placeholders)

`v-class.svg` and `s-class.svg` are original flat silhouettes (a generic MPV and a generic saloon) drawn for the
homepage hero. They carry no badges or maker's details and are not traced from photos.

**Replace them with real cut-out photos of our cars when available** (PNG or WebP with a transparent background,
side view, car facing left). Keep the same proportions (V-Class 480×200, S-Class 440×160) or update the `width`/`height`
in `src/postbuild.py` and the `aspect-ratio` in `src/build.py`, then point `data/company.json` → `brand.cars` at the new
files and run `./build.sh`. The drive-in animation still works with photos; only the wheel spin is SVG-only.
