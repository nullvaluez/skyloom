# Fighter handling and scenery in motion

Local development review on 22 December 2026, based on `6a19e2d5`. The four jets are Vector, Talon, Dart and F-35A. Mustang keeps its piston handling.

## Fly the comparison

For the video's starting view, use `/?review=jet-demo` on the local development server. Wait about 16 seconds for scenery, then press **Enter** or **Take control**. Reload to reset. The F-35A faces 200° over Central Park at 435 m MSL and 200 m/s. The world chase camera uses 1.15× zoom. This preview uses the recorded sun and weather and hides traffic. You fly it manually. The video used scripted inputs, a fixed step and High graphics. Live quality still follows the device and governor.

The two general test paths below launch farther south, facing north at 2,200 ft. Skyloom consumes their location and aircraft parameters on first load. Reopen the full path to repeat them. Press **4** for the other camera. Try a left-right reversal, a sustained pull, then the same pull with boost at altitude. Allow extra height for the high-speed recovery.

- Current northbound flight `/?at=40.7318,-73.986,2200&aircraft=f35&weather=baseline&sunUtc=2026-12-14T17%3A30%3A00Z`
- Previous flight and finish `/?at=40.7318,-73.986,2200&aircraft=f35&weather=baseline&sunUtc=2026-12-14T17%3A30%3A00Z&flags=-JET_ENVELOPE,-JET_CHASE,FILM_GRADE,-FLIGHT_FOCUS`

The flags work independently for one page load. The timing runs below switch only the two visual effects.

## What changed in flight

The previous assisted model already advanced a quaternion at 120 Hz and interpolated it for drawing. Its angular commands let a fast fighter generate extreme acceleration. The new envelope combines yaw, body-axis pull, trim and gravity in the plane perpendicular to travel. It smoothly limits the lift demand above 1 g, approaching 12 game g. This is an arcade tuning choice, not a real airframe rating. Roll remains independent. Cruise thrust now gives up speed during a steep climb. Boost and low-speed protection restore authority.

The world chase camera used to reach maximum turn lead near 9°/s. It now follows horizontal curvature and shifts the eye as a turn or pull builds. The horizon, cockpit aim and boost FOV keep their existing controls. Pause holds the offset. Rolls and orbit ease it out, while a cut or reduced motion clears it. On leaving runway control, the draw pose gradually acquires its one-tick delay over 0.3 s. Collision time stays on the simulation clock.

| Airframe | Peak load at cruise | Peak load at boost | Speed after 10 s climbing, m/s | Height spent pulling out, m |
| --- | ---: | ---: | ---: | ---: |
| F-35A | 17.2 → 11.5 | 31.0 → 12.0 | 184 → 160 | 163 → 369 |
| Vector | 14.0 → 10.9 | 35.7 → 12.0 | 164 → 140 | 259 → 689 |
| Talon | 13.5 → 10.8 | 23.3 → 11.8 | 184 → 160 | 368 → 693 |
| Dart | 9.4 → 8.8 | 11.5 → 10.0 | 144 → 120 | 242 → 273 |

Node comparisons start at 4,500 m with the floor assist off. Peak load is from a two-second full pull. The climb uses a 45° target at cruise. The recovery starts at −30° and full boost, with full positive pitch to level. In a separate 60 Hz camera probe at 1280×720 and map scale 1.32, the projected F-35A centre moved 33 px into a two-second full turn, previously 4 px. This uses a test hull with width 70% of length.

## What changed over the city

Enhanced Satellite had two independent sources of softness. A fresh film pattern changed midtone luminance every frame. Four radial samples stretched scenery even at cruise, reaching about 3.4 pixels at the outside of a 1080p frame. Film grain is now optional. Under the default flight effects, only faint peripheral streaks follow lit reheat. Native resolution, output dithering, SMAA, geometry, atmospheric scattering and tree counts keep their existing policies.

A controlled camera over Central Park looked south-southeast at the towers. With the scene frozen, the root-mean-square consecutive-frame luma difference fell from 2.38 to 0 over buildings and from 1.59 to 0 over tree crowns, on a 0–255 scale. These values isolate the moving grain. **Distant geometry still shimmers in motion.** Removing smear also reveals more pixel-scale edges. On a half-pixel pan the deviation from the average of adjacent views increased from 9.17 to 11.12 over towers and from 3.51 to 5.60 over trees. That diagnostic penalizes sharp detail too.

A 4×4 subpixel reference helped separate edge sharpness from aliasing. Depth-checked history reduced error by 22% over towers and 35% over trees in a nine-sample pan. A contrast filter softened real skyline edges to 82% of reference. Adjusting tiny building normals shifted brightness. None of these trials ships. Flicker on the far skyline remains the next visual target.

At night the lighting scan could resume after the streaming layer retired a building tile. It now drops that stale decode and continues scanning. The regression unloads a tile at the yield point and verifies the next scan can publish.

## Frame pacing

Headless Chrome on an RTX 5080 via D3D11, development build, Enhanced High held at DPR 1, 1280×720. Starting at 40.7745, −73.9777, 365 m, heading 157°, zoom 1.15, 17:30 UTC on 14 December, 12% cloud and 35 km visibility. Each run held the route for 16 s after launch, then advanced a controlled camera 1.6 km at 200 m/s with traffic hidden. Live streaming changed the set of tiles between runs.

| Effects in run order | FPS | Median / p95 / p99 / worst frame, ms | Median GPU, ms | Median draws | Median triangles |
| --- | ---: | --- | ---: | ---: | ---: |
| Previous | 83.2 | 10.9 / 18.5 / 26.5 / 38.5 | 4.88 | 318 | 3.08 M |
| Current | 38.0 | 22.4 / 41.5 / 88.9 / 303.4 | 7.01 | 307 | 2.82 M |
| Current | 61.3 | 14.8 / 28.2 / 43.7 / 57.4 | 5.61 | 315 | 3.03 M |
| Previous | 80.6 | 11.1 / 19.2 / 29.3 / 62.5 | 4.75 | 322 | 3.07 M |

A second test alternated the effects in one loaded page over the first 800 m. Current / previous / previous / current / current / previous averaged 62.3 / 80.9 / 83.0 / 79.4 / 80.5 / 37.3 fps. Both settings had slow intervals. The separate-load results warrant a production retest. Consistent 60 fps and physical iPhone Safari are unverified. The eight-second gameplay video uses a fixed simulation and camera step per captured frame and cannot establish throughput.

## Direction agreed after review

- **Physics.** Keep the assisted 12 g envelope for this build. The physics lead proposed measuring energy loss during sustained turns before tuning drag. Compare the F-35A at 4,500 m in a 10-second banked pull across 20–144 Hz, tracking speed, height, stall margin and loop completion. A stronger penalty could make unboosted loops impossible. The proposed drag and negative-g limits still need testing.
- **Graphics.** Aim for clear air, natural building colours, deep shadows and steady motion. The graphics lead challenged the earlier priority on skyline shimmer. Measure frame pacing over the same dense route first, keeping building and tree density fixed. Alternate settings across three fresh production loads each. Target p95 below 16.7 ms, p99 below 25 ms and no frame above 50 ms. Investigate CPU, streaming and GPU timings together before attributing the stalls to one source. Revisit distant shimmer after pacing is repeatable.

## Evidence and boundaries

- Run `node scripts/verify-jet-motion.mjs`, `node scripts/verify-jet-demo.mjs` and `node scripts/verify-ground-lighting.mjs` for the focused checks. The grouped tests include all three.
- On Node 25.2.1 the source, gameplay, world and shader suites passed 5, 26, 31 and 22 checks respectively, including the local demo regression. The older standalone `verify-play-city.mjs` still fails 5 of 28 checks, as at baseline. The development measurements above are separate from the production smoke tests and CI on Node 24.
- A night flight at 1280×720 on High entered a keyboard bank, switched into the cockpit and back, then boosted across streaming tiles without a page exception after the fix. The clock reported 139 dropped steps by the end, including 54 already dropped at the first sample. The bounded catch-up leaves hitching under heavy load unresolved.
- `Skyloom-Focus.mp4` compares the same left half of the view twice at each point on the route. Only grain and speed strength were zeroed for the right sample. `Skyloom-Manhattan.mp4` shows the jet on a separate scripted path.
- Flight and rendering changes are in `flight-dynamics.js`, `flight-operations.js`, `player-aircraft.js`, `chase-camera.js`, `Effects.jsx`, `SpeedLines.jsx`, `night-ground-sources.js`, `fly-constants.js`, `scenic-flags.js` and `device-report.js`. The local demo uses `jet-demo.js`, `deep-link.mjs`, `sim-hold.js`, `LaunchHome.jsx`, `FlyMode.jsx` and `DeepLinkHost.jsx`. `AGENTS.md` records the joint review rule.
- Local evidence lives under `.graphics-review/jet-motion/`. The gameplay video, old and clean screenshots, raw frame summaries and comparison measurements stay out of Git.
- Claude's separate atmosphere branch `phresh/sleepy-engelbart-53ff59` was inspected read-only through `0f594fca`. This build excludes its changes. Only the local demo overrides weather and traffic. Ordinary flights keep their existing atmosphere and providers.
