# Skyloom handoff · From procedural buildings to Blender assets

**Next session goal** — Build and evaluate the first original modular rooftop asset for Manhattan. The Phase 1 code is on `main` behind the default-off `URBAN_DETAIL` switch. The owner requested this handoff for a new Blender session. No Blender kit has been built yet. Keep the experiment opt-in.

## Start the next session

> Follow the installed orca-skyloom skill. Read docs/reviews/urban-detail/HANDOFF.md and the linked review. Begin the Blender building asset pass in Manhattan. Astra owns all implementation, Blender MCP, modeling, UVs, material work, optimization, export and integration. Use exactly four supervised read-only Claude Opus 5.5 Extra High workers via Orca for reference, graphics budgets, flight behavior and QA. Workers must never operate Blender or generate assets. Show the first module in flight and compare it with the current procedural version. Preserve existing local work. Keep changes behind flags and wait for new approval before committing, pushing, enabling defaults or deploying.

1. Confirm the selected checkout and `main` tip with `git status --short --branch` and `git log -1 --oneline`. Read the applicable `AGENTS.md`, the current section of `TRUE_EARTH_PASS.md`, `FLY_BUILDING_REALISM.md`, `CREDITS.md` and the [Phase 1 measurements](README.md). Local photo, prewarm, scene, documentation and trailer edits predate this work. In particular, `satellite-architecture-material.js`, `sat-buildings/index.js` and `sat-buildings/emit.js` can still contain unstaged photo changes. Preserve them.
2. Verify the new session's model and worker receipts. The requested lead is GPT-6.3 Astra Max. The prior four workers finished their assignments. Start a fresh team for the new substantive task per the skill. Respect any later solo or read-only request.
3. Astra should personally call `skyloom-blender.inspect_scene` on the first task. The prior connection reported Blender 5.0.1, Z up, no source, no meshes and zero triangles. That was a health check only. Use an isolated background scene and separate staged `.blend`, preview and `.glb` outputs under the skill's staging root. Leave open sessions and source art untouched.

## First asset proposal

Start with a **Manhattan rooftop water tank** as a small test of silhouette, placement and performance. It has an existing procedural equivalent and can be evaluated from both above and below. This order is a recommendation. The owner has not selected a specific asset or approved a performance budget increase.

- Read `lib/fly/toy-world/worker/sat-buildings/roofs.js` around `pushWaterTank` and the `RS.mid` tank selection. Reuse its supported deck, dimensions, stable seed and eligibility tests. Replace one eligible tank in the test scene before widening coverage. Keep the procedural version for missing, distant and unsupported cases. Avoid drawing both at once.
- Use metres, a bottom-centre origin at the feet, a clear support frame, restrained wood and metal, a simple conical lid and bands that survive the flight camera. Inspect axis conversion from Blender Z-up to glTF Y-up, scale, normals, UVs, material slots, triangle count and exported bounds. Keep source and export separate. Re-import the actual export, preview it lit and inspect it in Skyloom. Record original authorship and licensing in `CREDITS.md` when adding assets.
- Evaluate one shared low-poly mesh or worker-baked vertex template before adding a new runtime loader. Keep asset downloads out of initial flight startup. Avoid separate scene nodes per tank. Preserve tile-local placement, terrain drape, floating origin, world curvature, visibility, fog, illumination, disposal and fallback when a tile leaves the ring.
- If the tank reads well at flight distance, consider a small set of HVAC units and screened mechanical penthouses. Then compare Paris dormers and Ohio roof details. Prioritize pieces that improve silhouette at ordinary flight heights. Keep roads, terrain, vegetation, water and aircraft out of this pass.

## Code map and constraints

| Location under `lib/fly/` | Responsibility |
|---|---|
| `fly-constants.js`, `world-pass.js`, `device-report.js` | One-load flag, tier eligibility, worker request key and diagnostics. |
| `toy-world/worker/sat-buildings/index.js` | Mapped parts first, tower setbacks, district roof budget, equipment selection and colour-only trim. |
| `toy-world/worker/sat-buildings/admission.js` and `emit.js` | Detailed subset, balconies, compaction, quantized attributes, run anchors and 4 × 4 visibility ordering. |
| `toy-world/worker/photo-roof-plant.js` and `toy-world/worker/sat-buildings/roofs.js` | Supported deck checks and existing procedural equipment. |
| `toy-world/sat-building-engine.js`, `architecture-draw-range.js` | Streaming, drape, contact columns, frustum selection, shadow ranges and trim retirement. |
| `satellite-architecture-material.js`, `district-light.js` | Building shader key, filtered bays, recessed rooms, glass, night lamps and distance fades. |

Desktop Enhanced Satellite High and Ultra are the test path. Keep Medium and phones on the existing fallback. World Truth roofs and World Look structures with colour authority must be enabled. Leave the separate Photo Surfaces and Scenery Depth experiments off. The current caps per tile are 4,200 additional roof-profile and dormer triangles, four additional equipment banks and 64 balcony decks. Share these limits across the tile. Keep the shadow-body boundary and packed layouts intact.

## Acceptance and open risks

- Compare stock, procedural Urban Detail and the new module using the same camera, route, weather, sun, preset, FOV and warm-up. Start with Manhattan, then Gahanna and Paris. Use [the route table and capture commands](README.md) and `node --no-warnings scripts/verify-urban-detail.mjs`. Inspect near, mid and distant transitions, a street-level hold, night lighting, tile reload and a low approach. Check placement, clipping, double rendering, shadow cost and contact behavior.
- Log frame-time percentiles, longest stalls, draws, triangles, GPU timing, startup, primary mesh bytes and additional requests. Phase 1 reduced that buffer measure 23–42% across the three locations. FPS changed direction with test order. The 60 FPS target, loading parity and physical iPhone Safari acceptance are still open. Budget against a fresh local baseline.
- Check the overly blue close glass and darker left tower in the night pair. The original map data has not been independently surveyed. The worker fixtures preserved wall feet and anchors, but roof fittings can affect collision column dimensions. The review lists four unresolved source/world checks and the Next.js advisory.
- The previous local preview used ports 3920 for the game and 3919 for the comparison viewer. Check availability before reuse. On the original machine the offline archive is `.graphics-review/urban-15/Skyloom-Buildings-Review.zip`. Extract it and open `index.html`. Local captures, build outputs and the archive are excluded from the source commit.
