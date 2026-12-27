# Ground: street, lawn, trees and everything under one's feet

Owner: GROUND. Half of every picture on foot is ground, and the player looks at it from 1.65 m, not from 300.

## Verdict

1. A street square gets **its own ground**: one surface with true heights from the laser scan, drawn over terrain that is pressed down a little under it. The aerial photograph is no longer what one sees. It only says where things are and what colour they have.
2. The street is **built like a street**: crown, gutter, kerb, strip, pavement, drive, walk. Slabs are bodies with an edge, not lines on a picture.
3. The lawn near the player is **blades of grass**. Farther away it is a surface of the same mean colour.
4. Trees stand where the scan saw them, as high and as wide as it saw them. Within 40 m they are real trees with twigs.
5. The way the test lot is made ([reference/look/lot.py](reference/look/lot.py)) is the way to go: a soft base surface, pressed down where something is paved, solid slabs laid on it, grass only where a function says lawn. No polygon has to be cut out of another one.

## What there is today

- LAND's canvas: pages of the aerial photo with streets painted on them, finest page zoom 19, 0.23 m a texel (`land/canvas.js`). Beautiful from 300 m, blurred from 2.
- Heights from Esri's model through `engine.getGroundAt`, some 1.8 m between points, houses and trees partly in it.
- What HOMES already reads from the photograph and the map, reuse it: how wide a street is and where its pavement runs (`homes/street.js`, `measureStreets`), where the drive of a home runs and how far its lot goes (`homes/lots.js`), paved ground (`homes/paving.js`), the colour of the lawn without that day's shadows (`homes/yard.js`), where lamps stand (`homes/lamps.js`).
- NATURE's trees, made for flight, their generator (`art/finish/nature/grow.py`, `trees.py`, `leaves.py`), and the season: `runtime.season` with `green` and `snow`.

## Heights

1. `ground` in `street.json`: bare earth every 2 m, in centimetres. Read it with a cubic, not with straight lines: a lawn has no facets.
2. **Along a street** the middle line is smoothed over 15 m, and the cross section is imposed: crown 2 %, gutter pan 25 mm lower, kerb 150 mm, strip and pavement rising 2 % away from the road. Over 1.5 m it runs into the measured ground.
3. **Beside a house** the ground falls away from the wall for 2 m, by 2 to 5 %. The scan has no points under roofs; what the grid says there is a guess.
4. **A drive** runs straight from the dropped kerb to the garage, at most 14 % steep. If the measured ground disagrees by more than 0.3 m, the garage floor moves, not the drive.
5. The scan's zero is not the game's. Take the middle difference between the scan's ground and `engine.getGroundAt` over 60 points of the square's streets, move the whole square by it, and write it down. More than 3 m: something is wrong, do not show the square.

## Joining the terrain

AIRPORTS has solved this for airfields, take the same way:

- `gradeTile` (`lib/fly/finish/airports/terrain.js`) gives every loaded terrain tile that touches the field a regular grid and new heights: raw + (wanted − raw) × share. For a street: wanted is the street's own surface minus 0.30 m, share is 1 inside and falls to 0 over the last 25 m of the outermost standing squares. The rim is common to both surfaces, so there is no step.
- It then calls `noteGroundChanged()` and the bend handler, and marks the tile so that it is not done twice. A tile may lie under an airport **and** a street: the mark (`userData.airports`), which `landmarks/level.js:26` shares already, must become a list.
- **Two things it cannot do yet.** It keeps no original: a street that leaves could not give the land back, and a second grading would start from the first. And its points lie 7 m apart on the finest tiles, 23 m on zoom 14 (`terrain.js:25`): on a slope that bends, 0.30 m are not enough and the old land shows through. So the original heights are kept beside the tile, and under a street the grid gets a point every 2 m, or the land is cut out there.
- **The height that others ask for.** `engine.setGroundProvider(fn)` (`terrain-engine.js:630`) takes one provider only, and the airports' engine puts its own back in every frame (`airports/engine.js:293`). Two more set one (`components/fly/observation/AirfieldGround.jsx:84`, `components/fly/airport/AirportAreas.jsx:30`), and the forest gives up as soon as there is any (`lib/fly/forest-surface.js:65`). So first of all, as a change of its own that moves all four: `engine.addGroundProvider(fn, rank)`, a short list, first answer wins; the airports and the lounge keep their meaning. Integrator's job, before GROUND starts.
- The square's surface fades into LAND's canvas over the last 8 m by `flyFadeOut`, with the photo's colour mixed in before that over 30 m.

## What is on the ground

Built in a worker from the inside out; each later piece presses the base surface down where it lies.

| Piece | From | How |
|---|---|---|
| Road | `roads[]`, width from `homes/street.js` | crowned surface in 1 m steps; stones, wheel tracks, tar lines over cracks, one patch every 60 m, manhole and inlet in the gutter |
| Kerb and gutter pan | beside the road | one profile drawn along, joint every 3.05 m, dropped at drives over 0.9 m with a soft bend |
| Strip, pavement | `homes/street.js`, footways of the map | slabs of 1.524 m, each its own body: edge with a 7 mm chamfer, 3 mm higher or lower than the next, a little tilted, own tone; one in fifteen cracked, one in forty lifted by a root |
| Drive | photograph, straightened | slabs, one long joint; oil in the middle of a parking place, tyre marks, lighter where the sun has it; or asphalt with a crumbling edge |
| Front walk | from the drive or the pavement to the step | 1.1 m, one bend |
| Beds | along the house, round trees | curved, 60 to 80 mm high in the middle, 46,000 chips in the test lot: within 8 m chips, beyond that surface |
| Setts, slabs, steps (old towns) | map surface tags, else the style book | rows or fans, each stone with its own tilt and tone within 8 m, relief in the surface beyond |
| Lawn | the rest | below |
| Patio, pool, fence, hedge | photograph, map | milestone 3 |

**Lot lines** are not free data. They follow from the middle between neighbours (`homes/lots.js`) and show only as a change in the mowing, a hedge or a fence.

## The lawn

| Ring | Blades a m² | A blade | Seen as |
|---|---|---|---|
| 0 to 6 m | 11,000 falling to 6,000 | 5 triangles, 3.4 to 4.6 mm wide | single blades |
| 6 to 25 m | 2,700 falling to 900 | 3 triangles, 8 to 18 mm wide | grass |
| 25 to 60 m | none, or one thin row at edges against the sun | | surface with sheen and stripes |

These are the numbers of the target picture (0.99 million blades in the `kerb` view). Test them on the owner's card first and take less where nobody sees it: the whole lawn has 1.5 ms.

- **Without a list of blades**: the near ground is a picture seen from above, 5 cm a texel: height, what lies there, colour, light. A visible cell of 0.5 m is one instance; the vertex shader makes its blades from the cell's own hash and reads the picture. The processor only sends cells. *Design, not tried in the game; HOMES makes whole houses the same way from a row and a vertex number.*
- **A blade**: 66 ± 12 mm high, in patches of 1 to 3 m taller or shorter by 14 %, bent over, turned at random, darker foot, five shades, 13 % dry. In winter in Ohio most of it is straw-coloured with green at the foot: `runtime.season.green`.
- **Not a carpet**: thin and mossy under trees, bare where people turn from the walk, clover in patches of 0.3 to 1 m, dandelions, a mole hill in one lawn of thirty, a tuft the mower missed at the post and along the fence.
- **The edge** to slabs is a cut: 20 to 40 mm of soil, blades leaning over it.
- **Wind** as everywhere in the game (`runtime.sky.windX`, `windZ`): tips move by 10 to 20 mm.

## Leaves and small things

Leaves by season and by the trees that stand there: 40 a m² under the maple in late October, one a m² on the drive, drifts in the gutter and in the corner by the garage; few and flat and brown in January. Test lot: 2,600 leaves of 40 triangles each, curled, no two the same. Twigs, acorns, pine cones, gravel by the drive, grit in the gutter, a bottle cap. In the first 8 m as geometry, beyond as spots of colour in the ground picture, or the drive looks swept from 10 m on.

## Things

The eight to fifteen things that make a lot lived in ([look.md](look.md#things-that-make-it-lived-in)) are GROUND's too, from the letter box to the bicycle on its side; what hangs on the house is HOUSES'.

- **Where**: `things.js`, pure: lot, house, style book, season, weather, hour and the house's seed in, a list of kind, place, turn and wear out. A thing stands where a hand would put it: bins by the garage or at the kerb, the hose at its tap, the ball at the hedge. Never on a walk, before a door or in a car.
- **What**: a kit like that of the houses, `art/finish/street/things/` as Blender scripts, `public/finish/street/things/*.glb`, three levels each, 300 to 6,000 triangles near, at most 40 different meshes a street.
- They take light from the cage of probes ([renderer.md](renderer.md)), throw shadows into the finest map and stop one's steps.
- First eight: letter box, two bins, hose on its reel, doormat, pumpkins and wreath by the calendar, basketball hoop, watering can, a car under a cover.

## Trees and shrubs

- **Where and how large**: `trees[]` with height and crown radius. First thin them out: a tree does not stand in the road, on a roof or on a market square with cafés unless the photograph shows green or a crown's shadow there. 244 trees in Colmar are too many.
- **Which kind**: by region, season and shape (narrow and high, broad, low). Ohio: maple, oak, ash, honey locust, Callery pear along streets, spruce, white pine. Alsace: plane, lime, horse chestnut, vine at the wall.
- **Near ones** (to 40 m): 60,000 to 120,000 triangles, limbs, branches, twigs down to 3 mm as geometry, single leaves along the last three orders of twigs. Two or three stand near at a time.
- **Leaves only at the tips, in balls, make cauliflower**: so the first target's trees looked. Real crowns show their branches, have holes one sees the sky through, thin out from the top in autumn, and hold three to five shades at once. The present ones do (`tree` in `reference/look/lot.py`).
- **Bark** is a scanned surface with relief, moss on the north, darker when wet, a flare at the foot where the roots begin.
- **40 m and beyond**: NATURE's forest through `runtime.forest.plant(key, tile, rows)`; its rows get the measured places and heights. The near tree stands exactly on the far one and fades in over it.
- Shrubs: box, spirea, yew, hydrangea; 13,000 to 17,000 leaves each in the test lot. Three sizes a kind, turned and scaled.
- Megaplants from Quixel are for Unreal only, by their own licence.

## Water, frost, snow

`runtime.sky.wetness`, `runtime.season.snow`, the real report. Wet: asphalt and slabs darker by a third and glossy, puddles where the height grid is lowest, drops from the gutter. Frost: grass and roofs white only in the shade. Snow: 30 to 200 mm on lawn, roofs, hedges and cars, a cleared walk with ridges beside it, footprints. Milestone 4.

## Files

`lib/fly/finish/street/ground/`: `heights.js`, `street-body.js` (road, kerb, pavement), `slabs.js`, `lot.js` (drive, walk, beds), `picture.js` (the view from above), `lawn.js`, `litter.js`, `trees.js`, `join.js` (terrain and provider), `ground.worker.js`; `lib/fly/finish/street/things/`. Art: `art/finish/street/ground/`, `.../trees/`, `.../things/`.

**What others get** (contract): `ground.at(x, z)` → `{ y, kind }`, scene coordinates, kind one of `lib/fly/finish/physics/ground.js` plus `wood`, `leaves`, `mulch`, `setts` and `gravel`, which it does not have; for footsteps, collisions, things and the camera. `ground.picture` (texture and its frame) for LOOK.

## Milestones

1. The front of the test lot: kerb, pavement, drive, walk, bed, lawn in rings, the first eight things, on the bench, with frame times → Gate 1.
2. The Ohio square from data: heights, streets, 41 lots, terrain joined, no step at the rim and none in the air when it appears → Gate 2.
3. Colmar's setts and steps; fences, hedges, patios; litter.
4. Weather and seasons.

## How we will know

- `verify-street-ground.mjs`: surface has no hole and no fold; cross section of ten streets within 10 mm of the design; no slab stands out more than 8 mm; `ground.at` equals the drawn surface within 5 mm at 2,000 points; the rim meets the terrain within 20 mm; no tree in a road, a house or a drive.
- Mean colour of the three lawn rings within 2 %, measured in the picture.
- Views `feet`, `street`, `kerb`; film along the pavement and across the lawn; from 1,000 ft down to the kerb without a seam.

## Risks

| Risk | Answer |
|---|---|
| Two million triangles of grass | rings are numbers; measured on the owner's card before anything is built on them |
| Heights of scan and terrain differ from place to place | one constant a square, wide rim, a limit above which the square stays closed |
| Streets of the map run beside those of the photograph | snap to the photograph first, HOMES does it already |
| A drive leads into a tree or a hedge | the check above, and the photograph wins |
| The ground looks new and even | JUDGE's view `feet`; wear has places, not percentages |
