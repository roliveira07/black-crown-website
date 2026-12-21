# Hero cars (switched off)

The homepage hero can show our V-Class and S-Class arriving from the right (`data/company.json` → `brand.cars`).
It is **off** (`enabled: false`): the hero is the plain studio-lit dark hero and nothing from this folder ships.
No car photos are kept in this repository (it is public) until a shoot is approved; `src` is empty until then.
The slot, the drive-in and depth layout (`.cars`, `.car-v`, `.car-s` in `src/build.py`), the insert
(`src/postbuild.py`) and the tests (`tests/e2e/cars.spec.mjs`) stay ready for photos.

**Rejected 21 Dec: phone snapshots taken in different places and light don't composite. Next time use a proper shoot: both cars in the same place and light, dry, clean, dead side-on, full car in frame with space around it.**

Each car in `brand.cars` has `src`, the image's pixel `w`/`h`, and `wheel`: the front-wheel diameter in source pixels,
which the E2E depth check uses (the S-Class front wheel must be at least as large on screen as the V-Class's).

## Photo brief (for new or better photos)
- Dead side-on, camera at wheel height, 6–8 m back (a longer lens keeps the profile flat).
- Plain background; overcast sky or open shade, no harsh reflections.
- Both cars facing left, clean, wheels straight.
- Number plates blurred.
- Deliver as cut-out PNG or WebP with a transparent background, one file per car.

## Swapping photos
1. Save the cut-outs here (for example `v-class.webp`, `s-class.webp`).
2. In `data/company.json` → `brand.cars`, set each car's `src` and its pixel `w`/`h` (the photo's own proportions).
   The data file and the images are usually all that change. If the photos' proportions differ a lot from the
   current ones, the `.cars` aspect-ratio and the `.car-v`/`.car-s` widths in `src/build.py` may need adjusting to them.
3. Set `brand.cars.enabled` to `true`, set `wheel` for each car, run `./build.sh` and `npm run e2e`.
4. The cars slide in; nothing inside the images animates.

## Depth rules (design review)
- The front car's wheels are the same size as, or larger than, the rear car's.
- Two ground lines, about 10–14% of the slot height apart (rear car higher, front car lower).
- No outline or edge of one car touching the other.
- A soft floor shadow under each car.
