# WILD_CITY: a deep city

December 22, 2026. Off by default: `?flags=WILD_CITY`. Code in
`lib/fly/wild/city.js`, gate `scripts/verify-wild-city.mjs`.

## What it does

One measured field drives it: GHS-BUILT-H, the metres of building standing on
each metre of ground, about 150 m a sample. It already ships for Horizon Fill.
Sixteen tiles go into spare rows of the ground's surface atlas (the loader is
the one `CITY_CONTINUITY` wrote), so the ground program gains no sampler and
still binds 16. Buildings read it once per vertex.

- **Ground.** Built land loses the winter photo's tan and its middle values, more
  so where the field is high, and darkens by how little sky a street sees between
  roofs of that height. Parks, woods, fields, beaches, grass, running tracks,
  water and runways keep the photo. Past the last drawn roofs it keeps more of
  its light, so the horizon is grey city and not a dark band.
- **Light in the shade.** The largest change, made after the owner's first flight ("we're
  losing almost all building colors and the immersive shadowing"). The drawn sky is a deep
  film blue, and as a lamp it turned brick, stone and cream alike to navy. Shaded surfaces
  now keep the sky's strength and a third of its hue, and get the light a real street gives:
  sun off the pavements and the walls opposite. A side turned from the sun looks at the lit
  ones and takes the most, a side along it takes little, the lowest floors least. So colour
  comes back without filling the shadows in.
- **Contact shade.** `occlusion` 0.3 in the flag's block, over `LOOK_SHADOW`'s 0.1.
- **Walls.** A wall sees the sky above the roofs opposite, so it darkens toward the
  street and lightens where a tower clears its neighbours. Walls past the
  shadow maps also lose the sun below that roof line. Walls a few pixels tall take one
  middle value, so the gradient cannot crawl. Sunlit stone is warmer.
- **Glass.** Curtain walls and window panes reflect the frame's own sky colours by
  the angle to the eye: pale low sky, deep high sky, broad cloud banks, the lit
  town below going to haze, and the block opposite on the lower floors. A window in a brick wall is a
  weaker mirror than a curtain wall and covers less of the brick. One lean
  per building. No environment lookup. Lit rooms keep their light at night.
- **Materials.** Value spread per building, creams a step nearer stone, brick left red.
- **Streets by day.** The pale additive road band is cut to 15 percent. At golden hour it
  had been drawing white ribbons over shaded streets.
- **Roof shadows** are compared on the roof's own plane (the `SCENIC_LIGHT` fix),
  which removes the diagonal stripes seen on roofs at High.

`uWildCity` is 1 on the High and Ultra effect rungs and eases to 0 below.
`NEIGHBORHOODS` comes with the flag. The three older flags still work alone.

| Older flag | Verdict |
|---|---|
| `NEIGHBORHOODS` | Kept whole. A few more rows of homes in New Jersey and Queens inside the same triangle budget |
| `SCENIC_LIGHT` | Only its roof shadow lookup. Its glass read pastel and is replaced |
| `SCENIC_ROOFS` | Dropped. Scattered dark dashes on a round tower at 1,000 ft, nothing seen at 3,000 ft |

## Tunables

Constants in the GLSL of `wild/city.js`; the lab can swap the text between the
`/*wc:name*/` markers in a running page.

| Where | Value | Does | Range |
|---|---|---|---|
| `GROUND` | `pow(mass / 2.4, 1.5)` | how built a place must be to change | 1.8 to 3.5 |
| `GROUND` | `.285 * pow(v / .40, 1.18)` | street value | .24 to .34 |
| `GROUND` | `mix(.54, 1., sky)` | shade between blocks | .5 to .7 |
| `GROUND` | `smoothstep(9000., 19000.)` | where the photo keeps its light | start 7 to 12 km |
| `WALL_LIGHT` | `mix(.34, 1., wcSky)` | sky left at the foot of a wall | .25 to .6 |
| `WALL_LIGHT` | `.34` in `lamp` | share of the sky's hue kept in the shade | .2 to .6; 1 is navy again |
| `WALL_LIGHT` | `mix(1.1, 1.75, ..)` | gain on the sky's light, sides along the sun to sides turned from it | |
| `WALL_LIGHT` | `mix(.25, 14., ..)` | light off the street, the same two ends | end 7 to 16 |
| `WALL_LIGHT` | `mix(.40, 1., ..)` | how much of it reaches the lowest floors | .2 to .5 |
| `WALL_LIGHT` | `441.` | street width squared, m | 200 to 900 |
| `WALL_ALBEDO` | `mix(.74, 1.26, ..)` | wall value spread | |
| `WALL_FINISH` | `f0` .20 to .52 | how much of a mirror each building is | |

## Measured

RTX 5080 shared with other work, 1600 x 900.

- **Flag off:** near, far, stand-in, fill and ground programs, their keys and
  uniforms, and the worker request were identical to `4e6b3af2` (SHA-256, both trees).
  Since then every building program also carries `hdrGuardSurface`, flag on or off: one
  invalid pixel from a building was spreading through the river's reflection as a black
  patch. It changes only negative, infinite and undefined values.
- The cost, shimmer and pop figures below are from before the light in the shade.
- **Frame cost:** no difference larger than the noise. GPU timer, weight and field
  toggled every 8 frames in one page, 300 frames an arm, median ms off / on, Ultra:
  nycown 14.37 / 14.02 and 16.88 / 16.81, nyclow 18.08 / 18.64 and 23.09 / 22.83,
  nyc 17.31 / 17.31 and 19.99 / 19.47. High: 16.62 / 16.38 and 22.54 / 22.04. At
  2560 x 1440, Ultra, with a capture running beside it: 41.4 / 42.3 and 34.2 / 31.9.
  All but the 1440p figures are from before the roof shadow lookup.
  That leaves out what is fixed for the page: `NEIGHBORHOODS`, the roof shadow
  lookup and the longer program. Whole-page runs asked for the GPU alone and did not
  get it: repeats of one arm differed by up to 7 ms, more than the arms did. So the
  0.5 ms budget is not proven.
- **Shimmer:** pixels that jump more than 12 levels and back between 0.6 m steps,
  per 10,000, two passes, off / on:

| | Noon | Golden |
|---|---|---|
| nycown | 27.4, 28.8 / 30.3, 28.4 | 5.4, 5.8 / 5.5, 5.8 |
| nyclow | 35.1, 38.1 / 34.7, 35.1 | 15.7, 15.6 / 18.3, 17.9 |
| nyc | 54.6, 54.8 / 57.3, 55.4 | 19.7, 19.9 / 18.7, 19.3 |

  Jumps over 24 levels at nyclow fall from 9.6 to 7.6 at noon and from 1.9 to 1.2 at
  golden hour, while the small ones there rise by about 16 percent.
- **20 s flights at 180 m/s with the pop meter**, frames flagged, off / on: nycown
  10 / 4, nyc 47 / 40, nyclow 273 of 408 / 356 of 510. At nyclow and nyc the ones looked at
  are walls passing close to the camera, in both arms. No new kind of pop was seen.
- **Denser haze** (`betaKm` .06, `clearM` 900, `clearPerEye` .35), noon and 25 degrees:
  the two add up. Streets stay dark near the eye and the boroughs still read grey.

## Still wrong

- **Night changes little at 3,000 ft.** Noon and a 25 degree sun gain most.
- **Do not use `applyBayRoofShadows(shader, true)` here.** The all-planes version, which
  would clear the walls too, lost the WebGL context at High on two fresh pages out of
  two. The same build with the flag off, and the roof-only version, did not. Why is not known.
  `PHOTO_SURFACES` (off) uses the same version and was not tested.
- Walls at High keep faint diagonal shadow stripes, as before the flag (Chicago, noon).
- If buildings arrive late after a warp, the bare ground under them is dark until they do.
- The Empire State model is still the brightest thing in Midtown. It has its own material.
- The riverside road on the West Side is still pale: the survey reads it as nearly empty.
- Medium gets only `NEIGHBORHOODS`, the roof shadow lookup and an eased-out weight.
- Not run on a phone or on any other GPU, and nobody has flown it yet.
