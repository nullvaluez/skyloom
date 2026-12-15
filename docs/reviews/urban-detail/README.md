# Skyloom building review · 15 December 2026

Start the next session with the [Blender asset handoff](HANDOFF.md). The local links below require the original review servers. To reproduce the viewer on another checkout, use the commands at the end.

[Compare original PNGs and measurements](http://127.0.0.1:3919/) · [Fly Manhattan with Urban Detail](http://127.0.0.1:3920/?flags=URBAN_DETAIL&at=40.7311,-73.9892,1780&aircraft=f35&sunUtc=2026-12-14T19%3A30%3A00Z&weather=baseline) · [Fly the default](http://127.0.0.1:3920/?at=40.7311,-73.9892,1780&aircraft=f35&sunUtc=2026-12-14T19%3A30%3A00Z&weather=baseline)

**Keep Urban Detail off by default.** Select Enhanced Satellite and the High or Ultra preset on desktop, then open the preview. The link uses the game's northbound point launch, normal controls and baseline weather. Use the comparison viewer for the prescribed route and lighting. The Paris flight link starts at the public 500 ft minimum.

The images show better-defined window rows and more distinct rooflines. On the matched starts the primary building buffers shrank 28.8% in Manhattan, 42.0% in Gahanna and 23.3% in Paris. The FPS results changed materially when I reversed launch order. Even the fastest three-pass result missed 16.67 ms at P95. Gahanna's worst preview frame reached 197.6 ms. These tests do not establish stable 60 FPS, equal loading times or stutter parity. Keep the switch experimental pending longer interleaved trials, device testing and visual approval.

## What changed

- Each tile still starts from the mapped building polygons, existing coordinate conversions, height data and terrain drape. Inferred tower setbacks follow whole floors on eligible convex plates. Tagged parts retain priority. Low European blocks keep a continuous cornice. Roof profiles use pitched or mansard slopes with regional pigments and optional dormers. Invalid offsets fall back to the original roof.
- Roof slopes and dormers have a 4,200 triangle allowance per tile. At most four additional equipment banks use supported roof areas. Up to 64 balcony decks with rail faces use eligible apartment frontages. Entrance awnings, existing antennas and water tanks remain. Compact details use the colour-only index range so shadow rendering can skip them. The worker omits the repeated physical ledges and their sorting pass, replacing them with filtered shading. That trade explains most of the buffer reduction.
- On both distance bands, seeded openings, piers, service floors and mild weathering break up uniform slabs. The close view reuses the existing room intersection math with a shorter 320–910 m fade, a pixel-size filter and a guard for opaque wall pixels. Recess shading, darker lower walls, grazing reflections and indirect light use the existing material and shadows. Concrete, glass, brick and metal retain the shared material library. This is approximate ambient occlusion and environmental reflection. There is no extra screen-space pass or tracing of neighbouring buildings.
- Night lighting keeps the City Night occupancy and storefront rules. Resolved lamps vary by suite, shade position and temperature. A different bay pitch or footprint subdivision can rearrange which pane lights up. The existing distant fallback stays cheap. Coverage fades towards a mean as panes become subpixel.
- The optimized run keeps 4 × 4 culling cells. A Hilbert traversal puts adjacent cells together in the existing index buffer. Both colour and shadow passes can draw visible neighbours together. A previous 6 × 6 experiment increased median calls in every route despite reducing submitted triangles. The finer partition was removed. The governor, resident budgets and upload limits are unchanged.
- The one-load `URBAN_DETAIL` switch is off in source and participates in the device report, worker key and material prewarm. It needs World Truth roofs and World Look structures with colour authority. Photo Surfaces and Scenery Depth retain their separate paths. There are no new downloads, vertex attributes, texture resources, lighting passes, dependencies, Blender assets or changes to non-building scenery.

## How the flights were measured

The first measurement preceded implementation on the existing working tree at `67709352`, including its local work. Build `vGFWEv4MsmeDrB6qPSFLb` used a settling chase FOV near 58.7°. Those numbers establish starting conditions. For the comparison below, both settings were rerun on production build `F9gToTkHLlnjGQZI156TG` with an exact 59° FOV. The only game feature override between paired samples was `URBAN_DETAIL`.

| Earlier baseline | FPS | Median ms | P95 ms | P99 ms | Worst ms | Draws | Triangles M |
|---|---:|---:|---:|---:|---:|---:|---:|
| Manhattan | 61.2 | 15.7 | 24.3 | 37.0 | 52.0 | 312 | 3.32 |
| Gahanna | 70.2 | 12.6 | 23.4 | 34.0 | 125.6 | 285 | 1.19 |
| Paris | 63.6 | 14.4 | 26.2 | 37.9 | 57.6 | 338 | 4.18 |
| Midtown | 55.1 | 16.9 | 28.9 | 38.7 | 67.1 | 293 | 3.61 |
| Midtown night | 74.8 | 11.6 | 23.1 | 34.3 | 50.5 | 298 | 3.25 |

The local Windows host used an RTX 5080, ANGLE D3D11 and headless Chrome 159.0.8154.59, with WebGL2, Enhanced Satellite, High, 1440 × 900 at 1×, governor held and a 2.75× outside camera. The script pins 14 December 2026 UTC, requests 14% cloud cover, dry conditions, 24 km visibility and 4 m/s wind from 156°. It freezes cloud motion and supplies an empty live traffic response. Manhattan and Gahanna start at 19:30 UTC, Paris at 13:30 and Midtown night at 02:30. The live preview leaves normal traffic and the governor active.

| Route | Start latitude, longitude | Height MSL | Heading |
|---|---|---:|---:|
| Manhattan | 40.7311, −73.9892 | 542.544 m | 006° |
| Gahanna | 40.0119, −82.8946 | 358 m | 068° |
| Paris | 48.8675, 2.3072 | 140 m | 068° |
| Midtown day and night | 40.7441, −73.9866 | 195 m | 026° |

Each fresh page waits for the sky, at least 12 seconds and a clear building work queue. After a still and 1.2 seconds, the test moves the plane along the prescribed 1,049 m route in 8.5 seconds at 240 kt. The second still follows after 1.5 seconds. Two further passes start after rewinding the camera and waiting 4.2 seconds. Screenshots stay outside the measurement intervals. The captures preserve the original game credits.

FPS comes from time between composer calls, which can exceed display refresh in headless Chrome. GPU figures sample the whole composer every eighth frame where a non-disjoint query returned. Submission time measures CPU time in that call. Draws and triangles are whole-frame medians. MB here counts resident primary building mesh index and attribute array bytes at the still, excluding stand-ins, textures and driver overhead. Ready time starts at navigation and ends when the harness controls a loaded flight. Browser startup, caching, background terrain, contact repair and late tiles remain sources of noise. Each first run is a single sample, and revisits share the page cache.

## Matched flight results

Values read **default → preview**. First and repeat FPS are separate. Median FPS takes the middle of the three averages. The final column counts frames over budget across all three runs, weighted by frame count.

| Route | First FPS | Revisit 1 | Revisit 2 | Median FPS | Frames over 16.67 ms |
|---|---:|---:|---:|---:|---:|
| Manhattan | 57.6 → 63.9 | 65.9 → 62.2 | 66.7 → 50.7 | 65.9 → 62.2 | 35.0% → 46.8% |
| Gahanna | 52.6 → 41.7 | 43.1 → 44.4 | 47.1 → 44.0 | 47.1 → 44.0 | 73.4% → 93.2% |
| Paris | 44.4 → 80.3 | 47.1 → 87.7 | 49.5 → 89.6 | 47.1 → 87.7 | 75.1% → 8.2% |
| Midtown | 58.4 → 56.7 | 60.0 → 57.0 | 59.7 → 64.6 | 59.7 → 57.0 | 43.3% → 42.6% |
| Midtown night | 54.0 → 56.2 | 49.5 → 58.9 | 57.0 → 57.7 | 54.0 → 57.7 | 57.6% → 44.4% |

### Frame pacing

Frame, P95, P99, GPU and submit columns show the median of each pass statistic. Worst retains the single longest frame in any pass. Each P95 above 16.67 ms misses a stable 60 FPS target.

| Route | Frame ms | P95 ms | P99 ms | Worst ms | GPU ms | Submit ms |
|---|---:|---:|---:|---:|---:|---:|
| Manhattan | 14.4 → 15.2 | 22.8 → 25.0 | 38.4 → 42.1 | 62.1 → 73.4 | 4.42 → 4.54 | 7.8 → 8.3 |
| Gahanna | 20.2 → 21.5 | 30.6 → 32.0 | 64.8 → 62.5 | 156.2 → 197.6 | 12.98 → 13.30 | 12.2 → 12.8 |
| Paris | 20.5 → 10.5 | 33.3 → 17.2 | 49.6 → 25.6 | 82.1 → 57.2 | 6.52 → 4.36 | 10.7 → 5.6 |
| Midtown | 15.8 → 16.3 | 25.8 → 27.4 | 40.3 → 45.6 | 70.8 → 74.9 | 4.45 → 3.96 | 7.9 → 8.1 |
| Midtown night | 17.2 → 16.0 | 29.5 → 28.1 | 44.3 → 43.1 | 74.4 → 72.8 | 4.44 → 4.02 | 7.8 → 7.6 |

### Work submitted and loading

Draws and triangles are medians of per-pass medians. Buffer size and ready time come from the first launch. Full ring is the building engine’s own timer. Evictions measure the change in the building counter from the starting still to the first route end. Load order alternated, and later visits may benefit from disk and server caches.

| Route | Draws | Triangles M | Building MB | Ready s | Full ring s | Evictions |
|---|---:|---:|---:|---:|---:|---:|
| Manhattan | 327 → 315 | 3.42 → 3.26 | 98.7 → 70.3 | 38.5 → 21.4 | 16.5 → 9.4 | 1 → 1 |
| Gahanna | 301 → 300 | 1.30 → 1.28 | 19.2 → 11.1 | 16.8 → 18.8 | 6.3 → 9.2 | 2 → 3 |
| Paris | 342 → 343 | 4.92 → 5.42 | 160.3 → 123.0 | 26.4 → 19.4 | 17.4 → 11.1 | 2 → 2 |
| Midtown | 312 → 309 | 3.81 → 3.60 | 107.6 → 78.3 | 21.0 → 21.0 | 12.4 → 10.5 | 11 → 11 |
| Midtown night | 307 → 318 | 3.30 → 3.11 | 107.6 → 78.3 | 21.0 → 21.0 | 11.4 → 9.7 | 11 → 11 |

### Building coverage and placement

The table separates building body triangles from the removable detail range in thousands. The family count is the sum of classified building records. End ready includes resident chunks after moving. Roof and wall changes can alter the bounding radii or height of collision columns, and shared-surface repair can split a run. Identical base anchors alone cannot establish equal collision behavior.

| Route | Start tiles | Buildings by family | Body k tris | Trim k tris | Columns | End ready |
|---|---:|---:|---:|---:|---:|---:|
| Manhattan | 16 → 16 | 40474 → 40474 | 1164.7 → 1162.3 | 468.5 → 16.1 | 47840 → 47853 | 18 → 18 |
| Gahanna | 16 → 16 | 4220 → 4220 | 203.4 → 199.5 | 132.0 → 2.8 | 4227 → 4226 | 18 → 17 |
| Paris | 16 → 16 | 44990 → 44990 | 2105.3 → 2083.2 | 617.4 → 42.9 | 54771 → 54912 | 17 → 20 |
| Midtown | 16 → 16 | 45736 → 45736 | 1304.9 → 1302.5 | 483.6 → 15.9 | 53632 → 53635 | 13 → 13 |
| Midtown night | 16 → 16 | 45736 → 45736 | 1304.9 → 1302.6 | 483.6 → 15.9 | 53632 → 53635 | 13 → 13 |

The largest starting camera difference was 0.00000 world units. The largest end difference was 0.151 world units, including the origin shifts. Rotation differences at launch were below 1.0e-7 in quaternion norm. Inputs are fixed. Timing differences can still change lighting interpolation, streamed terrain, vegetation, labels and the HUD between stills.

### Generated detail

These are geometry counts from the starting tiles, including off-camera pieces. Many dormers, balcony rails and equipment units occupy only a few pixels. Counts do not establish visual readability.

| Route | Setbacks | Sloped profiles | Dormers | Balconies | Extra roof units |
|---|---:|---:|---:|---:|---:|
| Manhattan | 576 | 0 | 0 | 682 | 128 |
| Gahanna | 0 | 1580 | 0 | 131 | 0 |
| Paris | 73 | 1822 | 4740 | 1024 | 88 |
| Midtown | 513 | 0 | 0 | 732 | 126 |
| Midtown night | 513 | 0 | 0 | 732 | 126 |

## Check with the launch order reversed

Each primary route was also run once more on fresh pages with the opposite setting tested first, using the same build, camera, weather, 12 s minimum settle and 8.5 s route. Values still read **default → preview**. Those runs are separate from the three-pass medians. The source records are in the local reverse folder.

| Route | FPS | P95 ms | Worst ms | Draws | Ready s | Building MB |
|---|---:|---:|---:|---:|---:|---:|
| Manhattan | 60.5 → 61.1 | 24.8 → 23.1 | 55.6 → 45.7 | 313 → 313 | 31.7 → 36.8 | 98.7 → 70.3 |
| Gahanna | 59.6 → 65.1 | 26.9 → 24.9 | 105.7 → 64.3 | 289 → 287 | 15.5 → 14.7 | 19.2 → 11.1 |
| Paris | 60.5 → 52.6 | 27.7 → 29.4 | 71.5 → 78.8 | 338 → 334 | 20.4 → 19.6 | 160.3 → 123.0 |

All six fresh runs matched the corresponding original pose, FOV, shader variant, starting tile IDs and family counts. The Paris first-pass benefit reversed to a loss of 7.9 FPS, while Gahanna improved and Manhattan was close. End coverage differed even on the primary run in Paris, with 17 ready chunks in the control and 20 in the preview. The large frame-rate swings cannot be attributed to the building renderer alone. The reduction in buffer size reproduced in every fresh comparison. None of the preview routes sustained a 16.67 ms P95.

## What to inspect in the stills

- [Midtown](http://127.0.0.1:3919/#lower) shows the clearest improvement. The two pale towers now have distinct window rows. Mean absolute horizontal luma differences in the centre sample rose from 3.02 to 5.75 out of 255, and the right sample rose from 5.68 to 11.42. At native resolution the samples are x 559–612, y 333–476 and x 776–822, y 233–371. Luma uses 0.2126 R + 0.7152 G + 0.0722 B on screenshot bytes. The broader city region, x 50–1359 and y 215–726, changed from 109.14 to 109.50 mean luma. Shaded walls still tend toward cool grey-blue.
- [Midtown at night](http://127.0.0.1:3919/#night) keeps the warm and cool lamp groups. The same city region dropped from 6.76% to 6.21% pixels over 148 luma. In a sample of the near left tower, x 282–359 and y 480–729, that share changed from 17.15% to 9.60%. Check the darker shaft and floor rhythm in motion before approval.
- [Gahanna](http://127.0.0.1:3919/#gahanna) has a more readable mix of pitched slopes and flat commercial roofs. Tree cover obscures many small houses. [Paris](http://127.0.0.1:3919/#paris) reads mainly through wall-to-roof contrast. The dormers are subtle and the end frames show different streamed coverage. Other scenery systems were left untouched.
- Every pair matched starting tile IDs and family totals, and all ten flights completed each of their three measured passes without a reported page or shader error. The fixture check also compared packed wall-bottom positions per anchor and tested every body vertex against the box used to cull it. Satellite accuracy is inherited from the input data. Roof forms and lamps are inferred. Physical iPhone Safari, extended flight, contact near individual roofs and independent survey alignment remain open.

## Device and low-altitude checks

- The [close-up comparison](http://127.0.0.1:3919/#street) uses the same 38 m MSL pose, about 60 ft above the ground, at 40.7536, −73.9840 and heading 029°. Both arms have 16 building tiles and the same family counts. Blinds and window reveals now resolve at this distance. The left glass face and shaded right building still look overly blue, with repetitive bands. This is a held camera inside the street canyon. It does not test landing or near-roof collisions.
- [Touch Low default](http://127.0.0.1:3919/tiers/phone-default.png) and [touch Low with the switch](http://127.0.0.1:3919/tiers/phone-on.png) use Chrome emulation at 844 × 390, DPR 2 and touch enabled. Both had a 1,055 px drawing buffer width, the same nine building tiles with equal index counts and buffer lengths, 134,573,011 bytes in the primary building buffers, and identical shader keys. The [Medium check](http://127.0.0.1:3919/tiers/medium-on.png) also excluded the experiment. These are static compatibility checks on the desktop GPU.
- [Ultra](http://127.0.0.1:3919/tiers/ultra-on.png) selected the experimental shader and all 16 tile detail records, with the Ultra preset, live High tier and a 2,160 px drawing buffer. [Explicit off](http://127.0.0.1:3919/tiers/manhattan-off.png) matched the unmodified Manhattan URL's shader key and building family counts. The off capture differed by 72 bytes of building buffers, consistent with small changes in runtime index cleanup between loads. No page or shader errors were reported in these seven captures.

## Technical choices and references

- The project uses Three.js 0.185.1, React Three Fiber 9.6.1, Drei 10.7.7, React 19.2.3, Next.js 16.4.3 and postprocessing 6.39.2. I checked [Three.js changes](https://github.com/mrdoob/three.js/wiki/Migration-Guide) and [Fiber releases](https://github.com/pmndrs/react-three-fiber/releases). The project already has the features needed here. No package upgrade was part of this change.
- [Instancing](https://threejs.org/docs/pages/InstancedMesh.html) is most useful for many identical modules. Here each tile already merges its unique footprints. Adding separate instances for windows would complicate the bending, draping, transitions and shadow ranges. [BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html) adds per-object bookkeeping, and [multi-draw support](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_multi_draw) varies by browser. The existing merged tiles remain the unit of submission. This follows the [Fiber performance guidance](https://r3f.docs.pmnd.rs/advanced/scaling-performance) on shared resources and draw costs.
- Kept [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) and added one [program key](https://threejs.org/docs/pages/Material.html) for the variant. A near ray against a room box gives parallax behind glazing without a separate draw. Existing metre-space UVs and filtered pattern coverage carry trim. A new trim sheet, room atlas, modular Blender kit or [compressed KTX2 texture](https://threejs.org/docs/pages/KTX2Loader.html) would need authored assets and additional loading. Reserve those for repeated close landmarks with a measured benefit.
- Preserve mesh compaction, quantization, distance fades, proxy coverage and trim [LOD hysteresis](https://threejs.org/docs/pages/LOD.html). Region frustum tests run against the draped, bent bounds. I deferred additional occlusion queries, a BVH and meshoptimizer simplification on streamed tiles. They add work on arrival, and careless simplification can cut across roof boundaries, drape anchors or courtyard holes.
- The [WebGPU renderer guide](https://threejs.org/manual/pages/webgpurenderer) describes automatic WebGL2 fallback as well as changes to material and postprocessing APIs. A TSL migration would require porting the existing shader modifications and effect chain and validating both backends. This pass stays on WebGL2.

## Team and tool record

Four dedicated Orca workers started and four completed. Each launch and admitted completion reported `claude-opus-5-5` with `xhigh` effort. All work was read-only. The later visual review used the same QA worker.

| Assignment | Result |
|---|---|
| Rendering research | Recommended filtered procedural facades, close interior depth and a separate WebGPU evaluation. |
| Performance review | Identified the shadow submission cost and the removable colour range. Recommended preserving packed vertices and existing upload budgets. |
| Art reference | Reviewed previous game captures for New York, Ohio and France. Suggested whole-floor setbacks, service roofs, pitched housing and a stronger wall-to-roof value change in Paris. |
| Independent QA | Flagged the separate Photo Surfaces path and phone gates. Compared three early pairs, confirmed two formerly plain Manhattan towers gained windows, and identified excess blue fill and uneven Paris streaming. Those findings led to a fill reduction and a wait for the building queue. |

The lead performed the implementation, integration, measurements and only Blender operation. Orca exposed the lead as Codex without an independently verifiable exact model or effort in its session record. The requested setting was GPT-6.3 Astra Max. `skyloom-blender.inspect_scene` connected and returned Blender 5.0.1, Z up, an empty source, zero objects, meshes, triangles, materials and animations. This was a health check. No Blender models were created, modified or exported.

## Verification and file map

- `lib/fly/fly-constants.js`, `device-report.js` and `world-pass.js` define the flag, reporting and worker request.
- `lib/fly/satellite-architecture-material.js`, `district-light.js` and `architecture-draw-range.js` integrate lighting, near and distant material variants and region culling.
- `lib/fly/toy-world/worker/sat-buildings/` contains changes in `admission.js`, `index.js` and `emit.js` for selection, roof forms, balconies and index ordering.
- `scripts/verify-urban-detail.mjs` exercises default and negative flags, device gates, dependencies, key separation, shader construction, tile limits, contiguous region ranges and equal unique ground anchors on three local map fixtures. All passed. The existing facade filtering and six mobile Enhanced checks passed.
- `scripts/review-urban-detail.cjs` runs the local browser captures. The gallery, full-size PNGs and JSON records are local evidence under `.graphics-review/urban-15/`. The `before` folder contains the initial baseline. The selected comparison uses `order`. Earlier exploratory runs are excluded.
- Production webpack build passed on retry. Next.js displayed a security advisory on the first attempt. Review the framework patch level before release. No packages were changed. The existing metadata base warning also appeared.
- `npm run test:shaders` passed 23/23. `npm run verify:source` passed 4/6. The failures cover twelve older Ultra flags missing from the static pin/report checks and propeller tremolo assumptions in the front-door audio test. `npm run test:world` passed 27/29. The true-scale source assertion looks for a chase call with raw flight state while the scene uses an interpolated view. The facade response test expects domestic glow of 0.14 and observes 0.0252 with City Night. The same six glow assertions fail against HEAD. These checks remain unresolved. This was a local visual review. The release pipeline was not run.
- The benchmark checkout included earlier photo and prewarm changes. The source commit excludes that unrelated work, including photo changes in three shared building files. A separate export of the staged application passed the building fixtures, a production webpack build (`s61v0w_3kvM8TFogW7jaW`) and a High Manhattan browser smoke test with the new shader and 16 building tiles. The performance tables describe the original benchmark checkout. The experiment remains off by default.

To reproduce on a local production server, run the focused check with `node --no-warnings scripts/verify-urban-detail.mjs`. For the full flight comparison in PowerShell, use a new output folder and keep the GPU free.

```powershell
$env:URBAN_RUN='repeat'
$env:FLIGHT_MS='8500'
$env:SETTLE_MS='12000'
$env:REPEAT_FLIGHTS='2'
node scripts/review-urban-detail.cjs http://127.0.0.1:3920 manhattan:default manhattan:on gahanna:on gahanna:default paris:default paris:on lower:on lower:default night:default night:on
if ($LASTEXITCODE -ne 0) { throw 'Flight comparison failed' }
$env:URBAN_RUN='repeat-stills'
$env:FLIGHT_MS='0'
$env:SETTLE_MS='9000'
$env:REPEAT_FLIGHTS='0'
node scripts/review-urban-detail.cjs http://127.0.0.1:3920 street:default street:on
if ($LASTEXITCODE -ne 0) { throw 'Close-up comparison failed' }
node docs/reviews/urban-detail/compare.cjs repeat repeat-stills http://127.0.0.1:3920
```

Open `.graphics-review/urban-15/repeat/index.html` in a browser. The generator also accepts a single flight folder without the optional close-up set. Keep the capture folders together. If port 3920 is occupied, substitute the same available local port in all three commands.
