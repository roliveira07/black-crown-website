# Cars in the homepage quote cards

Renders from two 3D models, not photos: the S-Class model by SipanBareyan and the V-Class model by Car2022, both on
Sketchfab, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified. The licence requires the credit:
it is on the privacy page (`src/legal.py`) and must stay while these pictures are published.

Used by `src/roll.js`. `src/postbuild.py` publishes them in `docs/brand/roll/<hash of the pictures>/`.

- `s00`–`s27`, `v00`–`v27`: the body without spokes under 28 positions of the light; `00` is the parked one
- `sb0` `sb1`, `vb0` `vb1`: behind the spokes of each wheel; `sw`, `vw`: the spokes
- `cars.json`: per car, the frame size `w`×`h`, frame count `n`, wheel centres and radius as fractions, `m` the picture's
  width in metres, `rt` the tyre radius in metres, `max` the widest it is drawn (CSS px)
