# Architecture: where it all goes, and who may touch what

Owner: the integrator. Changes to this document go through them. Line numbers are from commit `af34dfb` (`main`, build n98, 26 December 2026); if a line has moved, search for the name.

One word means two things here: the lead **ARRIVAL** builds the way from an address to a door, in `finish/street/arrival/`. `FINISH_ARRIVAL` with `finish/arrival/` is an area of the Finish Line: the fall to Earth while the game loads.

## One picture

```
 typed address ──► find ──► square 17/x/y ──► street.json ─┬─► houses ──┐
                                                           ├─► ground ──┼─► light ──► drawn in the game's own frame
 local store ◄── fetch, measure (once a square) ───────────┘            │
                                                            walk, look closer, arrival, sound
```

- **Data** know nothing about drawing. **Builders** (houses, ground) are pure: data in, typed arrays out, no three.js. **Look** turns arrays into pictures. **Arrival** and **walk** only use what the others offer.
- Everything heavy happens in workers. The main thread hands over buffers and moves the camera. What each part may cost, in milliseconds and megabytes, is a requirement and not a hope: [requirements.md](requirements.md#performance).
- Everything engine-neutral stays engine-neutral: `street.json`, the kit (glTF), the pictures of surfaces, the style books. See the last section of [renderer.md](renderer.md).

## Switch

One new area of the Finish Line, key `street`, off until the owner has seen it.

```js
// lib/fly/fly-constants.js, after the last area (FINISH_ARRIVAL today)
/** FINISH_STREET: any address, on foot (lib/fly/finish/street/). Nothing of it is loaded before somebody asks for a street. */
export const FINISH_STREET = {
  enabled: false,
  find: true,      // addresses in the two search fields
  drop: true,      // the way down; off: a plain cut
  walk: true,
  mirror: true,    // panes mirror the street that is there
  bake: 'file',    // 'file' | 'card' | 'none': where the stored light comes from
  sound: false,    // off until it has been heard
}; // owner STREET
// --- FINISH LINE seam: FINISH_STREET ends above this line -----------------------
```

The full list of places a new area touches, all by the integrator, in one commit, before anybody else starts:

1. `lib/fly/fly-constants.js`: the block above.
2. `lib/fly/finish-line.js`: import, `FINISH_STREET_CFG = pinned(FINISH_STREET, '__flyFinishStreetOverride')`, `FINISH_STREET_ON`.
3. `components/fly/finish/slots.jsx`: import of `./street/mounts` and a line in `AREAS`. `mounts.jsx` exports `World`, `Root`, `Shell`; each returns null and loads its real part by `import()` when a street is asked for, so that the first load does not grow by a byte.
4. `lib/fly/finish/replaced.js` and `lib/fly/finish/street/replaces.js`: an empty list. The street replaces nothing of the old game.
5. `scripts/verify-finish-line.mjs`: `'street'` in `AREAS`, its contracts in `CONTRACTS`.
6. `scripts/_boot.js`: `window.__flyFinishStreetOverride = { enabled: false };` beside the others (line 208 ff.).
7. `lib/fly/device-report.js:72`: the name in `FLAGS`; a check keeps that list complete.
8. `docs/switches.md`, `docs/traps.md`: a row each. `docs/finish-line/README.md`: a pointer to this folder.
9. `.gitignore`: `/.street-data/`.

By itself, in a commit of its own with the airport checks green: `lib/fly/terrain-engine.js` gets `addGroundProvider(fn, rank)` beside `setGroundProvider` (line 630), first answer wins, higher rank first, and its four users move over ([ground.md](ground.md#joining-the-terrain)).

Test one load with `?flags=FINISH_STREET`, switch off with `?flags=-FINISH_STREET`. Flags do not reach workers: send them the answer.

## Folders

| | Owner |
|---|---|
| `lib/fly/finish/street/data/`, `app/api/street/`, `scripts/street/` (get, forget, measure) | SURVEY |
| `lib/fly/finish/street/look/`, `scripts/street/bake/`, `app/dev/street/` | LOOK |
| `lib/fly/finish/street/houses/`, `art/finish/street/<style>/`, `public/finish/street/<style>/` | HOUSES |
| `lib/fly/finish/street/ground/`, `.../things/`, `art/finish/street/ground/`, `.../trees/`, `.../things/` | GROUND |
| `lib/fly/finish/street/arrival/`, `components/fly/finish/street/` | ARRIVAL |
| `lib/fly/finish/street/walk/`, `public/finish/street/sound/` | WALK |
| `lib/fly/finish/street/mine/`, `components/fly/finish/street/Editor.jsx` | OWN HOME |
| `desktop/` | DESKTOP |
| `lib/fly/finish/street/{index,squares,contract}.js`, every line outside these folders | integrator |
| `scripts/finish/verify-street-*.mjs` | whoever's part it checks |

## Units and frames

Four frames. Most lost days in this code base come from mixing two of them.

| Frame | Axes | Used by |
|---|---|---|
| **Street** | x east, y north, z up, true metres from the middle of the square | all files, builders, collisions, Blender |
| **Scene** | x east, z south, web-mercator units (true metres × k, k = 1 / cos latitude), y up in true metres | three.js, `engine`, flight. Absolute values up to 2·10⁷ |
| **Root** | scene minus `origin.anchor`; the anchor jumps | what the graphics card sees |
| **View** | the camera's axes, **k times life size** in all three directions | shaders |

- A square is one group in the `World` mount (`components/fly/finish/slots.jsx`), because `engine.geoToWorld(lon, lat, height)` gives an absolute place; scale `(k, 1, k)`, street (x, y, z) → (x, z, -y). Its children keep small numbers, so 32-bit floats are exact to a tenth of a millimetre.
- The camera carries the fourth factor (`lib/fly/true-scale.js`, read its first 35 lines): in view space the whole is a uniform enlargement by k, normals need no care, but **every length in a shader** (relief, shadow width, parallax, depth of field, near plane) must be multiplied by k. At 40° north k is 1.31, at 52° 1.62: a mistake looks like bad taste, not like a bug.
- The world is bent (`lib/fly/toy-world/world-bend.js`): what lies d metres from its centre sinks by d²/2R, 1 mm at 120 m, 10 mm at 350 m, 8 m at 10 km. The centre is the **aircraft**, not the walker (`components/fly/FlyScene.jsx:2751`): one more reason to hold it above the house. Give each square one drop, that of its middle. No vertex patch, no new program variants.
- Rebase: when the anchor moves, only the group's position is set again.

## The square's life

`lib/fly/finish/street/squares.js`, one table, one state a square:

`asked → data → built → lit → standing → leaving → gone`

- Asked by ARRIVAL (three by three, middle first), by WALK (ahead of the steps), or by a flight below 1,000 ft within 2 km of home.
- `come` runs from 0 to 1 in at least 0.4 s when a square starts to stand, and back. HOMES, CITY, NATURE and LAND read the same number to make room (`homes/house-shader.js:215`), so that nothing is there twice and nothing is missing.
- At most 12 squares are kept, the farthest goes first; memory limits in [renderer.md](renderer.md).
- Any step may fail. Then the square stays what it was before, one line goes to the console with the reason, and the arrival says it in words. No exception leaves this table.

## Contracts

Written down in `contract.js` as JSDoc types and checked by `scripts/finish/verify-street-contract.mjs` with real data. Changing one needs the integrator and a message to those who use it.

```js
// SURVEY gives
street.square(x, y)     → Promise<StreetJson|null>             // data.md, version 2
street.find(text)       → Promise<[{ lat, lon, label, sure, square: { x, y }, houseId }]>
street.progress(x, y)   → { step: 'map'|'scan'|'measure'|'done', done: 0..1, bytes }

// builders give; pure, in workers
buildHouse(house, book, { seed, neighbours, band })
        → { body: Part, parts: Part, glass: Part, leaves: Part|null, number: { at, normal, size }, shapes, lamps }
buildGround(square, book, { season })
        → { base: Part, slabs: Part, picture: { size, frame, rgba }, trees, litter, shapes }
Part = { points: ArrayBuffer, stride: 24, index: Uint32Array, count, box }               // layout of a point: houses.md, step 5

// lists that cross: Float32Array, eight numbers a row, street metres, angles in radians
shapes: kind, x0, y0, x1, y1, r, z0, z1      // 0 circle · 1 wall, r thick · 2 ramp from z0 to z1 · 3 box along the line, r half its width
lamps:  x, y, z, radius, r, g, b, group      // group: what is switched together: the porch, the garage, one room
trees:  x, y, z, height, crown, trunk, kind, seed
litter: x, y, z, turn, tilt, size, kind, tone

// LOOK gives
SURFACES                → frozen list of names; its order is the byte in a point. Only LOOK adds, only at the end
light of a Part         → 16 bytes a point in the same order: sky, bounce, bounce next, lamps, each RGB9E5
look.show(square, parts)   look.hide(square)   look.light(square, sun)

// GROUND gives
ground.at(x, z)         → { y, kind } | null                                             // scene coordinates

// ARRIVAL gives
stand(house, square, sunDir) → { eye: [x, y, z], yaw, pitch }                            // street frame

// WALK gives
runtime.street.view     → { active, eye, yaw, pitch, fovDeg, near }                       // absolute scene
```

`runtime.street = { state, at, squares, view, enter(place), leave(), closer(on), known(houseId), credits }` is the only thing the rest of the game sees. `credits` feeds the attribution bar (`attributionsFor` in `lib/fly/tile-sources.js`, one source for bar and photos).

**On the first day** `contract.js` already holds what everybody needs to begin alone: the twenty names of surfaces ([renderer.md](renderer.md#the-surfaces)), the layouts above, a plain `stand()` (14 m before the middle of the front wall, eye at 1.65 m) and the ground of the test lot (the height function of `reference/look/lot.py`) behind `ground.at`.

## Who builds what two documents speak of

| | Found or decided by | Built by |
|---|---|---|
| Porch, garage, chimney | SURVEY, in the scan | HOUSES |
| Drive, front walk | SURVEY, on the photograph | GROUND |
| Which number a house has; where it hangs | SURVEY; HOUSES | HOUSES on the house, GROUND on the letter box |
| The room behind a pane | HOUSES (`rooms.js`) | the pane before it: LOOK |
| The lawn | GROUND | the shader of a blade: LOOK |
| Things on the lot, parked cars | GROUND | what hangs on the house: HOUSES |
| Look closer | ARRIVAL: key, way, words | WALK: the camera (`view.js`) |
| The bench | integrator, in phase 0 | LOOK from then on |

## Seams outside our folders

The number is the milestone of the lead who needs it.

| Where | What | When |
|---|---|---|
| `lib/fly/camera-mode.js:25` `cameraOwner` | `if (runtime.street?.view.active) return 'street'` after the lounge | walk 2 |
| `components/fly/FlyScene.jsx:2689` | a branch that applies `runtime.street.view` | walk 2 |
| `FlyScene.jsx:2201` paused, `:2766` `setBendEye` | the street counts like the lounge | walk 2 |
| `components/fly/FlyMode.jsx:309` Escape | leaves the street first | walk 2 |
| `components/fly/finish/screens/EarthMap.jsx`, `lib/fly/finish/screens/use-hangar.js:83`, `components/fly/finish/screens/HallWords.jsx:83`, `lib/fly/finish/screens/map-places.js:33` | addresses in both fields, place kind `home` | arrival 1 |
| `EarthMap.jsx:117` `logVisit` | never for `home` | arrival 1, with the check that proves it |
| `FlyScene.jsx:1499`, `components/fly/hud/WarpFlash.jsx:70` | a kind of warp without curtain, beside `golden` | arrival 2 |
| `lib/fly/deep-link.mjs:33` | `street` | arrival 4 |
| `lib/fly/finish/light/sun.js:22` `LOW_CELLS` | cells of the street's own: 0.008, 0.03, 0.125 | look 1, lounge before and after |
| `lib/fly/finish/image/pipeline.js:260` `atRest` | standing still on the street gathers like photo mode | look 1 |
| `lib/fly/finish/image/occlusion.js:18, 36` | reach and contact line as numbers of the frame | look 1 |
| `lib/fly/finish/light/casters.js:16` `LIMITS` | names of the street's meshes | look 2 |
| `lib/fly/finish/homes/house-shader.js:215`, `props-shader.js`, `far-shader.js`, `homes-engine.js:239, 250` | homes make room | houses 3 |
| CITY's near buildings | the same, for Colmar | houses 4 |
| `lib/fly/finish/land/traffic.js`, NATURE's garden trees | leave out what stands in a square of ours, and cars nearer than 40 m | houses 3, walk 4 |
| `lib/fly/finish/airports/terrain.js`, `terrain-engine.js:630` | originals kept, tile marks as a list, several providers | before ground 2 |
| `lib/fly/front-door.js:70`, `lib/fly/finish/flight/service.js:220` | the mix on foot: the place without the engine | walk 3 |
| `lib/fly/tile-sources.js:235` | credits of the squares in view | with the first picture anybody else sees |

Every seam sits behind `FINISH_STREET_ON`, one line where possible, and a check proves that the game without the switch draws the same picture to the bit. Most of these files belong to areas of the Finish Line that are still being worked on: before touching one, look at `git log` of that file and at the open `finish/<key>` branches.

## In the frame

The order of stages is in `lib/fly/finish/image/pipeline.js`. The street adds one stage and otherwise lives in the existing ones:

- 100 sun maps: the street's meshes are casters.
- **290, new: mirror.** The picture for the panes of the front one looks at, half size, `addStage({ name: 'street-mirror', order: 290, run })` (`image/stages.js:15`), skipped when no pane within 25 m is in view.
- 300 world: body, parts, glass, leaves, blades as ordinary meshes in the group of their square.
- 400 light and occlusion: uses the share of indirect light each pixel wrote (`flyTag`).
- Nothing after 700, except the words of the street.

## Bench

`app/dev/street/page.jsx`, after the pattern of `app/dev/landmarks/`: one square or the test lot, the game's own display step and sun maps, sliders for sun, cloud, hour, and the ten standard views on the keys 1 to 9 and 0. Everybody looks at their work here first, and it starts in seconds. `window.__streetBench` offers `view(name)`, `sun(el, az)`, `ready()`, `frameTimes()` for the scripts.

The page of the landmarks says `notFound()` in a production build. This one must open there too, when `FLY_STREET_LOCAL=1`: frame times of a development build are worth nothing.

## Rules for the code

Those of the Finish Line ([docs/finish-line/working-rules.md](../finish-line/working-rules.md)) hold: short, plain, one reason a file, a comment says why and not what. In addition:

- Builders are pure and deterministic: no `Math.random`, no clock, no three.js, tested in Node.
- No name of a town, a street or a house in the code. Test squares are listed in one file, `scripts/street/squares.json`.
- Errors in words a player understands live in `words.js`.
- No new library without a word to the integrator. Agreed: `pmtiles` (reading Overture), `three-mesh-bvh` as a normal instead of a development dependency if the card traces light.
