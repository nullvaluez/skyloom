# Biscayne Bay lighting review

[Open the local comparison gallery](../../../../.graphics-review/biscayne-lighting-v2/index.html) · [Reference and game contact sheet](../../../../.graphics-review/biscayne-lighting-v2/compare/reference-board.jpg)

The three experiments default off. The first version corrected roof shadows and lifted shade on the aircraft, but its ordinary chase shots looked too similar to the control. The second version changes which cloud banks cast shade across the city, how far you can see through the boundary layer, and where low sunlight scatters. The raw game frames, flight tracks and supplied images are kept in the local review folder. Opening the gallery works without the game server. Its flight links require the candidate build to be running.

![Game frames from the control at left and the opt-in renderer at right](game-comparison.webp)

| Flight | Matched film | What to look for |
|---|---|---|
| Daylight causeway | [Watch 12 seconds](../../../../.graphics-review/biscayne-lighting-v2/compare/daylight.mp4) | Follow the pale crossing under the Skylark. Wind rows are quieter on the mapped water. In the close airliner still the nacelle rolls into shade, and neighboring tower faces have distinct piers, glass and shadowed ledges. The wide chase remains the subtlest change. |
| Broken clouds | [Watch 12 seconds](../../../../.graphics-review/biscayne-lighting-v2/compare/broken.mp4) | A dark bank hangs above the right wing. There is sunlit city through the opening and a second bank beyond it. Watch the Skylark come into the light. Direct sunlight reaching the aircraft goes from 52% at entry to 99% at 5.53 seconds. The reference still has sharper crowns and more variation in the air between aircraft and ground. |
| Low sun over the city | [Watch 12 seconds](../../../../.graphics-review/biscayne-lighting-v2/compare/sunset.mp4) | The brightest wing edge and the path on the water point to the same sun. Foreground towers stay blue in shade. Light concentrates near the sun and the outer city has less amber haze. The banked flight below puts the sun beside the wing for a closer comparison to reference 7. |

The [closer bank over open water](../../../../.graphics-review/biscayne-lighting-v2/compare/sunline.mp4) adds a fourth matched flight. Its real sun sits just above the Skylark at the start. Both arms use the same stock Photo angle and start the recording after a three-second banking input. The three earlier compositions remain in the comparison.

In that banked view, the patch of sky just beside the sun rose from 0.319 to 0.662 in linear luminance while the patch farther to its right fell from 0.208 to 0.191. You can see the glow concentrate behind the wing. The [reference 7 comparison](../../../../.graphics-review/biscayne-lighting-v2/compare/sunline-reference.jpg) also shows what is still missing from our shot, particularly the richer foreground and smaller, more sharply lit cloud forms.

The overhead still separates two former roof defects. The broad stripes came from a flat roof falsely shadowing itself on the city shadow map. The small diamonds belonged to a second, painted material layer. The candidate adjusts the depth comparison on horizontal roofs and retires the printed patches in daylight. An adjacent tower can still cast a shadow across the roof. This pass leaves the geographic footprints, shoreline classification, bridge geometry and aircraft meshes intact.

The reference airliner is banked close to towers with modeled balconies, and its belly picks up warm reflected light. Skyloom now accounts for how much sky reaches each part of the wings, fuselage and engines. That brings out their curvature, but it does not add balconies, a more detailed shoreline or the reference aircraft's shape. The reference also places the camera closer to the wing in its cloud shot. The gallery keeps the original cameras for alignment and includes a closer wing-edge still and the separate banked sunset.

## Fly the candidate

The local review server uses port **3666**. Each link opens the same build with a fixed place, sun and weather. Select **Outside** for the causeway. For the cloud and sunset profiles, switch to **Photo** and orbit the aircraft. A link alone does not reproduce the recorded heading or camera. The gallery gives the camera settings and includes off-arm links.

| Condition | Entry | Heading |
|---|---|---|
| Daylight | [Fly the causeway](http://127.0.0.1:3666/?at=25.7484,-80.1587,755&aircraft=prop&sunUtc=2026-09-22T19:20:41.832Z&weather=baseline&flags=BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS&diag=1) | 284° |
| Broken | [Fly the cloud break](http://127.0.0.1:3666/?at=25.7623,-80.1743,5413&aircraft=prop&sunUtc=2026-09-22T19:20:41.832Z&weather=broken&flags=BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS&diag=1) | 310° |
| Sunset | [Fly the backlit bay](http://127.0.0.1:3666/?at=25.7623,-80.1743,1444&aircraft=prop&sunUtc=2026-09-22T22:42:11.177Z&weather=few&flags=BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS&diag=1) | 203° |
| Bank into the sun | [Fly the lower bay](http://127.0.0.1:3666/?at=25.6815,-80.1770,509&aircraft=prop&sunUtc=2026-09-22T23:00:00.000Z&weather=few&flags=BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS&diag=1) | 205° |

Use one flag at a time to isolate its effect. `BAY_LIGHT` controls paint, diffuse light and low-sun air and water. `BAY_SURFACES` controls architecture and wind ripples on the existing classified water. `BAY_CLOUDS` controls cloud density, internal lighting and direct sunlight transmitted to the aircraft. To turn all three off, remove `flags` or use `flags=-BAY_LIGHT,-BAY_SURFACES,-BAY_CLOUDS`. The same query works on a build reachable from an iPhone. The loopback links above open on the review PC.

These commands restart the saved local production build from the checkout in PowerShell.

```powershell
$env:FLY_BUILD_DIR='.next-biscayne-bay-final'
node node_modules/next/dist/bin/next start -p 3666 -H 127.0.0.1
```

To reproduce the review from production servers, set `FLY_BISCAYNE_REVIEW_DIR` to a new output folder. [capture.cjs](capture.cjs) uses the original server in `base` mode. Capture `before` first, then set `BISCAYNE_CAMERA_REFERENCE_ARM=before` and `BISCAYNE_MATCH_VISIBLE_TILE_ARM=before` for the corresponding candidate `on` and `off` runs. The scene list used here is `daylight,broken,sunset,sunline,airliner,overhead,edge`. The original build ID can be supplied as `BISCAYNE_BASE_BUILD_ID` for a new baseline. The side-by-side encoder [pair.cjs](pair.cjs) verifies the flight records. [time-routes.cjs](time-routes.cjs) runs the separate hardware measurements with gameplay recording disabled.

## What the comparisons measure

The control is the saved production build of `6a049e20` (`fp-XvZZ9uZxdIvBppGVha`). The candidate build is `LMwJdGnTbDFN6nRowtxoO`, with renderer source SHA-256 `97982006d5f46dbd44c6f217818d6e39b1342e597f3167dfba1d163bc91d5594` under the project's graphics-source fingerprint. Only the three explicitly enabled candidates differ in the requested game settings.

Both arms used native **1600 × 900 Enhanced Satellite High** in Chrome on the RTX 5080. Each flight uses a fresh stock Skylark with its standard paint, an empty traffic feed and the same stick input on a 30 Hz simulation clock. The close and overhead stills use the stock Photo camera. Each MP4 contains 360 rendered images and is silent. Stepping the game clock and reading the completed canvas gives a matched visual replay. Use the separate timing report to judge real-time frame delivery.

The gallery retains native ungraded PNGs and individual MP4s, one HUD capture per shot, camera transforms and controls per frame, plus geographic tile IDs at both ends of the run. A second original capture measures ordinary A/A variation. Another capture on the final renderer explicitly disables the three flags. The side-by-side export resizes both panels equally and adds labels in a separate margin. The supplied references are visual targets with different subjects and lenses.

Across the seven first frames the original-to-candidate mean absolute RGB difference is 14.2–29.6 code values out of 255, against 1.7–5.7 on the original repeat. Local differences need more care. In one flags-off capture a close tower's window pattern moved about 3½ pixels vertically, without a material change in mean wall brightness. Another had a local displacement on a wall in the overhead view. Fresh captures on both builds found identical geometry, UV coordinates and mapped ground heights on the sampled wall faces. On the repeated flags-off frame, the close lit-wall difference returned to 2.82, against 2.84 in the original repeat. The overhead upper-wall difference returned to 2.42. Other city meshes differed between launches, and one additional original boot lit the aircraft more brightly. The precise cause of the earlier shifts cannot be recovered from their pixels alone. [Measurements and geometry checks](../../../../.graphics-review/biscayne-lighting-v2/inspection/airliner-off-diagnosis.json).

[Pair alignment](../../../../.graphics-review/biscayne-lighting-v2/compare/alignment.json) · [Linear light and clipping in matched regions](../../../../.graphics-review/biscayne-lighting-v2/regions.json) · [Tracked shoreline and tower detail](../../../../.graphics-review/biscayne-lighting-v2/compare/tracked-daylight.json) · [Playback and visual checks](../../../../.graphics-review/biscayne-lighting-v2/qa.json) · [Capture-free timing](../../../../.graphics-review/biscayne-lighting-v2/timing.json)

## Motion and playback

Four 12-second matched films and eight native individual recordings played and sought to 11.5 seconds in Chrome. The first and last visible terrain IDs match on all three primary flights. The extra bank into the sun starts with four finer original tiles covering the same footprint as one candidate tile. Their IDs match at the end. The daylight and waterfront sunset flights each have 330 of 360 frames marked sharp in both arms. The wing edges remain readable through the broken-cloud turn in both arms. None of the four flights shows a loading cover.

Following 3,157 paired samples on real moving features, mean luma variation on an 8-bit scale went from 6.27 to 6.10 on the crossing and 5.34 to 5.27 on the tree-lined shore. The towers rose from 2.24 to 2.98. These recordings support a quieter water pattern, but they do not establish a general improvement in shimmer.

## RTX 5080 performance

Timing toggled the three flags on the same candidate build without capture, encoding, profiling or GPU timer queries. Each fixed-High measurement used a fresh Chrome launch, an actual 2560 × 1440 render buffer, a held governor and a 24-second moving interval. The counts below are completed world frames. Each controlled route used three launches per arm with alternating order.

| Moving route | Frames/s off → on | p95 ms off → on | p99 ms off → on | Intervals over 25 ms off → on |
|---|---:|---:|---:|---:|
| Biscayne, broken clouds | 42.96 → 43.25 | 28.9 → 29.1 | 56.1 → 54.5 | 20.7% → 18.6% |
| Paris, 66 replayed contacts | 38.23 → 28.06 | 44.8 → 59.5 | 63.8 → 71.1 | 57.9% → 68.3% |
| Paris, separate confirmation pair | 39.16 → 42.77 | 44.1 → 42.2 | 63.2 → 57.7 | 41.8% → 34.0% |

The Biscayne median changed little. Four intervals exceeded 100 ms in one candidate launch, versus none across the three controls. Neither arm meets the 59 fps or 1% over-25-ms targets. On Paris the first three launches on the same route yielded about 28 frames/s on **both** flag settings, and the last three gave 38–39 on both. The reported refresh estimate changed from 48 to 90 Hz midway through the series while the requested frame target and quality rung stayed fixed. The additional pair did not reproduce a candidate slowdown. The cause of the host variation is unestablished. [Every Paris run and its observed cadence](../../../../.graphics-review/biscayne-lighting-v2/inspection/paris-run-cadence.json).

The previous Paris control at `6a049e20` was 37.72 frames/s and p95 44.1 ms. All fixed Paris runs here used the same 66-contact replay, verified in every moving sample. Live terrain, scheduling and the explicitly checked sky readiness limit comparisons across dates and builds.

The separate ordinary-player launches with a free governor and live traffic returned 49.91 frames/s off and 42.08 on, with p95 of 31.6 and 30.7 ms. The original-settings launch descended to 1920 × 1080 while the enabled one stayed at or above 2240 × 1260. Traffic counts varied from 215–233 and 219–230 respectively. These are two examples of actual player behavior with different workloads. [Timing and raw data](../../../../.graphics-review/biscayne-lighting-v2/timing.json) · [Confirmation pair](../../../../.graphics-review/biscayne-lighting-v2/timing-paris-repeat.json).

## Rendering checks and device limits

The aircraft geometry, animation and livery are unchanged. The opt-in Skylark and Stratoliner assets add a sky-visibility attribute to opaque paint. The GPU checks exercise the final cloud shading, depth reconstruction, wing edges and water. A separate calculation using the rendered Skylark depth found direct-light attenuation on sun-facing paint under the cloud at entry and zero on the away-facing surfaces. After the aircraft emerged, both groups read zero attenuation. This check is independent of the visual recording. Regression tests passed for grade, atmosphere, twilight, shadow coverage and import integrity.

The preserved production build generated all 11 pages and served the captured game, then the build command returned 1 for the previously present Next.js dependency advisory. The two existing `LADDER_GAIN` flag-report failures are unchanged. Five older sea-seam hash or source assertions also fail on the original. The numeric seam and actual GPU water-field checks pass. A subsequent fix allows the separate, default-off `FLIGHT_RELIEF` experiment to combine with the new cloud pass. The cloud shaders for the three review flags and for the shipped defaults remain byte-identical to the filmed build.

Cloud startup is a cost of this candidate. Across the three fresh fixed-High Biscayne launches per arm, median cloud-program readiness took **33.7 seconds off and 64.1 seconds on**. A premature, clear-sky trial was discarded. The final captures and controlled moving timings wait for the actual cloud pass. The touch-profile test ran the Medium renderer at 1055 × 487 on desktop Chrome. No physical iPhone or Safari run, sustained thermal test or displayed-swap measurement is available. All three flags remain default off pending owner review on both devices.
