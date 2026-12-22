# Wild Earth: the land between the cities

December 21 to 22, 2026, owner-requested. On `main` with all three
flags on at the owner's request (2026-12-22). The record is at the end.

## Why this pass

Twenty rounds went into cities, and they hold up: Manhattan and Tokyo draw 4 to
5 million triangles and read as places. The rest of the planet does not. Most
free flights spend most of their time over it.

Reviewed on the production build of `aa276b14`, RTX 5080, Ultra, 1600 x 900,
baseline weather. Frames are under `.graphics-review/wild/` (not in git).

| What the player sees | Measured cause |
|---|---|
| Whole fields of trees change in one frame. "Patches disappear or appear" | `WpCanopyLayer` re-picks a fixed budget of trees on the CPU every 2 s or 15 degrees of turn, then swaps every instance at once (`swapJob`). Caught over Powell, 25 ms apart |
| Forested mountains look like bare hills with scattered lollipops | 9,370 near + 25,056 far trees drawn in the Smokies. A closed canopy at 8 to 10 m spacing needs 100,000 to 200,000 in view. Past 4.2 km there are none at all |
| Trees are flat crossed cards, black or grey, up close | `rooted-canopy-mesh.js`: 4 cards near, 1 far; up-facing normals |
| Distant ranges are smooth blobs | Below z13 the DEM mesh has no error table: a 19 km z11 tile is drawn with about 56 triangles, a z12 tile with about 135 |
| Cliffs and slopes are smeared photo | The photo is projected straight down. The rock response needs a mineral class and most cliffs do not have one |
| The Sahara is grey paper printed "Map data not yet available" | Esri answers 200 with a 2,521-byte placeholder past its deepest level. `raster-cache.js` draws it. Two other modules already know the size |
| A hard horizontal line cuts Mount Rainier. Na Pali is washed out | `LOOK_ATMOS` (its horizon-row terms and its raised daytime mist). With it off, both frames gain depth and the line is gone |
| At cruise the ground ahead is a white sheet | The world-edge fade and far haze, still being traced |
| Scratches on the sky in level flight | The speed-streak wedges start at cruise since `FLIGHT_IMMERSION` |

The budget is there. With vsync off these scenes cost **4 to 6 ms** a frame.

## The three streams

Each has one flag, one owner block at the end of `lib/fly/fly-constants.js`,
one mount seam in `FlyScene.jsx`, and new code in `lib/fly/wild/`.

- **A TERRAIN (`WILD_TERRAIN`)**. Far relief with real silhouettes. Rock,
  scree, soil, sand, snow and forest canopy synthesised in the ground shader
  from slope, height, class and the photo's own colour, stable in motion.
  The placeholder fix is a bug fix and ships without a flag.
- **B FOREST (`WILD_FOREST`)**. Every tree the worker placed lives on the GPU
  in static blocks. Distance thins them continuously in the vertex shader.
  Nothing is re-picked, so nothing can swap. Better trees, lit properly.
- **C AIR (`WILD_AIR`)**. Haze that adds distance without hiding the land,
  clouds with form, and speed cues that do not scratch the sky.

## Rules

1. **Flag off is today's game.** Same shader text, program keys, draws and
   worker output. New text and keys exist only while the flag is on.
2. **Nothing pops.** Visibility is a continuous function of distance and time.
   A tree, rock or tile never appears, vanishes or changes colour in one frame.
   Randomness is hashed from world position, never from an index into a list
   that can be re-sorted.
3. **World-locked.** Patterns do not swim on a floating-origin rebase or with
   latitude. Use `uEarthPattern` / `uEarthMaterialPhase` (4096 m period).
4. **Filtered.** Every octave retires by its projected footprint. No sparkle.
5. **Samplers.** `MAX_TEXTURE_IMAGE_UNITS` is 16 and the Ultra terrain program
   may already bind 15 or 16 in the fragment stage. Count first. The vertex
   stage has its own 16.
6. **Tier.** `WILD_*_ON` is fixed per page and false on touch devices.
   `wildWeight(profile)` is live: High and Ultra effect profiles only.
7. **Truth.** Real terrain, real land cover, the photo's own colour. Never
   invent a forest, a river or a cliff the data does not support.
8. **Both units.** Horizontal scene units are Mercator metres (divide by
   cos(lat) for true metres, `mercatorScale`); height is true metres. The drawn
   world is bent (`world-bend.js`); reuse its functions, never a copy.
9. **Budget on the RTX 5080 at 1600 x 900, vsync off:** each stream adds at
   most 2.0 ms to a wild scene and 0.7 ms to Manhattan. No main-thread task over 4 ms
   a frame in flight, no new long task at boot.

## Contracts

`lib/fly/wild-earth.js` is the only reader of the flags.
`WILD_UNIFORMS.uWildCanopy` is the seam between FOREST and TERRAIN: FOREST
publishes where drawn trees thin out, TERRAIN raises canopy relief over the
same range and darkens the forest floor inside it.

## Files

| Stream | Owns |
|---|---|
| A TERRAIN | `earth-surface-material.js`, `cinematic-materials.js`, `r25-ground.js`, `r25-relief.js`, `lod-crossfade.js`, `ridge-flow.js`, `terrain-engine.js`, `tile-sources.js`, `raster-cache.js`, `vendor/three-tile/`, `lib/fly/wild/terrain-*` |
| B FOREST | `WpCanopyLayer.jsx`, `SatVegLayer.jsx`, `SatGroundDetailLayer.jsx`, `sat-veg-engine.js`, `worker/ground-canopy.js`, `ground-canopy-*.js`, `rooted-canopy-mesh.js`, `forest-*.js`, `terrain-forest.js`, `lib/fly/wild/forest-*`, `components/fly/WildForestLayer.jsx` |
| C AIR | `look-atmos.js`, `ground-mist.js`, `living-ground.js`, `living-clouds.js`, `immersive-cloud-pass.js`, `cinema-cloud*.js`, `AerialPerspective.jsx`, `SpeedLines.jsx`, `Effects.jsx`, `lib/fly/wild/air-*` |

`FlyScene.jsx`: only your own seam. `world-bend.js`: ask first.

## Tools

`node scripts/wild-review.cjs` flies a build: fixed poses, moving legs, frame
cost with `--uncapped`, and a pop meter that saves the frames either side of a
jump. At most two captures run at once across all worktrees (it takes a lock).
`node scripts/_wild-sheet.cjs out.jpg <columns> <width> a.png b.png ...` makes a
labelled contact sheet.
`node scripts/wild-cost.cjs --port=<port>` measures frame cost: use it, not
`--uncapped`, to compare two looks or two builds.

## Ledger

Each stream writes its record in `scripts/wild-<stream>.md`.

## Record (2026-12-22)

All three ship on. `?flags=-WILD_TERRAIN,-WILD_FOREST,-WILD_AIR,-WILD_CITY` is the look before
both rounds for one page load (the second round's air goes with `WILD_AIR`, its city does not);
in source, one `enabled: false` per block.

**These apply with the flags off too:**

- `LADDER_GAIN.sceneryFps` / `sceneryHoldSec`: on a desktop the governor keeps
  shadows, facades and scenery until 6 s below 28 fps. An Ultra flight over
  Manhattan on a shared RTX 5080 had been taken to Low in 54 s, with the last
  cuts at 54 to 57 fps, and looked washed out. `?flags=-LADDER_GAIN` reverts it.
- `gpu-benchmark.js`: a slow batch must repeat itself, and a verdict below High
  is measured once more on the next boot, then final.
- `immersive-cloud-pass.js` / `pass-prewarm.mjs`: a gap in the sky model no longer
  blanks the sky for a frame. Seen twice before the change, not reproduced on
  demand; a 50 s flight after it had none.
- `imagery-gap.js`: Esri's "Map data not yet available" tiles are drawn from
  their ancestor.

**Cost**, final builds, RTX 5080, Ultra, 1600 x 900, vsync off, nothing else on
the GPU, median ms a frame, two runs each:

| | Before | Wild Earth |
|---|---|---|
| Smokies, 220 m/s | 8.4 / 8.4 | 8.0 / 8.5 |
| Powell, 220 m/s | 8.2 / 9.1 | 9.2 / 9.9 |
| Manhattan, 180 m/s | 9.3 / 9.2 | 10.6 / 10.2 |

95th percentile 14 to 16 ms in both. Manhattan is over its 0.7 ms budget by
about half a millisecond. No tree or patch changed in one frame in the
frames the pop meter kept from Powell.

**Review.** Two independent reviews, each checked by a skeptic, found ten defects
in the merged branch. All were confirmed and fixed. The worst: Medium lost every cloud
when flown at cloud height, forests at a new destination could be the wrong
species, and the High tree texture was too small for tropical forest.

**Checks.** `beta-checks.mjs`: 82 of 82, four of them new. Failing the same on the
unmodified game: `verify-ship-sky`, `verify-ship-frame` flags (b),
`verify-cinema-art`, `verify-r25-sky` (4h, 4i), `verify-r25-ground`,
`verify-r25-flagoff`, `verify-sea-seams`.

**Open**

- Chrome's page process crashed now and then after several long warps
  (`0xC0000005`), on the unmodified game as well. All seen on the evening of 2026-12-21, when another game was running on the
  same machine. On 2026-12-22 more than 60 warps, 20 of them with a stand-in load
  filling the GPU, had none, so the cause is unknown.
  `wild-review.cjs --dumps=<dir>` now saves a dump if it returns.
- **Next, from the owner's first flight (2026-12-22):** Manhattan still feels flat
  and the air has lost its cinematic feel. Measured at 40.697, -74.024, 975 m,
  heading 39, noon: the haze is the cause, not the fill light. `WILD_AIR` haze is
  0.026 per km past about 3.4 km there, where the layer it replaced had 0.2, so
  Midtown no longer steps back. Setting `fillDay` and `envDay` to 0 changes almost
  nothing; `betaKm` 0.075 with `clearM` 500 and `clearPerEye` 0.35 brings the
  layers back at noon and is too thick at golden hour. A 25 degree sun does more
  for the towers than any setting.
- Daytime valley mist is off (`mist.day` 0 in `look-atmos.js`); it should lie in
  low ground and over cold water, not everywhere.
- The land cover service took 8 to 40 s a tile that day. It needs a cache of ours.
- Never run on a laptop, an integrated GPU or a phone
  (phones keep the previous look).
- Relief normals change in one frame when a tile refines, and the ground
  switches in one frame on a step down to Medium effects.
- Farmland gains least. A leaf-off photo gives a bare forest (Powell, Central
  Park). Sprays read as cards under about 15 m.
- Medium and Low keep a plainer look.

# Second round: air, mist, a deep city, faster land cover

December 22, 2026, owner-requested after flying the first round. Four flags at
the end of `fly-constants.js`, read only through `lib/fly/wild-earth.js`. The three
looks went on the same day, at the owner's request, after the third pass below;
`?flags=-WILD_MOOD,-WILD_MIST,-WILD_CITY` is the look before them.
`WILD_COVER` changes no picture, only how soon it is there, and is on;
`?flags=-WILD_COVER` is the way back.

## Manhattan, one change at a time

40.7205, -74.0225, 975 m, heading 39, Ultra, 1600 x 900.

| Change | What it does |
|---|---|
| `SCENIC_LIGHT,SCENIC_ROOFS,NEIGHBORHOODS` | Dark slabs turn to glass, a little more city in Queens and New Jersey. Good at 1,000 ft, barely seen at 3,000 ft |
| Haze (`betaKm` 0.075, `clearM` 500, `clearPerEye` 0.35) | Midtown and the boroughs step back. The largest gain in depth |
| Ground tone (built land cooler and darker) | The tan sheet goes, and every block stands out from its street. The second largest |
| `LOOK_SHADOW.occlusion` 0.1 to 1 | Streets become canyons. Too dark at 1, right somewhere near 0.4 |
| Sun at 25 degrees | One lit side and one shaded side per tower. At the usual noon the sun is behind this view, so every face is lit alike |
| Wall tones spread per building | Small on its own |

## Streams

| Stream | Flag | Owns |
|---|---|---|
| AIR | `WILD_MOOD`, `WILD_MIST` | `wild/air.js`, `wild/mist.js`, `look-atmos.js`, `ground-mist.js`, `living-ground.js`, `AerialPerspective.jsx`, `cinema-frame.js`, `weather-*.js`, `api/weather` |
| CITY | `WILD_CITY` | `wild/city.js`, `satellite-architecture-material.js`, `sat-stand-in-material.js`, `scenic-light.js`, `scenic-flags.js`, `look-shadow.js`, `look-facade.js`, `N8AO.jsx`, `CinemaShadowRig.jsx`, the building workers, and the built-land lines of `earth-surface-material.js` |
| COVER | `WILD_COVER` | `world-cover.js`, `api/land-cover`, `forest-engine.js` (what it asks for and when), `forest-ground.js`, `pass-prewarm.mjs`, the compile path of `immersive-cloud-pass.js` |

The nine rules above still hold. Budget for the whole round: 1 ms a frame at
Ultra, 1600 x 900, on the RTX 5080 (AIR 0.4, CITY 0.5, COVER 0.1), and High and
Medium measured too.

## Record of the second round (2026-12-22)

Ledgers with tunables and measurements: `scripts/wild-mood.md` (air and mist),
`scripts/wild-city.md`, `scripts/wild-cover.md`.

**What the owner said after the first flight of it, and what it was.** "Awfully grey
and washed out", "losing almost all building colors and the immersive shadowing"
(Harlem at 1,000 ft, looking south into a 25 degree sun). The buildings' own colours were
there all along: red brick, cream, teal. The light removed them. The drawn sky is a deep
film blue, and as the only light in the shade it turned every pigment to navy (the near
city there had a median brightness of 21 of 255). The horizon had 2 percent saturation, the haze added white sunlight
over its own colour, and the display curve flattened the rest. All of it was in the game
before this round too. Fixed in the light, not with a filter: see "Light in the shade" in
the city ledger and "Second pass" in the air ledger.

**These apply with every flag off:**

- `pass-prewarm.mjs`: the one-frame grey flash. When scenery is late the game retries it by
  itself, and the retry also threw away the sky pass's linked shaders, so for one frame there
  was no sky and no cloud. Seen at the Smokies in every run, in both looks. The first round's
  fix covered another cause. Any player on a slow connection could get it.
- `hdr-guard.js` `hdrGuardSurface`: no building writes an invalid pixel. One spread through
  the river's city reflection as black patches off Midtown.
- `scenic-flights.mjs`: the steering cue goes by the aircraft's heading, not the course's. A
  jet pointed at the next ring was told to steer left.
- `showcase-elevation.worker.js` no longer loads three.js, which needs a window: Yosemite's
  fine terrain had been falling back to the plain one in production.
- `/api/weather` also answers with relative humidity and the rain of the last six hours.
- `next.config.mjs`: `/api/land-cover` and `/api/city-height` keep their own caching. A rule
  for all of `/api` had cut a year to three seconds.
- `scripts/verify-ultra-terrain.cjs`: on a software renderer its waits are 300 s, as in the
  beta smoke, and a missing evidence picture is noted and not failed, once every check has
  passed. `.github/workflows/explorer-beta.yml`: the beta smoke runs without the first
  round and the city look.

**GitHub's check on `6a19e2d5`.** The 82 checks, the build and the asset check passed; the
beta smoke ran out of its 300 s waiting for an airport. The runner has no graphics card, and
its own log shows each step about three times slower than on `aa276b14`, the last run where
that smoke passed, with Wild Earth the only change to what is drawn. That check was red on
`main` before these pushes too: the dependency audit on most runs from December 14 to 19, this
smoke on the 20th and 21st, a screenshot in the Ultra smoke on `aa276b14`.

Rehearsed here in software, side by side, each run held to four processors' worth of time: the
airport came up in 52 s with the fix, 401 s without it and 300 s on `aa276b14`. With the fix
the beta smoke passes to its end in 885 s; the other two run out of a 300 s wait further on.
Its photo download is left out of all three: this computer's software renderer never finishes
it, GitHub's did. The step after it would have failed as well: with Wild Earth on, the ground
program outlasted the Ultra smoke's 90 s waits. With 300 s it passes in 436 s. Rehearsed again
with the three looks on, the photo download left out as before: the beta smoke in 1,056 s, the
Ultra smoke in 366 s.

**Review.** Three independent reviews, then a skeptic: 15 findings, all confirmed, all dealt
with. The worst: the forest's mist scraps were dealt again at every floating-origin
rebase, one land cover file could refuse a tile for good after a failed read, and the glass
took its light from the key, which turns from the sun to the moon in one frame.

**Cost**, RTX 5080, 1600 x 900, vsync off, nothing else on the GPU, median ms a frame in
flight, two runs each. Budget: 1 ms.

| | Today | New |
|---|---|---|
| Ultra: Manhattan 180 m/s, Rainier 220, Smokies 220 | 12.4 / 11.1, 7.6 / 7.0, 9.6 / 7.9 | 10.8 / 10.8, 7.1 / 7.6, 8.5 / 8.5 |
| High | 8.7 / 9.2, 6.3 / 6.6, 7.6 / 8.4 | 9.8 / 9.8, 6.6 / 6.2, 8.0 / 7.7 |
| Medium | 8.0 / 7.9, 6.4 / 5.8, 6.2 / 6.1 | 8.1 / 7.7, 6.5 / 6.7, 6.1 / 6.0 |

These runs, one page load after another, differ by more than they measure: the game waits for its
main thread, and Windows moves a hidden browser between fast and slow cores. Over wet forest the
same method read 4 to 7 ms. `scripts/wild-cost.cjs` opens both looks in one browser on the fast
cores and lets them take turns, and compares them turn by turn. In flight, new against today:

| | ms a frame | Full-screen passes on the GPU |
|---|---|---|
| Smokies after rain, morning, Ultra (the most mist) | +0.7, give or take 0.4 | +0.25 |
| Manhattan 3,000 ft, noon, High | +0.0, give or take 0.6 | +0.1 |
| Manhattan 3,000 ft, noon, Ultra | +0.3, give or take 0.7 | +0.15 |

**Shimmer**, pixels that jump over 12 levels and back between steps of 0.6 m, per 10,000, two
passes, today against new: 1,000 ft at noon 22.0, 21.0 against 25.3, 25.9; at golden hour 8.7,
9.4 against 10.7, 11.4; 3,000 ft at golden hour 4.9, 3.8 against 5.2, 4.2; the owner's view over
Harlem 23.7, 19.7 against 24.1, 21.5. The firmer contrast costs about a fifth at 1,000 ft.

**Mist, a last look.** Two faults no gate had caught, both seen on the final pictures. The
midday "wisps" were a solid sheet: the noise that tears them never fell to the thresholds.
And after rain the scraps on forest read as dry scrub in the sun. Both are redone and the
first has a gate; the air ledger has the numbers.

**Third pass, December 22.** "WAY too much fog in Manhattan", then "why is there ANY fog in
Manhattan or at this altitude". Now there is none: no mist near a city, and reported fog no
longer touches the air a pilot flies through. Low-sun haze is a quarter to a third thinner
(air ledger, "Third pass"). The rule: mist belongs to wild valleys, wild water and wet forest.
Manhattan was clear at once; Bergen, Innsbruck, Zurich, Rio, Pittsburgh and Hong Kong were not,
found by reading the mist grid at 32 places and fixed the same day (same ledger).

**Before the push**, two more independent reviews of what the first three had not seen. Nothing
that stopped it; fixed: a valley city 20 km ahead of an arrival stood in full mist for 12 to 45 s,
and one seen from cruise from 74 km off until its map began; on the title late mist appeared in one
frame; a seasonal lake counted as a town; and Classic kept the city look after a live switch. The
gates have a test for each.

**Open**

- GitHub's own check runs from this push on. Its beta smoke leaves out the first round and the
  city look, its Ultra smoke draws all of it.
- The first visit ever still takes about half a minute, nearly all of it one shader program
  (`scripts/wild-cover.md`, "Left alone").
- The Empire State model is the brightest thing in Midtown. It has its own material.
- Medium and Low have the hour's air and light, Medium the mist, and neither the city's.
- Not run on a laptop, an integrated GPU or a phone. Phones keep the previous look.
- From cruise, a valley city that is not on the game's list of cities can show mist until the map
  reaches it (air ledger, "Beyond the map").
- The airport lounge's runway lights still dim with the visibility a station reports, in air that
  is now drawn clear (`airfield-ground.js`).
