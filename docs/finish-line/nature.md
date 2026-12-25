# NATURE: trees, ground, rock, snow and the season

Build plan of the nature lead, 24 December. Branch `finish/nature` at 62f016be. Labels: **measured**, **read** (in code), **estimate**.

## Verdict

The landscapes win at two kilometres and lose at two hundred metres, for three reasons: a tree is a ball of cards, the ground is a photo stretched over 4.4 pixels a texel with nothing beneath it, and nobody asks what day it is. The streaming, the ground height maps, the thinning without pops and the placement from land cover are good and stay. What one sees of them is replaced: models, leaf light, colour, photo, ground materials, snow.

## What the player sees today (my frames in `finish/nature/b0`, published game in `finish/baseline`)

- **Smokies, noon, 258 m.** A closed hardwood forest drawn as narrow soft cones, all one size, one cold green. A real one is touching domes 6 to 15 m wide in olive, with a few emergent crowns and hard dark gaps.
- **Powell, forenoon, 340 m.** The ground is camouflage. Roads, lots and lawns run into one another. A yellow cauliflower stands among black skeletons; a neon green spike is a cypress in Ohio.
- **Yosemite, El Capitan.** The best frames in the game. The wall holds at 2 km. At 1:1 it is smooth noise without joints, and forest in the shade is navy black (IMAGE's `flyAmbient` answers the light; the pigment is mine).
- **Alps, golden.** Snow stops wherever the photo's snow stopped that July. Meadows are flat colour.
- **Any place, 24 December.** Summer.

## The design

Switch `FINISH_NATURE_ON`. It builds on LAND's canvas: with `FINISH_LAND` off the photo pages and ground materials are off too, trees and season stay. Old files keep their text; new text and tables come in through one line each.

### 1. Trees

**Art** (`art/finish/nature/`, Blender 5.0, our scripts only):
1. `leaves.py`: sixteen 512 px cells, each a real twig modelled leaf by leaf (oak, maple, birch, plane, spruce frond, fir frond, pine tuft, juniper, tropical, palm, eucalyptus, acacia; bare twigs coarse, fine and hanging; three barks). Passes: albedo, normal, cover, and **a number per leaf**. Packed as two maps with the shared pack tool.
2. `trees.py`: trees grown by species habit (trunk, scaffold limbs, laterals; angle, curve, taper, apical control), never lobes on a sphere. Sprays sit on real twigs, so the outline has shoulders and holes. Twelve species: oak, maple, beech, birch, poplar, plane (streets and parks, pruned high), spruce, fir, pine, juniper, rain forest, emergent, palm, gum, acacia as light variants; bare oak, beech and birch share the wood of the leafy ones. Shrub, scrub, dead tree, fallen log.
3. **Light is worked out once, in the crown.** Leaves fill a voxel grid; from every vertex 64 rays measure how much sky and how much sun from each side gets through. Stored as one open direction and one openness. A crown then has a sunlit side, a shaded side and a dark heart for any sun, on models and impostors alike, without a shadow map.
4. Three levels (about 2,400, 700 and 240 triangles) in one quantised file, under 1.2 MB, plus the impostor the page bakes from level 0 (existing `forest-bake.js` route, 8 x 8 views).

**Leaf light** (`tree-material.js`): reflected share, transmitted share (yellower, strongest looking into a low sun), sky through the open direction. Conifers: real needle albedo, grey-blue by sky light, never black. Colour per tree and per leaf number, so autumn turns and falls leaf by leaf.

**Placement** (`plant.js`, called by `worker/wild-forest.js`): the same lattice and thinning. New: dominant trees that push their neighbours back (size spread sigma .3 instead of .12), broad domes in closed hardwoods, shrubs where cover falls off (edges), fewer species per place in larger groups, mapped lawns, pitches, cemeteries' grass and golf fairways are open with trees only near their rim, footprints and streets as today.

### 2. Sharp ground: photo pages

A third kind of layer in LAND's canvas array, same windows, same texture unit. `photo-pages.js` + `photo.worker.js`: fetch (shared raster store), gap check, decode, balance, upload by `texSubImage3D`; no render pass.
- z14 to z16 pages wear the terrain's own balance against the z11 reference (`canopy-balance.js` is the same sum on the CPU).
- z17 to z19 pages take broad colour from the z16 photo and only structure from their own: `page * low(z16 there) / low(page)`, 8 x 8 cells. Same content cancels to 1, so a capture seam cannot show as a step in colour.
- Alpha is the time of arrival; a page draws in over .4 s. Nothing swaps.
- The shader replaces the terrain's photo at the top of the colour block, so every later response reads the sharp one: .6 to 1.2 pixels a texel instead of 4.4.
- Terrain imagery ends at z16 (`satMaxZoomFor`), fewer tiles and draws.

### 3. Ground materials

`uNatMat`: one 512 px array, RGBA8 (normal xy, height, albedo ratio), in place of `uCinematicColor` and `uCinematicDetail` on terrain, one unit given back. Fourteen layers scattered and baked in Blender: lawn, meadow, dry grass, crop rows, ploughed soil, litter, moss, scree, jointed rock, bedded rock, gravel, sand ripple, snow, mud. Ratio and normal only: a material can never repaint a place. Each layer is read twice, turned by a 3-4-5 triangle, blended by height; octaves above 8 m stay noise, the five below leave the noise loop.
- **Fields.** The photo worker measures the direction of rows in each 32 px cell (structure tensor) and writes it in the page. Crop, plough and mowing patterns follow it, tramlines every 24 m; no direction in the photo, no rows.
- **Rock.** Massive rock: vertical joint sets with rounded edges; bedded rock: ledges by height. Height-tested blend, short sun march in the layer's height below 700 m, scree fans under steep faces, wet streaks from the wetness and below snow.
- **Snow** lies by slope (over 40 to 55 degrees it slides), stays in cracks and on ledges, drifts at the foot, blue in the shade.

### 4. The season

`season.js`, pure: date, latitude, longitude, height to monthly mean temperature (sea level mean and swing by latitude and continent, 6 K a km), and from it leaf, autumn, grass green, snow cover and ice. Uniforms once a second, gradients by height in the shaders, so autumn climbs down a mountain and the snow line is ragged by slope, aspect and noise. `runtime.season` as the contract names it, for CITY's roofs and SKY. New York bare on 24 December, Yosemite's rim white and its valley green, the Alps white from 1,100 m, Rio unchanged. Lakes freeze where the mean of the last month is below -6 C (hands LAND one number).

### 5. Falls and life

`falls.js`: a table of about forty real falls (lip and foot from the DEM), a ribbon of falling water with scrolling clots and a mist card at the foot, by season. Birds (flocks of 30 to 80 points that turn together) over harbours, estuaries and fields. Both last.

## Files

New: `lib/fly/finish/nature/{season,species,plant,trees,tree-bake,tree-material,photo-pages,photo.worker,ground-shader,ground-materials,falls,birds}.js`, `components/fly/finish/nature/*`, `art/finish/nature/{leaves,trees,ground}.py`, `scripts/finish/verify-nature-*.mjs`, `public/finish/nature/`.

## Seams (one to four lines each)

| File (owner) | Hook |
|---|---|
| `finish/land/canvas.js` (LAND) | `LEVELS * (photo ? 3 : 2)` layers; the window table is read by the photo pages |
| `earth-surface-material.js` (shared) | photo read after `vec3 source`; `natureLand()` instead of `wildSurfaceLand()`; my uniforms and key |
| `tile-sources.js` `satMaxZoomFor` | 16 while pages are on |
| `wild/forest-engine.js`, `forest-draw.js`, `WildForestLayer.jsx` (now mine) | models, materials, bake and species come from `nature/` when on |
| `worker/wild-forest.js` (now mine) | `plant()` when the request asks |

## Cost at 5120x1440 (3416x960 drawn), estimates

| | GPU ms | Main ms |
|---|---|---|
| Terrain shading (five noise octaves and two hash loops out, 4 to 6 texture reads in) | 1.2 to 1.5 | |
| Trees: 24 draws at most, vertex work once a tree | .6 to .8 | .35 |
| Photo pages, 2 a frame | .05 | .25 |
| Season, falls, birds | .05 | .05 |
| **Total** | **2.0 to 2.4** | **.65** |

Memory: +84 MB pages, +19 materials (28 back), trees +60 impostors, minus about 60 for z17 and z18 tiles. Download: 2.5 to 3.5 MB.

## Milestones

1. **Sharp ground, the season and new trees**: photo pages, season on trees, grass and snow, the first eight species with their own light, placement off lawns.
2. **Ground with a structure of its own**: material array, fields along their rows, rock and scree, snow on ledges, forest floor, edges, dead wood, z16 terrain.
3. **Falls, birds, cattle**, last species, tuning on the wide screen against the critique.

## How I will know

- The judged poses beside the baseline, on 22 September and on 24 December, each read at 1:1.
- Strip at 60 m over a forest and at 180 m/s along El Capitan: no pop frame that the old game does not have; a crown changes level without a visible step.
- `verify-nature-season.mjs`: eighteen places by month against known leaf, snow and grass; `verify-nature-trees.mjs`: crown shape, light data and budgets; `verify-nature-plant.mjs`: no tree on lawn, roof, road or water in the two fixture tiles; `verify-nature-photo.mjs`: a page equal to its base passes unchanged, a colour cast cancels.
- Ground and trees at most 2.4 ms with the switch on, fewer draws than off.

## Open

- Photo pages raise imagery requests to about 30 a second at 250 m/s, partly paid back by z16 terrain. LAND asked the same; I build it and count.
- Snow in cities: I leave painted streets and roofs alone and whiten lawns and parks only. CITY may read `runtime.season`.
