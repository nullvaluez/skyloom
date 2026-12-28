# Renderer: how a street gets its light and its surfaces

Owner of this document: LOOK. (LIGHT, in capitals, is the area of the Finish Line whose code this one uses.) What it should look like is in [look.md](look.md); this one says how.

## Verdict

1. **The street is drawn by the game's own renderer: three.js 0.185.1, WebGL2, inside the existing frame graph.** No engine is changed for the prototype.
2. This is not a hope. The same test house was drawn twice from the same camera: traced by Cycles, and live by three.js in a browser with nothing traced at that moment. At fifteen named places at the door the two differ by 2 of 255 in the middle, at eighteen seen from the kerb by 5 ([pictures/door-traced-and-live.webp](pictures/door-traced-and-live.webp), [pictures/kerb-traced-and-live.webp](pictures/kerb-traced-and-live.webp)). Side by side one still finds the live one: the pane beside the door and the metal sill mirror another place than in the traced one, the roof is a shade darker, the neighbour's wall is a little blotchy. All numbers: [evidence.md](evidence.md#one-house-traced-and-live-tried).
3. What carries the picture, in this order: **parts at their true size; light that was traced beforehand; one live sun with very fine shadows; grass as blades; windows with something to mirror and something behind them; scanned surfaces.** The engine is not on the list.
4. Not proven yet, and therefore the first work of this lead: the frame rate on the owner's graphics card, a picture that is calm while walking, a whole street instead of one house, the light traced in seconds on the player's own card, and all of it inside the game's pipeline. The proof draws with three.js on a page of its own; anybody can walk round it: [demo/street-test.html](demo/street-test.html).
5. If the first gate fails there is a second road, Unreal 5.9 on the desktop. The owner decides, not the team ([last section](#if-it-is-not-enough)).

This touches two earlier decisions and says so openly. Decision 1 of the Finish Line ("the game stays in the browser, on three.js 0.185.1 and WebGL2") **holds**. The sentence in PRODUCT.md that no second terrain overlay is to be introduced is **bent**: within a street square of some 200 metres, the measured ground replaces the drawn one. Nothing else may use that as a precedent.

## The proof, and what is in it

Everything is in [reference/look](reference/look) (the house, made by our own Blender scripts) and [reference/live](reference/live) (the light calculation and the browser page).

| | |
|---|---|
| Scene | one lot at true size, six simpler neighbours, lawn, kerb, road, trees; 90 meshes, 279 placings, 19.6 million triangles, 5 million of them grass; no levels of detail |
| Light traced beforehand | 2.17 million points on 81 meshes, 4 bounces, 48 rays a point for wide smooth faces and 8 for dense ones, once for the sky and once for all bounces; 507 s on four processor threads that had other work too, scene building included |
| Stored | two colours a point: light straight from the sky, and light that has bounced, the sun's included |
| Live | the sun itself, from two shadow maps of 4096² (7.3 mm and 32 mm a texel), soft by its true size (0.533°) and the distance of what casts |
| Glass | one mirrored picture of the street for all panes of the front, a real room with curtains behind |
| Surfaces | formulas only: colour, roughness and fine relief from one 64³ noise texture. **No photographs, no scans.** |
| Grass | blades with light shining through, brown at the foot, lit by the light stored on the ground |
| Picture | 12 to 20 frames with the camera moved by parts of a pixel, added up; AgX with medium high contrast, by a table taken from Blender itself, so that both pictures are developed alike |
| Drawn by | software (SwiftShader) on a cloud computer, 2 to 8 s a frame. **This says nothing about speed on a graphics card.** |

The step from picture to picture is in [pictures/what-light-does.webp](pictures/what-light-does.webp): the same house, the same colours, first with flat light, then with sun shadows, then with the traced light. The first looks like a game from fifteen years ago.

### Faults of the proof, so that nobody makes them twice

Each of these was in a picture, was looked for and is repaired in the scripts.

| Seen | Reason | Rule |
|---|---|---|
| A black strip under the porch beam | half of the faces of every box looked inward and gathered their light inside the box. The traced picture never showed it | every solid part turns its faces away from its own middle (`outward` in `reference/look/geo.py`), and a check shoots a ray from each face |
| The elbow of the downspout black | the rings of the pipe did not stand square to its way, the elbow was flat | a ring stands square to the path (`gutter` in `parts.py`) |
| Blotches on the neighbour's wall | placed copies of a house shared the light of the first | light belongs to a **placed** house, never to a model |
| Blotches on smooth beams | too few rays where points lie far apart | bricks, laps and leaves lie close and take the mean of many: 8 rays are enough. Wide smooth faces get six times as many |
| Light in steps along the bricks | rays averaged in fixed boxes | average over many small boxes laid at random (`smooth.py`, 24 passes), never across a corner |
| The fine dark line under each lap gone | that very averaging wiped it out | points right under an overhang stay out of the mean, and the shader draws the line: `t` below an edge that stands out by `e`, the sky's light is `t / √(t² + e²)`, the bounced light about half of that loss |
| Joints first black, then too bright | the mortar is one plane behind the bricks: first its own points lay in the dark, then it got the full light of the bricks | relief below 2 cm is lit by formula. A joint of width `w` and depth `d` sees `√(1 + (d/w)²) - d/w` of the light: 0.55 at 9.5 by 6 mm, 0.66 with its own bounces. The sun reaches `1 - (d/w)·tan` of it, for the upright and the level joints apart |
| Posts and garage door like marble | shadows of twigs 20 m away drawn too sharp: the search for what casts reached 3 cm, and such a twig blurs over 19 | search as far as the widest edge anything there can throw, count only what lies inside the sun's own cone. LIGHT's `flySunSeen` does it already |
| A wall shaded by its own boards | the coarse map at a flat angle | push the point off the wall by 3 texels there, 1.2 in the fine map |
| Windows full of empty sky, curtains pale | the mirror left out every house, not only our own | the mirror shows the houses opposite, and its near plane lies on the glass (`layNear` in `bench.js`) |
| Flowers, shrubs and tufts pale and flat | they got the light of the open sky | every plant near the house has points of its own, one value a leaf is enough |
| The lawn pale | the soil between the blades was lit as if no grass stood on it, and the blades shone too much | soil under grass gets 28 % of the light, the sheen of a blade follows Fresnel |
| The whole live picture paler, strong colours washed out | the last step was a well-known short formula for AgX. It puts middle grey at 128 instead of 118 and red at 171, 55, 41 instead of 160, 26, 0 | **send known colours through both last steps before comparing anything** (`tone.py` does it with 4,000 in seconds). Before that was done, faults had been searched for hours in the light, which was right |
| Brick spotted, everything a little dirtier than in the traced picture | our noise spread 1.45 times as wide as Blender's, so every threshold was crossed too often | when two programs should show one surface, compare the numbers of the formula first (mean and spread over 60,000 points, `noise.py`), then the pictures |
| Clean things look dirty all over | dirt from noise alone | dirt only where water runs and mud splashes: under sills, on the lowest 40 cm |
| The number behind a porch post | nobody stood at the kerb and looked | a check: the number is visible from where one arrives |

## The light

### 1. What does not move: traced once, stored on the surface

Each point of the near lots holds **sky** (what comes straight from the sky, its colour included) and **bounce** (everything that was reflected at least once, the sun's light included). The live sun is added on top and never stored. So:

`light = sky · (sky now / sky then) + mix(bounce, bounce next, t) + lamps · how far lit + sun · shadow · max(0, n·s)`

A cloud before the sun, a darker sky or a lamp that comes on changes factors, not files: the light of all lanterns and lit rooms of a lot is traced once more by itself. When the sun has moved by about 3°, some twelve minutes, the next `bounce` is traced and `t` runs from 0 to 1 in two to four seconds; nothing swaps.

- **Points**, not unwrapped pictures: the builder of the houses knows its own faces, so it simply splits edges longer than 30 cm (15 cm within half a metre of the ground, of a corner or of an overhang). No unwrapping, no seams. The proof did this, and at 4 m it holds.
- **Size**: a buffer of its own beside the point, 16 bytes: sky, bounce, bounce next, lamps, each a colour in RGB9E5, read as an integer and unpacked in the vertex shader, because WebGL2 has no such vertex format. The first version of the test lot had 860,000 points: 14 MB. Full detail for the five nearest houses, one point a metre for the rest: about 90 MB on the card. *Calculated.*
- **Join before tracing**: every mesh costs a fixed effort (some 2.5 s a pass in our script), so many small ones are traced as one.
- **Things**: pots, bins, cars, people take light from a small cage of probes, 1 m apart within 30 m, not from points of their own.
- **The lawn** takes the light of the ground under it from a picture seen from above, 12 cm a texel. A blade is darker toward its foot (0.22 to 1).

**Who traces.** For the prototype Blender does, called by a script on the owner's PC with the card (Cycles with OptiX), eight positions of the sun a day for the two test squares, results in the local store (a player's store keeps the last three positions of a place, PERF-19). The proof took eight and a half minutes on four processor threads for a lot and its neighbours; a modern card should need seconds. *That is an estimate; measure it first.*

For any address the game traces itself, behind the descent. The clean way is a **WebGPU compute worker**: it has its own device, touches nothing of the WebGL picture, gets the triangles of the square, sends back a few megabytes. The tree of boxes can come from `three-mesh-bvh` (0.8.3 is in the project, MIT). 17 million paths a lot, four bounces. *Read, not tried.* In slices of 2 ms a picture ten seconds of the card's time would take 83 on the clock. So the light comes in two steps (PERF-16): an eighth of the rays, smoothed as `smooth.py` does it, in slices of up to 8 ms during the breaths of the way down, when the picture hardly moves; then the rest at 2 ms a picture while one walks, faded in each time the rays have doubled. *Calculated, not tried.* If the browser has no WebGPU, only the game's one sky for all places stays (`flyAmbient`): flat under every porch. Better then to ship the light of the squares one keeps, made beforehand.

### 2. What moves: the sun

LIGHT's shadow maps stand still in the world and are drawn again one a frame (`lib/fly/finish/light/sun.js`). They have what a street needs, except fineness:

| Cell, metres a texel | today | on foot |
|---|---|---|
| 1st map | 0.125, near the ground 0.045 (`LOW_CELLS`, `sun.js:22`) | **0.008**, reaches 16 m |
| 2nd | 0.25 (0.125) | **0.03**, reaches 60 m |
| 3rd | 0.5 | 0.125 |
| 4th to 8th | 1.1 to 30 | the same |

One map is 4096 by 2048. The ground program has no free texture left (16 is the limit), and none is needed: the layers exist, only their cells change by `low`. Three things to know. The cell is the size **across** the light; up the light it is two to three times that, as high as the world in the map needs (`sun.js:152`): measure the finest line one sees, not the number. `low` also serves the lounge, taxiing and parked aircraft: the street asks for its own cells and leaves theirs alone. The layers of the aircraft and of the traffic beside it (`HERO`, `WING`) could hold one more near map, but only while one's aircraft is out of sight and no traffic is near (`sun-rig.js:44, 67`).

New meshes need a name and a line in `LIMITS` (`lib/fly/finish/light/casters.js:16`): the coarsest map each kind is drawn into. `street-body` 1.1, `street-part` 0.03, `street-leaf` 0.03, `street-twig` 0.125, `street-blade` never. That is why the body and the small parts of a house are two meshes.

The soft edge follows the true size of the sun: a gutter 3 cm off the wall draws a sharp line, a branch 12 m away a blur of 11 cm. This difference is half of what makes a shadow believable. LIGHT's way (`flySunSeen`, `lib/fly/finish/light/sun-glsl.js`) is right for it and is kept: eight looks for what casts, each farther out than the last, from half a texel to the widest edge possible, then six for the light.

### 3. The last centimetres

The game's occlusion (`image/occlusion.js`) darkens indirect light where things touch. Stored light already knows everything larger than its 15 to 30 cm, so on the street the reach of the occlusion must fall to 20 cm: the leaf on the slab, the foot of the post, the gap under the door. Today it is fixed in the shader, at least 1.2 m (`occlusion.js:36`), with a contact line of 1.4 m that takes sunlight too (`:18`): both become numbers of the frame, a seam in IMAGE.

### 4. How it fits into the frame

- Street meshes stand in the world pass (order 300) and write `flyTag(share)` with their true share of indirect light, so cloud shadows and occlusion work.
- **The game's own light of the shade must not come on top.** Every material with three's own light loop gets `flyAmbient` by itself (`image/shader-gate.js:32`). So set `flySkyShare = 0.` before the lights chunk (`image/chunk.js:5`), and add the stored light instead. Do not lift shadows by hand.
- The probes of LIGHT (`light-pass.js`) are no concern: the pass is wired in and **switched off** (`light/gate.js:9` asks for `place: true`, the block has no such key). Do not give the street a number from `allocMover()` to get out of its way: a moving body is treated differently by the sun's soft edge (`light/gate.js:28`), by the rebuild (`image/resolve.js:33`) and by the fades.
- Every new program needs its own cache key and an entry in the street's own prewarm, which runs on the way down and never at the game's start (PERF-2, PERF-11), or the first look at a street stalls (see [docs/traps.md](../traps.md)).
- The world is bent: 1 mm at 120 m, 10 mm at 350 m. Each square gets one drop, that of its middle, in its matrix. No patched vertices.
- View space is k = 1 / cos(latitude) times life size (`lib/fly/true-scale.js`): every length in a shader is multiplied by k, or relief and shadow edges are a third too small in Ohio.
- The near plane is 2.5 m in flight, 0.08 m in the lounge. On foot 0.05 m, set on the camera and given back as the lounge does (`airport-watch-runtime.js:1471, 648`); `applyDynamicNear` does nothing here. The composer must be told (`syncComposerCamera`, `:88`).
- **Standing still.** Photo mode gathers up to 96 samples of one view, because there the world is held (`atRest`, `image/pipeline.js:260`); everywhere else the rebuild remembers some 24. Standing in front of one's own house and looking is the moment the street is judged first, so it gets the same: what does not move is gathered, what moves by itself (blade tips, leaves, clouds' shadows, cars) stays out of the sum and goes on through the ordinary rebuild. A seam in `atRest`, this lead's first milestone.

## The surfaces

The proof has none but noise, and reads as real from 4 m on. Below 2 m walls, slabs and doors are too even. So:

1. **Relief you can put a finger on is geometry**: laps of siding (12.5 mm), window frames, sills, trims, gutters, door panels, steps, shingles at the eave.
2. **Relief below 2 cm is in the surface**: height and normal pictures for bricks and joints, wood grain, the pores of concrete, asphalt. With parallax within 4 m for brick, cobble and mulch.
3. **Resolution**: 1.0 to 1.5 mm a texel within 3 m. A 2048² picture then covers 2 to 3 m, so each surface needs a second, larger pattern over it (colour, dirt, damp, 0.5 to 8 m) or it repeats.
4. **Four things vary on everything**: colour from piece to piece (each brick, board, shingle, slab has its own), roughness, dirt by place, and age.
5. **Set for the prototype, twenty**: vinyl siding, fibre cement siding, red brick, tan brick, sandstone, lime plaster, old oak, painted wood, painted metal, asphalt shingle, clay beaver-tail tile, slate, broom-finished concrete, old asphalt, granite setts, cobble, mulch, lawn soil, bark, glass dirt. Three pictures each (colour, normal with height, roughness with occlusion and dirt), 2048², BC7: about 320 MB. Fewer at a time: a street uses eight to twelve.

**Where they come from.** Poly Haven and ambientCG are CC0 and may lie in the repository. Quixel's Megascans have been free for any engine again since 5 November 2026 (over 23,000 assets), but may not be handed on as files: they may be used in the local store and inside a packed product, **never in this public repository**. They need the owner's own Epic account and their word. Everything enters [CREDITS.md](../../CREDITS.md) file by file.

## Glass

A house without real windows is a box with stickers. A pane does three things:

1. **Mirrors the street that is really opposite.** Within 25 m: one mirrored drawing for the plane of the front the player looks at, half size, only near things and the sky. Beyond: a picture taken once from the middle of the street, corrected for the place of the pane.
2. **Is never quite flat.** Each pane tilted by up to 0.2°, a slow wave of a few hundredths of a degree. Reflections then break from pane to pane, the surest sign of a real window.
3. **Shows a room.** Depth 2 to 3 m, curtains or blinds in one of six states, a lamp, a picture on the wall. Transmission about 0.83 a double pane, reflection from 8 % head on to nearly all at a flat angle. In the evening the room wins, at noon the street does.

## The lawn

GROUND makes it: blades, rings, what grows between them, all numbers in [ground.md](ground.md#the-lawn). LOOK gives the shader of a blade and watches the cost.

- A blade is lit by the ground under it, darker toward its foot, light shines through it, and its sheen follows Fresnel. The soil between blades gets 28 % of the light.
- Farther away, where blades end, the surface has the same mean colour and **no sheen of its own**: looking toward the sun a bare surface shines white like snow between the last blades. Blades break up a mirror, so what stands for them must not be one.
- Cost is the risk. The proof draws a million blades, 5 million triangles, without thinning. Target on foot: 1.5 ms.

## Bands of distance

At 1440 rows and the walking lens of 42° one pixel of the full picture is 0.53 mm at 1 m, 2.7 mm at 5 m, 5.3 mm at 10 m, 21 mm at 40 m, 64 mm at 120 m; at 50°, the lens on 16:9, a fifth more.

| Band | Distance | Houses | Ground | Light |
|---|---|---|---|---|
| Touch | 0 to 12 m | all parts, relief, scanned surfaces, hardware | blades, leaves, joints, cracks | stored points at 15 to 30 cm, 8 mm sun map |
| Opposite | 12 to 40 m | all parts, small ones simpler, relief by normals | thin blades | stored points at 30 cm, 30 mm sun map |
| Down the street | from 40 m to the rim of the standing squares, 120 to 350 m away | one mesh a house, frames and gutters kept, laps as a filtered pattern | lawn surface | one point a metre |
| The town | outside the standing squares, to 600 m | HOMES, but with the measured outline, roof and colours | LAND | as today |
| Beyond | from 600 m | as today | as today | as today |

Every change between bands fades by `flyFadeIn/Out` over at least 0.4 s and is judged on film. **Fine regular lines are the classic trap**: siding, blinds, shingles and railings shimmer from some 40 m on. The shader must average the pattern over the width of the pixel by formula (lap shadow included) instead of drawing it.

## Budget on foot, 5120x1440, Ultra

Targets, nothing measured, for the size at which the game draws on that screen: 3,413x960, rebuilt to 5120x1440 ([why](requirements.md#performance)). The city's towers, the cockpit and most effects are out of the picture, which pays for the street.

| | Graphics card, ms | Main thread, ms |
|---|---|---|
| Houses, parts, props | 2.8 | 0.8 |
| Ground, lawn, leaves, trees | 2.6 | 0.6 |
| Sun maps, two fine ones more often | 1.4 | 0.6 |
| Mirror picture | 0.8 | 0.4 |
| Town and land behind | 1.6 | 1.6 |
| Sky, air | 1.0 | 0.3 |
| Image: occlusion, rebuild, tone | 2.35 | 0.4 |
| Tracing a slice of light | up to 2 when there is room | 0.2 |
| Walking, sound, words | 0.1 | 0.8 |
| The renderer itself: sorting, matrices, handing over | in the parts | 1.5 |
| What still runs of the flight: streaming, weather, traffic overhead | 0 | 1.5 |
| **Together** | **12.7 without tracing** | **under 9** |

Memory for a street on top of the game: at most 900 MB on the card, 400 MB beside it. Draw calls: at most 400 for the street. The proof used 88 to 135 for the picture itself, sun maps and mirror not counted, with nothing merged.

The game of today needs 15.1 ms on the main thread over Columbus and 18.9 over Midtown (in flight, 26 December, build n96). So on foot much of it has to rest: step F8 of the [work plan](work-plan.md#phase-0-foundations) finds out what. All limits, the tiers for weaker cards and the order in which quality is cut stand in [requirements.md](requirements.md#performance).

**The main thread is the scarce one** ("the card has room, the main thread has not", FLY_FINISH_LINE.md). So: everything is built in workers, handed over as typed arrays, uploaded in pieces of at most 1 MB a picture, 4 MB on the way down, and the parts of a square are drawn as few large instanced or batched meshes.

## If it is not enough

Gate 1 ([work-plan.md](work-plan.md)) is one house front with lawn and kerb on the owner's screen. If the owner says no after two honest rounds of critique, this is what is true about the other road:

- **Unreal Engine 5.9** (10 December 2026) has Nanite, Lumen, MegaLights and hardware ray tracing, uses Megascans directly, and its editor can be driven by agents through its own MCP server. It is the shortest way to the last ten per cent of a still picture on a desktop.
- It is no shortcut for *any address*: houses that are put together while the game runs do not become Nanite meshes in a finished program, and its export to the browser is experimental, without the features one would choose it for.
- Two engines in one product: the flight in ours, the street in Unreal, handed over inside a cloud during the descent. Possible on a desktop; no walk to the aircraft, no flight over the same street in the same light, two of everything to maintain.
- Nothing made until then is lost. `street.json`, the kits (glTF), the surfaces, the style books and the target pictures do not know which engine draws them. **Keep it so.**

A comparison costs little by then: the same `street.json`, the same parts, one front. It is the owner's decision, with both pictures side by side.

## Milestones

1. **The bench.** The proof's scene, clean, in the project's own renderer at `/dev/street`, on the owner's card, with real frame times; the finer sun maps; standing still gathers samples. Then one house front of [style-books.md](style-books.md) with real glass, a lawn in rings and, last, surfaces. → Gate 1.
2. **In the game.** Tags, sun maps, exposure, prewarm; standing still and walking slowly on the Ohio square, at noon, at 7° of sun, under cloud, at dusk with lit rooms.
3. **The street.** Bands, budgets, light for several positions of the sun, no shimmer on film.
4. **Any address.** Light traced on the player's card behind the descent and renewed as the sun moves.

## Risks

| Risk | Answer |
|---|---|
| Beautiful still, restless in motion | film strips from the first milestone; patterns averaged by formula; blades that end in the lawn's own colour |
| Lawn or mirror too dear | rings and size are numbers in the block; a sharp cube instead of the mirror |
| The bench shines, the game does not | the bench uses the game's own display step (`image/display.js`) and the same chunks from milestone 1 on |
| Tracing on the player's card stalls the picture | slices, and behind the breaths of the way down first; Blender's files as long as it is not solved |
| Shader programs link in the middle of a walk | few programs, one uber surface with switches in data, all in the street's own prewarm |
| The look turns grey or brown | the owner's rule: own colours, deep shadows, glow in the distance. Compare with the look pictures in the game's own tone step, not in AgX |
