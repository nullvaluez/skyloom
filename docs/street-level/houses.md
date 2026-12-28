# Houses: from a measured roof to a front door

Owner: HOUSES. What the finished house must look like is in [look.md](look.md), what belongs to it in [style-books.md](style-books.md), what is known about it in [data.md](data.md).

## Verdict

1. A house near the player is **real geometry at true size**, put together in a worker from `street.json`, a style book and the house's own seed. No model of a house is ever drawn by hand, no house is an instance of another one.
2. It is built **from the roof down**. The roof is what was measured. Walls rise to it, floors divide them, the front is composed last.
3. Blender makes the **parts** that have curves and character (door, handle, lantern, garage panel, post, shutter, chimney cap). Code makes everything that has a length (walls, laps, bricks at edges, trims, windows, gutters, shingles).
4. Today's homes (one model of some 420 triangles, 64 bytes a home, windows painted in the shader) stay what they are outside the standing squares. Up close they cannot be repaired: there is nothing there to refine.
5. The house of the test pictures is built this way by 400 lines of Python ([reference/look](reference/look)). It has some 70,000 faces and is put together in one to two seconds.

## Today's homes against the truth

Measured on one square of Powell, 41 real houses: 39 were found by the game (2 as two halves), and it drew 10 more where there is none, 7 of them in trees. The matched ones stood 3.0 m beside their place, turned by 2°, were off by 1.6 m in width and 2.0 m in depth, and the ridge was 0.9 m too low in the middle and off by 1.5 m. From 1,000 ft nobody sees that. In front of one's own house everybody does.

## Step 1: a closed roof

`street.json` gives flat faces (`z = a·x + b·y + c`), not yet a roof without gaps. *Tried on 26 December 2026 on both squares: [`reference/data/roofs.py`](reference/data/roofs.py), 110 lines, under 2 s a square.*

![](pictures/roofs-first-try.webp)

*Left Ohio, right Alsace, as the trial leaves them. One colour a face, yellow the walls of steps.*

1. **Straighten.** A face turns to the nearest wall direction within 6°. Pitches within 1.5° of each other become one: a roofer cuts one angle. Undone where the scan disagrees.
2. **Draw every line on which an edge can lie**: where two faces meet (ridge, hip, valley), where a face ends, the walls of the outline carried on inside. Lines closer than 0.35 m are one.
3. **These lines cut the outline into pieces.** Each piece takes the face its scan points lie on, with a price for every metre of edge and a higher one for a step. Whole patches change together.
4. **Rules that came out of looking**: no roof is higher than the highest point the laser saw; a patch below 1.5 m² or narrower than 0.6 m goes to its neighbour.
5. **Out over the wall** by the overhang of the style book. *Not tried.*

| Middle value (tenth, nine tenths of the houses) | Ohio, 41 houses | Alsace, 71 |
|---|---|---|
| scan points within 15 cm of the closed roof | 80 % (67, 86) | 66 % (44, 78) |
| the best the found faces could do | 85 % (80, 94) | 71 % (49, 81) |
| its highest corner against the scan | +0.08 m (0.03, 0.16) | -0.38 m (-1.83, 0.35) |
| pieces a roof; corners | 5; 32 | 4; 34 |

**What it teaches.** The first attempt gave each cell of a 0.25 m raster its face. Its numbers were as good (83 % within 15 cm, ridge exact) and its roofs were ragged and full of steps that no carpenter builds: **look at the roofs, the numbers do not see it.** The version with lines has straight edges by construction. Left to do: the third of the Ohio houses, by eye, that still have a false step or a strip where two faces should simply meet; faces that `houses.py` did not find, so that a gable has only one side; dormers, towers and mansards in Alsace. Two more tools for that: ask for each found face whether its mirror image fits, and try gable and hip over the rectangles of the outline as a rival for the whole roof, the cheaper one wins.

**A yardstick from outside.** [`roofer`](https://github.com/3DBAG/roofer) of TU Delft rebuilds the roofs of the whole Netherlands in this way, from a scan and outlines, and has a Windows build and a Python module. Its licence is GPL version 3: measure against it, do not build it into the game. It wants building points marked as such (class 6), which our two scans, as we fetch them, do not have: give it the points inside the outline. *Read, not tried.*

**Check** (`verify-street-houses`): no gap, no overlap, every point of the outline covered; within 15 cm of the roof lie at most two points of a hundred fewer than the found faces allow (that is 83 % in Ohio and 69 % in Alsace in the middle of all houses; the trial reaches 80 and 66); no corner more than 0.3 m above the scan, and a picture of all roofs that somebody has looked at. When SURVEY finds better faces, the bar rises with them.

Where it fails: fit one, two or three rectangles into the outline and give each a gable or hipped roof with the measured ridge and pitch. That is always possible, and it is what level 2 of the data uses anyway. The Netherlands and Switzerland deliver finished roof shapes: use them.

**The outline is not the wall.** Machine outlines (Microsoft, most of the United States) are drawn from the air and follow the roof's edge: the wall stands inside by the overhang, 0.30 to 0.40 m. Outlines from a land register (France, Netherlands) follow the wall. `street-map.mjs` keeps the source of each house. Getting this wrong makes every house 70 cm too wide, and roofs without shadow.

## Step 2: the body

SURVEY finds porch, garage and chimney in the scan by the rules below and writes them into `street.json`; HOUSES builds them.

- **Eave** of each face: its height above the outline, not the `eave` field, which is spoiled by porches.
- **Storeys**: (eave − floor above the ground) / 2.85, rounded; a garage or porch is a body of its own with its own eave.
- **Garage**: a lower part 5.5 to 10 m wide that reaches the drive side or stands in front. Its gable looks at the street in nine of ten.
- **Porch**: a flat or gently sloped face less than 2.5 m deep, 2.5 to 3.4 m high, in front of the front wall.
- **Chimney**: scan points 0.5 to 2.5 m above a face in a patch of less than 1.5 m². Placed exactly there.
- **Ground**: walls go down to the measured ground at each corner plus 0.4 m. On a slope the foundation wall shows on the low side, and the garage follows the drive.

## Step 3: the front

The front wall is known for every house (`front.wall`). Its division is a small search, not a template:

1. Cut the front at the corners of the outline, at the valleys of the roof and at the eaves of different height. Each piece is a bay with a width, a height and perhaps a gable.
2. Give each bay a use: garage where the drive arrives, entrance where the address point lies on the wall or beside the garage, living rooms for the rest.
3. Fill by the grammar of the style book. Several fillings are possible: count points for lined-up openings, even walls between them, a middle axis under a gable, at least 0.4 m to a corner. Take one of the best three by the seed.
4. Look at the neighbours, left, right and opposite: at least four of nine traits differ ([requirements.md](requirements.md#houses-each-one-its-own)).
5. The sides and the back get their own, simpler rule. They are seen from the drive and from the drone.

**The seed** is the hash of the Overture id under which the house was first seen; `mine.json` keeps that id from the player's first answer on, so that neither an answer nor a new release of the map draws the lots again. It decides everything that is not measured. The same house is the same house next year.

**What the photograph adds**: the colour of the roof (`homes/roof-look.js` does it today), solar panels, the drive, the pool, the trees that have grown since the scan. Not the colour of the walls: one sees a few centimetres of them, smeared.

## Step 4: parts

| Part | Made | Triangles 0 to 12 m | 12 to 40 m | 40 m and farther |
|---|---|---|---|---|
| Wall with laps, corner boards, bands | code | each lap its own strip | the same | flat, laps by formula in the shader |
| Brick wall | code | flat wall, relief in the surface; real bricks only at outer corners, sills, arches | flat | flat |
| Window with casing, sill, sashes, bars, glass, blind, room | code | 700 | 220 | 24 |
| Front door with frame, panels, sill, side light | kit | 4,000 | 600 | 30 |
| Garage door | kit panel, repeated | 6,000 | 900 | 40 |
| Roof | code | shingles as thick strips on the lowest rows, the ends and the ridge, elsewhere surface | edges only | flat with an edge |
| Gutter, elbows, down pipe, straps | code | 1,800 | 400 | 40 |
| Post, rail, steps | kit and code | 1,200 | 250 | 24 |
| Lantern, handle, bell, tap, meter, vents | kit | 300 to 3,000 each | 40 to 200 | gone |
| **A whole house** | | **90,000** | **18,000** | **1,500** |

Budgets to be corrected by measurement at milestone 1. For comparison: the test house has some 70,000 faces, mostly quads, with real laps, real bricks, and no shingles left out.

**The kit** lies in `art/finish/street/<style>/` as Blender scripts and in `public/finish/street/<style>/*.glb`, one file a style, metres, origin at the part's place on the wall, front to -y, three levels each. Our own work, entered in CREDITS.md. Windows are not kit parts: they come in every size, and code keeps a 38 mm frame 38 mm wide.

## Step 5: what a point carries

```
position   3 × float32     street metres, relative to the square's middle
normal     2 × int8        octahedral
surface    uint8           index in the table of surfaces
tone       uint8           this board, brick, tab: darker, lighter, other
wear       2 × uint8       wet and dirty: distance to the ground, below a joint, under an overhang; touched
uv         2 × float16     metres along the wall and up
```
22 bytes, filled to 24. The light is a buffer of its own with the same order of points, written by LOOK, because it changes with the sun and the house does not.

- **Edges longer than 30 cm are split**, 15 cm within half a metre of the ground, of a corner or of an overhang: the light sits on the points ([renderer.md](renderer.md), 1).
- **Four meshes a house**: the body (walls, roof, slabs) and the small parts, because they go into different sun maps; the glass; the leaves. All houses of one band and square in one batch.

**Faces look outward.** Stored light shows every face that is turned the wrong way as a black patch; a path tracer hides it. In the proof half the faces of every box looked inward, and black strips lay under the porch beam. The builder of each part turns its faces away from its own middle, and the check shoots one ray per face.

**Nothing floats.** Each part knows what carries it: a check looks 5 cm below every foot (steps, posts, pots, pipes) for something to stand on. Three such mistakes were in the target scene until somebody looked at it one to one or walked up to it: a porch step that hung 2 cm over the ground, a foundation wall that covered the lowest 18 cm of the garage door, and a door without the sides of its frame, so that one saw past it into the empty house.

## Step 6: number, name, letter box

- **Only real numbers.** `numbers[]` of the house, never an invented one in the game. On the bench, in test data and in every picture an invented number stands in its place. Two numbers: both, or the range as written in the register.
- **Where**: the style book's first place that is visible from the point where one arrives. Checked by a ray from there: in the first version of the target picture a porch post stood before the plate, and nobody noticed until the picture was finished.
- **How**: within 12 m the digits are solid, 3 to 12 mm deep, cut from an outline font; farther away they come from the letter picture of the homes (`homes/glyphs.js`, has digits). Three makes per country: single metal digits, a plate, painted on the letter box or on the kerb.
- **Size**: 100 mm digits are 12 pixels high from 15 m, at 1440 rows and the walking lens, and 17 from the kerb of the Ohio square, 11 m away. That is just readable, as in life. The letter box is where one reads it first.
- **Street name** at the corner from `roads[].name`, on the sign of the country: green blade on a post, enamel plate on the house.
- Fonts: free ones only, entered in CREDITS.md. Barlow Condensed is there, its narrow digits are wrong for most plates; look for one like Interstate or Neutraface under the OFL, one like the French enamel plates.

## Step 7: behind the glass

A window that shows black is dead, one that shows a room sells the whole house.

- To 25 m a real box: floor, ceiling, three walls, depth 3 m, one lamp, one large piece of furniture as a dark shape, one picture. Curtains, blinds or shutters in one of six states per room, not per window: two windows of one room match.
- Farther away the box is drawn in the pane's shader.
- By day rooms are dark, 0.02 to 0.08 of the light outside, with light on the sill and floor near the window. In the evening one to four rooms are lit, warm, from 2,700 K. HOMES decides today how many rooms are lit at this hour (`uHomeNight` in `homes/house-shader.js:290`), on which nights people stay up (`homes/nights.js`) and which home hangs up strings of light at Christmas (`XMAS` in `homes/row.js`): take the same answers from the same row, so that a house does not change when one lands.
- No people inside.

## Step 8: handing over to today's homes

- Inside the standing squares, three by three, every house is ours, out to their rim 120 to 350 m away; the far ones are one mesh of some 1,500 triangles. So nothing changes hands while one walks. Outside them HOMES draws. Its rows are replaced by better ones when `street.json` exists: true place, size, ridge, roof kind and colours, written by the same code (`homes/row.js`) from the measured house. Then the house one sees from the air is the house one lands at.
- Within a standing square a home gives way: `hmVertex` in `homes/house-shader.js:215` folds a home away when it returns false. It gets a short list of squares with how far each has come (0 to 1), and fades with `flyFadeOut` in the fragment stage. The same for its things (`props-shader.js`) and the ground painted under it (`paintInto`, line 250). Its garden trees and cars are lent to NATURE and LAND by whole zoom-14 tiles, 64 squares each (`lend()` in `homes-engine.js:239`): to fade them by square, their shaders need the same list.
- CITY draws row houses and dense quarters, not HOMES (`homes/taken.js`). In Alsace it is CITY's houses that must give way. Ask its owner documents first: [docs/finish-line](../finish-line/README.md).
- Crashes and the camera: register the walls of the square as columns the same way (`registerBuildingLayer`, `collect()` in `homes-engine.js:260`).

## Files

`lib/fly/finish/street/houses/`: `roof.js` (faces to closed roof), `body.js`, `front.js` (grammar and search), `parts/*.js` (wall, window, gutter, shingle, steps, one file a part, pure functions that return arrays), `number.js`, `rooms.js`, `house.worker.js`, `styles/<key>.js` (one book each, data only). `rooms.js` makes the room behind a pane; the glass before it is LOOK's. Pure code without three.js, so that Node checks it and Blender's pictures can use it too: `scripts/street/house-to-glb.mjs` writes a house as glTF.

## Milestones

1. The test house of `reference/look` rebuilt by the JavaScript builder, laid over the Python one: every edge within 2 mm, except what is drawn by lot (the jitter of bricks, the widths of shingles, the tilt of panes), where mean and spread must agree. This proves the parts, before anything is invented.
2. One real house of the Ohio square with its measured roof, full front, sides and back → Gate 1.
3. All 41, each its own, and HOMES gives way to them → with GROUND and LOOK Gate 2.
4. Colmar: walls that lean, timber, 72 houses that touch.
5. Better rows for HOMES, hand-over in flight, no jump on film.

## How we will know

- `verify-street-houses.mjs`: roofs closed and within tolerance, faces outward, nothing floating, no opening closer than 0.4 m to a corner, number visible, no two houses of a square alike, same seed same house, build time.
- Pictures: `kerb`, `door`, `eave`, `rear`, `drone` of ten houses drawn by lot, not chosen.
- A list, kept by JUDGE, of what a builder would laugh at.

## Cost

Building one house for the near band: at most 60 ms in a worker. A square with 41 houses in bands: under 1.5 s with four workers. *Targets.*

## Risks

| Risk | Answer |
|---|---|
| Real roofs are messier than the test square | the rectangle fit as a fallback, and a counter in the check: how many houses fell back |
| Every house looks like the next | style books give shares, neighbours are compared, wear and things differ; JUDGE has "rhythm" as a view |
| A wrong front on somebody's own house disappoints more than none | say that it is guessed, open the editor with one press ([own-home.md](own-home.md)) |
| Two builders, one in Python, one in JavaScript, drift apart | Python is thrown away after milestone 1 |
| Triangles | bands and budgets above; bricks and laps by formula beyond 12 and 40 m; 370 far houses of 1,500 are half a million |
