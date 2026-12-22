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

## Measured (RTX 5080, Ultra, 1600 x 900, production build, 2026-12-21)

The GPU was shared with two other sessions throughout, so absolute times are
high and noisy. The interleaved row is the one to trust.

| | Flag off | Flag on |
|---|---|---|
| Interleaved in one page, wild path against the older path, median ms: Smokies | 11.5 | 11.6 |
| Na Pali near | 7.6 | 6.5 |
| Yosemite | 6.1 | 5.9 |
| Manhattan | 15.6 | 15.8 |
| Whole frame, separate runs, uncapped, median ms (two runs each): Smokies | 8.8 / 6.8 | 8.1 / 8.8 |
| Zion | 9.7 / 7.7 | 7.6 / 6.9 |
| Manhattan | 14.3 / 10.7 | 10.0 / 10.4 |
| Terrain program, cold compile and link | 16 to 20 s | 12 to 13 s |
| Fragment samplers in the linked program | 16 | 16 |

Triangles added: Zion 372,000, Alps 371,000, Grand Canyon 370,000, Rainier
312,000, Smokies 282,000, Yosemite 217,000, Sahara 121,000, Fjord 113,000,
Manhattan about 14,000 to 111,000 (streaming state varies more than the mesh),
Powell 11,000, Iowa 2,000. Draw calls unchanged.

Flights of 14 to 16 s at 200 to 240 m/s: pop frames off to on: Yosemite 4 to
10, Zion 228 to 189, Sahara 58 to 38. In the two cliff legs these are near walls
sweeping past the edge of the frame; the saved pairs show no swap. No long task
in a CPU profile came from the terrain.

Sparkle (share of pixels that jump more than 12 levels and back between 0.6 m
steps): Smokies 0.015 % off, 0.004 % on; Rainier 0.026, 0.033; Zion 0.16, 0.39;
Alpine meadow 0.68, 1.36, before the finest grain was cut by a sixth.

Flag off was compared with commit 9626bc31: vertex and fragment text, program
key and uniform set hash the same.

## Still wrong, worst first

1. `canyon@golden`: the broken stone is there, but faces in shadow are nearly
   black, so it hardly reads. That is the low-sun sky fill, not the ground.
2. Iowa gains least: better colour and some texture, no crop structure.
3. Off-photo seams between two captures at low height (Sahara, near the frame's
   middle) remain: the tile balance runs at 35 % below 2.5 km.
4. Relief normals still change in the frame a tile refines. The photo fades and
   the detail eases, the normal map does not (no sampler left for the parent).
5. Crowns are painted on the terrain, so ridgelines stay smooth where no tree is
   drawn, and slopes past 45 degrees stretch crowns downhill.
6. Players without the Cache API (plain http) use the stock image loader and
   would still see Esri's picture.
7. Medium and Low keep the older response. If the governor drops the effect rung
   in flight the look changes in one frame.
