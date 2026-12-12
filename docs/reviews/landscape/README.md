# Skyloom scenery review

December 12, 2026 · Enhanced Satellite · [Open the comparison](index.html)

[Fly Yosemite](http://127.0.0.1:3864/?fly=yosemite&aircraft=f35&flags=RIDGE_FLOW,WOODLAND,CITY_CHARACTER&sunUtc=2026-07-26T19:00:00Z&weather=few) · [Fly Manhattan](http://127.0.0.1:3864/?fly=manhattan&aircraft=f35&flags=RIDGE_FLOW,WOODLAND,CITY_CHARACTER&sunUtc=2026-09-22T20:15:00Z&weather=few)

The comparison works offline from this folder. The flight links use the local production preview. The URL selects the region and aircraft. The gallery uses fixed camera positions within those regions. Rooted trees now load by default. Use `?flags=-TERRAIN_FOREST` for the earlier canopy. The three additional scenery switches still default to off.

## What to look for

- **Yosemite Valley** — Drag the divider all the way to the right, then back over the cliff. The old distant tree clusters sit horizontally on the rock. The new trees have individual roots. The spreading and thinning of the trees follows land cover, nearby trees and slope.
- **High Sierra** — Watch a ridge as the aircraft approaches it. Previously only the imagery blended in. Fine terrain now starts at the old surface and eases towards its own elevations over 250 ms. The screenshots show settled detail. The counters in [measurements.js](measurements.js) record the terrain transitions started during each flight.
- **Midtown** — Compare the setback on the dark foreground tower and the horizontal window bands on the tall buildings left of the aircraft. The roof, glass and masonry choices are stable across visits. The simulation still uses mapped heights.
- **Lower Manhattan** — Compare the waterfront roofline and the upper floors across the sunlit blocks. The new forms are procedural interpretations. Mapped parts and explicit material tags take priority.

## Recorded flights

The paired images are direct 1500 × 900 game screenshots. Chrome ran headless on the local RTX 5080 with ANGLE D3D11, High, device pixel ratio 1 and the external camera. The original production build was `jBf2X5uwtIU-emFUpyDv1` from the working directory before these edits, including its existing uncommitted changes. The preview was `jD3LsB7u-kua5yv0V3bFl`. Both used the live game with the same positions, headings, sun times, weather and held quality level. The packaging script checks the camera transforms. Live traffic, tile arrival, cloud detail and HUD markers can differ.

| View | Browser FPS | P95 frame interval | Mean triangles per frame | Draw calls per frame | Intervals over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yosemite Valley | 77.5 → 80.8 | 25.0 → 16.8 ms | 349,861 → 326,170 | 222 → 213 | 2 → 0 |
| High Sierra | 69.8 → 73.7 | 25.0 → 25.0 ms | 300,090 → 262,591 | 202 → 195 | 1 → 1 |
| Midtown | 44.7 → 55.4 | 33.4 → 33.3 ms | 3,858,720 → 2,341,034 | 316 → 285 | 8 → 4 |
| Lower Manhattan | 43.2 → 48.7 | 41.7 → 41.7 ms | 2,846,637 → 1,910,347 | 315 → 285 | 10 → 4 |

Each motion sample starts after the still capture. The test drives a straight path for 12 seconds at 135 m/s and counts browser animation callbacks and Three.js render submissions. The timing window contains no screenshot calls. FPS here measures callback cadence. It cannot measure physical display presentation, tearing or input latency. The two city runs cut submitted triangles by 39% and 33%. Their slowest 5% of frames still warrant attention.

The repeat used the intermediate production build `MIwm4tOC5XRcWog9emU7Z` with all three switches explicitly disabled for the control and the final preview for the candidate. Each run used a fresh browser. The viewer shows the repeat separately. The table below gives equal weight to each of the two runs on each side.

| View | Repeat FPS | Two-run mean FPS | Mean triangle reduction |
| --- | ---: | ---: | ---: |
| Yosemite Valley | 75.3 → 79.7 | 76.4 → 80.3 | 6.3% |
| High Sierra | 76.4 → 67.0 | 73.1 → 70.4 | 11.8% |
| Midtown | 48.2 → 49.5 | 46.4 → 52.4 | 39.1% |
| Lower Manhattan | 44.2 → 46.6 | 43.7 → 47.6 | 32.3% |

The high ridge gave a mixed result. Both runs submitted less geometry. The faster original run beat both previews, and average callback cadence fell by 3.8%. Measuring the CPU time spent on tree placement and incoming terrain together during sustained turns is the next performance check. These short runs cannot predict a long session.

In the two Yosemite stills, the original renderer had 128 of 1,883 sampled instance origins on very steep terrain, 48 over four metres above ground and 40 over four metres below it. The preview had zero in each category across 1,875 samples. The test evaluates the height gradient in both axes across a 24 m span and uses a grade above 1.4 for the cliff count. Categories can overlap. The old instances include aggregate patches and the new instances are individual trees. Sampling checks the placement of what the renderer draws. It does not establish an inventory of real trees.

## Implementation and remaining gaps

| URL switch | Change | Boundaries |
| --- | --- | --- |
| `RIDGE_FLOW` | Preserves more terrain detail at intermediate zooms. Each child vertex gets one vertical offset sampled from its parent's projected triangles, including an unfinished earlier blend. The existing imagery transition animates this offset. | Applies to eligible splits at parent zooms 8–15, up to 16,384 vertices across four children. Startup, teleports, merges and large splits can still change abruptly. Ground probes and collisions use the current physical mesh throughout. Overhead imagery still stretches on steep walls. |
| `WOODLAND` | Uses the current rooted forest renderer with continuous geographic species and growth variation, cover checks, a 4.6 m minimum stem separation within each tile, and local terrain lookups. A small terrain edit clears only affected groups of cached contacts when change data is available. | A map boundary can contain a closer pair. Land-cover errors and missing imagery still affect where trees appear. Distant silhouettes are camera-facing. Explicit `-TERRAIN_FOREST` disables the rooted renderer. |
| `CITY_CHARACTER` | Adds setbacks and upper-floor structures on suitable detailed footprints, six Manhattan glass colours, eight masonry colours and varied window spacing. Reduces subpixel trim, culls city blocks in smaller groups and reuses distant shadows and water reflections for short intervals. | Full building geometry needs the desktop High or Ultra world pass. Distinctive real buildings still need sourced shapes. Close shadows remain live. Projection changes, fast rotation and teleports invalidate reflection reuse. |

Aircraft handling and the roll controls are unchanged. The automatic Free Flight browser check completed a roll, switched cockpit views and recovered after collisions with Yosemite terrain and a Manhattan building. Owner playtesting on desktop and iPhone remains open.

## Reproduce locally

Start the preview in PowerShell at the repository root. Keep the server running while flying.

```powershell
$env:FLY_BUILD_DIR='.next-landscape-summit'
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3864
```

For a fresh comparison on one build, run these in another terminal. The two runs use separate browser sessions. The last line replaces this folder's screenshots and measurements with the new results.

```powershell
$env:MOTION='1'
$env:FLAGS='-TERRAIN_FOREST,-RIDGE_FLOW,-WOODLAND,-CITY_CHARACTER'
node scripts/review-landscape.cjs http://127.0.0.1:3864 control
$env:FLAGS='RIDGE_FLOW,WOODLAND,CITY_CHARACTER'
node scripts/review-landscape.cjs http://127.0.0.1:3864 candidate
node scripts/publish-landscape.cjs control candidate
```

The original, intermediate and repeat measurements live under the ignored `.graphics-review/landscape/` directory. The published gallery contains the original and final pairs. The dedicated tests are `node scripts/verify-landscape.mjs`, `node scripts/verify-terrain-forest.mjs`, `node scripts/verify-terrain-ground-query.mjs` and `node scripts/verify-lod-fade.mjs`. Run the interactive flight check with `FLY_URL` set to the Yosemite preview URL and `node scripts/verify-f35-flight.cjs`.
