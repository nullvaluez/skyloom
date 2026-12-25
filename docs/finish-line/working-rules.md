# Build phase: how the eight of us work

Your design is accepted. You now build it, in your own worktree, milestone by milestone, starting with M1. You keep your area until the pass ships.

## Where
- Worktree `.claude/worktrees/finish-<key>`, branch `finish/<key>`, already fast-forwarded to `finish/int`. Work only there. The main checkout, the other worktrees and `main` are off limits.
- Commit often, small and plain: `git -c gc.auto=0 -c maintenance.auto=false commit`. No attribution lines. Never push, stash, gc, repack or prune (the repository has a damaged packed object).
- Your folders: `lib/fly/finish/<key>/`, `components/fly/finish/<key>/`, `art/finish/<key>/`, `public/finish/<key>/`, `scripts/finish/verify-<key>*.mjs` (the check list picks these up by name). Old files listed as yours in your json are yours. In shared files touch only the seams your json names.
- Frames and reports go to `.graphics-review/finish/<key>/`.

## The machine is shared by eight builders
The PC has 64 GB of RAM and a commit limit of 68 GB with about 18 GB free. Running out of it kills everybody's work, so:
- Builds: `node scripts/finish/slot.cjs build -- npx next build` (about 25 s). Blender: `node scripts/finish/slot.cjs blender -- "<blender.exe>" ...`, 4 threads at most. Both wait for room by themselves.
- Look at your work on a build: `npx next start -p <your port>`, capture, then stop that server by its process id. No `next dev` left running.
- `shoot.cjs`, `screens.cjs` and `fleet.cjs` take one of three GPU slots; `--perf`, `gpu-passes.cjs` and `cpu-profile.cjs` wait for all three. Ask for few poses a run (two to four) and wait for the slot rather than going round it. Stop only processes you started.

## Your conversation is a budget too
FLIGHT's first builder stopped in the middle of a sentence because its conversation had grown too long. That cannot be resumed; a successor starts from the files. So:
- Keep `.graphics-review/finish/<key>/PROGRESS.md` up to date, at most 80 lines: what works, what is half done and in which file, decisions with their reason, numbers measured, the exact next step. Rewrite it after every commit. Somebody who reads only your design, this file and your branch must be able to go on within five minutes.
- Commit whenever something works, at least every half hour. Uncommitted work is lost work.
- Read files in parts, search instead of opening whole files, print the ten lines you need and not the log. Look at frames as downscaled copies (1600 px wide) and at crops at one to one; do not open the same full-size picture twice.
- If you notice your memory of the early steps fading, finish the piece in hand, commit, write PROGRESS.md and hand in what you have.

## What counts as done
1. **You have looked.** Read every frame you make, whole and in crops at one to one, beside the baseline frame of the same name in `.graphics-review/finish/baseline/`. Say to yourself what an art director would still circle, fix it, look again. Compiling is not a result.
2. **It moves well.** A film strip in flight without pops, crawling, smearing or steps. Nothing swaps in one frame. No per-frame random patterns: IMAGE accumulates frames over time.
3. **It costs what you said**, measured at `--size=wide` with your switch on and off.
4. **The switch works.** `?flags=-FINISH_<KEY>` is the old game. Phones, Medium and Low never see the pass.
5. `node scripts/verify-finish-line.mjs`, `node scripts/beta-checks.mjs source`, the groups that touch your area and your own `scripts/finish/verify-<key>*.mjs` pass. ESLint shows no new errors.
6. Code is short and plain. Comments say why, in one or two lines. No dead branches, no unused exports, no second system beside one you replaced.

## Handing in a milestone
Merge `finish/int` into your branch first and solve conflicts there. Then commit and reply in at most 250 words: what the player sees now, the three to six frames I should open (full paths), costs measured, faults you know of, what comes next. Then stop. I merge, judge the frames, and send you critique plus the go for the next milestone. If something of another area blocks you, build your fallback and say so in the reply.

## Contracts, settled
Modules with working first versions are already on your branch. The owner of a module replaces its inside and keeps its names; everybody else only imports. `scripts/verify-finish-line.mjs` holds them.

**True frame** everywhere: x east, y up, z south, metres. Body: x right, y up, -z nose. Scene x and z are Mercator: `k` scene units a true metre.

| Module or object | Owner | Notes |
|---|---|---|
| `runtime.flightState` (`lib/fly/finish/flight/state.js`) | FLIGHT | Section 5 of flight.md. AIRCRAFT reads load, angles, Mach, qbar, rh, spool, reheat, stick, surf and events (`sonic-up` is the boom) from here; there is no `flight.aero` or `flight.controls`. `view.cut` counts every break in the picture |
| `runtime.seat`, `runtime.run`, `runtime.replay`, `runtime.takeControls`, `flight.setKinematic`, `runtime.chaseRig.seed` | FLIGHT | as in flight.md section 8 |
| `finish/flight/performance.js`, `finish/flight/settings.js` | FLIGHT | SCREENS draws one row per schema entry |
| `runtime.sky` (`finish/sky/state.js`) | SKY | `air` at the aircraft (`inCloud sunEye moisture turb updraftMps rain snow tempC humid flash`), `light` (`sunDir sun moonDir moon sky ground zenith horizon`), `wetness windX windZ cloudBaseM cloudTopM cover cloudAt onLightning`. These names replace the flat ones in sky.md |
| `SKY_UNIFORMS`, `SKY_RADIANCE_GLSL` = `vec3 skyRadiance(vec3 dirTrue, float roughness)` (`finish/sky/uniforms.js`) | SKY | the one name for reflected sky; `skyReflect` is not used |
| cloud shadows | SKY | SKY darkens the sunlit share in its composite, for land, sea, city, aircraft and cabin alike. No material reads a cloud shadow itself. The aircraft and the cabin may use `air.sunEye` |
| haze, fog, distance fade | SKY | from SKY's M2 the one air. Until then keep what your material has today |
| `nightPalette` (`finish/land/night-palette.js`) | LAND | offices run from warm to neutral, at most a third at the cool end |
| `runtime.season`, `runtime.waterAt`, `waterSurfaceAt`, `landKindAt`, `runtime.groundMaps`, `runtime.land.ready` | LAND | |
| `finish/land/tile-hook.js` | LAND | called for every terrain tile, by the prewarm and by the relief twin |
| `isShopEdge` (`finish/city/shop-edge.js`), `runtime.satBuildings.queryColumns`, `runtime.city.ready` | CITY | `queryColumns` keeps its exact signature: crash, camera and courses stand on it |
| `hudModel` (`finish/screens/hud-model.js`), `playerSettings` (`finish/screens/player-settings.js`), `runtime.stage`, `runtime.prompts`, `runtime.hud`, `runtime.showResult` | SCREENS | |
| `aircraftFacts`, `heroGear`, `preloadHero` (`finish/aircraft/manifest.js`), `HeroAircraft` | AIRCRAFT | |
| `SEATS` (`finish/cockpit/seats.js`), `cockpitFrame`, `runtime.cockpit` | COCKPIT | |
| the picture: `lib/fly/finish/image/api.js` and the GLSL chunk `fly_image` | IMAGE | settled below. There is no `runtime.image`; import what you need |
| hooks already in `FlyScene.jsx` | shared | `runtime.finishFlight?.input / frame / impact`, `runtime.pilot`, `runtime.pilotView`, `runtime.stage?.mode` blocks the controls, `traffic.shiftSec` |

## The picture: what IMAGE's design settles (audit/image.md, section 7 is the reference)
IMAGE replaces the composer with its own frame graph. Its first merge (M1a) comes before everybody else's; from then on `finish/int` renders this way, and you adapt when you merge it. Until then build with your fallback.

Order of a frame: 100 sun shadows, 200 cockpit DEPTH, 300 world, 310 cockpit COLOUR, 400 occlusion, 500 sky and clouds, 700 rebuild to native size, 800 native layer, 850 canopy glass, 900 bloom and tone, 1000 HUD and cockpit symbols (display space, on the canvas). `addStage({ name, order, run(ctx) })` puts you in it.

- **Scene alpha** = `flyTag(indirectShare)`: which rigid body the pixel belongs to, and how much of its light is indirect (sky, bounce, environment), 0 to .996. three's lit materials write it by themselves, unlit ones share 0. In your own ShaderMaterial write `gl_FragColor.a = flyTag(share);`. Occlusion darkens only that share, SKY's cloud shadow darkens only `1 - share`.
- **Exposure** is applied once, in IMAGE's last stage. `cinemaEnvironment.exposure` is then 1: nobody else multiplies by it, and nobody bakes it in.
- **Light in the shade** comes from one place: `flyAmbient(n)`, added to three's lit materials by themselves, in full physical strength, with sky above and lit ground below. So no lifted fills, no own bounce lamps and no `envMapIntensity` tricks for diffuse light. Where you know the sky is blocked (street canyon, cabin, wheel well), set the global `flySkyShare` below 1 before the lights chunk. Specular still reads the environment map.
- **Sun shadows**: one 4096 atlas from IMAGE's M2: a tile fitted to the aircraft, a tile the cockpit draws, three slices of ground to 9 km. Keep `castShadow`, `customDepthMaterial` and LOD tricks as you have them. Until then today's cascades.
- **Mip bias**: `texture2D` gets it by itself. With `textureGrad`, `texture` or `textureLod` use `flyMipBias()` (log2, about -.58) or `flyMipScale()` (its power of two).
- **Noise and dither**: `flyDither()`. Never bare `gl_FragCoord`, never a new random seed a frame. Fades between levels of detail: `flyFadeIn(k)` and `flyFadeOut(k)` with the same k, at least .4 s.
- **Transparent things in the air** (trails, plumes, vapour, propeller discs, rings, rain streaks, 3D letters): `toNative(object3D)`. They are drawn after the rebuild at full size, sharp, tested against depth, without ghosts. Transparent things ON the ground stay in the world pass with `depthWrite: false`.
- **Movers**: IMAGE tags the player's aircraft itself. Close traffic: `allocMover()`, `tagMover(root, id)`, `setMover(id, matrixWorld)`. Many small movers (cars, boats) need nothing; keep them at least 1.5 pixels wide with `flyPointPx`.
- **Cuts**: IMAGE reads `runtime.flightState.view.cut` every frame. Anybody else who breaks the picture calls `cutHistory(reason)`.
- **Cockpit band**: depth at or above .97 is cockpit.
- The chunk `fly_image` and `api.js` exist and compile with `FINISH_IMAGE` off too, with neutral answers.

## Decisions on open questions
- The aircraft is not in the middle of the screen: FLIGHT's camera puts it beside the flight path. SCREENS places speed and height at `R = (|view.box.restX| + view.box.halfW) * rows/2 + 96u`.
- The cockpit HUD's zero line stands on the true horizon. Reading zoom: hold Z.
- Everybody starts outside the aircraft. "Start in cockpit" is a setting, off by default.
- Low-level top speed of about 790 kt: accepted. Music default: runs only, until the owner has listened. Courses are built inside the running game from its own elevation: accepted.
- `heroGear(id)` may set clearance, wheels and contact points for new models (AIRCRAFT edits `operationsProfile`).
- Stencils and hull numbers: Barlow Condensed 700, already shipped with its licence, or our own stroke font. No system fonts in shipped art.
- CITY owns `SatParcelHomes`, `SatHouseLights`, `SatCityGlow`. LAND owns `SatAmbientLife` (boats, plumes) and mounts the forest itself.
- Landmarks at true height, the Empire State Building included. 2 World Trade Center has not been built: keep its podium, drop the mapped tower.
- The facade pack allocates all its layers (about 53 MB); no slots.
- Season follows the game's date. Build it; I judge it on paired frames.
- Real low cloud never comes under 650 m above a city. The settings offer the sky as Live, Fair, Broken deck or Storm (`playerSettings().sky`): SCREENS draws the row, SKY obeys.
- Raw RGBA8 maps: `"raw": true` in the pack spec. There is a KTX tool on this PC after all, but the WebP packs stay the one route.

## The owner's taste, once more
Cities keep the buildings' own colours (brick, cream, teal) and deep shadows, with distance that glows. Never grey, washed out or brown. No fog in or near a city or at cruise height. Nothing pops, flickers or swaps. They fly at 1,000 to 3,000 ft on a 5120x1440 screen at the real hour, often into a low winter sun. Judge there first.
