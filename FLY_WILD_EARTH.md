# Wild Earth: the land between the cities

December 21, 2026, owner-requested. Plan now, record when the pass closes.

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

## Ledger

Each stream writes its record in `scripts/wild-<stream>.md`.
