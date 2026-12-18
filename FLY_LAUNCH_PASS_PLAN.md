## 1. Context

The owner asked where Skyloom falls short of something sellable, named the slow loading screen and missing "game feel", and asked what the biggest overhaul should be. The production build was played on 2026-12-18 (RTX 5080, warm cache, `?flags=SCENIC_FLIGHTS,DISTANT_CITY`) and the code audited.

### Baseline (2026-12-18, visible tab; a hidden tab throttles to 1 fps and voids timings)

| Moment | Result |
|---|---|
| Title usable | ~11 s warm. `FLY_STARTUP_FIX.md` records 18-21 s cold. No physical phone has ever been timed. |
| Bytes before title | 25 MB; 19 MB is `earth-scans-v1/{color,detail}-1024.ktx2` (Ultra tier) |
| Title to hangar | 2-5 s of black, then a hard cut |
| Hangar to flight | under 1 s, hard cut into the cockpit and a 5-card text tutorial |
| Far warp to Manhattan | 17.5 s behind a still of Yosemite. `oneReveal.hold.heldMs`: terrain 4.8 s, buildings 2.5 s, roads 3.0 s, roofs 11.0 s, farPhotos 16.5 s |
| Flight, Grand Canyon | 78 fps at 1653x1824 |
| Flight, Manhattan | 45 fps after the governor cut DPR 1.5 to 1 (1102x1216), 178 stalls/min, 634 MB heap |

### Diagnosis

1. The title cannot paint before the engine. `CinemaTitle` mounts only inside `FlyMode` (`FlyMode.jsx:406-408`), which `app/page.js` imports after a GPU probe, and the title's cover lifts only when the live world has streamed and compiled.
2. Arrivals wait on colour, not geometry. One switch, `rt.worldLoading` (`WarpFlash.jsx:60` and `:99`), holds the cover until roof and far-photo colour is final.
3. Cities are CPU-bound. Lower resolution did not recover 60 fps; `.claude/summaries/2026-12-14-ultra-cpu-summary.md` records 15 ms of main thread per draw at 98% occupancy and 815 moving draws. Every client rebuilds each city from raw vector tiles; nothing is baked.
4. Polish stops at the title. The hangar opens a second WebGL canvas that draws nothing until its model, HDR and shaders are ready; the Atlas has no enter or exit and a different visual language; UI sound exists only on the title.
5. Selling is blocked outside the engine: no commercial rights recorded for core data (repo gaps P-45, R-06), no accounts or checkout, zero human playtests.

### Verdict on the big overhaul

- No renderer migration: ~155 `onBeforeCompile` hooks in 47 files, and `PRODUCT.md` forbids an engine migration.
- No physics engine: `lib/fly/flight-model.js` is 304 lines with no recorded feel complaints.
- No OffscreenCanvas yet: the serial submission cost moves with the renderer.
- Yes, bake the world: pre-built, pre-coloured city chunks as static files. That is Wave 2.

### Owner decisions (2026-12-18)

| Question | Decision |
|---|---|
| Business model | Undecided; deliver an options memo |
| Devices | Desktop first, phone works |
| Backend | Bake featured places as static files; no always-on server |
| Window | Soft launch in 2-4 weeks; baked world and payments are the second wave |
| Arrivals | Reveal early through cloud |
| Title start | Still first, live world fades in; phones keep the still until Fly |
| Game feel | Aviation-native motion; calm stays the default |
| Soft launch | Free public beta |

### Decisions still open (the lead asks the owner; nobody decides them)

1. Commit or stash the current working tree before work starts, and whether workers may create worktrees and commit (`AGENTS.md:7` forbids both on the strength of a handoff alone).
2. Whether `SCENIC_FLIGHTS` and `DISTANT_CITY` ship on for the beta. Gamepad input exists only when `SCENIC_FLIGHTS` is on (`input-controller.js:243-258`).
3. Whether a first run may start in the outside view. Cockpit-by-default was the owner's 2026-11-29 rollout (`FLEET_COCKPITS.enabled`, `fly-constants.js:9541`).
4. The host for the beta. None is configured.
5. Any new runtime dependency (Wave 2 mesh compression would need one).

## 2. Rules for every agent

- `AGENTS.md` binds. Node 24 and npm. Read `node_modules/next/dist/docs/` before writing Next code.
- Do not push, deploy, or turn a flag on. Flags stay opt-in until the owner approves after a motion check on the RTX 5080.
- New flags are blocks appended to `lib/fly/fly-constants.js`, read only through `lib/fly/launch-pass.js` with `pinned(BLOCK, '__flyNameOverride')` from `lib/fly/fly-pins.js:31` (pattern: `lib/fly/one-reveal.js:18-28`). The harness fleet pins them off in `scripts/_boot.js` (pattern: `:184-198`, mirrored on the reload leg `:246-255`).
- With every new flag off, behaviour and gate output are unchanged.
- Keep every `data-testid`. No new dependencies. No API keys.
- Verify with `npm run verify:source`, then the affected group: `test:gameplay`, `test:world` or `test:shaders`. Evidence goes under `.graphics-review/beta/`.
- Builds for measurement: a fresh `FLY_BUILD_DIR`, `next build --webpack`, a dedicated loopback port, check the BUILD_ID. One GPU or browser job at a time, scheduled by the lead.
- Frame rate, tearing and feel numbers belong to the owner's machines. Report what was measured and where.
- Each stream edits only the files it owns (section 4). A needed change in another stream's file goes to the lead as a request.
- Write results into `FLY_LAUNCH_PASS.md` as you go: what changed, what was measured, what is unverified.

## 3. Team and sequence

| Agent | Work |
|---|---|
| Lead (Astra 6.3 Max) | Wave 0, shared interfaces, still capture on the GPU, measurement, integration, the record, the owner run list, the business and licensing memo |
| Worker 1 | Stream A, Fast start |
| Worker 2 | Stream B, Arrival |
| Worker 3 | Stream C, Motion and sound |
| Worker 4 | Stream D, First flight; then Stream E code items |

Sequence: Wave 0 (lead alone) → A, B, C, D in parallel → integrate in the order A, B, D, C → E → measurement and owner run list.

## 4. File ownership

| Owner | Files |
|---|---|
| Lead | `lib/fly/fly-constants.js` (new blocks only), `lib/fly/launch-pass.js`, `scripts/_boot.js`, `lib/fly/stills-manifest.mjs`, `stores/title-shell-store.js`, `scripts/measure-launch.cjs`, `scripts/capture-title-stills.cjs`, `public/stills/`, `FLY_LAUNCH_PASS.md`, `CLAUDE.md` banner |
| A | `app/page.js`, `app/layout.js`, `components/LaunchScreen.jsx`, `components/launch-screen.css` (except `.arrival-cover` rules), `components/fly/hud/CinemaTitle.jsx`, `cinema-title.css`, `components/fly/hud/BootScreen.jsx`, `components/fly/FlyMode.jsx`, `lib/fly/title-tour.js`, `lib/fly/front-door.js`, `lib/fly/cinema-material-assets.js`, `lib/fly/cinematic-materials.js`, `public/sw.js`, new `components/title/TitleShell.jsx` |
| B | `lib/fly/one-reveal-gate.js`, `lib/fly/one-reveal-state.js`, `components/fly/hud/WarpFlash.jsx`, `.arrival-cover` rules in `launch-screen.css`, `lib/fly/camera-director.js`, `lib/fly/hdr-grade.js` and its prewarm twin, new `lib/fly/cloud-arrival.js`, the `worldLoading` read sites listed in section 8 item 2, `scripts/verify-one-reveal.mjs`, `scripts/verify-warp-arrival.js` |
| C | `components/fly/hud/{Atlas,GroundHangar,RunSummary,SpotToast,AirportPicker,SettingsRows}.jsx`, `components/fly/hud/atlas/*`, the hangar scene files (`HangarScene.jsx`, `HangarPrewarm.jsx`, `HangarExterior.jsx`, `hangar-prewarm.js`), `operations.css`, `living-glass.css`, new `components/fly/hud/aviation-motion.css`, `lib/fly/audio-engine.js`, `hooks/use-fly-audio.js`, rumble in `lib/fly/input-controller.js` |
| D | `components/fly/hud/ExplorerGuide.jsx`, new `lib/fly/first-flight.js`, `lib/fly/pilot-seat.js` |
| E (Worker 4, later) | `app/api/**`, `lib/fly/analytics.js`, `components/fly/hud/CreditsPanel.jsx`, `lib/fly/tile-sources.js` attribution defaults, metadata and OG routes |

`components/fly/FlyScene.jsx` (3,992 lines) is shared ground. Only B edits it, and only at the lines named in section 8 item 2. C and D reach it through the seams the lead pre-seeds in Wave 0.

## 5. Wave 0: scaffolding (lead)

1. Ask the owner the open decisions in section 1. Start from the commit they name.
2. Append four blocks, all `enabled: false`, with every tunable the streams will need already present so no worker edits another's block:
   - `FAST_START { enabled, liveFadeMs: 900, phoneLive: false, idleImportDesktop: true, materialsFirstSize: 512 }`
   - `CLOUD_ARRIVAL { enabled, veilMaxMs: 4500, veilClearMs: 800, minUnderFrac: { desktop: 0, phone: 0.6 }, shotSec: 3.2 }`
   - `AVIATION_MOTION { enabled, sound: true, haptics: true, powerUpMs: 900 }`
   - `FIRST_FLIGHT { enabled, outsideView: true, skipHangar: true }`
3. `lib/fly/launch-pass.js` exporting `FAST_START_ON`, `CLOUD_ARRIVAL_ON`, `AVIATION_MOTION_ON`, `FIRST_FLIGHT_ON` and a `launchPassOn(name, sub)` helper. Pin all four off in `scripts/_boot.js`.
4. Shared interfaces, created as working stubs:
   - **`lib/fly/stills-manifest.mjs`**: `{ [destId]: { day: Still, night?: Still } }` where `Still = { src: {640,1280,1920}, blur, credit, pose: {lat, lon, aglM, radiusM, angleDeg, fovDeg, pitchDeg}, sunElDeg, buildId }`, plus `stillFor(destId, sunElDeg)`. Seeded with the six existing posters from `lib/fly/title-tour.js:45-52` so A and B can build before the capture runs.
   - **`stores/title-shell-store.js`** (zustand, no engine imports): `{ engine: 'idle'|'loading'|'ready', intent: null|{kind:'continue'|'fly'|'mode', id}, passState: 'idle'|'boarding'|'torn', commit(kind, id), liveVisible }`. Every title confirm goes through `commit`.
   - **Arrival state** in `lib/fly/cloud-arrival.js`: `rt.arrival = { phase: 'cover'|'veil'|'clear', veil: 0..1 }` and `arrivalCovered(rt)` returning `rt.worldLoading || rt.arrival.veil > 0.02`. Flag off: `phase` mirrors `worldLoading` and `veil` is 0.
   - **Audio stubs** on the engine in `lib/fly/audio-engine.js` as no-ops: `uiBack`, `uiToggle`, `uiTab`, `flapTick`, `stampThunk`, `passTear`, `arrivalSwell(sec)`. C fills them; B and D may call them from day one.
   - **Analytics names** added to `SCHEMA` (`lib/fly/analytics.js:59`): `boot_timing`, `warp_timing`, `first_flight_step`.
5. `scripts/measure-launch.cjs`: Playwright on a visible Chrome against a named port and flag set. It reports first paint, title-interactive, engine-ready (`window.__flyBoot.pct === 100`), hangar black gap, far-warp input to first live frame and to veil clear, and 12 s of frame stats, reading `window.__flyStats.{bootGate,warpGate,oneReveal,frame,fx}`. It refuses to report when `document.hidden`.
6. Create `FLY_LAUNCH_PASS.md` with the baseline table and re-measure the baseline with the new script.

## 6. Stream A: Fast start (`FAST_START`)

**Goal.** The title menu is painted and usable in about a second over a still of the place it will open on. On desktop the live world fades in underneath. Phones keep the still until Fly.

**Seams**

| Fact | Where |
|---|---|
| Boot chain: workers and first paint, then `prepareGpuInfo()`, then the FlyMode import | `app/page.js:30-46` |
| GPU tier is latched in FlyMode's mount effect, not at module evaluation | `FlyMode.jsx:197`, `device-tiers.js:15-19` |
| Mounting FlyMode before the probe resolves builds a synchronous main-thread GL context and latches its answer | `device-class.js:100-102` |
| Title is mounted inside FlyMode and reads `use(BootReady)` | `FlyMode.jsx:406-408`, `CinemaTitle.jsx:562` |
| Heavy title imports: `inspect-model`, `tile-sources`, `fly-constants`, `TitleScreen` (pulls SettingsRows and the lounge HUD) | `CinemaTitle.jsx:26-63` |
| Title pieces: Shade 440-449, touch layout 862-904, wordmark and heading tape 922-949, place and dataview 957-1005, pass and mode rows 1007-1046, tour 1048-1095, footer 1098-1148 | `CinemaTitle.jsx` |
| Confirm handlers: `flyHere` 610-613, `onContinue` 614-622, mode rows 623-628 | `CinemaTitle.jsx` |
| Title orbit: `FRONT_DOOR.orbit { periodSec 240, radiusM 2600, aglM 900, fovDeg 52, pitchDeg 16 }`; start phase `behindAngle(flight.heading)` | `fly-constants.js:7084`, `title-camera.js:72,214` |
| Materials block the boot gate; size by tier: ultra 1024, high 512, medium and phone 256, low 128 | `world-readiness.js:57`, `cinema-profile.js:13-19` |
| Material load chain | `earth-surface-engine.js:88` → `cinematic-materials.js:22-36` → `cinema-material-assets.js:42` |
| Static HUD imports only needed after an action: Atlas 27, Logbook 28, HangarPanel 29, PhotoModeBar 33, PauseMenu 36, AirportExperience 9, AdventureExperience 67, InspectModal 23 | `FlyMode.jsx` |
| Service worker precaches only `/`; its static prefixes name a `/splash/` folder that does not exist | `public/sw.js:21,57` |
| Loading credit is hard-coded to Yosemite and adsb.lol | `LaunchScreen.jsx:18` |
| Which place the title opens on | `resolveInitialSpawn`, `pickTitleSpot` in `flight-plan.js:414-486` |

**Work**

1. **Title shell outside the engine.** New `components/title/TitleShell.jsx`: wordmark, place name and line, boarding pass, four mode rows, footer credits, and the still as an `<img fetchpriority="high">` with the blur placeholder inline. It imports only the manifest, the shell store and light data (destination names). It replaces `LaunchScreen` as the `loading` fallback in `app/page.js` and stays mounted when FlyMode arrives: `CinemaTitle` renders the live parts (heading tape, traffic count, tour, dataview) into the same layout and reads handlers from the shell store, so the DOM the player is looking at never remounts.
2. **Pick the still before paint.** A small inline script reads the last saved setup and local hour from `localStorage` and sets the still, following the pre-mount pattern in `lib/fly/map-style.js`. The result must agree with `pickTitleSpot`; share its table.
3. **Download early, mount on time.** Start the FlyMode chunk download at once (`webpackPreload` or an idle `import()` that is not awaited). Keep `await prepareGpuInfo()` before FlyMode mounts. On phones with `FAST_START.phoneLive` false, begin the download on the first press or on idle when `navigator.connection.saveData` is not set.
4. **Queue intent.** A press before the engine is ready calls `commit()`, sets `passState: 'boarding'`, and the pass shows progress from `window.__flyBoot`. When the engine is ready the intent runs through the existing handlers.
5. **Live fade.** When `BootReady` is true on desktop, cross-fade still to canvas over `liveFadeMs` with a slight focus pull. Start the orbit at the still's `pose.angleDeg` and use the variant nearest the live sun. Phones keep the still until Fly; the title world does not stream on phones.
6. **Boot bytes.** On Ultra, load the 512 material pair for the reveal and swap to 1024 after it (`loadScannedMaterials(size)` already has both; the swap must publish the pair atomically, as the loader does today). Convert the eight HUD imports above to `next/dynamic`. Defer `data/runways/v1/index.json` (530 KB) until an airport feature opens.
7. **Service worker.** Replace `/splash/` with `/stills/` and precache the shell and the default still.
8. **Credits.** `LoadingScene` takes its credit from the manifest entry it shows.
9. **Reload stall.** In the baseline session a reload from flight left the new document blocked for ~20 s (response end 14 ms, DOM interactive 20.8 s). Reproduce and attribute it; `app/page.js:51` makes Exit a reload.

**Acceptance**

- Still and title text painted and the menu answering input in at most 1.5 s on desktop and 2.5 s on an emulated phone (Fast 4G, 4x CPU slowdown).
- At most 1 MB transferred before the title is interactive.
- Materials transferred before the reveal on Ultra at most 6 MB (from 19 MB). Engine-ready time no worse than baseline.
- No title DOM remount when FlyMode mounts (assert node identity in a browser gate).
- `scripts/verify-title-cinema.mjs`, `verify-loading-ui.cjs`, `verify-startup-browser.cjs` green; flag off unchanged.

## 7. Lead task: still capture

`scripts/capture-title-stills.cjs`, modelled on `scripts/look-pass-capture.cjs` (pose and time handling at `:38-59`, warp at `:272`).

- Production build with `?graphicsReview=1`, which exposes `window.__fly` (`FlyScene.jsx:1549-1551`). Ultra on the RTX 5080.
- For each of the 10 tour stops in `lib/fly/destinations.js` plus Columbus: stage the stop, hold the title camera at the orbit start pose, pin the sun (`?sunUtc=`) and clear weather (`?weather=`), wait for the boot and reveal terms, hide the DOM, then `callRuntimeAction('capturePhoto', { scale: 'auto' })` (`PhotoCapture.jsx:75`, returns `{blob, width, height}`).
- Day for every stop; night for manhattan, tokyo, dubai, sydney, rio (`NIGHT_SHOWABLE`, `title-tour.js:55`).
- Encode AVIF and WebP at 640, 1280 and 1920 with the encoder already available in `node_modules` (sharp arrives with Next); budget 120 KB at 1280. Write the manifest with pose, sun elevation, build id and the credit line.
- A node gate fails when a manifest pose differs from `FRONT_DOOR.orbit` or a destination's coordinates, so stale stills are caught.

## 8. Stream B: Arrival (`CLOUD_ARRIVAL`)

**Goal.** A far warp or boot into flight lifts the cover when the geometry is ready. The player is flying, inside cloud, while roof and far colour finish; the cloud clears when they are done or at a cap.

**Seams**

| Fact | Where |
|---|---|
| The cut: `const ready = REVEAL_GATE ? revealStep.finalReady : content.ready` | `WarpFlash.jsx:79-80` |
| `worldLoading` set true and false | `WarpFlash.jsx:60`, `:99` |
| Sim frozen while `worldLoading` | `FlyScene.jsx:2174-2175`, `:2447` |
| Colour lands instantly while covered | `landInstantly()`, `one-reveal-state.js:57` |
| Far-photo fast lane only while covered | `SatSkylineLayer.jsx:130` via `terrainArrivalCovered`, `critical-terrain-prewarm.mjs:13` |
| Streaming allowance 4x under the cover | `STREAM_PACE.curtainLaw`, `fly-constants.js:9885` |
| Terrain prioritises the arrival area while covered | `terrain-engine.js:700` |
| Gate API: `revealTerms` :61, `stepHold` :161, `bootDecision` :190, `warpDecision` :207 | `lib/fly/one-reveal-gate.js` |
| Terms: terrain, roofs, colorRef, farPhotos, births; deps in `REVEAL_DEPS` | `one-reveal-gate.js:38`, `one-reveal-deps.js:10` |
| Config: `ONE_REVEAL` (area 55 deg, 6000 m, 1500 m; ceilings 40 s boot, 30 s warp), `WARP` (`far.revealMs 180`), `LOAD_GUARD` (20 s, 15 s) | `fly-constants.js:9675`, `:530`, `:7261` |
| Late colour, if visible: roofs fade 900 ms, far photos ramp 2.5 s, colour reference 1.2 s; counted for 60 s | `look-roof-patch.js:33`, `fly-constants.js:9406`, `one-reveal-state.js:138` |
| Cover reveal is CSS: `.arrival-cover[data-stage="reveal"]{opacity:0}` | `launch-screen.css:16`, `WarpFlash.jsx:356` |
| Warp placement: 800 m MSL default, cruise speed, `chase.snap()`, `bumpWarpEpoch` | `FlyScene.jsx:1422-1486` |
| Camera owner order ends lounge, photo, title, director, cinema, pilot, chase; the director is an unused stub | `camera-mode.js:20`, `FlyScene.jsx:2618-2666`, `camera-director.js` |
| `CameraTransition.start(fromPose, sec, ease)` survives an epoch change | `camera-transition.js:12` |
| Veil site: `HDRGradeEffect` merges into the display EffectPass on every tier; `opticDensity` is the pattern for a module-state uniform | `hdr-grade.js:140-178`, `Effects.jsx:302` |
| Parity gate has source regexes on the WarpFlash and BootScreen lines | `verify-one-reveal.mjs:269-270` |
| Arrival gate bounds satellite reveal at 5600 ms (7400 sanctioned); expected to fail today | `scripts/verify-warp-arrival.js` |

**Work**

1. **Three phases instead of one switch.** `cover` (DOM cover up, sim held), `veil` (cover gone, sim live, screen in cloud), `clear`. Flag off, `veil` never occurs.
2. **Classify every `worldLoading` reader.** The sim hold (`FlyScene.jsx:2174`) follows `cover` only. Everything that exists to finish the world faster or hide a colour change follows `arrivalCovered(rt)`: `landInstantly`, the far-photo fast lane, the streaming allowance, terrain arrival priority. Grep `worldLoading` and list each reader with its class in the record; an unclassified reader is a defect.
3. **Release rule.** With the flag on, `warpDecision` and `bootDecision` release when `content.ready`, terrain and births are ready. The veil then runs until roofs, colorRef and farPhotos are ready, or the fraction ready reaches `minUnderFrac` for the device class and `veilMaxMs` has passed. Then it clears over `veilClearMs`. Flag off, both functions return today's expressions exactly; update the gate's source regexes deliberately and keep its grid.
4. **Veil.** One uniform in `HDRGradeEffect`, cloud-white with the sky tint, no new pass or draw. Update the prewarm twin so the program is compiled before first use.
5. **Arrival shot.** Implement the director: on release the camera starts high and wide behind the aircraft and settles into chase over `shotSec`. Do not move the aircraft or change flight state. Input stays live. This is also the spawn establishing shot for Free Flight; the default `WORLD_FRAMING` (`camera-framing.js:9`) is an owner decision and does not change.
6. **Safety in cloud.** The crash system is unarmed for 5 s after a warp epoch; `veilMaxMs` stays under that, or the arm gate is extended to the veil's end.
7. **Cover content.** Tour stops use their own still from the manifest. Any other place gets the Atlas map zooming to the destination under the frosted shade (`atlas/AtlasMap.jsx:87` draws it). The credit matches the image.
8. **Progress.** Replace the number that sat at 99% with the stage captions (`TERM_CAPTIONS`) and a bar that spans both term sets.
9. **Sound.** Call `arrivalSwell(sec)` at release.
10. **Reduced motion** (`readReducedMotion`, `immersive.js:96-115`): a plain cross-fade, no camera move.

**Acceptance**

- Manhattan far warp on the RTX 5080, warm: input to first live frame at most 7 s (from 17.5 s); veil clear at most 12 s.
- After the veil clears, `__flyStats.oneReveal.after` counts zero roof fades inside the reveal area when the terms finished in time, and records the count when the cap fired.
- The cover never shows a different place.
- `verify-one-reveal.mjs` green with flag-off parity; `verify-warp-arrival.js` green with the flag on; `verify-loading-ui.cjs` green.

## 9. Stream C: Motion and sound (`AVIATION_MOTION`)

**Direction.** Extend the title's identity (window seat, boarding pass, dataview) with a small vocabulary taken from flying. Each move appears once, where it means something. Motion answers the player's action. Nothing fades and slides up by default.

| Move | Where | Meaning |
|---|---|---|
| Window shade (exists) | Title tour | The place changes |
| Boarding pass tear | Confirming on the title | The stub leaves the pass and becomes the flight's status chip |
| Cloud break (Stream B) | Arrival | You have arrived |
| Avionics power-up | First frame of flight | Tapes sweep to value, heading slews, one radar sweep |
| Split-flap board | Scenic Flights results, RunSummary, Logbook stats, contract payouts | A result is posted |
| Passport stamp | First sighting | It is yours now |
| Turntable arrival | Hangar | The aircraft is presented |

**Seams**

| Fact | Where |
|---|---|
| Hangar is a second `<Canvas>` with `frameloop={prepared ? 'always' : 'never'}` over an opaque `#070a14` | `HangarScene.jsx:298`, `operations.css:3` |
| `prepared` waits on the GLB (Suspense fallback null), a 2K HDR and all shader variants; each exterior tile's `childadded` re-arms the hold | `HangarScene.jsx:29,76,237,279`, `hangar-prewarm.js:132-187`, `HangarPrewarm.jsx:61-76`, `HangarExterior.jsx:17-19` |
| Atlas: Tailwind plus inline `CARD_THEME`, no CSS file, no enter or exit; map colours in `atlas-tokens.js` | `Atlas.jsx:31,119-127,254`, `inspect/inspect-tokens.js:13` |
| Glass tokens and presence: `--lg-ease`, `--lg-in 260ms`, `--lg-out 150ms`, `.lg-enter`, `[data-state='closing']`, `usePresence`, `glassRootProps` | `living-glass.css:20-49,1116-1203`, `LivingGlass.jsx:14-21` |
| Title tokens: `--tcn-*`, `[data-motion='enter']` stagger | `cinema-title.css:9-26,277-289` |
| Fonts loaded: Geist, Geist Mono, Archivo Black | `app/layout.js:1`, `globals.css:662-675` |
| RunSummary opens on a crash, auto-dismisses after 6 s | `RunSummary.jsx:34-70`, `JuiceSystems.jsx:117-123`, `fly-constants.js:3453` |
| The count-up in use is `inspect/card-bits.jsx:18`; `components/ui/odometer.jsx` has no importers | `Logbook.jsx:245,403-420` |
| Spot toasts are subscription-driven; `isNew` marks a first sighting | `SpotToast.jsx:68-93` |
| Audio buses: master, effects, music. UI one-shots use `_beep` on effects. Pause mutes the master, so menus are silent | `audio-engine.js:62-70,291-296,422`, `use-fly-audio.js:19` |
| Title sound call sites | `CinemaTitle.jsx:580-592` |
| Pad sampling exists only with `SCENIC_FLIGHTS`; no rumble | `input-controller.js:243-258,374` |
| Reduced motion: key `fly-reduced-motion`, `data-still` on glass roots | `immersive.js:96-115`, `living-glass.css:1205-1222` |

**Work**

1. **Hangar entry.** Warm the hangar while the title is idle (GLB and HDR fetch, program compile) so `prepared` is usually true on entry. Keep the title's still under frost behind the hangar UI until the canvas has drawn, then cross-fade. Stop exterior tiles from re-arming the hold after the first prepare. Add the turntable light sweep; aircraft changes slide rather than pop.
2. **Atlas.** Move to the `.lg` tokens and presence states; restyle the map palette in `atlas-tokens.js` to the title's ice and amber; fill the empty right panel with nearby featured places.
3. **Split-flap results.** One `SplitFlap` component in `components/fly/hud/`, used by the Scenic Flights result, RunSummary, Logbook stats and contract payouts. RunSummary dismisses on input, not on a 6 s timer.
4. **Avionics power-up.** HUD entry sequence over `powerUpMs`, CSS only in `aviation-motion.css`, keyed off a `data-hud-state` attribute.
5. **Pass tear.** Styles and keyframes keyed off the shell store's `passState`, in `aviation-motion.css`; the stub becomes the status chip in hangar and flight.
6. **Stamp.** A first-sighting variant of the spot toast: ink press, slight rotation, `stampThunk`.
7. **Sound.** Add a UI bus that pause does not mute. Fill the Wave 0 stubs. Focus and confirm sound on Atlas, hangar, pause, settings, logbook. Respect `soundOn` and the master preference.
8. **Haptics.** `vibrationActuator.playEffect('dual-rumble')` for touchdown, boost, near miss and stamp where a pad is connected; `navigator.vibrate` for confirm and stamp where supported.
9. **Timing.** Two easing variables and two duration bands in `aviation-motion.css`: UI responses at most 400 ms, scene changes 600-1100 ms. Every new move has a reduced-motion form.

**Acceptance**

- No surface between title and flight appears or disappears without a transition.
- No black gap over 150 ms from the title to the hangar on a warm session.
- Sound on every focus and confirm outside flight, including while paused.
- Reduced motion verified on every new move.
- Before and after captures at 1440x900 and 390x844 in the record; no layout shift in `verify-mobile-layout` at both orientations.

## 10. Stream D: First flight (`FIRST_FLIGHT`)

**Goal.** Inside 60 seconds a new player has flown, found a real aircraft and earned a stamp.

**Seams**

| Fact | Where |
|---|---|
| First run: `prefs.tutorial === 'new'`, key `fly-explorer-preferences-v1` | `explorer-preferences.mjs:2-3` |
| Five passive cards on desktop, three on touch | `ExplorerGuide.jsx:17-28` |
| First run opens in the cockpit: `initialPilotSeat` returns the fleet default when `fly-f35-view` is unset | `pilot-seat.js:28-35`, `fly-constants.js:9541`, `camera-mode.js:28` |
| `flyHere` always enters the hangar; `onContinue` launches the saved setup | `CinemaTitle.jsx:610-622`, `operations-runtime.js:246` |
| `launchFreeFlight` keeps the already-streamed world when the launch point matches | `operations-runtime.js:128-147` |
| Nearest live aircraft | `runtime.encounters.nearby()` `encounter-runtime.js:85`, `nearestTracks` `traffic-engine.js:16` |
| First sighting is recorded on lock | `usePassportStore.logSpot`, `FlyScene.jsx:2280`, `passport-store.js:43` |

**Work**

1. `lib/fly/first-flight.js`: a small state machine with three steps, each cleared by the action (bank past 20 degrees, climb 150 m, lock the nearest live aircraft). It emits `first_flight_step`.
2. `ExplorerGuide.jsx` renders one prompt at a time from that machine on a first run, with a visible skip. Returning players see nothing.
3. If no live aircraft is within reach (quiet sky, feed down), the third step becomes "open the Atlas and pick a place" so the flow always completes.
4. With `outsideView`, a first run starts outside; the cockpit key and button are unchanged. With `skipHangar`, a first-run `commit('fly')` launches Free Flight in the default aircraft at the title's place; the pass offers "Change aircraft".
5. After the first flight, the pass shows one goal from the daily set (`lib/fly/daily.js`).

**Acceptance**

- A scripted first run reaches flight in two presses from the title.
- Each prompt clears only on its action; skip works; a returning profile sees none of it.
- A quiet sky still completes the flow.
- Existing onboarding and title gates green; flag off unchanged.

## 11. Stream E: Beta readiness (Worker 4 after D, plus the lead)

| Item | Detail |
|---|---|
| Credits | Flight-data credit is already dynamic in `AttributionBar.jsx:31` and photo captures. Still hard-coded to adsb.lol: `CreditsPanel.jsx:66-71,142-143` and `COMMON_ATTRIBUTIONS` in `tile-sources.js:231`. Fix both. |
| Provider protection | `app/api/aircraft/route.js` and `app/api/weather/route.js` have caching and source cooldowns but no in-flight dedupe and no per-client limit. Add both. Give the game an honest quiet-sky state. |
| Funnel timing | Emit `boot_timing` (first paint, title-interactive, engine-ready, first flight) and `warp_timing` through `track()` (`analytics.js:191`), which already respects consent. |
| Share surface | Per-destination Open Graph images from the stills so `?fly=` links (`deep-link.mjs:69-126`) unfurl with the right place; `robots.txt`; a sitemap. |
| Real devices (lead writes, owner runs) | iPhone, Android phone, integrated-GPU laptop: boot, title, a 5-minute flight, heat. First physical-phone evidence for the project. |
| Playtests (lead writes) | Script for five to eight people and what to record. |
| Business and licensing memo (lead) | Three models (web free plus pass, Steam premium, mobile stores) and what each needs; a provider matrix for imagery, weather and flight data with current commercial terms, the quotes to request, and free-for-commercial alternatives; one recommendation. Cite sources and date them. This gates the paid launch, not the beta. |
| Hosting checklist (lead) | Env vars, cache headers, `NEXT_PUBLIC_SITE_URL`, service worker scope. No deploy. |

## 12. Wave 2: baked world for featured places (after the beta)

Not part of this run. Recorded so the seams are not rediscovered.

- **What a bake is.** The `sat-buildings` bundle the worker already produces (`packBuildings`, `worker/sat-buildings/emit.js:193`: `pos`, `col`, `idx`, `anchor`, `uv`, `meta`, optional `normal`, `style`, quantised under `prep`) with the roof photo patch already written into `col`. The engine writes the patch into the bundle when it lands before the mesh (`look-roof-patch.js:57,141-215`), so a pre-patched bundle needs no new client path for colour.
- **Where it enters.** `sat-building-engine.js:2431-2491` receives a worker bundle and checks the protocol at `:2443`. A baked chunk enters there and goes to `draping`. The skyline engine has the same shape.
- **How to produce it.** `scripts/bench-flight-cpu.mjs` and `scripts/world-pass-worker-proof.mjs` already run the real worker and engines headless with recorded fetches. A bake script reuses that harness over each featured destination's arrival area.
- **Invalidation.** A manifest per place with source tile build, `WORKER_PROTOCOL` (27 today, pinned in seven engines) and bounds.
- **Gate.** A baked bundle equals the live worker's output for the same source tiles.
- **Draw budget.** Pre-merge chunk groups; target moving draws from ~815 toward 350; measure with `npm run ultra:session`.
- **Targets.** Manhattan blocking terms ready in 2.5 s on the RTX 5080; 60 fps at 1440p High there; heap at most 450 MB; a physical phone arrives in at most 8 s.
- **Open before any colour is baked.** Whether colour derived from provider imagery may be stored and redistributed (licensing memo). Mesh compression beyond gzip needs a runtime decoder, which is a new dependency.

Then: accounts, checkout and entitlements on the existing stubs (`lib/fly/entitlements.js`, `app/api/entitlements`, `lib/fly/offer.mjs`); a composed score and touchdown sounds.

## 13. Not in this pass

WebGPU or TSL, an OffscreenCanvas render thread, a physics engine, a planet-wide baking service, any change to the default camera framing, any change to the quality governor.

## 14. Integration and verification

1. Each stream reports: files changed, gates run with output, `measure-launch` before and after, what is unverified.
2. The lead merges in the order A, B, D, C, runs `npm run verify:source` and the affected group after each, and resolves seam conflicts.
3. Release pass on the integrated tree, in order: `verify:beta`, `build:beta`, `smoke:beta`, `smoke:ultra`. Then `measure-launch` for Grand Canyon and Manhattan with all four flags off, then on.
4. Browser check at 1440x900 and 390x844: cold load to title, title to hangar to flight, far warp to Manhattan, Atlas, pause, a Scenic Flights result, reduced motion on, keyboard only.
5. Owner run list, in order: the title appears instantly on desktop and phone; a warp to Manhattan arrives through cloud with no colour change after it clears; the hangar has no black gap; a first flight on a fresh profile; five minutes over Manhattan; the same on a physical phone.
6. A flag turns on only after the owner's check for that stream, recorded in `FLY_LAUNCH_PASS.md`.

## 15. Risks

- The still and the live world will not match exactly (live sun, weather, streamed detail). The focus-pull fade and nearest-sun variant are the mitigation; the owner judges it.
- An early release trades wait for possible late colour when the cap fires. `veilMaxMs` and `minUnderFrac` are the knobs.
- Splitting `worldLoading` touches about 35 warp-epoch consumers indirectly. The reader classification in section 8 item 2 is the control.
- Keeping one title DOM across the engine mount is the hardest part of Stream A. If node identity cannot be held, a same-frame swap with identical layout is the fallback, and the record says so.
- A public beta sends real traffic to free provider endpoints before rights are settled.
