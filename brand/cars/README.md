# Hero cars (switched off until real photos exist)

The homepage hero can show our V-Class and S-Class arriving from the right. It is **off** (`data/company.json` →
`brand.cars.enabled: false`): with it off the hero is the plain studio-lit dark hero, and nothing in this folder is
copied into `docs/`. The slot, the drive-in animation (`src/build.py`, `.cars`/`.car`), the insert (`src/postbuild.py`)
and the tests (`tests/e2e/cars.spec.mjs`) stay ready.

`v-class.svg` and `s-class.svg` are static flat placeholder silhouettes used only to build and test the slot. Design review
found they read as clip-art, so they must not go live. Replace them with real photos of our cars.

## Photo brief
- Dead side-on, camera at wheel height, 6–8 m back (a longer lens keeps the profile flat).
- Plain background; overcast sky or open shade, no harsh reflections.
- Both cars facing left, clean, wheels straight.
- Number plates blurred.
- Deliver as cut-out PNG or WebP with a transparent background, one file per car.

## Going live
1. Save the cut-outs here (for example `v-class.webp`, `s-class.webp`).
2. In `data/company.json` → `brand.cars`, set each car's `src` and its pixel `w`/`h` (the photo's own proportions).
   The data file and the images are usually all that change. If the photos' proportions differ a lot from the
   placeholders, the `.cars` aspect-ratio and the `.car-v`/`.car-s` widths in `src/build.py` may need adjusting to them.
3. Set `brand.cars.enabled` to `true`, run `./build.sh` and `npm run e2e`.
4. The cars slide in; nothing inside the images animates.

## Depth rules (design review), when the photos go in
- The front car's wheels are the same size as, or larger than, the rear car's.
- Two ground lines, about 10–14% of the slot height apart (rear car higher, front car lower).
- No outline or edge of one car touching the other.
- A soft floor shadow under each car.
