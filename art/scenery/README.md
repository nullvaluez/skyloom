# Blender scenery and asset costs

Skyloom decides what belongs on a map tile. Blender supplies the reusable shape. A parcel, tree stem, road path or bridge station still determines the position, heading, size and height. A house placement uses a shared instance geometry. A bridge pier goes into the existing deck buffer. No new runtime GLB fetches, materials, render passes, timers or scene nodes are required for the kit.

The tree is a support mesh for the existing forest atlas. Its four views keep the existing texture columns and two bent planes supply the overhead silhouette. The two-triangle distant tree retains the same ground anchor. In the inspector, the leaves are shown as solid planes so their geometry is visible.

| Shape | Previous triangles | New triangles | How it is used |
| --- | ---: | ---: | --- |
| Parcel house | 32 | 22 | Joined garage, no internal garage wall, sloped shed roof and hip |
| Car | 22 | 22 | Sloped glazing, separate front and rear light coordinates, dark parked variant |
| Road light | 20 | 18 | Tapered three-sided shaft and downward light surface |
| Near tree | 16 | 12 | Two bent views and two flat infills |
| Rock | 38 | 28 | Eroded shoulder and slanted cap |
| Shrub | 18 | 15 | Irregular five-sided crown |
| Bridge support | 8 | 8 | Width follows the deck and the foot embeds in the terrain |
| Apron cone | 62 | 50 | Reflective stripe shares its edges with the sleeve |

The eight game meshes have 175 triangles in total. The Blender MCP export was reimported with eight meshes, fourteen materials, one UV layer on each mesh and zero animations. The source is in metres with Z up. Local units convert to Y up during the bake. The game assigns procedural UVs and material multipliers. The source material colors in the inspector approximate the studio view.

## Edit and verify

`scenery.blend` is the editable source. Keep the local origin and the `units` property on each object. Keep face roles and vertex order on the atlas-driven surfaces. The default command bakes the current Blender file to `lib/fly/scenery-meshes.mjs`. Appending `-- --rebuild` regenerates the optimized scene from the original MCP `blockout.blend` study and replaces hand edits to the optimized file. Use Blender MCP `export_glb` on the optimized source to refresh `export/scenery.glb`.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.0\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python art/scenery/build.py
node scripts/verify-scenery-kit.mjs
node art/scenery/inspect.mjs
```

Open `.graphics-review/asset-pass/index.html` for the offline Three.js inspector of all 17 meshes. The player never downloads this file. Use the arrow keys or drag to rotate, and toggle the wireframe to check topology. The original Skyloom models are MIT licensed. The scanned foliage remains in the existing credited atlas.

## Shared optimizations

- The existing building partition can reject off-camera regions while fine details remain visible. The outer parapet still casts shadows. Its inner return follows the existing subpixel ledge rule. Wall repair skips horizontal and nonvertical triangles before constructing identifiers. Mapped roofs, weather, the graphics governor and flight controls retain their existing responsibilities.
- Traffic preserves indexed source geometry through its navigation-light merge. Loading the nine shipped traffic GLBs in Node used 1,292,686 bytes of vertex and index arrays, down from 1,585,740. Replaying every indexed corner against the original loader found no position, light, color or normal component differences above 0.000016.
- Signed normalized 16-bit normals halve that attribute's storage for owned static meshes. All 29 live aircraft families at three detail levels saved 2,452,674 bytes across the 87 test builds. The game loads only the selected subset. Previously authored landmarks, airports, lounge batches and private player livery and control geometry use the same packing. Shared player GLTF sources, skins and morphs stay intact. Airport ground uses signed bytes for the constant up normal, plus 16-bit indices where safe.
- These are geometry and buffer measurements. They exclude driver conversion, streaming, post-processing, draw submission, the cloud pass, simulation and traffic updates. Terrain, ocean and clouds still use their existing procedural renderers. The existing Enhanced Satellite setting `SCENERY_FORMS` selects the new parcel, tree, rock and street forms. The bridge and airport changes and buffer packing are independent of that setting.

## Flight verification

The control used the preceding urban-kit production build based on `6770935`. The candidate includes the intervening default-off Urban Detail integration on `565c7d60`. Both flights used Enhanced Satellite on Windows, Chrome with the RTX 5080 via D3D11, 1440 × 900, High, fixed weather, prop aircraft and outside camera. Both used the same route-specific sun, airspeed and turn, the governor held, and an empty traffic feed. The review waited for real imagery, buildings, terrain and clouds, captured a frame, then recorded 11 seconds parked and 24 seconds flying. Aircraft traffic costs were tested separately in Node.

| Moving run | FPS | p50 ms | p95 ms | p99 ms | Worst ms | Median draws | Median triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Midtown, earlier control | 68.46 | 13.3 | 26.2 | 41.0 | 73.9 | 324 | 2,731,016 |
| Midtown, expanded | 45.57 | 19.4 | 45.0 | 61.4 | 86.9 | 321 | 2,497,282 |
| Midtown, adjacent control | 47.26 | 18.7 | 38.6 | 56.4 | 78.5 | 325 | 2,755,122 |
| Alum Creek, earlier control | 61.46 | 15.4 | 25.0 | 39.9 | 66.9 | 311 | 1,159,348 |
| Alum Creek, expanded | 45.45 | 20.4 | 30.7 | 65.0 | 82.7 | 309 | 1,049,606 |
| Alum Creek, adjacent control | 45.59 | 20.4 | 31.0 | 60.9 | 85.8 | 313 | 1,143,213 |
| Midtown, counters disabled, control | 46.05 | 19.4 | 37.9 | 59.6 | 86.8 | 323 | 2,738,108 |
| Midtown, counters disabled, expanded | 47.23 | 18.6 | 44.1 | 57.3 | 87.1 | 321 | 2,515,595 |

The earlier controls ran before the rebuild. The same control slowed substantially later in the session. The adjacent comparisons used the candidate first and the control second. They show 9.4% fewer submitted triangles in Midtown and 8.2% fewer in Ohio, including shadow work. All four runs started with the same 16 building tiles and the same building counts per route. Midtown ended with 18 candidate and 19 control tiles, Ohio with 18 on both. This is a live streaming comparison. These results do not establish an FPS improvement, a sustained 60 FPS, driver memory savings or physical iPhone behavior.

The final Midtown pair reversed the order and disabled the per-draw diagnostics. Both ended with 19 tiles. Median frame time improved by 0.8 ms and p95 increased by 6.2 ms. The same direction of change at p95 appeared with diagnostics on. Further profiling should measure CPU submission, GPU times and tile arrivals during those long frames before increasing scene complexity.

For a local comparison, use the commands in [the urban review](../urban-kit/README.md) on each build with distinct labels. Set `FLY_CLEAN_TIMING=1` to skip the extra per-draw browser diagnostics. The original runs and screenshots are under `.graphics-review/flight-throughput/assets-*`.

### Checks

The production build passed on retry with a Next.js security warning. Gameplay passed 16/16, shaders 18/18 with installed Chromium, world 29/31 and source 3/5. The four failures match the baseline described in the urban review. The kit checks, airport set, airport lounge, lounge gallery, airfield ground, liveries, operator liveries, fleet airframes, aircraft realism, fleet fidelity, landmark details, parcel shadows, Earth scenery, Premium Earth and Urban Detail passed. A separate desktop Chrome run checked keyboard, pointer and emulated touch switches between pilot and chase views. A physical phone and long flights with real traffic remain untested.
