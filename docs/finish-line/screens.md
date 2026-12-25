# SCREENS: design and build plan

Area: boot, title, hangar (set and interface), launch, flight HUD, map, journal, photo mode, pause and settings, results.
Lengths marked `u` are the interface unit: 1u = min(viewport height, viewport width x 9/16) / 1080. On the owner's 5120x1440 screen 1u = 1.333 px.
Evidence made for this document, all in `audit/screens/`:

| File | What it shows |
|---|---|
| `hall-quarter.png`, `hall-tail.png`, `hall-large.png` | the hangar as a real building, the launch view, and the same kit at 747 size (Cycles, CPU) |
| `hall-blockout.py` | parametric Blender source of the above; the seed of the real build script |
| `mock-hud2-city-5120.png`, `mock-hud2-cloud-5120.png` | HUD numbers clear of the aircraft, over golden city and over Yosemite |
| `ink-compare.jpg`, `ink-compare.py` | white ink with a darkened pool against dark ink, on white cloud, measured |
| `mock-pause2-5120.png`, `mock-settings2-5120.png` | pause and settings with the world as the hero |
| `mock-title-5120.png`, `numerals.png`, `SkyloomRunway.ttf`, `build-runway-font.py` | title layout and the first-party numerals |
| `testids.tsv` | all 277 test ids, with the scripts that read each one |

---

## 1. What the player sees today

- **Boot and title** (`00`, `01`, `02`): a blue boarding-pass card with a barcode, four list rows, a world map with a progress strip, keyboard legends and a photo caption. Eleven separate blocks. The jet is a cut-out picture with its gear down, lit white at noon while the world behind it is at dawn. The still photo shows midday with the horizon at y=410; the live world replaces it at 37.9 s with the horizon at y=300. The world swaps under the player's eyes.
- **Hangar** (`03`, `04`, `fleet/sheet-hangar.jpg`): there is no hangar. The aircraft stands on a purple apron in front of a painted sunset, with box lamp posts, a box tower and a box terminal. The sunset is the same for every aircraft, destination and hour. No building, no sense of scale, no light falloff. All 13 aircraft get this one picture, covered by a title, a stats row, six view tabs, a destination card with six thumbnails and 13 fleet cards.
- **Launch** (`05`, `06`): a cut to a cockpit under four pills ("Outside view", "Spotting: Off", "In flight", "Nearby").
- **Flight HUD** (`07` to `12`): pills in four different styles in the corners, 12 px text on a 1440-line screen, a small radar in the far corner, a permanent "Recover" button. In chase, speed and height sit in a dock at the bottom edge, far from where the eye is.
- **Map** (`13`): a 1180x760 box covering 12 percent of the owner's screen, with coastline outlines cut off at Asia. This is the map of a game about the whole real Earth.
- **Journal** (`14`): the same box, the same outline map, one dot.
- **Photo** (`15`): an exposure slider and a shutter. No lens, focus, roll or framing.
- **Pause** (`16`): a blue form of three columns and about 60 controls and help lines over a frozen cockpit.
- **Ultrawide**: nothing is designed for it. Cards have fixed pixel widths; corner widgets sit at the far edges, 130 degrees of view apart.

Verdict: tidy, and a web dashboard. The front end never shows the one thing this game has and others do not.

## 2. Why

| Cause | Where |
|---|---|
| The hangar is a second renderer with its own scene, sky, lights and tone curve; it can never match or show the world | `components/fly/hud/HangarScene.jsx:273` (Canvas), `:133` (StageBay), `:215` (SunsetSky), `:237` (reflector renders everything again) |
| The world is paused behind it, so a door could not show it | `lib/fly/front-door.js:57` `frameloopFor`, `components/fly/FlyCanvas.jsx:218` |
| The title aircraft is a bitmap; the real one is hidden | `components/title/Boarding.jsx:5`, `components/fly/PlayerPlane.jsx:89,129` |
| A navy gradient of up to 100 percent covers the lower title picture | `components/fly/hud/cinema-title.css:34` |
| The still's hour and camera are not the live hour and camera | `scripts/capture-title-stills.cjs`, `lib/fly/title-camera.js` |
| Six layers of styling history: 11,144 lines of CSS, 151 `backdrop-filter` or `backdrop-blur` uses, fixed pixel sizes | `components/fly/hud/*.css`, `app/globals.css`; `Atlas.jsx:186`; `living-glass.css:727-735` |
| The per-frame HUD is SVG and DOM text that the browser lays out and paints over a 7.4 MP canvas; labels are a full-screen 2D canvas | `FlightInstruments.jsx:60-330`, `LabelCanvas.jsx`, `HudSyncRig.jsx` |
| A gamepad can fly but cannot use a single menu | `lib/fly/input-controller.js:401-435` |

## 3. What to take from others

- **Gran Turismo 7** (showroom, Scapes; gran-turismo.com/gb/gt7/manual/scapes/03): the object is the interface. One long reflection, few small words. Take also: photo mode as a camera with real lens units.
- **Ace Combat 7 and 8** (cgworld.jp/feature/201908-gg2019-ace7.html, noisypixel.net/ace-combat-8-wings-of-theve-review/): an interface of text and lines with tuned motion; replays worth watching for the scenery.
- **MSFS 2024** (fselite.net/content/microsoft-flight-simulator-2024-ui-overview/): the home screen is the world. Leave the tile grid.
- **Star Wars Outlaws** (news.ubisoft.com/en-us/article/4J5XWevEccm1LBSduyij2H): menus lean on brightness, not hue; HUD parts have their own size and contrast settings.
- **Forza Horizon**: the first frame after "go" is already the drive.
- **Head-up display practice** (apps.dtic.mil/sti/tr/pdf/ADA208651.pdf): speed left, height right, heading top, flight path conformal. Numbers do not move.
- **Runway markings** (FAA AC 150/5340-1M): tall, narrow, even-stroke numerals. Ours are drawn from that idea.

## 4. The design

### 4.1 One idea: the centreline
Everything a pilot follows from the ground up is one painted line. Skyloom has one amber line, and it always means "you are here, this is where you go". It points at the active word in a menu, it is painted on the hangar floor under the aircraft and runs out of the door, it is the flight-path ring in the air, and it is the route on the globe. Nothing else in the interface is amber.

Rules:
1. **The picture is the background, always.** No cards, panels, glass, decorative icons or blur over the canvas.
2. **One family for words, one for numbers.** Barlow Condensed for words; Skyloom Runway (ours) for every number.
3. **Few words, real numbers.** A screen has one title, one line of facts and at most seven choices. Sentence case. No small labels above things.
4. **Words sit in the 16:9 centre**, left edge 64u inside it. The picture uses the full width. The amber line may start at the glass edge: on 32:9 it crosses the empty wing and lands on the word.
5. **Every screen is the same renderer.** One canvas, one tone curve, one aircraft. Title, hall, launch, pause and globe are camera positions and scenes, not pages.

Tokens (`components/fly/finish/screens/ui.css`, on `[data-sk]`):

| Name | Value | Use | Contrast |
|---|---|---|---|
| Paint | `#F6F7F3` | text and lines | 13.8 on asphalt |
| Marking yellow | `#FFC21F` | the line, the flight-path ring, the value being changed | 9.2 on asphalt |
| Concrete | `#BEC5C6` | inactive words, tick marks | 8.5 on asphalt |
| Asphalt | `#24282B` | the only solid surface: key caps, search field | |
| Night ink | `#12181C` | dark HUD ink, text on paint or yellow | 16.6 on paint |
| Rescue | `#FF5B3A` | terrain, crash, delete | 5.8 on ink |

Type: place name 148u (title), aircraft and place name 104u (hall, pause), 34u (in flight); choices 30u, active 40u; facts and settings 24 to 25u; hints 20u; nothing under 17u except the map credit at 15u. HUD numbers 68u, heading 42u. Line height 1.0 for names, 1.35 for text; figures are tabular by construction.

Motion: the line slides to the next word (transform only, 140 ms, `cubic-bezier(.2,.8,.2,1)`), words fade in 120 ms, screens change by moving the camera. With reduced motion the camera cuts through a 200 ms cross-fade and nothing drifts.

Sound cues, by name: `ui.move`, `ui.accept`, `ui.back`, `ui.change`, `hall.tone`, `hall.door`, `hall.lights`, `hall.roll`, `globe.air`.

**Shade.** Text over the picture gets one soft pool of dark behind the words: a gradient with a 330u falloff, not a box, strength 0.35 to 0.80 from the measured brightness under it. Limit: pause may darken at most 20 percent of the picture by more than a quarter, settings 35. The mock-ups measure 20 and 34.

### 4.2 Stage: one camera for title, hall, launch and pause
`lib/fly/finish/screens/stage-camera.js` is installed as `runtime.titleCam` (the call in FlyMode, `installTitleCamera(runtime)`, stays; `lib/fly/title-camera.js` returns the new object when `FINISH_SCREENS_ON`). `FlyScene.jsx:2650-2686` already calls `runtime.titleCam.update(dt, flight, camera, k, groundElev)` whenever `.active` is true (`camera-mode.js:32`), so **none of these shots needs a FlyScene edit**.

```
stage.mode: 'title' | 'hall' | 'launch' | 'pause' | null      // active = mode !== null
stage.pose: { eye, look, up, fovDeg, near, rollRad }          // metres in the stage frame
stage frame: M = T(flight.pos - origin.anchor) * projectModelMatrix(R_y(yaw), k)   // lib/fly/render-scale.js:26
```
It sets `camera.near = 0.15` in the hall (world 2.5, `fly-constants.js:13`; depth is reversed, so this is safe), restores it on exit, and uses `camera.setViewOffset` for composition. On leaving it calls FLIGHT's `chase.seed(pose)`, so the chase camera starts where the stage camera ends.

**Title shots.** The aircraft flies. While the phase is `hangar` the flight is frozen, so the stage moves it on rails: a level circle of 3 km radius at 90 m/s with its true bank of 15 degrees (`flight.setKinematic`). Three framings a place, 16 s each, 8 degrees of drift: rear left with the place ahead; low beam with the sun behind; high looking down. `composeShot(place, sunDir, aspect)` scores 24 azimuths for: aircraft centre at 62 to 70 percent of the 16:9 box, nose into open space, sun 20 to 80 degrees off the view axis, left third calm. Shot 1 at t=0 is exactly the pose of the boot still, held for 1.2 s while the still fades, so the still becomes the picture instead of being replaced by it.

**Pause shot.** The camera leaves the chase pose, swings 25 to 40 degrees round to the better-lit side and stops with the aircraft at 68 percent of the 16:9 box (1.1 s ease, then 0.4 degrees a second). From the cockpit it goes outside too. Resume plays it backwards in 0.45 s; control returns when it lands.

### 4.3 Title and boot
Layout as in `mock-title-5120.png`: "Skyloom" top left; the place name; one line of facts (local time, country, temperature, sky, live aircraft overhead); choices: **Fly now**, Choose aircraft and place, Journeys, Watch an airport, Runways; a row of place names at the bottom; Journal and Settings top right; map credit bottom right.
- **Fly now is instant.** The aircraft is already flying there. Words fade, the camera eases to chase in 0.9 s, the HUD appears. No warp, no veil (`runtime.takeControls`, FLIGHT).
- Left and right change place. The camera pitches into the sky, the world warps behind the sky (`stageDestination`), and it comes down at the new place when it is ready. If that takes longer than 2.5 s the still of the place fades in and the descent waits.
- **Boot.** First paint is the still and the words, as today. Loading is shown only by the amber line: it grows from the left edge of the glass and reaches "Fly now" at 100 percent. Until then the word is concrete grey and pressing it queues the intent (`title-shell-store.commit`, kept). `boot-screen`, `boot-caption`, `data-stage` and `window.__flyBoot` stay.
- Stills are captured again at the end of the pass with the aircraft in them: low sun, day and night x 12 places, 3840x1080 AVIF at 250 KB or less, plus the present widths.
- Kept: state in `TitleShell.jsx` (`TitlePresenter`, `titleAircraft`, continue logic) and the boot gate logic, which I export from `BootScreen.jsx` as `useBootGate(runtime)`. New: the view.

### 4.4 The hall
The most important room in the game, and a real place in the world.

**It stands in the main scene, at the launch point, in the air above the destination.** No second canvas. The door opens on the live world: real terrain, real hour, moving cloud and traffic. This removes a second WebGL context, a second copy of the aircraft, a second tone curve, any backdrop capture, and the cut between hangar and flight. Today's code already allows it: during the hangar the flight is parked at the staged start (`operations-runtime.js` `stageDestination`), and `launchFreeFlight` treats a launch from that exact point as resident, with no warp (`atLaunchPoint`, `residentLaunch`).

`Hall.jsx`, mounted by `Root` in my `mounts.jsx`, draws the set in the stage frame. Floor height = `flight.pos.y - gear clearance`, so the aircraft's origin is where it will be in flight. `frameloopFor` returns `'always'` for the hall. Phones, Medium and Low keep today's `HangarPanel`.

**Cost.** The set is drawn first (`renderOrder -1000`) and writes depth, so about two thirds of the world's pixels are rejected before shading; with the doors shut, all of them.

#### The building
A lattice-arch hangar of the 1930s kept in service: white steel arches, clerestory and gable glazing, eight sliding leaves with glazed upper halves, polished concrete. `hall-quarter.png` is the target composition. One script, two assemblies:

| | Hall S | Hall L |
|---|---|---|
| Aircraft | fighter, military, f35, warbird-jet, warbird-prop, prop, glider, bizjet | airliner, cargo, c17, concorde, flying-wing |
| Clear width, depth | 44 x 42 m | 96 x 100 m |
| Eaves, crown | 9.0, 15.5 m | 20, 32 m |
| Arch spacing | 6 m (8 arches) | 10 m (11 arches) |
| Door opening, both ends | 36 x 8.8 m | 84 x 19.5 m |

Kit (`art/finish/screens/build-hangar.py`, Blender, metres, +Y nose, exported nose -Z):

| Piece | Detail | Triangles S / L |
|---|---|---|
| Lattice arch, instanced | twin-angle chords, posts, diagonals, gusset plates, knee braces, bolted base plate | 4,200 x 8 / 5,600 x 11 |
| Columns, purlins, sag rods, wind bracing | I-sections with real flanges | 9,000 / 16,000 |
| Roof deck with four rooflight strips | ribbed underside, wired glass | 6,000 / 9,000 |
| Side walls | 1.25 m concrete plinth, ribbed steel, clerestory with opening vents and cranks | 14,000 / 22,000 |
| End gables | full glazing, 0.73 m bars | 7,000 / 11,000 |
| Door leaves, 8 an end, separate nodes | rails, wheels, bottom guides, glazed top, kick plate, latch | 1,900 each |
| Door header | top rail, motor gearbox, warning beacon, cable reel | 5,000 |
| Pendants, instanced | enamel bell, cage, flex; 24 / 45 of them | 420 each |
| Floor | saw-cut joints 5.5 x 5.25 m, trench drain, tie-down rings, painted line and bay numbers | 1,500 |
| Mezzanine office | stair, handrail, desk lamp, blinds, glazed front, lit | 11,000 |
| Service wall | six red tool cabinets with bevelled drawers, wooden bench with vice, lamp and manuals; hose reel, extinguisher, fuse board, conduit, a clock showing the destination's local time | 16,000 |
| Loose props | turbofan on its stand (18,000, 38 real blades), ground power unit and cable, tow tractor and bar, boarding steps, nose jack, chocks, oxygen cart, folded covers, parts racking | 52,000 |
| Total drawn | | about 185,000 / 250,000 |

About 24 draws: 14 merged opaque groups, 3 instanced, 1 glass, 4 door groups, floor. Plain GLB, 2 MB served compressed. Props stay at true human size in both halls: that is what makes the 747 look like a 747 (`hall-large.png`).

Textures, all generated by our own scripts, packed by `scripts/finish/pack-textures.mjs`, loaded by `loadTexturePack`:

| Pack | Maps | Video memory | Download |
|---|---|---|---|
| `hall-tiles` | 6 layers, 1024 px (polished concrete, ribbed steel, painted steel, plinth, roof deck, door paint): colour + roughness BC7, normal BC5 | 17 MB | 3.6 MB |
| `hall-props` | 2048 px atlas baked from high-poly props with bevels and edge wear: colour + roughness BC7, normal BC5 | 11 MB | 2.4 MB |
| `hall-s-light`, `hall-l-light` | 2048 px lightmap on UV2, BC7 as four data channels, sqrt-encoded, scale 8: **R** pendants and office, **G** rear door, **B** front door, **A** sky through the glazing | 5.6 MB each | 1.2 MB each |

Bake: Cycles CPU, 128 samples with denoise. From the blockout's rate, about 12 minutes a channel on 4 threads, 95 minutes for both halls, in the background. Previews at 1024 px and 32 samples take under a minute and unblock the shader work. Total download: Hall S 9 MB, Hall L 3 MB more, fetched when the title is idle.

#### Light
Own ShaderMaterial, `hall-material.js`. It uses no three.js lights, so **no light is added to the world scene and no world shader is recompiled**.

```
E  = LM.r*L_lamp*uLamp                       // 2900 K; dims for the aircraft change
   + LM.g*uRearSky *open(uRear)              // mean radiance the rear door sees
   + LM.b*uFrontSky*open(uFront)
   + LM.a*uSkyDome                           // glazing
   + sunThrough(P) * uSunColor * max(0,dot(N,S)) * sunShadow(P)
sunThrough(P): q = P + S*t at the plane of the end wall, side wall or roof the ray meets first
   door opening: smooth box on the leaf edges, penumbra width t*0.0047
   glazing:      0.86 * paneMask(q), bars from fract(), filtered by fwidth + penumbra
Lo = albedo*E/pi + spec
```
`sunThrough` gives the long window-bar shadows of `hall-tail.png` for a few instructions and follows the real sun. `uRearSky`, `uFrontSky`, `uSkyDome`, `uSunColor` and `S` come from SKY every frame: golden at sunset, cold on an overcast morning, lamp-lit at night with city lights in the door.

**The floor** is the second reason to look. Polished concrete: roughness 0.08 to 0.30 from the texture, coat F0 0.04.
1. Mirror pass: aircraft and set only, never the world, camera mirrored in the floor and clipped at it, half the render size per axis, RGBA16F, alpha = coverage.
2. Three separable blur levels; level = roughness x reflected height.
3. Where alpha is 0 the ray leaves by a door or window. A mirrored ray from an eye above the floor always points upward, so it can only see **sky**: SKY's `skyRadiance(dir, roughness)` times the opening mask. Exact, and no second world render.
4. Under the aircraft: a baked shadow per aircraft (512 px, two channels: overhead light, door light), from AIRCRAFT's final models by `art/finish/screens/bake-hall-shadows.py`.

**The aircraft** is AIRCRAFT's component, not a copy. It is lit by `hallEnv`, a 256 px cube of the set and the open doors captured at its centre one face a frame and filtered (again on door, hour or place change), and by the real sun, masked by an invisible 60-triangle shell of the building in IMAGE's shadow pass.

Exposure: the eye must hold both the room and the place. Target: the view in the door 1.0 stop above its in-flight brightness, the lit side of the aircraft at mid grey. I ask IMAGE for `setExposure({ mode: 'hall', evBias, holdMs })` and use its local exposure.

GPU at 5120x1440 (estimates): set 1.4 ms, mirror and blur 0.8, glass 0.2, environment capture 0.2 spread, aircraft 0.5, world through the door 5 or less. Target under 9.

#### Browsing
While browsing, the hall is turned so its **rear** door faces the destination view: the nose points at the camera and the famous view stands behind the aircraft. The front door, behind the camera, is open too and is the soft key light on the nose.

Cameras in metres for a 20 m aircraft (scaled by L/20, L = max(length, 0.8 span); fov is vertical):

| Shot | Eye (x, y, z) | Look | fov | Id |
|---|---|---|---|---|
| Quarter | 9.6, 16.5, 3.3 | -0.6, -1.5, 2.1 | 33 | `hangar-view-quarter` |
| Nose | 1.6, 19, 1.5 | 0, 0, 2.0 | 26 | `hangar-view-front` |
| Side | 21, 1, 2.0 | 0, 0, 2.0 | 27 | `hangar-view-side` |
| Tail | -1.4, -15.5, 4.2 | 0.2, 6, 2.9 | 40 | `hangar-view-rear` |
| Detail | 3.4, 6.5, 2.9 | 0, 3.2, 2.4 | 24 | `hangar-view-canopy` |
| Doorway | 6, 13, 1.7 | -4, -40, 3.5 | 46 | `hangar-view-field` |

Drag orbits, the wheel zooms (fov 18 to 46, never through a wall). After 6 s idle, a 7-degree drift. Hall L's quarter shot is `(27, 47, 6.5)` to `(-3, -4, 6.5)`.

**Change of aircraft**: the lamps drop to 8 percent in 0.26 s with a contactor clack; for a moment the aircraft is a black shape against the place; the next one is there when the lamps strike again. If the model is not ready the lamps wait (role `status`: "Bringing out Concorde"). **Change of place**: both doors roll shut (0.9 s), the world warps behind them (`stageDestination`), and they roll open on the new place when `runtime.staging.ready`. The doors are the loading screen.

**Interface**: aircraft name at 104u, its class and one plain sentence; three numbers (top speed, turn rate, climb), each on a thin scale with 13 ticks, this aircraft's in amber; length and span are painted on the floor beside the aircraft as dimension lines in runway numerals. Choices: Fly, Place, Paint, Runway start, Look closer. Bottom: all 13 aircraft as top-view silhouettes **at one true scale** (`silhouettes.json`, traced from the models), the current one underlined in amber, hit area at least 44u. Paint shows the liveries as a row; the paint sweeps over the body behind a line (AIRCRAFT's `uLiveryWipe`).
The hangar logic in `GroundHangar.jsx` (staging, scenic trips, journeys, compatibility, launch branches, keyboard, focus trap) moves unchanged into `use-hangar.js`, which the old view then imports too; only the view is new.

#### Launch
One continuous shot. Times are for Hall S.
1. **0.0 s** Fly. Words fade. Engine start, beacon on.
2. **0.0 to 1.4** The camera travels from the quarter to the flank, close: eye `(7.2, 1.0, 1.75)`, fov 20. At 32:9 that is 64 degrees across and sees only fuselage and side wall. **While no door edge projects into the frame** (tested, not timed) the hall and everything in it turns 180 degrees about the aircraft. Nothing on screen moves, but the front door now faces the destination. Sun and door terms cross-fade over 250 ms around it; `resetHistory()` once. For Hall L: eye `(10, 8, 6)`, fov 18.
3. **1.4 to 2.6** Round behind the tail to `hall-tail.png`: nozzles, the amber line under the belly, the door, the place.
4. **2.6 to 4.2** Go. The flight stays parked and the **hall slides back** past it at 27 m/s2 (2.8 g, a catapult) over 37 m, reaching 45 m/s. World parallax over 37 m cannot be seen from 500 m up. As the nose crosses the sill `launchSetup` runs, the flight unfreezes at 45 m/s with FLIGHT's launch assist to cruise in 2.5 s, and the stage camera seeds the chase. The hall goes when the camera is 5 m outside. Gear comes up 1.2 s later. The HUD draws itself in 0.4 s.
5. If the world is not ready, step 3 ends facing shut doors with a blade of light under them; they open the moment it is ready, limited by `holdCapMs('warp')`.
6. Any key skips to a 250 ms cross-fade into chase. The full shot plays on the first launch of a session; later ones start at step 3 (2.8 s).
7. Apron, runway and approach starts (`beginDeparture`) relocate the flight: the camera rolls toward the door until the sky fills the frame, exposure lifts, and it settles on the runway shot.

### 4.5 Flight HUD
Drawn in WebGL as one batch after IMAGE's final pass, at native size, with this frame's camera. See `mock-hud2-*.png`.

**Placement (chase).** Speed right-aligned at `centre - R`, height left-aligned at `centre + R`, both 34u above centre, `R = max(430u, s/2 + 96u)` where `s` is the aircraft's projected wingspan smoothed over 1 s. A wing can only sweep the circle of radius s/2, so the numbers cannot sit on the aircraft at any bank. Heading scale 74u from the top, 500u wide, plus and minus 32 degrees. All inside the 16:9 centre.

| Element | Shows | When |
|---|---|---|
| Flight-path ring, amber, 11u | true velocity direction, projected | always |
| Speed, height, heading | runway numerals; unit word below | always; the unit words leave after 20 s |
| Height above ground | "1,120 above ground" | below 2,500 ft; rescue red with "Pull up" when time to ground is under 6 s |
| Thrust | one 3u bar under speed, amber in burner | on change and in burner |
| G | number under height | above 3 g |
| Pitch lines | every 10 degrees near the ring | beyond 20 degrees of pitch or 60 of bank |
| Horizon line | full 16:9 width, thin | in cloud, or beyond 60 degrees of bank |
| Target | corner brackets, leader line, name, distance, type | tracked aircraft; arrowhead on a 400u circle when off screen |
| Traffic | small open triangle; name within 12 degrees of centre or 5 nm; at most 8 names | always |
| Scope | 92u radius, bottom right of the 16:9 centre, triangles along their track | traffic within range; key N |
| Place | name at 34u, bottom centre, 4 s | on entering a new place |
| Prompt | key cap and one sentence | one at a time, by priority |

Cockpit: speed, height, heading, ring and pitch belong to COCKPIT's glass. My batch then draws only traffic, target, prompt and place.
Removed from flight: "In flight" and "Outside view" pills, Spotting toggle, Nearby pill, permanent Recover, exit and weather buttons. They live in pause, in the scope or in a prompt. The map credit stays, bottom left.

**Ink over anything.** Measured on the real frames (`ink-compare.py`: glyph against the 90th percentile of the surrounding 4u ring):
- White ink with a darkened pool on white cloud: 2.9 to 3.1 to one, and it looks dirty.
- Dark ink on the same cloud: 9.1 to 11.8, and it looks printed.

So the ink follows the light behind it. For each group (speed, height, heading, each label) `L` = linear brightness under it from IMAGE's `lumaGrid`, smoothed over 200 ms.
- `L < 0.42`: paint ink, a 1.5u dark edge at 0.60 to 0.92, plus a soft multiply pool (38u) growing from 0.25 to 0.75 between L = 0.06 and 0.50.
- `L > 0.42` for 350 ms: ink fades to night ink with a soft light edge over 220 ms. Back at `L < 0.30` for 350 ms. The gap prevents flutter; the fade means nothing swaps in one frame.
- Setting "Flight text ink": Auto, Always light, Strong (adds a solid 3u edge).
Measured with the first constants: large numbers 4.4 over golden Manhattan and 7.7 over Yosemite's rock; small heading labels only 3.4 on tan cloud. The 0.92 edge is for those and must be proved on the build (target 4.5 everywhere).

**Implementation.** `hud-batch.js`: one instanced quad buffer (max 1,400), 16 floats each: centre, half size, uv or parameters, kind, group, colour, softness. One fragment shader, five kinds: SDF glyph, line, ring, triangle, bracket. Two draws: pool (black, multiply), then edge and ink (premultiplied). `hud-layout.js` is pure: `(state, viewport, settings) -> quads`. Atlas `hud-sdf.png` (1024 px, 8 px spread, from Skyloom Runway and Barlow Condensed) with JSON metrics, by `art/finish/screens/build-hud-atlas.py`. Declutter keeps `LabelCanvas.jsx`'s rules at 10 Hz. Estimate 0.35 ms CPU, 0.12 ms GPU.
A hidden DOM mirror (`HudMirror.jsx`, 4 Hz) carries the old test ids and values for scripts, and one labelled region for screen readers.

### 4.6 Map: the globe
The whole screen is the Earth, lit by the real sun at this minute, turned to where you are. `globe.js`, drawn by the same renderer through IMAGE's `takeover`, so the world costs almost nothing meanwhile.
- **Surface**: a sphere with imagery from the game's own Esri source in nested windows: zoom 3 for the whole world (64 tiles, 2048 px), then two 8x8-tile windows round the view centre at the zoom the view needs (up to 10), written tile by tile and blended in over 250 ms. The fragment shader picks the finest covered level with a one-tile fade at window edges.
- **Night**: `NIGHT_LIGHTS_SOURCE` (`lib/fly/tile-sources.js:210`, already in the game) at zoom 3. Terminator from `solarPosition`, 12 degrees of soft twilight, lights rise as the sun passes -4. Sun glint on water from a blue-dominant mask. A one-term atmosphere at the rim, amber at the terminator.
- **On it**: your position and heading; places as names (same glyph batch, ranked, at most 40, hidden behind the limb); places you have flown as steady lights; live traffic round the view centre from `/api/aircraft` (one request a settled view, at least 3 s apart, carried forward by speed and track).
- **Choosing**: words on the left: place, country, local time and light there now, weather, distance. Fly there, Save, Watch the airport. Search at the top (logic kept from `Atlas.jsx`: `buildAtlasList`, recents, favourites, random). The amber great circle grows from you to the choice.
- **Going**: the camera follows the arc and falls to 60 km over the place while the imagery sharpens; the world fades in under a thin white of cloud. This replaces the veil of `WarpFlash` for far warps. `warp-hold` stays on the passage element. If the world is late the fall slows and never stops; `holdCapMs` rules. Warps under 30 km use a 350 ms fade through the sky colour.
- From the hall, "Place" opens the globe and returns to shut doors that open on the choice.

### 4.7 Pause and settings
`mock-pause2-5120.png`. The title says where you are, not "Paused". Choices: Resume, Map, Hangar, Photo, Journal, Settings, Leave flight. The world stays alive behind them in the pause shot.
Settings opens beside the choices: five sections, seven rows at most, each row a word, a value and a thin scale. Left and right change it, and the picture behind is the preview: field of view, text size, position, ink, shake and quality apply at once.

| Section | Rows |
|---|---|
| Picture | Quality, Frame rate, Field of view, Flight text size, Flight text position (16:9, 21:9, full), Flight text ink |
| Sound | Sound, All, Aircraft, Music |
| Flying | Steering, Steering strength, Invert pitch, Collisions, Challenge, Nearby invitations, Start in cockpit |
| Comfort | Reduced motion, Camera shake, HUD amount, First-flight tips |
| Saves and controls | Export, Import, Usage data, Controls (a drawn keyboard and gamepad), Credits |

The logic of `SettingsRows.jsx` (persistence, review-only rows, notes) moves to `settings-model.js`, imported by both views. Review-only rows (Visuals, Map style) still render for `reviewSurfaceOn()`.

### 4.8 Photo mode
A camera, not a slider. One row, bottom centre: **Move** (orbit, slide, lift, 1.2 to 900 m, stays above ground), **Lens** 14 to 300 mm (full frame, `fov = 2 atan(12/f)`), **Focus** (click to focus, or the aircraft), **Aperture** f/1.4 to f/16, **Exposure** plus and minus 2 stops, **Roll** plus and minus 45, **Frame** (screen, 16:9, 3:2, 1:1, 2.39, 9:16), **Hour**, **Sky**, **Look** (IMAGE's grades), **Hide aircraft**. The row leaves after 2 s without input.
Shutter: `renderStill` with 64 samples over the aperture disc of radius `f/(2N)`, up to 3x size; the preview uses 8. `photo-camera.js` gains `focal`, `roll`, `pan` and a look point. The credit line in the picture stays, set in our type. `PhotoCapture.jsx` keeps its memories, adventure and encounter hooks.

### 4.9 Results, journal, target
- **Result**: FLIGHT's replay or closing shot is the picture. Title: the course. Then the time in 148u numerals, the medal in one word, the difference to your best, and a thin line of the run with its gates as ticks and your best run behind it in concrete grey. Again, Replay, Next, Leave.
- **Journal**: the globe at night with your places lit. Left: flights, aircraft seen, badges, photos, statistics. Selecting an entry turns the Earth to it. Data and ids from `Logbook.jsx`, `ExplorerJournal.jsx`, `FlightMemories`.
- **Target**: brackets and a leader line. Holding the key opens the dossier: name at 34u, route, type, height and speed beside the real aircraft, filmed by FLIGHT's long lens instead of a model on a turntable. The full record keeps `InspectModal` until M3.

### 4.10 Input
`focus-stack.js`: `useScreen({ id, onBack })` pushes a screen; only the top one receives keys. Real DOM focus, arrow keys move by geometry, Enter, Escape, Tab. The gamepad is polled only while a screen is open: stick or D-pad moves (380 ms, then every 90), A accept, B back, LB and RB sections, X secondary, Start resume. Prompts show the glyphs of the last device used. In flight: Start pause, D-pad up map, right target, left photo, down scope (read-only sampler). Focus is always visible: it is the amber line. Dialog roles and Android Back (`use-overlay-back.js`) stay.

## 5. Files

- `components/fly/finish/screens/`: `mounts.jsx` (`Root` = `<Hall/> <Globe/> <HudRig/>`, `Shell` = `<Screens/>`), `ui.css`, `Line.jsx`, `Shade.jsx`, `Key.jsx`, `TitleWords.jsx`, `HallWords.jsx`, `Pause.jsx`, `Settings.jsx`, `Map.jsx`, `Journal.jsx`, `Photo.jsx`, `Result.jsx`, `Passage.jsx`, `HudMirror.jsx`, `Hall.jsx`, `Globe.jsx`, `HudRig.jsx`
- `lib/fly/finish/screens/`: `replaces.js`, `stage-camera.js`, `stage-shots.js`, `launch-sequence.js`, `hall-material.js`, `hall-floor.js`, `hall-env.js`, `globe.js`, `globe-tiles.js`, `hud-batch.js`, `hud-layout.js`, `hud-ink.js`, `hud-labels.js`, `hud-model.js`, `focus-stack.js`, `player-settings.js`, `settings-model.js`, `use-hangar.js`
- `art/finish/screens/`: `build-hangar.py`, `bake-hangar.py`, `bake-hall-shadows.py`, `trace-silhouettes.py`, `build-runway-font.py`, `build-hud-atlas.py`
- `public/finish/screens/`: hall GLBs and packs, `hud-sdf.*`, `SkyloomRunway.woff2` or `.ttf`, `silhouettes.json`
- `scripts/finish/verify-screens.mjs`

One switch, `FINISH_SCREENS`, with one field `hall: true` so the hall can be turned off alone (`HangarPanel` then stays).
`replaces.js` by milestone:
- M1: `LabelCanvas`, `FlyHUD`, `Minimap`, `InfoCard`, `JuiceHud`, `PauseMenu`, `BootScreen`, `ExitZone`, `ExplorerGuide`, `AttributionBar`
- M2: `HangarPanel`, `Atlas`, `WarpFlash`, `PhotoModeBar`, `ArrivalBanner`, `EncounterExperience`, `SpotToast`, `Contracts`
- M3: `Logbook`, `InspectModal`, `EncounterMoment`
- `OperationsHUD`, `AdventureExperience`, `CrashFlash` and `PoiLetters` stay until FLIGHT or LAND says otherwise.

Four of these also hold game logic that must survive the view: `Contracts.jsx` (airport buzz detector, daily set), `SpotToast.jsx` (rare-aircraft scan), `EncounterExperience.jsx` (nearby entry, mission state) and `JuiceHud.jsx`. Each gets its logic exported as a headless hook in its own file, which my `Shell` calls.

## 6. Seams (shared files, exact places)

| File | Anchor | Need |
|---|---|---|
| `lib/fly/front-door.js` | `frameloopFor(s)`, line 57 | return `'always'` for the hangar when `FINISH_SCREENS_ON` and `CFG.hall` (mine to edit) |
| `lib/fly/title-camera.js` | end of `installTitleCamera` | return the stage camera when on (mine to edit) |
| `components/fly/PlayerPlane.jsx` | `playerVisible({ titleHidden, observing, parked })`, line 129 | visible on the title; hidden while `runtime.stage.heroShown` |
| `lib/fly/operations-runtime.js` | `runtime.launchFreeFlight`, after `flight.speed = p.speed` | launch speed and assist from the launch sequence (FLIGHT) |
| `lib/fly/input-controller.js` | after `sampleGamepad`, line 401 | menu buttons, read only (FLIGHT) |
| `components/fly/FlyScene.jsx` | `controlsBlocked`, about line 2208 | also true while `runtime.stage.mode` is set |
| `components/fly/FlyMode.jsx` | `<HudGroup>` conditions at 428-450 | none if `Shell` always mounts; I read the same store fields |
| `components/fly/PhotoCapture.jsx` | `renderHires`, `drawWatermark` | call `renderStill`; new credit line (IMAGE may replace the file) |

The standing gate `verify-r25-front-door.mjs` section 8 reads source text: `installTitleCamera(runtime)` and `<CinemaTitle runtime={runtime}` in FlyMode, `testid="pause-exit-title"` in `PauseMenu.jsx`, title ids in the title files, `boot-caption` and `data-stage` in `BootScreen.jsx`, and no `<canvas` in the title layer. All stay true because the old files stay. `verify-player-surface`, `verify-conditions`, `verify-load-guard`, `verify-one-reveal` and `verify-critical-terrain-prewarm` read `SettingsRows`, `PhotoModeBar`, `BootScreen` and `WarpFlash`; I run them after each logic extraction.

## 7. Test ids that must keep working
The new view puts the same id on the element with the same job. The number is how many scripts use it.
- **Boot and title**: `boot-screen` 14, `boot-caption`, `launch-screen` 4, `title-screen` 26, `title-explore` 20, `title-takeoff-landing` 11, `title-settings` 9, `title-continue` 8, `title-logbook` 7, `title-credits` 6, `title-attribution` 6, `title-fly-here` 4, `title-tour-next` 4, `title-tour-prev` 3, `title-spot`, `title-adventures`, `title-hide-ui`, `title-change-aircraft`, `watch-airport` 14.
- **Hangar**: `hangar-fly` 35, `hangar-pick-<id>` 30, `hangar-dest-<id>` 12, `hangar-back` 8, `hangar-customize` 5, `hangar-mode` 4, `hangar-dest-selected` 4, `hangar-dest-search` 3, `hangar-dest-result-<n>` 3, `hangar-stage-status` 3, `scenic-<id>` 3, `scenic-picker`, `hangar-view-<key>`, `hangar-inspect`, `aircraft-customization` 3, `skin-<id>` 3, `data-overlay="hangar"`, `aria-pressed` on picks.
- **Launch**: `warp-hold` 49, with its data attributes.
- **HUD**, on the mirror: `flight-stats-strip` 7, `hud-chase-chip` 7, `hud-poi` 4, `operations-hud` 4, `hud-instruments` 3, `hud-quality-tier` 3, `infocard`, `infocard-chip` 3, `encounter-card` 3, `nearby-button` 3, `nearby-panel`, `nearby-contact-<id>`, `hud-calm`, `hud-cluster`, `hud-dock`, `hud-notice`, `hud-mode-caption`, `hud-steer-cue`, `hud-tape-*`, `hud-heading-scale`, `hud-flight-path-marker`, `hud-radar-altitude`, `hud-vertical-speed`, `hud-throttle-mode`, `switch-f35-view`, `flight-conditions`, `contracts-panel` 5, `arrival-banner`, `adventure-hud`, `boost-bar`.
- **Map, journal, photo, pause, results**: `atlas` 22, `atlas-search`, `atlas-result`, `atlas-close`, `atlas-random`, `atlas-warp-notice`, `logbook` 9 and all `logbook-*`, `photo-shutter` 5, `photo-exit` 3, `photo-bar`, `photo-conditions`, `settings-sheet` 5, `settings-close` 4, `settings-visuals-<key>` 3, `settings-*`, `pause-hangar`, `pause-logbook`, `pause-copy-link`, `pause-exit-title`, `pause-stakes`, `pause-collisions`, `run-summary`, `run-summary-score`, `inspect-card` 10, `inspect-warp` 7, `inspect-chase`.
- Controls that scripts click stay real, visible buttons; readouts may live on the mirror. Lounge and touch ids are not touched.

## 8. Contracts

**I give**

| Name | Type | Meaning |
|---|---|---|
| `runtime.stage` | `{ mode, inHall, doorRear, doorFront, clearRadiusM, heroShown, frame: Matrix4 }` | mode as in 4.2; doors 0..1; radius 60 or 130 m |
| `runtime.prompts.push({ id, key, text, priority, ttlMs })`, `.drop(id)` | functions | the only way to put a sentence on the flight view |
| `runtime.hud.text / line / ring / tri / bracket(group, ...)` | functions, CSS px | glyph batch for FLIGHT's and COCKPIT's own marks |
| `hudModel(runtime)`, `lib/fly/finish/screens/hud-model.js` | `{ kt, ft, aglFt, vsFpm, hdgDeg, g, throttle, burner, fpv:[x,y,z] }` | one set of values for my HUD and COCKPIT's glass |
| `playerSettings()`, `.../player-settings.js` | `{ fovDeg 50..80, shake 0..1, hudScale .8..1.4, hudWidth, hudInk, startInCockpit }` | persisted, with `subscribe` |
| `runtime.showResult(result)` | function | opens the result screen |
| `ui.css` tokens, `SkyloomRunway`, `hud-sdf` | files | for any other text |

**I need**

| From | Name and unit | If it is late |
|---|---|---|
| IMAGE | `runtime.image.addOverlay(fn(gl, camera), { order })`: native size, after tone and sharpening, unjittered camera, not in stills | I draw in a `useFrame` at priority 50, after the composer |
| IMAGE | `runtime.image.lumaGrid`: Float32Array 32x9, linear 0..1 brightness of the shown picture, 5 Hz or faster | I read a 32x9 blit of the canvas through a fence |
| IMAGE | `runtime.image.takeover(renderFn, { warmEvery: 8 })` returning `release()`: replaces the world render, draws the world every 8th frame so it keeps warming | the globe is drawn over a hidden world |
| IMAGE | `resetHistory()`; `setExposure({ mode, evBias, holdMs })`; what an opaque ShaderMaterial must write in the main pass | |
| IMAGE | shadow pass honours `castShadow` on `colorWrite: false` meshes near the camera; GLSL `float sunShadow(vec3 worldPos)` | the floor uses the baked shadow only |
| IMAGE | `renderStill({ pose, fovDeg, width, height, samples, lens: { radiusM, focusM } })` returning a canvas | today's `renderHires`, no lens blur |
| SKY | GLSL `vec3 skyRadiance(vec3 dir, float roughness)` with its uniforms; `runtime.sky.light = { sunDir, sunColor, zenith, horizon, moonDir, moonColor }`, linear, per frame | the scene environment map and `runtime.sun` |
| SKY | no rain, snow or mist inside `runtime.stage.clearRadiusM` while `inHall`; the cloud march starts beyond it | |
| AIRCRAFT | `<HeroAircraft id livery gear={0..1} canopy lights env={{ texture, intensity, sun: 0..1 }} onReady/>`, the component PlayerPlane uses, same origin | a clone of today's GLB, as `HangarScene.jsx:31` |
| AIRCRAFT | `aircraftFacts(id)`: `{ lengthM, spanM, heightM, clearanceM }`; final GLBs for shadows and silhouettes; `uLiveryWipe` 0..1 | |
| FLIGHT | `flight.setKinematic({ pos, heading, pitch, bank, speed })` while the phase is `hangar`; `runtime.takeControls()` from that state | launch through `launchSetup` |
| FLIGHT | `chase.seed({ eye, look, fovDeg })`; launch at 45 m/s with a 2.5 s assist to cruise | `chase.snap()` |
| FLIGHT | `result = { kind, courseId, name, medal, timeMs, bestMs, trace, bestTrace, gates[], canReplay, next }`; `performanceFacts(id)`: `{ maxKt, turnDps, climbFpm }`; `audio.ui(name)` | |
| COCKPIT | draws ring, speed, height, heading and pitch on its glass from `hudModel`; publishes `runtime.cockpit.glassRect` in px | my HUD keeps drawing them |
| Orchestrator | leave to use `next/font/google` for Barlow Condensed 500 and 600 (OFL; the 700 is already in the repo) | the shipped 700 for words, Geist for sentences |

## 9. Delete or switch off
With the switch on, everything in the three `replaces.js` lists, and with them `HangarScene`, `HangarExterior`, `ApronSet`, `hangar-stage.js`, `HangarPrewarm`, `Boarding.jsx`, `CalmHud`, `FlightInstruments`, `AtlasMap`, `ModelTurntable` and every `backdrop-filter` over the live canvas. Phones, Medium and Low keep them. After the owner accepts the pass, a cleanup may remove the rules of `cinema-title.css`, `living-glass.css`, `apron.css`, `cinema-menus.css` and `scenic-flights.css` that no phone or lounge screen uses.

## 10. Milestones

**M1, first 1 to 2 hours: the language is real.** Tokens, unit, numerals, focus stack with gamepad; HUD batch with speed, height, heading, ring, prompt, target and names, with adaptive ink; the title with the live aircraft and the new words; pause and settings with the pause shot. Needs nobody (fallbacks above). In the background: Hall S geometry and its preview bake.

**M2: the full design.** Halls S and L in the world with floor, doors and lamps; browsing; the one-shot launch; globe, passage and place choice; scope; photo controls; result screen; mirror and ids complete. Order: Hall S set, material and floor, hero aircraft, interface, launch (merge), Hall L, globe, passage (merge), photo, result (merge).

**M3: polish.** Final 2048 px bakes, shadows from AIRCRAFT's finished models, lens-blur stills, journal globe, dossier shot, sound cues, livery sweep, floor dimensions, light shafts in the hall if they hold still under temporal reconstruction, new boot stills.

With the switch off the game is as before at every milestone.

## 11. Risks

| Risk | How it shows | Answer |
|---|---|---|
| The hall costs more than flight | hall quarter shot above 10 ms GPU at 5120 | mirror pass at a third, set drawn first, cloud march starts behind the wall |
| Temporal history and the 180-degree turn | one shimmering frame in step 2 | it happens in fast motion with `resetHistory`; dump the frames around it |
| A door edge is visible during the turn | the world jumps | projection test; if it never passes, a 200 ms cross-fade |
| Staging hitches while orbiting | stutter in the hall | doors are shut while the world loads; measure with doors shut |
| The hall stands inside a mountain or cloud | terrain through the floor | featured starts are 400 m above everything within 5 km (`destinations.js`); free choices use `freeFlightPlacement` |
| Door shows only sky | no land behind the aircraft | eye at 3.3 m, sill 36 m away: land from about 7 km at 650 m up. A place may set `hall: { aglM, yawDeg }` |
| Ink flutters over broken cloud | light and dark alternate | hysteresis and 350 ms dwell; at most 6 changes a minute on a recorded cloud pass |
| Numbers meet the aircraft | flying wing, 747 up close | R uses the projected span; unit test over 13 aircraft x 24 banks |
| Bakes are slow on 4 threads | M3 slips | previews ship first; a GPU slot would cut it to minutes |
| Old scripts lose their buttons | red harnesses | `verify-screens.mjs` checks every id in section 7 |
| Game logic lost with an old view | no daily contracts, no rare-aircraft toast | headless hooks; `test:gameplay` after each extraction |

## 12. Acceptance

Frames at 5120x1440 and 2560x1440: title (Rio golden, Manhattan night, Yosemite forenoon), hall quarter shot for all 13 aircraft over Rio golden plus Vector at four hours, hall tail shot, a 12-frame strip of the launch, HUD over golden Manhattan, white cloud, snow and night, pause, settings, globe by day, by night and close over Tokyo, a 200 mm f/2 photo, a result.

- **Hall**: a stranger shown the quarter shot takes it for a real place. The land in the door is the destination at its own hour. The floor carries the aircraft, the lamps and the sky.
- **Launch**: press to control in 4.3 s or less (2.9 on repeat), no frame over 50 ms, no cut, no veil when the world is staged.
- **HUD**: contrast 4.5 or better for every text on the four test frames by `ink-compare.py`'s measure; no quad inside the aircraft's swept circle; at most 0.6 ms CPU and 0.2 ms GPU; numbers match `hudModel` in the same frame.
- **Coverage**: pause darkens 20 percent of the picture or less, settings 35.
- **One WebGL canvas** in title, hall, flight, pause and map.
- **Input**: from boot to landing with only a gamepad, and with only a keyboard; the line always shows the focus; reduced motion removes drift, slide and travel.
- **Cost**: hall under 10 ms GPU at 5120x1440; title and pause no dearer than flight.
- **Checks**: `verify:source`, `test:gameplay`, the five source gates in section 6, `verify-title-cinema.mjs`, new `verify-screens.mjs` (layout, ids, ink states, launch sequence).
- **Phones, Medium, Low**: old screens unchanged.
