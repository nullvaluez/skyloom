# Know this before you touch it

Read the row of the part you are about to change. Moved out of CLAUDE.md on 26 December 2026, unchanged.

## By part

| Part | What bites |
|---|---|
| Vector-tile worker | `WORKER_PROTOCOL` in `lib/fly/toy-world/vector-tile.worker.js` and `EXPECTED_WORKER_PROTOCOL` in the six engines beside it move together. `?flags=` does not reach a worker: new switches travel in the request (`worldPassRequest()`); only old blocks (`NEON_COVER`, `TILE_PIPELINE`) are read there. |
| Memory | Chrome gives a page and **all** its workers 4 GB of script memory together, and ends the page when they are used up (exit code `0xE0000008`, nothing in the console). Every worker imports `lib/fly/finish/pace/give-back.js` first; vertices of large tiles lie in typed arrays. A new worker counts: some forty run already. |
| Map polygons | OpenFreeMap winds its rings the other way than usual, and one feature can hold a whole subdivision: handle every polygon by itself ([Round 18](../FLY_ROUND18.md), [19](../FLY_ROUND19.md)). |
| Bent-world shaders | Each variant has its own program cache key in `lib/fly/toy-world/world-bend.js`: a changed shader needs a changed key, and a new variant an entry in `lib/fly/prewarm.js`, or it compiles in mid-flight. Labels, reticles and far layers take `airDrop()`, `bendDrop()`, `getBend()` and `getEdgeFade()` from there, never constants; `airDrop()` mirrors the GPU's formula, change both together. |
| The fall and the jumps (`lib/fly/finish/arrival/`) | `fall.js` and `way.js` are not run where they stand: `worker-text.js` writes them as text into a worker, so they may use nothing from outside themselves. `fall.js` stands in the HTML of every page (verify-arrival counts its letters), `way.js`, `way-earth.js` and `way-deck.js` only in the worker of a jump. The flight is moved to the new place before its way is told: `JumpView.here()` therefore does not believe a leap for two seconds. Look at the motion without the card: `verify-arrival.mjs` runs five jumps on a hollow one. |
| Uniforms shared by several materials | three writes the light of the scene a material was last prepared in into `uniforms.directionalLights` and its fellows. Every material needs those holders for itself (`Object.keys(UniformsLib.lights)`): shared, one prepared ahead of time by `lib/fly/composer-preflight.js` takes the sun from all that are in sight (`lib/fly/finish/land/sea-drawing.js`). |
| Depth buffer | Reversed on most machines, ordinary on some phones: ask the renderer, never assume. `polygonOffsetUnits` only through `offsetUnits()` in `world-bend.js`. |
| Time of day | `runtime.sun.el` is clamped for the hill shading and never says night: use `trueElevationDeg(runtime.sun.sinEl)` from `lib/fly/sky-dusk.js`. |
| Terrain engine | `lib/fly/vendor/three-tile` is our patched copy: [VENDOR.md](../lib/fly/vendor/three-tile/VENDOR.md) first, then `scripts/verify-vendor-three-tile.mjs`. |
| Phones | `lib/fly/fly-settings.js` decides: capable phones start at High scenery with effect budgets of their own, weak ones at Medium; that, or the player's pick, is the ceiling. Sky maps are `HalfFloatType`: Apple's chips do not filter `FloatType`. |
| Aircraft types | The exact code decides first (`lib/aircraft-type-tables.js`, `lib/warbirds.js`), before any pattern. The traffic worker holds its own copy, kept equal by `verify-classify` and `verify-warbirds`. Archetypes travel as an index: `FLY_ARCHETYPES` (`lib/workers/aircraft-processor.worker.js`), `TRAFFIC_MODELS` (`lib/fly/assets.js`) and `buildArchetypeGeometries()` keep one order, only append. Rarity and logbook take their input from `lib/fly/spot-attrs.js` alone. |
| Services | `/api/aircraft` turns from feed to feed; an empty answer is not yet an empty sky. `/api/weather` never invents weather. Keep the contact address in their `USER_AGENT`: without it the photo service refuses us and every aircraft photo vanishes without an error. |
| Layout | Desktop screens live in `components/fly/finish/screens/`. In the older interface (phones, saved Medium and Low) `components/fly/LayoutRoot.jsx` owns the zones and `hooks/use-device-layout.js` the layout. Graphics ask `lib/fly/device-class.js`. |
| Saved data | In localStorage the logbook is `shadowadsb-passport` (an old name, never tidy it away); contracts, runs and settings are `fly-*`. Extend them, never rename them. A place's name in `lib/fly/poi/` is its key there too: unique in its kind (`Dublin`, `Dublin OH`), never changed. |
| Takeoff and landing | Work through the seams named in [Gate to Gate](../FLY_GATE_TO_GATE.md); with its switches off `scripts/verify-ops-golden.mjs` stays byte-identical. |
| Title | `CinemaTitle` is the only one ([record](../FLY_TITLE_CINEMA.md)). Keep every test id; under automation the tour stands still. |
| Escort and targets | One Escort action behind every button, `lib/fly/escort.js`. In flight the F key is the plain intercept, in the target card and Nearby it is Escort ([Target UI](../FLY_TARGET_UI.md)). |
| Rounds 22 and 23 | Taken out on 6 September 2026, merged back on the 9th (`c1919798`): `TERRA_SHARP`, `CLUTTER`, `SETTLE_CALM`, `NIGHT_TRUTH_R23` are live. Records that call them archived are out of date. |

Everything else has its record at the root, named after its subject (`FLY_*.md`), or in `docs/reviews/`.

## Rules of detail that stood in CLAUDE.md

- `?flags=` reaches only blocks read with `pinned()` (`lib/fly/fly-pins.js`): some 86 older ones (`SAT_*`, `R25_*`, `CLUTTER`) ignore it, and comparing them by address shows the same game twice.
- What players see is the Enhanced satellite world. A desktop with a discrete card starts at Ultra, with an integrated one at Medium (and still gets the Finish Line areas), under automation at High. Neon (`toy`) and Classic stay in the code for review and harnesses. A change of quality counts for the areas from the next page load.
- An area retires older parts by name in its `replaces.js`.
- Cloud containers draw in software and cannot reach the tile hosts.
- `scripts/_boot.js`: Neon unless a style is given, Classic look, no title, unlimited boost, baseline weather, every newer pass off. A pin beats `?flags=`.
- Hide own aircraft, traffic and clouds before comparing pixels.
- The old 2D tracker "SkyTracker" was deleted in July 2026 (tag `round9-pre-delete`).
