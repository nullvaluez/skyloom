# Scenery depth · 11 December 2026

[Compare the three flights](index.html) · [Measurement record](measurements.json) · [First review](../README.md)

Use `?flags=SCENERY_DEPTH` for the preview and `?flags=SCENERY_DETAIL` for the previous iteration. Both run on the same Enhanced Satellite build. Omit the flags to use the shipped settings. Both switches default to off. The work is on `codex/world-detail`, branched from `main` at `6d41378d`.

## What changed after a second look at FableFlight

I compared the project's demonstration flight and the source at [ed11e43f](https://github.com/FableFlightTeam/FableFlight/tree/ed11e43fd9de8d1ff401d2b7057b6f009fa42016) with low approaches in Skyloom. FableFlight changes how a surface is drawn as its projected size changes. This matters at the shallow angles from a flight deck, where a road can remain several pixels wide long after its markings have become subpixel. These are independent Skyloom implementations. The native Rust/wgpu game was not benchmarked here.

| Feature | Finding in FableFlight | Skyloom change |
| --- | --- | --- |
| Window depth | The [façade shader](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/facade.wgsl#L487-L584) gives close panes a recess, a room and a reflected view. | A ray in the wall's local coordinate system hits the ceiling, floor, side or back wall. Blind height and coating vary by bay. At distance, filtered bands and sky illumination take over. The skyline shader skips interior rays and reflection texture reads. |
| Rooflines | [Roof construction](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/buildings.rs#L1089-L1124) and [eaves and rooftop structures](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/buildings.rs#L1226-L1310) break up a flat silhouette at several scales. | Eligible houses and older European blocks get pitched or mansard profiles inside their own footprints. The ridge stays at the input height. A closed inset replaces the flat top, while dormers, roof plant, skylights and seams provide smaller cues. |
| Foliage | The [tree shader](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/trees.wgsl#L1-L53) moves from individual sprays to distant impostors. | Fourteen overlapping sprays and a tapered trunk fit the previous 34-triangle near budget. They share a deterministic coverage map with the shadow pass. Coarser stands keep a single quad per tree. Bounding the influence of photo colour prevents pale paths from bleaching foliage. |
| Ground | The [road system](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/roads.rs#L97-L148) makes room for the different surfaces across a street and [distinguishes rail classes](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/roads.rs#L206-L231). | Mapped footpaths, pedestrian streets, surface rail, kerbs, drains, slabs and lane wear are baked into the existing material pages. A narrow three-sample filter follows the long axis of the projected pixel, clamped inside its current page. No new terrain sampler or road draw is required. |
| Distance | The reference keeps foreground forms readable against a softer, lit horizon. | A short, sun-dependent air path uses the existing depth and cloud composite. The same map now produces cooler cloud undersides and a brighter edge toward the sun. The contribution recedes above the low layer, at night and in poor weather. |

## Limits and safeguards

- The roof profiles are inferred. Complex offsets, tile cuts, elevated buildings and mapped structural parts keep the existing model. Open courtyards and both ring directions have geometry tests. The limit of 18,000 triangles per tile covers the new slopes and dormers. Roof plant uses its own existing cap. Primary surfaces stay in the building batch. Dormers use the fine index range so auxiliary passes can omit them.
- Surface coverage depends on the source map. The preview excludes bridges, tunnels, underground rail and elevated layers from its new draped detail. The map supplies the routes. Markings and material wear are illustrative. There is no new vehicle simulation.
- Desktop depth composes `FLIGHT_RELIEF` and `FLIGHT_CLARITY`. The latter selects prefiltered materials and turns off display grain. Explicit negative pins take precedence. `?flags=SCENERY_DEPTH,-SCENERY_DETAIL` disables the composite preview. Compact devices keep the smaller first-pass grid and foliage path. Real iPhone Safari and sustained mobile thermals remain unverified.
- No change to the flight model, controls, saves, traffic feeds, user-facing graphics menu or default visual profile. The screenshot and timing harnesses substitute empty traffic to keep the test repeatable. The HUD can display a traffic warning in those captures.

## What to look for

The six full-frame images come from production build `ANmLueLtW_O7PAAlsGSwb`, Chrome 158.0.8127.108 with ANGLE D3D11 on a GeForce RTX 5080. All are 1600 × 900, High, DPR 1. The HTML viewer shows the first pass on the left and depth on the right. Its flight links set a starting point, aircraft, weather and time. The player controls the view in a live flight.

| Held approach | First-pass road and path segments | With depth | Resident geometry with depth |
| --- | ---: | ---: | --- |
| Champ de Mars, Paris · 540 ft MSL | 1,695 | 2,649 | 7,542 profiled roofs, 18,427 dormers, 85 equipment units over 17 tiles |
| Midtown Manhattan · 865 ft MSL | 1,642 | 2,075 | 283 equipment units over 16 tiles. This sample retained flat and stepped roofs. |
| Alum Creek, Columbus · 1,270 ft MSL | 436 | 605 | 1,822 profiled roofs over 16 tiles. The canopy reported 1,525 near and 5,889 distant trees. |

Counts describe the loaded area, including parts outside the frame. A road segment can occur in more than one page. Each view had all 64 pages, zero missing photographs and zero failed pages. The collector checks the camera matrix, origin, flight position, sun, route, preset, build, browser and GPU. The maximum field-of-view discrepancy projected to 0.22 pixels at the image edge. The files are direct browser screenshots compressed to WebP at quality 96, with HUD and attribution intact.

## Moving flight

Separate production runs held the same aircraft at 2,072 ft MSL and 399 knots for a 24-second, roughly 4.9 km leg over Paris. The test starts after sharp terrain and rendered clouds, with no quality step, screenshot or GPU profile during the timed interval. Each pair reverses the previous order. Frame rates come from the browser's frame intervals. The harness cannot measure the display's actual presentation times.

| Run | Scenery | Moving FPS | p95 interval | Frames over 50 ms | Mean draw calls | Mean triangles |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | Depth | 43.57 | 37.5 ms | 20 | 257 | 1,902,412 |
| 2 | First pass | 38.34 | 44.8 ms | 35 | 270 | 2,158,297 |
| 3 | First pass | 43.25 | 38.1 ms | 21 | 255 | 2,130,966 |
| 4 | Depth | 61.15 | 30.9 ms | 11 | 252 | 2,050,435 |

The two depth runs submitted about 7.8% fewer triangles on average across sampled frames. The moving rate was higher in both pairs. The magnitude is uncertain with two repeats and a changing workload. The last depth run also began with a faster stationary rate. All four runs started with 101 visible terrain tiles and ended with 90 to 102. Each finished with 56 of 64 moving pages ready, no failed pages, a maximum of one page upload per frame and the terrain's sharpness flag still false. Streaming was catching up at the finish. The slower depth run missed 60 FPS. These results do not establish a sustained 60 FPS or a speed advantage over the native reference.

## Reproduction

From the worktree, run the production build and the production server with the same `FLY_BUILD_DIR`. The local review uses `.next-depth-release` and port 3796. The comparison server serves only `docs/reviews/world-detail` at port 3787 on loopback. No external deployment is required.

1. Run `node scripts/beta-checks.mjs all` and `node --test scripts/verify-scenery-depth.mjs scripts/verify-world-detail.mjs scripts/verify-world-canopy-material.mjs scripts/verify-worker-window.mjs scripts/verify-flight-relief.mjs scripts/verify-terrain-weathering.mjs`.
2. Set `FLY_DETAIL_REVIEW=1`, `FLY_REVIEW_STILL=1` and `FLY_WAIT_RENDERED_CLOUDS=1`. Set `FLY_REVIEW_ROUTE` and `FLY_REVIEW_FLAGS` separately for each run. Use routes `paris-blocks`, `midtown` and `alum-creek` with each flag, naming the outputs as in the command below. Run `node scripts/review-flight-throughput.cjs http://127.0.0.1:3796 LABEL high pixels 1600x900`.
3. Set `FLY_CLEAN_TIMING=1` and `FLY_REVIEW_ROUTE=paris`. Repeat with `timing` in place of `pixels`, once per row above. The still option has no effect on timing runs.
4. Collect with `node scripts/collect-scenery-review.cjs --depth paris-detail paris-depth nyc-detail nyc-depth ohio-detail ohio-depth depth-out detail-out detail-return depth-return`. Raw reports stay under `.graphics-review/flight-throughput`.
5. With `FLY_REVIEW_FLAGS=SCENERY_DEPTH`, run `node scripts/smoke-scenery-detail.cjs http://127.0.0.1:3796` for the compact path and viewer checks.
