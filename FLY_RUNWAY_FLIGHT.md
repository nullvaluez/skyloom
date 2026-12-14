# Takeoff & Landing in Skyloom

**December 13, 2026 · TRUE EARTH preview · off by default**

[Play with the lounge gallery](http://127.0.0.1:3398/?flags=RUNWAY_FLIGHT,LOUNGE_GALLERY) · [Runway preview alone](http://127.0.0.1:3398/?flags=RUNWAY_FLIGHT) · [Columbus in daylight](http://127.0.0.1:3398/?flags=RUNWAY_FLIGHT,LOUNGE_GALLERY&graphicsReview=1&weather=baseline&sunUtc=2026-06-21T17%3A00%3A00.000Z) · [After dark](http://127.0.0.1:3398/?flags=RUNWAY_FLIGHT,LOUNGE_GALLERY&graphicsReview=1&weather=baseline&sunUtc=2026-06-21T05%3A00%3A00.000Z)

The time links pin the sun and baseline weather for comparisons. Choose the airport in the hangar. The regular preview follows the game's live environment. A plain URL keeps the existing flight experience. No save conversion or new service is required.

[Compare the original, left panel and new cockpit](docs/reviews/runway-flight/index.html) · [Daytime roll](docs/reviews/runway-flight/columbus.jpg) · [Night arrival](docs/reviews/runway-flight/san-francisco.jpg)

## A first circuit

1. Select **Takeoff & Landing**, **Meridian**, **KCMH** and **Runway**. The hangar shows the runway dimensions, rotation and approach speeds. Wind picks the departure end.
2. Choose **Begin takeoff** or press **3**. Make small corrections with **A/D**. At the amber **Rotate now** cue, hold **S**, then release as the aircraft lifts. On touch, push the stick up at the cue. You can also press and hold **Hold to rotate** with the mouse or your thumb. **4** switches between pilot and outside views.
3. For a short circuit, choose **Practice landing**. It places you on a trimmed final 3 km out. For a manual return, choose **Guide to** and fly the heading to final. The airport and runway button above the windscreen opens destination, guidance and practice options. Browsing destinations leaves your current approach intact until you choose an action. A practice approach can also start from the other end.
4. On final, keep the diamond near the middle of the cross. Use small **W/S** pitch corrections and **A/D** for course. If you are unstable, choose **Go around**. At the threshold cue reduce to idle with **1** or **Idle**, then gently pull at **Flare now**. On touch, hold the stick up. The separate **Hold to flare** button also selects idle. The keyboard and stick prompts follow the inverted pitch preference.
5. After touchdown, hold **Space** or **Hold brakes**. **R** toggles reverse on supported aircraft. Release the brakes before choosing the next action. At the three authored Ohio airports, follow the taxi route and park with **B**, or use **Finish here**. At a catalog airport, stop and set the parking brake. The debrief records sink rate, centreline offset and touchdown distance.
6. For a full ground start at KCMH, KOSU or KLCK, select **Apron** instead. **2** starts taxi power, **1** selects idle. Assisted line-up, practice and finishing on the runway are marked assisted.

## Reading the flight display

The runway and the chase camera’s aircraft stay between two curved scales. Read airspeed on the left. The amber pointer marks the selected aircraft’s target. The right scale shows runway remaining during takeoff and rollout. It switches to height above the runway grade and vertical speed on final. In the climb it shows height above the terrain.

The top cue shows the next action. The approach diamond moves toward the needed correction. Power, idle and actions for the current phase sit along the bottom. The braking indicator follows pressure. In cruise, the regular flight display takes over and the landing shortcuts remain available. The debrief shows sink rate, distance from the centreline and touchdown distance from the threshold.

In portrait or landscape, steer with the left thumb and adjust power or hold a manoeuvre with the right. Release after the wheels leave the ground or settle. Rotation and flare holds end at the phase boundary. The new button under your finger requires a fresh tap. A keyboard or stick still lets you control pitch throughout these transitions.

## What changed

The old player path showed a separate strip over the airport imagery and a large approach overlay. The lounge already knew how to fit pavement, paint, grass, lights and terminal structures into the world. The new flight path uses that airfield renderer and gives the simulation a matching running surface.

- **One active airport.** The hangar warms the vector data. The selected airport loads inside 13 km and stays through 18 km. Leaving the area, changing airports and entering the lounge release the field, its ground provider, suppression area, overlays and terrain listeners. If tiles arrive late, the current runway remains usable. A completed field can replace the temporary one while loading, slow or well above the ground. The switch waits through a fast roll and flare.
- **Surface and wheels.** Each terrain update samples the resident triangles. The selected strip follows the registered endpoint elevations through the last facet at either end. The grade blends into the surrounding terrain. Graded taxi corridors keep the authored routes usable if mapping is missing. A narrow mask prevents a coarse terrain triangle from piercing opaque runway pavement. The flight model, lights and airfield materials use the same height field. The aircraft pivots about the mains and compresses its struts on contact.
- **Scene.** Satellite tone informs the surface. Concrete and asphalt, paint wear, grooves, rubber, shoulders and grass receive world lighting, haze and shadows. The landing-light pool follows the aircraft. PAPI responds to the aircraft's position in either camera. The opposite approach reverses directional lights. Edge fixtures, approach stands, PAPI boxes and distance boards share a single instanced draw. Distance boards count thousands of feet remaining. Authored desktop sites reuse the lounge terminal and its apron. Compact devices use a coarser grid and fewer fixtures. Unauthored sites retain streamed airport buildings. The experience does not invent taxi routes, stands or active ground traffic at catalog airports.
- **Handling.** A 120 Hz simulation integrates spool response, speed-dependent steering, tyre grip, brake pressure, rotation, airspeed, bank, pitch, descent, flare, spoiler and reverse effects. Gear follows the phase. Releasing the stick damps small heading errors during the roll. Close to the surface, a pull at reduced power eases the descent. The player still flies the approach. Hard, short and off-runway arrivals, a recoverable bounce and a rejected takeoff retain distinct outcomes.
- **Cameras and feedback.** The pilot and chase cameras use the aircraft's attitude and contact response. Engine and tyre sounds follow the roll. The runway instruments replace the floating approach hoops and automatic targeting during runway work. Both camera views use the same cues. Touch keeps the stick and power controls apart, with room for the phone menu in both orientations.

## Control checks

The browser scenarios `pointer` and `thumb` exercise the visible buttons for rotation, flare, reverse, braking and retry. They also adjust the throttle, browse a different destination and close setup without changing the live approach. For controls that change during a hold, the tests keep the pointer down through the transition, then release it and check that no other action fired. Each capture checks that the controls fit, the airspeed and height scales clear the centreline and the phone stick and actions stay separate.

Two issues surfaced in those runs. The ordinary speed display sampled the control state and cleared an active pitch command. Phase changes are now handled by the simulator, and a regression test polls the instruments repeatedly during both holds. On touch, ending a rotation over the newly visible guidance shortcut started a return circuit. Pointer clicks now require the same button at press and release. The stick also hides for the debrief so the pilot can select retry.

## Verification

Chrome ran from the real title and hangar with live scenery. The tests pin time of day, baseline weather and a quality tier. They use the keyboard, buttons and touch events. They do not teleport the aircraft through a flight or advance the simulation clock. Selecting a practice approach uses the same assisted action available to a player.

| Check | Result |
| --- | --- |
| Original experience | Flew the original KCMH departure and inspected line-up, final and flare views before replacing the player path. |
| New controls, KCMH day, desktop pointer | Dragged power, used hold to rotate and flare, viewed both cameras, cancelled setup with Escape, went around, landed, used reverse and held the brake through a full stop. Completed, read the report and retried. 21,771 grade comparisons and 1,642 wheel samples passed. |
| New controls, KCMH night, Chrome touch | From the title, used the throttle, held rotation through liftoff, opened and cancelled a destination change in landscape, went around, held flare and brakes in portrait, released, finished and retried. No unintended guidance, reverse or finish action. 53,505 grade comparisons and 3,584 wheel samples passed. |
| New controls, KCMH day, keyboard | Reached cruise, requested and ended guidance, selected the opposite runway, went around, landed and departed again. 33,948 grade comparisons and 1,758 wheel samples passed. |
| New controls, KSFO night, keyboard and mouse | All 30 requested airfield tiles loaded. The approach, flare, reverse, brake and parking sequence passed. 11,808 grade comparisons and 420 wheel samples passed. |
| Desktop, KCMH, Meridian | Apron taxi, assisted line-up, takeoff and landing. A second circuit used the keyboard, switched cameras, climbed through the cruise handoff, requested guidance, switched from 28L to 10R, went around, landed, braked, completed and departed again. |
| Surface, KCMH circuit | 25,215 height comparisons across the centre and both edges. Zero invalid values or mismatches between the published grid and texture upload versions. 1,232 main-wheel samples from the aircraft render matrix had less than 0.1 mm of vertical error on this straight roll. |
| Desktop, KSFO, Meridian at night | Searched for a catalog runway and flew the approach over water to 19L. All 30 requested tiles arrived, with 271 taxiway lines. The landing, brake and parking sequence passed. Across 16,236 surface comparisons and 528 wheel samples, no grade or upload mismatches appeared. |
| Touch, KOSU, Skylark by day | The 390 × 844 and 844 × 390 Chrome run used the throttle, stick and brake. It completed a go-around and landing. Holding the brake through the stop and releasing it left the decision to finish with the pilot. 90,159 surface comparisons and 2,430 wheel samples passed. |
| Touch, KCMH, Meridian at night | The earlier production run using the stick completed takeoff, rotation into landscape, a go-around, return to portrait, flare, one touchdown, braking, release and explicit finish. 59,163 grade comparisons and 4,312 wheel samples passed. Maximum main-wheel gap was under 0.1 mm. There were no page, shader or context-loss errors on that run. |
| Observation lounge | With both previews enabled, the KCMH production browser test passed the lounge window, hidden controls, binoculars, shutter, prints, journal, reading lamp and room changes. |
| Automated | 49,086 synthetic grade samples across three grid sizes and different underlying heights. Twelve powered profiles completed reciprocal KLCK circuits. Rejected takeoff, pause, partial tile availability, premature touchdown, hard landing, bounce and retry were exercised separately. |

Fifteen Node suites passed, including laptop input, runway flight scenarios, existing flight operations and golden results, presentation, airport service, ground, catalog, airport set and lifecycle, TRUE EARTH flags, lounge, handling, audio and import integrity. The import check covered 1,742 files. Targeted lint had no errors and one existing hangar thumbnail warning. The build reported the project's existing Next.js upgrade warning. Dependencies were left unchanged.

Counts refer to individual flights. The new control captures in the comparison page came from the local production build. Both comparison sliders and all six views were checked at widths of 390 and 1,280 pixels. The Chrome measurements sample 41 cross-sections at the centre and 97% of the half-width on each side, every 15 animation frames. Each step compares the surface with the endpoint grade plus the render lift. Wheel error comes from the main axle points, suspension travel and radius transformed by the rendered player matrix. These samples measure geometry alignment on the tested rolls. The screenshots check what appeared in the image.

During development, a cold flight lost all mapping detail when a distant tile timed out. The revised path keeps available tiles and can admit a complete field later. A phone test also showed that replacing the brake under a held finger could activate the next action. That case now has an explicit regression check. An early optimized phone run logged React error 177 during startup. Two more preview launches and a control launch did not reproduce it. A development page also reloaded once during the KOSU approach. The repeated circuit completed. Both the final night touch run and the daytime desktop run opened cleanly.

During the control review, a cold development compile exceeded the original browser navigation timeout. On an overlapping set of production test runs, an airport search timed out and one browser timed out waiting for the debrief even though its failure capture showed a completed flight. Separate San Francisco and Columbus runs passed with the same game settings and the original four-second debrief timeout. The live traffic service also logged intermittent connection failures. The simulator continued with the available scenery. On phones, opening setup can temporarily cover the speed display. Closing it restores the normal layout.

## Reproduce locally

Use a separate build directory and a free loopback port if another preview is running. From PowerShell in the repository, build and serve the checkout with these commands.

```powershell
$env:FLY_BUILD_DIR='.next-runway-flight-final'
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3398
```

From another shell, run the deterministic test and the real-input browser scenarios. The browser harness stores the screenshots and flight measurements below `.graphics-review/runway-*`.

```powershell
node scripts/verify-runway-flight.mjs
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 pointer day KCMH bizjet runway
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 thumb night KCMH bizjet runway
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 circuit day KCMH bizjet runway
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 desktop day KCMH bizjet apron
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 desktop night KSFO bizjet approach
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 phone day KOSU prop runway
node scripts/verify-runway-flight.cjs http://127.0.0.1:3398 phone night KCMH bizjet runway
```

## Owner review

`RUNWAY_FLIGHT.enabled` remains false. On the RTX 5080, check long turns back toward the field, night glare, wet pavement, crosswind corrections, frame pacing near a busy terminal and the transition into normal flight. Listen to spool, rolling noise, tyre contact and reverse. Automated flights ran muted. On a physical iPhone, check safe areas, two-thumb control, rotation during a roll, sustained heat and a second flight after visiting the lounge. Browser touch emulation does not establish those results.

Terrain and mapping availability vary by airport. The height tests compare simulation and render geometry. Real elevations depend on the airport data. They cannot rule out every visible seam in a streamed world.
