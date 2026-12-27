# Walking: the body, the eye and the ear

Owner: WALK. How one gets there is in [experience.md](experience.md).

## Verdict

1. The lounge already has a good walk: eye at 1.65 m, 1.4 m/s, 2.4 m/s with Shift, soft start and stop, sliding along furniture, a head bob of 12 mm, footsteps by surface, a touch stick, reduced motion. **Take its numbers and its feel, not its floor.** Its grid is made for one flat room.
2. Outdoors the ground rises and falls, there are kerbs and steps, and the world is not closed. So: the same body, on the height of GROUND, against the shapes of HOUSES.
3. The walk belongs to the street, not to the airport: a new, small module, no change to the lounge.
4. Sound is half of being there. The game already knows how a land sounds (`lib/fly/finish/flight/audio/places.js`); on the ground no engine need lie over it. That is a seam: today the whole mix falls silent when the flight is held for the lounge (`gameplayLive`, `lib/fly/front-door.js:70`, passed on in `flight/service.js:220`), and with another state the engine would play on, heard round the aircraft.

## The body

| | Value | From |
|---|---|---|
| Eye standing | 1.65 m above the ground under the feet | `WALK.eyeStandM`, `lib/fly/observation-config.js:221` |
| Walk, run | 1.4 m/s, 2.4 m/s | the same |
| Speed follows the keys over | 0.22 s; stop 0.18 s | the same; feel |
| Radius | 0.25 m | the same |
| Step up without a jump | 0.21 m, over 0.12 s of eye movement | porch steps are 0.175 m, kerbs 0.15 m |
| Slope | slower from 12°, none above 38° | |
| What it stands on | `ground.at(x, z)` of GROUND; on the bench until then the ground function of `lot.py` | [architecture.md](architecture.md#contracts) |
| Head bob | 12 mm up and down, 5 mm sideways, one step 0.72 m; camera only; off with reduced motion | `WALK.bob` |
| Look | full circle, 68° up and down | `WALK.standing` |
| Lens | 42° from top to bottom on 32:9, 50° on 16:9, set by `playerSettings` within 36 to 60 | [look.md](look.md) |
| Lean | none, no jump, no crouch in the first version | |

The eye height follows the ground through a spring of 0.12 s, so that a lawn with 20 mm waves does not shake the picture. A kerb is felt: a short dip, a different sound.

**The end of the world.** Three by three squares are 600 to 700 m across. 40 m before the rim of what stands, walking slows down softly and the hint says: "The street goes on from the air." Better: the next squares are asked for while one walks towards them, so that the rim moves along.

**Where one may walk**: everywhere outside. Gardens are open, fences and hedges stop. Water: no deeper than 0.2 m. Doors stay closed, as they would in life.

## Collisions

- `lib/fly/finish/street/walk/shapes.js`: segments and circles in street metres, from HOUSES (walls, posts, steps as ramps), GROUND (trunks, fences, letter boxes, hydrants) and things (cars as boxes). In a grid of 2 m cells, at most some 6,000 shapes a square.
- Moving: take the step, push the circle out of every shape in the nine cells round it, three rounds, take what is left. `moveWithCollision` of the room (`lib/fly/lounge/room-walk.mjs:189`) only refuses a step into a taken cell; that is too coarse beside a wall one looks along.
- Never through a corner at 5 frames a second: steps longer than 0.2 m are divided.
- The camera above ("look closer") uses the same shapes and keeps 0.4 m away.

## Camera

- `cameraOwner()` in `lib/fly/camera-mode.js` decides who has the camera: lounge, photo, photo-exit, title, director, cinema, pilot, chase. The street comes right after the lounge.
- `runtime.street.view` holds eye, yaw, pitch, lens; FlyScene applies it where it applies the lounge's (`components/fly/FlyScene.jsx:2690`), and tells the bent world the eye's height (`setBendEye`, line 2766). The world bends round the aircraft (line 2751), which is held over the house for that reason too. The near plane is 0.05 m, set on the camera as the lounge does (`airport-watch-runtime.js:1471`).
- `setMainCamera` of the composer before and after, as `syncComposerCamera` does (`lib/fly/airport-watch-runtime.js:88`). The state of the camera before is kept and given back.
- Turning is never smoothed: what the mouse says is what the eye does, in the same frame. Walking is smoothed, looking is not.
- At rest the picture is to gather up to 96 samples, as photo mode does (LOOK opens it for the street, [renderer.md](renderer.md), 4). So "rest" must be real rest: no breathing, no bob, no drift. Standing in front of a house and looking is when it is most beautiful.

## Ear

What exists: `bedsOf` and `callsOf` in `flight/audio/places.js` say which beds (leaves, town, crickets, surf) and which voices (dog, bells at the full hour, train, rooster, siren) belong to a place, an hour, a temperature and the wind. `nearness(height)` is 1 at the ground.

Added for the street:

1. **Footsteps**: concrete, asphalt, grass, dry leaves, mulch, wood, setts, gravel, wet and snow. Six samples each at least, never the same twice in a row, ±6 % pitch, left and right 0.1 m apart. The kind comes from `ground.at(x, z).kind`. Gain as quiet as in the lounge (`footstepGain` 0.03).
2. **Near sources with a place**: air conditioner in summer, a flag's rope in the wind, the hum of a transformer, water in the gutter while it rains, leaves that scrape over the drive when the wind turns, a wind chime at one house of thirty, a television behind one lit window.
3. **Far ones by chance**: a car that passes two streets away, a door, a leaf blower on Saturday morning, children in the afternoon, a church bell from the true church of the map.
4. **Aircraft**: the real one overhead, from the live traffic, late by its distance as today. One's own aircraft circling above, softly, when one looks up. Nobody else has that.
5. **Silence counts.** At most three things at once. At night in January one hears almost nothing.

Sources: recorded by ourselves, CC0, or made by the audio engine. Each file in [CREDITS.md](../../CREDITS.md).

## Living things

- Cars: LAND's street life drives them already, but only in its shader (`land/traffic.js`): no program knows where a car is. On foot a car should pass at most every 40 s in a street like this, at 11 m/s, slow down for the player, lights on by dusk. For that the few cars near the player become ones of our own, and LAND's shader leaves out what is nearer than 40 m: a seam there. Within 25 m today's car models will not hold up: near cars are a decision of the owner ([section 7 of the plan](../../FLY_STREET_LEVEL.md#7-open-for-the-owner)). Until then none is nearer than 40 m, and parked ones stay beyond 15 m or under a cover.
- A cat on a wall that leaves, birds that fly up from the lawn at 6 m, a squirrel in the maple. LIFE has the machinery (`lib/fly/finish/life/`). Milestone 4.
- No people near ([look.md](look.md)).

## Files

`lib/fly/finish/street/walk/`: `body.js` (pure: keys, ground, shapes in, place out), `shapes.js`, `view.js` (camera, look closer), `steps.js` (footsteps), `near-sounds.js`. Input: listeners of our own, as the lounge has them (`components/fly/hud/lounge/LoungeSurface.jsx:307`), the gamepad read by ourselves too: while the flight is held, FlyScene empties `runtime.input` in every picture (line 2216). The touch stick from `lib/fly/lounge/touch-stick.mjs` later.

## Milestones

1. Walk on the bench over the test lot with mouse and keys, kerb and steps, plain sounds. First of all: everybody else judges their work with it. A plain version exists in `reference/live` (`pack.py` makes a map of where one can stand, `bench.js` walks on it): 1.65 m eye, steps up to 0.27 m, sliding along walls, tried on ten routes.
2. In the game over the Ohio square: camera handed over and given back, collisions, rim → Gate 2.
3. Sound by place, near sources, own aircraft overhead.
4. Gamepad, reduced motion, living things.

## How we will know

- `verify-street-walk.mjs`: 2,000 random walks of 60 s end neither in a wall nor below ground nor stuck; same path at 30 and 144 frames a second within 20 mm; up and down the porch steps; at rest the camera matrix is bit for bit the same for 60 frames.
- `verify-street-camera.mjs`: after leaving, camera, lens, near plane and flight state are as before (the pattern for the lounge is `scripts/verify-airport-lifecycle.mjs`).
- Ten minutes of walking by JUDGE on film strips, and by the owner on their screen: does it feel like a body or like a camera?

## Cost

Main thread at most 0.25 ms a picture, sound included.

## Risks

| Risk | Answer |
|---|---|
| Sickness | no smoothing of the look, small bob, reduced motion respected, no forced turns |
| One gets stuck between hedge and wall | the check above, and Escape always works |
| Steps feel like floating | eye spring, step sound exactly at the foot's fall, kerb dip |
| The rest gather never starts | the bit-for-bit check |
