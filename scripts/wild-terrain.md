# Wild Earth, stream A: TERRAIN

Flag `WILD_TERRAIN` (off). Read only through `lib/fly/wild-earth.js`. Gate:
`node scripts/verify-wild-terrain.mjs` (7 checks, under 3 s).

## What was built

**Missing imagery (no flag, a defect).** `lib/fly/imagery-gap.js` and
`raster-cache.js`. Esri answers 200 with one fixed 2,521-byte JPEG past its
deepest level. Probed 2026-12-21: z18 is missing over the Sahara, Siberia, the
Amazon, Congo, Tibet, Patagonia and Svalbard; everything past z13 is missing
over open ocean, Greenland and Antarctica. So nearly every low flight in the
wild drew it, not only the Sahara. The tile is recognised by its bytes (length
and FNV-1a), never stored, deleted from caches that hold it, and cut from the
nearest real ancestor with a cubic upsample that reads two texels past the
crop, so siblings meet. Siblings share the ancestor request. Known gaps are
held for the session: a second descent asks nothing. The z11 colour reference
skips the same picture.

**Far relief.** `WILD_TERRAIN.errorM`, applied in `terrain-engine.js` for the
high scene tier. z11 allowed 308 m of height error and now allows 32 m, z12
178 m to 16 m, z13 15 to 10, z14 6 to 5, z15 5 to 4. A level is first drawn at
about 1.05 of its tile diagonal, so each holds a ridge to about 1.5 px at
900 px. The worker takes 16 to 30 ms a tile either way: Martini's error pass
dominates, not the triangle count.

`RIDGE_FLOW`'s geometry morph was evaluated and not used. Parent and child now
differ by under two pixels when they swap, and its per-vertex parent lookup
runs on the main thread (tens of thousands of lookups a quad at this density).

Side effect worth knowing: `ground-mist.js` finds valleys from the same mesh.
With 300 m of error it took whole ranges for basins and filled them, which is
part of why Na Pali and Rainier were washed out. The mist now sits in valleys.

**The ground's own surface.** `lib/fly/wild/terrain-surface.js` (GLSL),
`terrain-uniforms.js`, inserted by `earth-surface-material.js`. In order:

- *Rock* on slopes past about 45 degrees (25 on bare land, less where the photo
  shows dark stone in pale soil). 3D noise folded into planes, eight octaves
  from 128 m to 1 m, drawn out upright; beds at 34, 9 and 2.4 m only where the
  stone is warm; water streaks; the scanned stone from three sides close to.
  Hue from the photo's low mip, or from the z11 region where the photo is in
  shadow. Growth stays where the broken face eases off and the photo is green.
- *Crowns* on mapped forest, 8 m apart, coloured from the photo's broad hue.
  Nearer than about 2 km the view ray is walked through 11 m of canopy, so a
  crown hides the one behind. Past that, stands of 32 and 64 m. `uWildCanopy`
  is honoured: litter inside the drawn trees' range, crowns rising over it.
  Within 50 to 160 m of the eye it is always floor.
- *Dunes and ripples* on evident sand, *drifts* on snow (only where the photo
  is white), and on open ground the scales the photo has no texels for, plus
  scanned grass, sand, gravel or snow at two sizes.
- *Class edges* are cut with noise. They were 10 to 150 m squares.
- *Season seams at cruise.* The tile balance protects neutral pixels (roofs), so
  a whole grey winter tile escaped it. A tile whose low mip is grey where the
  region has colour now takes the region's hue, as far as the balance is on.

Water, developed land, pavement and runways are masked out.

## Rules it keeps

- Slopes are analytic, in true metres, applied once to the existing DEM normal.
- Every horizontal cell divides 4096 m. Every octave fades by its footprint.
- No new sampler. The linked Ultra program binds 16 before and after.
- Loops are bounded by `uWildTerrain`, so the compiler does not unroll them.
- In this program `uCinema` is a constant, which removes the older paths.
- `uWildTerrain` is 0 below the High effect rungs: the older response runs.

## Tuning

Search `terrain-surface.js` for the named sections. The ones most likely to be
wanted: rock slope thresholds (`wtRock`), relief strength (`mix(.52, .30, at)`),
stone value (`.26 * pow`), crown spacing (`wtCell`), canopy depth (`tall`),
crown contrast (`mix(.20, 1.62, ...)`), leaf value (`leafY`), open ground
contrast (`fine`). `/*wt:name*/` markers let a harness swap the chunks live.
