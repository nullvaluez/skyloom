# ONE WORLD: the world overhaul

Started 2026-12-11 at the owner's request: compare Skyloom with FableFlight
(`github.com/FableFlightTeam/FableFlight`, a native Rust + wgpu flight game),
find where we fall short, and overhaul the world's shading, composition,
lighting, meshing and procedural generation. This file is the plan, the
contracts between the four streams, and the record.

**Status:** IN PROGRESS on branch `phresh/exciting-lamport-v5tbdg`. Section 10
is the record and is filled in as waves land.

**Scope:** desktop High and Ultra in the Enhanced satellite style. Medium, Low,
phones and tablets keep the previous world.

**Switch:** `ONE_WORLD` (master) and one switch per stream: `OW_LIGHT`,
`OW_GROUND`, `OW_CITY`, `OW_FLORA`. `?flags=-ONE_WORLD` is the previous world
for one page load. `?flags=-OW_CITY` returns one stream to the previous world.

**What nothing here can tell you:** the cloud container has no GPU. Every image
in this pass was rendered in software (SwiftShader) at under 1 frame a second.
Stills show what a settled frame looks like. They say nothing about frame rate,
shimmer, popping or pacing. Those belong to the owner's RTX 5080. The reference
game could not be built or run here, so its side of the comparison is its source
code.

---

## 1. Why we lose

Four engineers each took one domain, read both codebases as they execute (not
as the docs describe them), and wrote a report. The reports are in
`.graphics-review/overhaul/reports/` (not committed). The findings agree on one
cause:

**We stack systems. The reference has one of each.**

| | FableFlight | Skyloom before this pass |
|---|---|---|
| Lighting | One function lights every surface (`shade_lit`). One exposure. | No single law. Hand-keyed fill, ambient and exposure on top of a physical atmosphere; per-family image-light weights (1.0 / 0.5 / 0.45 / 0.4); unlit roads; water with its own sun; exposure applied at eight or more sites. |
| Haze | One atmosphere law, applied once. | Four haze laws stacked (physical, "living air", world-end fade, a boundary layer about 11 times clear air). That is the white band at the horizon. |
| Terrain | Regular 65 x 65 grid per tile, continuous normals, lit by the real slope. | Decimated mesh with 45 to 489 m of height error at distance. The lighting normal is forced to straight up; relief is painted into the colour, clamped to 0.6 to 1.45. Mountains cannot shade. |
| Ground detail | Photo untouched. Near the camera, class-chosen scanned detail multiplies it. | Photo darkened 14% and saturated 27%, then four content-blind noise layers. Scan detail is about 7% luminance. Grass, wood, farm and scrub all map to one forest-floor scan. |
| Land classes | One 256 x 256 mask per terrain tile; coast fitted to the photo. | Three camera windows at 7, 59 and 117 m per texel. Water arrives as blocky blue patches. |
| Buildings | One system to 7.5 km. Every footprint gets a real roof. Roof colour and detail come from the photo. Dark glass. | Seven systems to 60 km, four data sources, three lighting models, six fade laws. Most houses get flat roofs (a pitched roof needs a 3 to 6 corner footprint and a place among 500 per tile). The wall colour is rewritten about five times; windows are 3 to 5 times too bright. |
| Trees | Placed where the photo shows a crown, tinted toward the photo. Real models within 120 m, one impostor atlas beyond. | Placed from a 2021 land-cover raster and fixed odds, so trees stand on lawns and bare lots. Far trees are stretched card clusters: a carpet of identical blobs over the photo's own forest. |
| Pipeline | One worker pool, one upload budget, a 67-line frame pacer. | About twelve workers that each fetch and decode the same map tiles, ten pacing layers, millions of main-thread ground queries. |
| Frame | Half-resolution clouds with temporal reuse, temporal anti-aliasing. | Full-resolution clouds (up to 96 steps), Ultra renders 3840 x 2160 then shrinks it, an ambient-occlusion pass that darkens sunlight, about 26 screen draws. |

The owner's own measurements say the frame is bound by the main thread, not the
GPU: 13.7 ms of CPU in the main pass at 1440p High with building shadows the
largest submission (`FLY_LOUNGE_COCKPITS_60FPS.md`), and 28 to 36 frames a
second over Manhattan on an RTX 5080 whatever the quality ladder sheds
(`LADDER_GAIN`, 2026-12-04).

Trees were also over-invested: four tree systems, one of them constructed and
downloading a 1.6 MB atlas that nothing draws, with 2.5 to 3 ms of main-thread
work in a streaming frame. In this pass trees get a small fixed budget and the
effort goes to light, ground and buildings.

---

## 2. What ONE WORLD is

Four streams. Each replaces a stack with one system, and each is a whole world
or nothing.

| Stream | Switch | Directory | Replaces on High / Ultra |
|---|---|---|---|
| LIGHT | `OW_LIGHT` | `lib/fly/light/` | Hemisphere and directional lights, the three-light shadow rig, the terrain shadow rig, the ambient-occlusion pass, three of four haze laws, per-surface exposure, the time-of-day grade, SMAA and Ultra supersampling |
| GROUND | `OW_GROUND` | `lib/fly/ground/` | The decimated terrain mesh, the seven-patch terrain material, the three class windows and their atlases, four noise layers, the water body |
| CITY | `OW_CITY` | `lib/fly/city/` | Near building ring, skyline ring, stand-ins, Horizon Fill, parcel homes, procedural monuments, the twelve-pass building material, two night-glow proxies |
| FLORA | `OW_FLORA` | `lib/fly/forest/` | Near crowns, far crown patches, the canopy ring of the vegetation engine, scrub scatter, the unused forest |
| pipeline | (no switch; runs while any stream is on) | `lib/fly/world/` | Per-engine workers, queues and budgets, for the ONE WORLD streams |

### 2.1 LIGHT: one law for every pixel

- **One light core.** One GLSL chunk and one uniform block, derived only from
  the atmosphere model we already own (`physSkyCpu()`), installed on every world
  material by `applyLightCore(material, kind)`. Sun times transmittance times
  shadow times cloud shadow; sky ambient times sky visibility; ground bounce.
  Foliage gets wrap and transmission. Water uses the same sun.
- **One shadow atlas** with three cascades (half-widths 260 / 1,500 / 8,500 m),
  texel-snapped, the outer two on alternate frames, fed by a caster registry in
  place of a scene walk per cascade.
- **One haze law**, applied once, with weather folded into the Mie density.
- **Exposure in one place**, in stops, then bloom, then AgX.
- **Clouds** at half resolution with temporal reuse and a cloud shadow map that
  surfaces and the cloud march both read.
- **Temporal anti-aliasing** with render scale inside a fixed-size canvas.
  SMAA and the 1.5 times supersample leave the path.

### 2.2 GROUND: the photo, lit by the real slope

- **Regular grid per tile** (64 cells near, 32 far) with continuous normals and
  skirts, built in a worker. The slope lights the ground. No relief is painted
  into colour.
- **One mask per terrain tile** (RGBA8, 256 x 256 near): water coverage, water
  kind and shore distance, ground class and polygon seed, direction. Roads are
  in it. The coast is fitted to the photo.
- **One ground material.** Photo untouched (16 times anisotropic) times a
  regional colour ratio; near the camera, class-chosen scan detail multiplies it
  as a ratio so the photo's mean colour survives; hex tiling, height blend.
- **Water** with depth and extinction, a shore, and the same sun as everything
  else.
- **The canopy surface.** Where the mask says wood, the ground shades as canopy
  beyond the tree reach, so forests continue without instanced trees.

### 2.3 CITY: one building system

- **One worker job per z14 tile** produces one interleaved vertex buffer and one
  index buffer with four runs (full, middle, fine, far), sorted by height class.
- **A grammar** ported from the reference: region, neighbourhood wealth, kind,
  facade type, and a roof as a height function over the footprint's oriented
  box. Any footprint gets its region's roof, with eaves.
- **Colour decided once**, in the worker: region palette and the photo under the
  roof. The shader multiplies the roof by the photo's own luminance so the roof
  seen from altitude is the photo, extruded.
- **One material.** Dark glass with a sky reflection, patterns that fade to
  their own average before they shimmer, front faces only.
- **One distance law.** Full detail dissolves into the building's own far
  version at 1.0 to 1.3 km, scaled up for tall buildings. Towers stay to the
  horizon through tall-only tiles.
- No statistical or guessed buildings anywhere. Beyond reach, the photo and the
  night lights carry the city.

### 2.4 FLORA: one small forest

- **Placement from the photo**: green, rough and dark means a crown. On lawn
  and crops a tree is placed only where the photo shows one.
- **Tint**: 55% species colour, 45% photo, clamped.
- **Models**: procedural lumpy crowns (about 300 triangles) within 150 to 200 m.
- **Impostors**: one hemi-octahedral atlas baked at boot, one draw, to 2.0 km
  (High) or 2.8 km (Ultra). Beyond that the ground's canopy surface takes over.
- **Budget**: 3 draws, 4 programs, under 0.3 ms of main thread in a normal
  frame. No undergrowth, no grass, no seasons in geometry. Trees are not a
  project after this pass.

### 2.5 Pipeline: one scheduler

`lib/fly/world/world-scheduler.js`: one worker pool with one bounded priority
queue (join, evict, cancel), one main-thread task list with one millisecond
allowance and one byte allowance per frame, and one readiness question.
`lib/fly/world/preset.js` is the one table of per-preset numbers.

---

## 3. Rules

1. **One reader.** The five flag blocks are read only in `lib/fly/one-world.js`.
   Call `oneWorldOn('city')` (latch and live style) or `oneWorldLatched('city')`.
   In `FlyScene.jsx` read the `oneWorld` object.
2. **No sub-switches, no new flag blocks.** A stream's numbers live in
   `lib/fly/<stream>/config.js`; shared budgets in `lib/fly/world/preset.js`.
   For a one-load owner tweak use the pin's extra keys through
   `oneWorldTune('light')`.
3. **The previous world must still stand.** With `ONE_WORLD` off (or on Medium,
   Low or a phone) the game is the game before this pass. Do not edit a legacy
   module's behaviour; branch around it at the mount or the call site. Deleting
   code that is dead on every path is welcome.
4. **Materials.** A world surface is a three `MeshStandardMaterial` (or
   Physical) with ONE `onBeforeCompile` of its own, then
   `applyLightCore(material, kind)`. It writes `diffuseColor`, `normal`,
   `roughnessFactor`, `metalnessFactor` and `totalEmissiveRadiance`. It adds no
   light, ambient, haze or exposure of its own, and bakes no lighting into
   albedo.
5. **The world bends.** Every world vertex goes through the world-bend registry
   (`lib/fly/toy-world/world-bend.js`). A new program key is added together with
   its prewarm entry.
6. **Workers.** ONE WORLD worker code runs in `lib/fly/world/world.worker.js`
   through the scheduler, registered in the stream's own file under
   `lib/fly/world/handlers/`. A worker reads no flag block and no pin: what is
   on arrives in the payload (`oneWorld: oneWorldRequest()`). The legacy
   `vector-tile.worker.js` and its `WORKER_PROTOCOL` do not change.
7. **Main thread.** A stream does its per-frame streaming work through
   `worldScheduler().post(...)` tasks. No private millisecond budget, no private
   queue. Heights, masks and placement are computed in workers.
8. **Assets.** Only licences we can ship (CC0 or our own). Record the source URL
   and licence of every downloaded file in the pack's manifest.
9. **Honest evidence.** A still is a software render: say so. Never report a
   frame rate from the container. When a check fails, record it failed.
10. **Seams.** A stream edits its own directory, its own handler file, its own
    section of `preset.js`, its own block in `FlyScene.jsx`
    (`OW <STREAM> mounts begin/end`), and the branch that retires the layers it
    replaces. Anything else shared is listed in section 5.

---

## 4. Contracts

### 4.1 LIGHT gives every stream

```js
import { applyLightCore, registerShadowCasters } from '@/lib/fly/light';
applyLightCore(material, kind);  // 'terrain' | 'built' | 'foliage' | 'prop' | 'water'
const h = registerShadowCasters(owner, objects, { maxCascade }); // h.update(objects), h.dispose()
```

- With `OW_LIGHT` off both calls fall back to the previous behaviour (three's
  lights; `castShadow = true`). A stream never tests `OW_LIGHT` itself.
- Optional fragment inputs the core reads when the material defines them before
  the lighting chunk: `float lcSkyVis` (0 to 1, occludes the sky term only).
- Shared uniforms the core publishes for surfaces that need them (local solar
  time for window occupancy, sun direction, night factor): exported from
  `lib/fly/light/uniforms.js` as `LIGHT_UNIFORMS`.
- Shadow policy: terrain into the far cascade; city full run in cascades 0 and
  1, far run of buildings 12 m and taller in cascade 2; trees in cascades 0 and
  1 only.
- LIGHT owns the pass list (`Effects.jsx`, `FlyEffectComposer.jsx`), the
  governor's first rungs (render scale and cloud quality before any tier step),
  and `wbBend` / `wbUnbend` GLSL plus previous-frame bend uniforms in
  world-bend for reprojection.

### 4.2 GROUND gives CITY and FLORA

- `lib/fly/ground/height.js`: `createHeightSampler()` (worker-safe, pure).
  `await sampler.tile(z, x, y)` returns `{ heightAt(u, v) }` in metres, from the
  same DEM source and interpolation as the drawn grid.
- `lib/fly/ground/mask.js`: the per-tile mask builder (worker-safe) and
  `groundClassAt(mask, u, v)`. Classes are `GROUND_CLASS` in
  `lib/fly/ground/index.js`. Mask layout: R water coverage; G water kind times
  64 plus shore distance; B ground class in the low nibble, polygon seed in the
  high nibble; A polygon direction (for paved: road class).
- `groundCanopyBand()`: the band over which the canopy surface fades in. FLORA
  dissolves trees over the same band.
- The main-thread `TerrainGroundQuery` keeps answering from the drawn mesh.
- GROUND calls `applyLightCore(material, 'terrain')` and registers terrain
  casters.

### 4.3 CITY gives

- To FLORA: a per-tile footprint raster (256 x 256, 1 bit) so trees keep off
  roofs. Until FLORA consumes it, FLORA rasterises the building layer itself.
- To GROUND / LIGHT: a per-tile building cover value, so far night glow hands
  over to real windows (cut-able).
- Per-vertex `skyVis` (canyon openness) into `lcSkyVis`.

### 4.4 FLORA gives

- `FOREST_BAND` in `lib/fly/forest/config.js`: where trees dissolve.
- Canopy `skyVis` (vertex occlusion near, an atlas channel far).

### 4.5 Pipeline

```js
import { worldScheduler } from '@/lib/fly/world/world-pump';
const s = worldScheduler();
const result = await s.request(key, kind, payload, { priority, transfer, meta }); // rejects WorldJobDropped when cancelled
s.post(key, { priority, estMs, bytes, run(budget) { ... return false to continue next frame } });
s.cancelWhere((key, kind, meta) => ...); s.reprioritize(score); s.ready(pred);
```

Priority is a number, lower is sooner: metres from the camera to the work, less
a bonus when in view. `scripts/verify-world-scheduler.mjs` is its gate.

---

## 5. Shared files

| File | Who may edit | How |
|---|---|---|
| `lib/fly/fly-constants.js` | each stream, one line | flip its own `OW_<STREAM>.enabled` to `true` when the stream stands |
| `lib/fly/world/preset.js` | each stream | its own section of each row |
| `lib/fly/world/handlers/<stream>.js` | that stream | its worker kinds |
| `lib/fly/world/world-scheduler.js`, `world-pump.js` | FLORA (pipeline owner), others by request in their ledger | keep `verify-world-scheduler` green |
| `components/fly/FlyScene.jsx` | each stream | its own `OW <STREAM> mounts` block, and `!oneWorld.<stream> &&` on the mounts it retires |
| `lib/fly/toy-world/world-bend.js` | each stream | append its registry key; LIGHT adds bend / unbend GLSL |
| `components/fly/Effects.jsx`, `FlyEffectComposer.jsx` | LIGHT | |
| `lib/fly/prewarm.js`, `measured-world-prewarm.js` | each stream | its own program keys |
| `components/fly/SatVegLayer.jsx` | CITY (parcel homes, house lights), FLORA (canopy) | each gates only its own mounts |
| `scripts/overhaul-capture.cjs` | each stream | may add poses and telemetry keys |

---

## 6. Rulings on the open questions

1. **Horizon Fill, the skyline ring, stand-ins and parcel homes leave the
   ONE WORLD path.** They were owner-requested (2026-11-23) and they remain in
   the previous world. In ONE WORLD the horizon is carried by far-only building
   tiles beyond full reach, tall-only tiles to 15 km (High) or 20 km (Ultra),
   the photo, and the night lights. Nothing is guessed. The owner can veto this
   by flying `?flags=-OW_CITY`.
2. **The terrain LOD law may change** on the ONE WORLD path (nearest-point
   distance, no penalty under the aircraft). The Owens draw gate certifies the
   previous world; the fleet pins ONE WORLD off.
3. **Poly Haven CC0 scans** may be downloaded and built into a detail pack
   offline. The container can reach them.
4. **Imagery stays raw**, times the regional colour ratio. No grade.
5. **Temporal anti-aliasing ships** with the stream, with SMAA as the fallback
   through `oneWorldTune('light').taa === false`. Ghosting and shimmer are owner
   checks.
6. **Image-based light stays for specular only.**
7. **Trees stop at 2.0 km (High) or 2.8 km (Ultra).** Season is tint only.
8. **Monument models** (the ten GLBs) stay and take the light core. Procedural
   monument archetypes leave the path.
9. **Night lights** stay in the composite this pass; the cover handover from
   CITY is cut-able.
10. **Bathymetry, real snow cover, interior mapping, procedural road markings
    and near tessellated relief** are cut-first items.
11. **Medium, Low and phones** are a later round. This pass does not delete
    what they still run.

Added after wave A (2026-12-11), from what its stills showed:

12. **Golden hour and dusk must be at least as rich as the shipped game's.**
    The law stays physical. One display-referred look stage is allowed, inside
    the single tone effect, keyed continuously on the true sun elevation and on
    nothing else: saturation, warmth and contrast as the sun goes low. Sky
    saturation above 1 is allowed there. No clock key, no per-material grade.
    The meter does not open a low sun up to daytime brightness.
13. **The world-end fade belongs to LIGHT on this path.** Its target is
    continuous with the sky radiance at the horizon in the same direction at
    every sun elevation. The strip where the ground ends is never brighter
    than the sky above it.
14. **Reflection belongs to the law.** Every surface reflects the sky by its
    roughness and specular colour and takes a sun highlight through the same
    shadow. Water and glass write roughness and a body colour and nothing
    else. No content shader carries a reflection or highlight of its own.
15. **Water colour comes from its place.** The body colour of a water body is
    the photo over that water, heavily low-passed, not one fixed deep colour.
    Depth scales with the size of the body. No ring, rim or disc on small
    water.
16. **Shadow casting has a budget:** at most +80 draw calls and +40%
    triangles over the same frame with shadows off, at every judge pose on
    High. Casters are merged or instanced per owner and cascade, culled
    against the cascade box, and the far cascade is reused while the sun and
    its box have not moved enough to matter.
17. **Terrain has a budget:** at most 2.5 times the shipped game's terrain
    triangles at every judge pose. Shading detail comes from per-tile normal
    maps at every drawn level; cells go where the silhouette needs them.

---

## 7. Budgets

`lib/fly/world/preset.js` is the table. The whole-frame targets, for the owner's
RTX 5080 at 2560 x 1440:

| | High | Ultra |
|---|---|---|
| Frame rate | 60 | 60 |
| Main thread per frame | 8 ms | 8 ms |
| GPU per frame | 12 ms | 14 ms |
| Draws, main pass | 260 | 300 |
| Triangles, main pass | 4.0 M | 6.0 M |
| Triangles, shadow passes | 1.0 M | 1.5 M |

These are targets. Nothing in the container can measure them.

---

## 8. Waves

| Wave | Who | What |
|---|---|---|
| W0 | orchestrator | Flag blocks, the reader, the scheduler and its gate, the preset table, contract surfaces, the `FlyScene` seam, the fleet pin, the capture and compare tools |
| A | LIGHT, GROUND (two engineers, own worktrees) | Sections 2.1 and 2.2 |
| checkpoint | orchestrator | Merge, before / after stills, gates, show the owner |
| B | CITY, FLORA (two engineers each in turn, then a verifier, own worktrees, on the merged tree) | Sections 2.3 and 2.4, pipeline hardening |
| A2 | LIGHT then GROUND (one engineer each, one worktree, both streams on) | What kept the two switches off after wave A: rulings 12 to 17 |
| checkpoint | orchestrator | Merge, stills, gates, show the owner |
| review | four reviewers, one per stream, each trying to break another's work | Findings, then fixes |
| close | orchestrator | Gate suite against the baseline, this record, commit and push |

---

## 9. How it is checked here

- **Stills:** `node scripts/overhaul-capture.cjs --label=<name> --url=http://localhost:<port> --shots=powell__noon,...`
  boots the real game against the live tile hosts in software WebGL, streams
  the world at a small size (streaming is paced per frame and a software frame
  is fill-bound), returns to 1280 x 720 and captures. About 2.5 minutes a pose.
  `--flags=-ONE_WORLD` is the baseline from the same tree. Each capture records
  draws, triangles, programs, textures and whether the world had settled.
- **Side by side:** `node scripts/overhaul-compare.cjs --a=baseline --b=<name>`.
- **One capture at a time.** The capture tool takes a machine-wide lock
  (software rendering uses every core, so two captures at once both miss
  settling). A second capture prints `WAIT` and starts when the first ends.
- **Node gates:** each stream adds gates for its pure code (worker outputs on
  fixtures, shader text against three's real chunks, budgets). They run in
  `npm run verify:beta` groups once listed.
- **Baseline gate suite** before this pass: 62 gates, 60 pass. The two that
  failed were `verify-true-areas.cjs` (wants the offline tile fixture) and
  `verify-true-earth-flags.mjs` (the `LADDER_GAIN` block was unread by the
  registry rule and missing from the device report; fixed in W0, now 12 of 12).

**Only the owner's machine can judge:** frame rate and frame time; shimmer on
facades, canopies and water in motion; temporal ghosting; LOD and arrival pops;
shadow swimming; the look at golden hour facing the sun.

---

## 10. Record

### W0 (2026-12-11)

- `ONE_WORLD` ships `enabled:true`; the four stream switches ship `false` until
  their stream stands.
- `lib/fly/one-world.js`: the reader. Table-tested in node: on only for desktop
  High / Ultra in Enhanced satellite; master off, Medium, a mobile class or
  another style give the all-off request `ow1-0`.
- `lib/fly/world/`: scheduler (31 checks in `scripts/verify-world-scheduler.mjs`),
  worker, handler files, preset table, pump. `WorldPump` mounts while any
  stream is on.
- `lib/fly/light/index.js`, `lib/fly/ground/index.js`: contract surfaces.
- `scripts/_boot.js` pins `ONE_WORLD` off for the harness fleet in both legs.
- `scripts/overhaul-capture.cjs`, `scripts/overhaul-compare.cjs`: stills.
- `verify-true-earth-flags`: 12 of 12 (was 10 of 12 before this pass).
- `verify-import-integrity`: 4 of 4.

### Wave A (2026-12-11): LIGHT and GROUND

Three engineers in turn on each stream (build, continue, verify), merged at
`a2347d7`. Both switches stay `false`: each verifier found its stream better
at some poses and not at all of them.

**LIGHT** (`lib/fly/light/`, `components/fly/light/OwLight.jsx`, 13 commits):
the lighting law on the physical atmosphere (sun, sky ambient, bounce), one
light core patched into every lit material (`applyLightCore`), a three-cascade
shadow atlas with a caster registry (`registerShadowCasters`), the cloud
layer's shadow on the sun, one aerial haze composite, one metered exposure,
one tone effect, TAA in place of SMAA, GPU timer queries. On the path the three
lights, the CSM rig, HDRGrade and the film grade are off. N8AO stays as a
stopgap until building programs carry `lcSkyVis`. Leaving Enhanced mid-session
gives the previous world back (the core is reversible; found and fixed by the
verifier). Gates: `verify-ow-light-{core,shadow,cloud,taa}.mjs`.

- Better than the shipped game at 6 of 11 poses (Powell, NYC street, Yosemite,
  Alps, Ohio low, Yosemite low): the white horizon band and the fog sheet are
  gone, lit and shadowed sides differ, cloud shadows lie on the ground.
- The same at 3 (NYC cruise noon, NYC harbour dusk, NYC street night), mixed
  at Powell golden hour, **worse at Rio golden hour**: pale sky, a beige-grey
  veil toward the sun, the meter opening 0.55 stops over noon.
- Cost: shadow caster proxies are one draw per mesh per cascade (443 calls at
  Yosemite low against 170).

**GROUND** (`lib/fly/ground/`, `components/fly/ground/GroundLayer.jsx`, worker
kinds in `lib/fly/world/handlers/ground.js`, 13 commits): a regular-grid
terrain built in the world worker from the Esri Terrain3D elevation (and the
showcase USGS packs), normals on one global lattice so tile edges agree,
per-tile shading normal maps, one mask per tile from the vector tiles (water
coverage, shore distance, ground class) with the coast fitted to the photo, one
ground material writing only surface terms (photo times the regional colour
ratio, class-chosen CC0 detail from an 11-layer Poly Haven pack built offline,
projected rock on steep faces), water with a body, a shore and filtered lattice
waves, the canopy surface with `groundCanopyBand()`, and a worker-safe height
sampler. Gates: `verify-ow-ground-{grid,mask,shader,compile,detail,coast,water}`.

- Better: El Capitan is lit granite with relief where the shipped game shows a
  white photo sheet; near domes; Alps relief; at ground level cars and lamp
  poles stand on the road instead of sinking into a decimated mesh.
- Worse: the far wall at Yosemite low (the coarse far grid smooths it below
  the steep threshold), inland water (a dark navy body with a pale ring), and
  thinner Alps valley mist (the far grid fills the valley floor by 148 m).
- Cost: 400 k to 570 k terrain triangles against 110 k to 180 k.
- Found on the way: with every stream off, this dev build's showcase elevation
  worker times out ("window is not defined"), so the shipped Yosemite draws on
  the fallback elevation, not the USGS pack.

**Both on** (`?flags=OW_LIGHT,OW_GROUND`, stills in `waveA-both/`): at noon the
two together are plainly better than the shipped game at Powell, Yosemite and
the Alps. Golden hour at Rio is paler than the shipped game, with a white mist
sheet over the city. Powell noon draws 444 calls and 2.51 M triangles against
258 and 0.71 M. Rulings 12 to 17 and wave A2 answer these.

