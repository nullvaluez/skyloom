# Wild Earth B: the forest (`WILD_FOREST`)

Plan and rules: FLY_WILD_EARTH.md. Off by default; `?flags=WILD_FOREST` for one page load. Desktop, High or Ultra boot preset, Enhanced satellite. While it is on, `WildForestLayer` replaces `WpCanopyLayer`; Medium and Low keep the compact canopy.

## What it does

| File | Job |
|---|---|
| `lib/fly/toy-world/worker/wild-forest.js` | New worker detail `wild-forest`. z14 tiles hold one record per tree, z12 tiles one per stand of about seven crowns. Same keep-outs as the old lattice (roofs, roads, water, runways, monuments). Rows are blocks of trees in an order where the first N are an even thinning |
| `lib/fly/wild/forest-species.js` | 16 tree forms and 4 stands; which grow where, from latitude, longitude, height and site |
| `lib/fly/wild/forest-engine.js` | The two rings, one 2048-wide RGBA32UI row texture, one photo atlas. A tile is uploaded once (512 KiB a frame at most) and never touched again |
| `lib/fly/wild/forest-photo.js` | Ground photo, colour reference and season, in the worker |
| `lib/fly/wild/forest-ground.js` | Three camera-centred height maps rendered straight down from the terrain tiles that are drawn; each eases to its next state in 0.45 s. Also gives tile bounds and rough heights, so nothing here queries the ground on the CPU |
| `lib/fly/wild/forest-models.js` | Trees grown in code from the first-party spray atlas, two levels |
| `lib/fly/wild/forest-bake.js` | Impostors baked in the page from those models: 36 views over the upper hemisphere per form, straight down included |
| `lib/fly/wild/forest-material.js` | The shaders. Ground, thinning, form, colour and birth are worked out per tree in the vertex stage |
| `lib/fly/wild/forest-draw.js` | Per block culling and prefix lengths: one multi-draw for every impostor, one instanced draw per model near the eye |

Assets: `scripts/wild/build-foliage-atlas.py` models the sprays leaf by leaf in Blender 5 and renders them in Cycles, `pack-foliage-atlas.cjs` packs them. 0.5 MB in `public/materials/wild-forest-v1`. All first-party.

Nothing is re-picked, so nothing can swap. A tree is drawn at a scale that is a continuous function of its own hash, its distance and its tile's birth. Models dissolve into impostors, trees into stands, tree shadows shrink out with distance.

## Tunables

`WILD_FOREST` in `fly-constants.js`: ring sizes, `dense` / `thin` (share of trees by distance), `hand` (trees to stands), `edge` (where stands thin to nothing, published in `uWildCanopy`), `model` / `modelNear`, `cast`, `slope`, `tone`, worker densities and spacing. Colour per form is `LEAF` and `TONE` in `forest-material.js`. Climate is `formWeights` in `forest-species.js`.

## Measured (RTX 5080, 1600 x 900, Ultra, production build; other captures were running on the same GPU)

- Frame cost, forest shown against hidden in alternating 50-frame windows of one uncapped page, two runs: Smokies 0.4 ms, Black Forest at 100 m 0.8 and 1.8, Amazon 0.1 and 0.8, Manhattan -0.8 and 0.6. Noise is about 1 ms.
- Main thread in flight at 200 m/s for 10 s: draw lists 0.2 to 0.3 ms a frame (p99 0.5), a ground capture 0.4 to 0.5 ms about five times a second (worst 4.1), upload 0.4, bounds 0.5. Long tasks: none over the Smokies and Yosemite, one of 51 ms over Powell on the dev server, source not traced.
- Draws: 1 multi-draw plus 8 to 18 instanced draws, and one capture of 5 to 110 tile draws in the frames that take one.
- In view: Smokies 290,000 trees and stands, 0.85 M triangles. The old layer drew 34,000.
- Contact, height map against the terrain query at 600 points: inside 300 m p99 0.13 m; 300 to 1,200 m p90 0.18 m; 1,200 to 3,000 m p90 below 1 m, and up to 60 m at a cliff edge, where the 21 m map cannot follow the wall.
- GPU memory, Ultra / High: rows 61 / 47 MB, height maps 25 / 14, impostors 47, foliage 21, photo 5.
- Flag off: `world-pass-worker-proof.mjs` identical to 9626bc31 in 1062 of 1062 cases.

## Tools

- `node scripts/verify-wild-forest.mjs`: the gate, about 2 s, no network.
- `node scripts/wild/tree-lab.cjs --forms=0,4 --el=20 --mode=both`: models beside their impostors, outside the game.
- `node scripts/wild/tilt.cjs`: `wild-review.cjs` with `--pitch`, `--burst` and `--probe`. Probes: `contact-probe.js`, `cost-probe.js`, `flight-probe.js`.
- `node scripts/wild/forest-tile.mjs <lat> <lon> [near|far] [height]`: what one tile grows.

## Still wrong

- Ground inside the forest goes nearly black in shade. The trees sit right against each other but the floor between them is the terrain material's (seam: `uWildCanopy`).
- A leaf-off photo makes a leaf-off forest: Central Park and Powell stand half bare or in autumn colour because Esri's picture there is. `leafRatio` moves it.
- Close to, a spray is still a curved card. Under about 15 m it shows.
- Two far-ring stands can overlap a small clearing the 31 m cover pixel cannot see.
- WorldCover answered in up to 27 s on the day of the work. A slow service costs near tiles their sharp edges (they fall back to the z12 cover) and can delay the forest by half a minute.
- Any vertex displacement added to the drawn terrain must also be added to the height material in `forest-ground.js`, or trees will stand on the undisplaced ground.
