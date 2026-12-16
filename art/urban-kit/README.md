# Urban scenery for Enhanced Satellite

This is original Skyloom geometry made in Blender 5.0.1 and licensed under the project MIT license. The silhouettes and rooftop equipment are inferred. OpenFreeMap supplies the mapped building footprints. The assets add no imagery or runtime downloads.

## Sources and export

- `blockout.blend` contains the 20-part Blender MCP massing study, in metres with Z up.
- `urban-kit.blend` contains nine editable exterior meshes. Each origin is at the centre of its base or eave plane. The layout offsets are only for the contact sheet.
- `export/urban-kit.glb` is the Blender MCP inspection export. Reimporting it gave nine static meshes, nine materials, one UV layer per mesh, no animations and 238 triangles. The GLB uses Y up.
- [urban-meshes.mjs](../../lib/fly/toy-world/worker/sat-buildings/urban-meshes.mjs) is the runtime export. Baking polygon corners and surface roles keeps rectangular wall spans available to the existing shared-wall repair. The game generates its own metre-space facade UVs and uses the neutral atlas texel on trim and equipment.

| Mesh | Use | Triangles |
| --- | --- | ---: |
| court | Offset residential top floor and terrace | 26 |
| exchange | Stepped masonry tower with a sloped crown | 50 |
| harbor | Chamfered glass shaft, podium and screened mechanical floor | 58 |
| hip | Four enclosing roof planes with a short ridge | 6 |
| jerkinhead | Clipped gable for a detached house | 14 |
| works | Three industrial north-light bays | 18 |
| lift | Lift headhouse with a dark louvre band | 18 |
| cistern | Tapered support, timber drum and conical metal cap | 30 |
| plant | Galvanized air unit with two exhaust grilles | 18 |

### Rebuild

Run from the repository root. The default bake reads `urban-kit.blend` and writes only the worker mesh module. Use Blender MCP `export_glb` on that same source to refresh the inspection GLB after edits. Keep convex faces, the existing material roles, applied transforms and the base at local Z zero. Wall polygons start at the bottom edge, and the following two corners form the top edge.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.0\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python art/urban-kit/build.py
node scripts/verify-urban-kit.mjs
```

Appending `-- --rebuild` to the Blender command also regenerates the optimized scene from the MCP blockout. This replaces hand edits to `urban-kit.blend`.

## Placement and cost

The [worker](../../lib/fly/toy-world/worker/sat-buildings/urban-kit.mjs) fits the shells to complete, nearly rectangular plates in the existing detailed selection. Four-corner interpolation handles rotations and mild skew. Existing mapped parts, holes, cut edges, elevated structures and irregular plates bypass shell fitting. Equipment keeps clearance from the edge. Lighting, drape anchors, view-distance tiers, regional colors, worker limits and the far skyline use the existing pipeline. No new draw, texture or material is allocated per model. Narrow sloping coping replaces the three-strip parapet on the standard Enhanced detail path, including roofs outside the shell fit. A redundant inner rim on supertalls is omitted.

The existing `SCENERY_FORMS` setting selects the assets. `?flags=-SCENERY_FORMS` also affects vegetation and prior regional refinements, so compare separate production builds for performance. Urban Detail, photo surfaces, city character, district roofs and the alternate roofline pass retain their own geometry.

## Local flight review

Comparison against `6770935` on Windows in headless Chrome, RTX 5080 via D3D11, 1440 × 900, desktop High, Enhanced Satellite, chase camera, governor held, live map data and an empty traffic feed. Both routes use the prop aircraft, fixed baseline weather and sun, and wait for sharp terrain, loaded building rings and rendered clouds. The capture precedes 11 seconds parked and 24 seconds moving. The harness times the game compositor. Each route ran in both orders.

| Route and order | FPS before → after | p50 ms | p95 ms | p99 ms | Worst ms | Median draws |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Midtown, original first | 95.98 → 90.67 | 9.0 → 9.5 | 20.3 → 21.3 | 28.9 → 29.0 | 47.5 → 58.0 | 325 → 325 |
| Midtown, rework first | 96.69 → 96.32 | 9.0 → 9.1 | 19.4 → 19.7 | 29.7 → 28.2 | 55.2 → 51.9 | 326 → 325 |
| Alum Creek, original first | 102.60 → 100.83 | 9.0 → 9.2 | 14.4 → 14.5 | 21.2 → 22.4 | 58.3 → 43.9 | 311 → 308 |
| Alum Creek, rework first | 101.46 → 102.49 | 9.1 → 9.0 | 14.2 → 14.5 | 23.4 → 23.1 | 95.1 → 95.2 | 311 → 313 |

Other verification work overlapped the first rework flights. The reverse runs isolated the measured windows from those tests. Live streaming and tile churn varied, including one more resident building chunk at the end of the second Midtown rework run. Both reverse runs stayed within 1.1 FPS of the original. A sustained FPS gain is unproven. Occasional stalls remain. Both builds had a roughly 95 ms worst frame on the reverse Ohio run.

| Starting view, reverse order | Buildings | Fitted models | Building triangles | Attribute and index bytes |
| --- | ---: | ---: | ---: | ---: |
| Midtown | 42,108 | 1,122 | 1,690,161 → 1,554,280 | 101,872,857 → 93,418,510 |
| Alum Creek | 5,754 | 579 | 503,374 → 460,655 | 29,166,892 → 26,419,936 |

The byte counts sum the resident building buffers on 16 tiles and exclude driver allocations. GPU memory and thermal behavior on physical phones remain unmeasured. A Midtown check with `?flags=-SCENERY_FORMS` recorded zero kit meshes. The default load recorded 1,122.

The four focused checks and all ten Premium Earth checks passed. Source verification passed three of five scripts and the world suite passed 28 of 30. An archived copy of `6770935` reproduced each failed check. They cover Ultra flag registration, propeller audio, the True Scale camera installation test and domestic window brightness. No changes were made to those systems.

### Reproduce

Run the same review harness against each local server, changing the run label and port. Set `FLY_REVIEW_ROUTE` to `alum-creek` for the Ohio route. Output is in `.graphics-review/flight-throughput/<label>/high/timing/`. The `timingStart` and `timingEnd` sections of `report.json` record asset counts and a table of triangles, buffer bytes and building count per tile.

```powershell
$env:FLY_REVIEW_URBAN = '1'
$env:FLY_WAIT_RENDERED_CLOUDS = '1'
$env:FLY_REVIEW_ROUTE = 'midtown'
node scripts/review-flight-throughput.cjs http://127.0.0.1:3488 urban-repeat high timing 1440x900
```
