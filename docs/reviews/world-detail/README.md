# Skyloom scenery overhaul

**2026-12-11 · Enhanced Satellite · `codex/world-detail` from `main` at `6d41378d`**

[Compare both flights at 1600 × 900](index.html) · [Measurement data and camera poses](measurements.json)

Enable `?flags=SCENERY_DETAIL` for one load. Use `?flags=-SCENERY_DETAIL` for the control on the same build. The switch ships off pending owner review on desktop and iPhone. The settings menu, flight model, controls, aircraft, adventures, traffic interfaces, saves and attribution remain in place.

## What the other renderer does well

I reviewed [FableFlight at ed11e43f](https://github.com/FableFlightTeam/FableFlight/tree/ed11e43fd9de8d1ff401d2b7057b6f009fa42016). The comparison is architectural. Its Rust/wgpu renderer and Skyloom's WebGL2 renderer run under different constraints. I did not time the native game or import its source, art or map data. Skyloom already had [world streaming, a budget for uploads, ground placement and sampled roof colours](../../../FLY_WORLD_PASS.md#L660-L703). The committed base also already samples physical materials. The largest opportunities were how to represent the next kilometre of ground, how much geometry to retain in the distance and which passes to repeat.

| Finding in the reference | Decision for Skyloom |
|---|---|
| The [world loop](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/world.rs#L1124-L1202) budgets completed work by cost. A [24 MiB soft limit](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/world.rs#L130-L139) and [incremental copies](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/world.rs#L1505-L1528) also limit GPU transfers. | Give base terrain priority. Limit additional work to three outstanding pages on desktop or one on mobile. Upload at most one 256 KiB page on a frame without a base mask commit. This limit covers the new detail stream only. |
| The [ground shader](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/terrain.wgsl#L678-L821) rotates scanned materials and filters detail by its projected footprint. [Road ribbons](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/roads.wgsl#L1-L33) carry surface and marking detail. | Reuse the photo, albedo and normal assets. Vary their scale and orientation, fade subpixel relief and shade pavement on the elevation mesh itself. This avoids another near-ground draw and competing depths. |
| [Tree placement](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/trees.rs#L898-L925) uses neighbourhood contrast. [Distant trees](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/trees.rs#L1-L31) and [distant buildings](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/buildings.rs#L1957-L1992) preserve silhouette at much lower geometry cost. | Keep the near trees. Replace five crossed planes per distant stand with one lit, camera-facing quad. Keep the original placements. Reuse Skyloom's architecture and skyline transitions. |
| The native renderer also has [screen-space ambient occlusion](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/ao.wgsl#L1-L14) and [temporal reconstruction](https://github.com/FableFlightTeam/FableFlight/blob/ed11e43fd9de8d1ff401d2b7057b6f009fa42016/src/shaders/taa.wgsl#L1-L18). | Shade the ground at the feet of buildings using their mapped footprint. Retain the existing post chain. Full temporal reconstruction would require valid motion through camera cuts, moving aircraft, tile swaps and floating-origin changes. |

## What changes in flight

* **Ground and streets.** A camera-led window streams zoom 14–17 pages. Altitude, local Mercator scale and a dead band determine the level. The vector worker shares parent decodes between siblings. It rasterizes road width, lane cues, verges, wear and contact shading into the same 256 × 256 page as local photographic contrast. Courtyards stay open. Water and airport polygons mask roads, and tagged bridges, fords, tunnels and raised building parts are excluded. Widths and markings are estimates when the map lacks lane data. There is no new provider or key.
* **Residency.** The page window wraps across the date line. A slot can publish only if it still belongs to the request that completed. Invalid pages fade away, the underlying satellite image stays visible, and missing imagery can still yield vector detail. Title and loading screens suspend the stream. At night and above 3,600 m AGL new requests stop. Additive street lighting returns at dusk. The control render path remains available.
* **Terrain.** Enhanced packs class IDs and coverage together and resolves a band with four texel reads. The available sampler goes to Three's filtered lighting table. Rock uses analytic slopes with side projections on steep faces, and the secondary ground sample rotates both colour and normal detail. Projected texel size limits the fine pattern. The existing daylight, water, fog, bend and shadow passes still light the result.
* **Vegetation, skyline and clouds.** Sixteen deterministic crown patterns store slope, shade and coverage with mip padding. Nearby trees retain geometry. The desktop preview also composes Skyloom's existing `FLIGHT_RELIEF` treatments for cloud depth, the horizon, buildings and rooflines. An explicit `-FLIGHT_RELIEF` pin takes precedence. The compact path leaves this desktop combination off.
* **Repeated rendering.** The closest shadow stays live. A far shadow can reuse its depth image and matching projection for 36 or 66 ms, with invalidation on movement, light changes, origin changes or resizes. Coastal reflections retain their projection for at most 85 ms under translation, angle, lens, target and warp guards. Water normals keep moving. The shadow rig reuses the composer's live renderable index, with a traversal fallback.

**Cost.** The 8 × 8 desktop grid expands the 1024 × 1536 RGBA atlas to 3088 × 2048, an extra 18.125 MiB per CPU or GPU copy. Mobile uses 3 × 3 pages in 1808 × 1536, an extra 4.59 MiB per copy. The worker trims decoded vector parents to 12 entries or an estimated 12 MiB. Extra raster reads share the existing cache. Flying low over uncached terrain can still increase network use.

## The measured result

Windows, headless Chrome 158.0.8127.108, ANGLE D3D11 on an NVIDIA RTX 5080. Build `d6dYF9meJ_m3Sh-JKb6ow`, Enhanced High, 1600 × 900, DPR 1, quality held, empty traffic feed, live scenery and rendered clouds. The Paris route starts at 48.889° N, 2.246° E at 2,072 ft and 399 kt on heading 037°, 13:00 UTC on 2026-06-21. Each run holds for 11 seconds and flies for 24 seconds. Screenshots and profiling were separate from these timing runs.

| Run order | Held FPS | Moving FPS | Moving p95 ms | Worst ms | Mean sampled draws | Mean sampled triangles |
|---|---:|---:|---:|---:|---:|---:|
| Preview 1 | 55.01 | 43.51 | 33.6 | 82.9 | 244 | 2,130,109 |
| Control 1 | 49.40 | 39.52 | 38.8 | 79.1 | 305 | 3,082,049 |
| Control 2 | 49.58 | 39.64 | 38.3 | 93.8 | 297 | 3,036,736 |
| Preview 2 | 52.39 | 42.23 | 38.1 | 94.0 | 261 | 2,144,249 |

Mean moving throughput rose from **39.58 to 42.87 FPS (+8.3%)**. The mean of the two run-level p95 values fell from **38.55 to 35.85 ms**. Sampled draws fell **16.1%** and triangles **30.1%**. Over the entire held and moving window, mirror captures fell from 1,497.5 to 459.5 on average. The preview reused far shadow maps 1,191 and 1,139 times.

These are browser frame intervals for a short route. They do not establish display pacing, sustained 60 FPS or performance with live traffic. Worst frames still approached 94 ms. All four runs began with 101 visible terrain models and the sharpness check satisfied. At speed, all four ended with the terrain still refining and 93–99 visible models. Counts are sampled approximately once per second. The two runs per setting show how much the result varied with order.

## Visual checks

All 63 checks in the beta suite passed, including the 10 new scenery tests for coverage, streaming, cuts, lighting and geometry. The separate production rock-shader test also passed on the RTX 5080. Its synthetic 18 m contour control measured band energy of 0.002061, compared with 0.0000133 for the preview.

The [viewer](index.html) compares complete frames, including HUD and source credits. The pairs match pose, weather, time and preset. Lens interpolation accounts for 0.15 pixels at the image edge in Paris and 0.54 pixels in Columbus. The scenery is streamed, so individual placements can still differ. Both previews filled 64 of 64 pages with zero failed requests or missing photographs.

* [Paris control](seine-before.webp) and [preview](seine-after.webp) show the Seine at 1,210 ft on High. Both have 160 near trees and 2,844 distant stands. Canopy triangles fell from 33,880 to 11,128.
* [Columbus control](ohio-before.webp) and [preview](ohio-after.webp) show the wooded approach at 1,650 ft on Ultra. Canopy triangles fell from 285,826 to 195,746 with about 5,100 near trees and 11,240 stands in each.
* The JFK night check saw zero new detail requests or uploads. The 852 × 393 DPR 2 touch-emulation run reached flight with terrain and clouds ready, used the compact grid and had a peak of one pending page. Chrome emulation does not cover Safari, thermal throttling or physical iPhone memory pressure.
* A separate production launch used only `?flags=SCENERY_DETAIL`, with live traffic and the normal quality governor. The title, hangar and first-flight guide led to a cockpit flight over Jersey City. The HUD had five nearby contacts. No page or shader errors were reported.

## Reproduce the comparison

Run the following from the worktree with a production server on port 3785. The flight harness writes full reports under `.graphics-review/flight-throughput`. The collector checks that build, GPU, viewport, poses and flag states agree before writing the gallery.

```powershell
node --test scripts/verify-world-detail.mjs
node scripts/verify-terrain-weathering.mjs
node scripts/beta-checks.mjs all
node scripts/smoke-scenery-detail.cjs http://127.0.0.1:3785

$env:FLY_DETAIL_REVIEW='1'
$env:FLY_WAIT_RENDERED_CLOUDS='1'
function Measure-SceneryFlight($route, $label, $preset, $kind, $flag) {
  $env:FLY_REVIEW_ROUTE=$route
  $env:FLY_REVIEW_FLAGS=$flag
  $env:FLY_CLEAN_TIMING=if ($kind -eq 'timing') { '1' } else { '0' }
  node scripts/review-flight-throughput.cjs http://127.0.0.1:3785 $label $preset $kind 1600x900
  if ($LASTEXITCODE) { throw "Flight failed for $label" }
}
Measure-SceneryFlight seine-detail seine-control high pixels '-SCENERY_DETAIL'
Measure-SceneryFlight seine-detail seine-third high pixels 'SCENERY_DETAIL'
Measure-SceneryFlight ohio-detail ohio-control ultra pixels '-SCENERY_DETAIL'
Measure-SceneryFlight ohio-detail ohio-third ultra pixels 'SCENERY_DETAIL'
Measure-SceneryFlight paris paris-third-on high timing 'SCENERY_DETAIL'
Measure-SceneryFlight paris paris-third-off high timing '-SCENERY_DETAIL'
Measure-SceneryFlight paris paris-repeat-off high timing '-SCENERY_DETAIL'
Measure-SceneryFlight paris paris-repeat-on high timing 'SCENERY_DETAIL'
node scripts/collect-scenery-review.cjs seine-control seine-third ohio-control ohio-third paris-third-on paris-third-off paris-repeat-off paris-repeat-on
```

## Release checks still open

1. Review the two routes on the owner's display and Safari handset, including low banks, repeated turns, warp and dusk. Check for moving crown edges, reflection lag, pavement alignment and streaming stalls. The review switch remains off by default.
2. The separate combination `PHOTO_LIGHT,PHOTO_SURFACES,PHOTO_CLOUDS` lost the WebGL context during shader preparation on the Ohio High launch with `SCENERY_DETAIL` both explicitly off and on. The measured preview uses only `SCENERY_DETAIL`. Do not infer compatibility from the individual shader tests.
3. The installed Next.js 16.4.3 CLI stopped for a security advisory after generating all 11 pages. A normal repeat of the same webpack build succeeded with the warning (exit 0, build `S44UWHquqHrrd54dcdMNO`). Resolve the dependency advisory before deployment. These measurements remain tied to the earlier build ID above.
