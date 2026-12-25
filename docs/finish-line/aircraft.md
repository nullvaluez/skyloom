# AIRCRAFT: airframes, traffic, and what they do to the air

Owner of this document and of the build: the AIRCRAFT lead. Paths are relative to the repo. "Spike" means `audit/aircraft/` (scripts and `work/` renders).

## 0. Verdict

The fleet is the most dated thing on screen and cannot be tuned into shape. Every hero is one mesh under 18,000 triangles and 650 KB with **no textures and no UVs**; the build script forbids more. Replace all player airframes with ones built from sections in Blender and painted per texel in code. The spike proves it: the Vector now has a chined blended body, raked intakes, doors cut out of the finished skin, real nozzles and a 4K paint job, built by scripts in **3.6 minutes** on the CPU. Look at these first:

- `aircraft/compare.png`: shipped and new, side by side
- `aircraft/work/final-chase.png`: the view a player has nearly all the time
- `aircraft/work/final-rear.png`, `final-front.png`, `final-intake.png`

The new pictures are offline Cycles renders in Blender's light, not the game: they prove shape, structure and paint. How it looks in the engine is what M1 has to show.

Honest count: **nine** aircraft to hero quality in the build (five must, four should). The other four go through the same pipeline if time allows. Effects are replaced by volumes that follow the flight state. Traffic keeps its geometry and gets a surface.

## 1. What the player sees today

| Frame | What is wrong |
|---|---|
| `fleet/hangar-fighter` | A balloon with a point. The wing is a flat board laid on the body, the intake an open pipe with a grey ball in it, the gear three 3 m stilts, the canopy a soap dish. No surface at all: a few ring lines on a gradient. |
| `fleet/hangar-military`, `-warbird-jet`, `-f35` | The same balloon with other fins. The F-35A is not an F-35: no chine, a box for an intake, no weapon-bay volume. |
| `fleet/hangar-warbird-prop` | A Mustang with tall straight legs in the wrong place, no wheel wells, no belly scoop shape, a propeller of flat strips. |
| `fleet/hangar-airliner`, `-cargo`, `-c17`, `-bizjet` | Engines hang on blue slabs, not pylons. The 747's upper deck is a bulge. Windows are black stickers. |
| `fleet/photo-*` (all 13) | The worst one. The shaded side of **every** aircraft is near black: the Vector's flank measures RGB (6, 18, 36) against haze at (172, 176, 170). It reads as a cut-out. In four of them (airliner, c17, cargo, concorde) the camera starts inside the wing: `PHOTO.startDistM` ignores size (`lib/fly/photo-camera.js:39,50`). |
| `fleet/outside-*` | In chase the aircraft is a dark toy even at noon with the sun behind the camera. Dashed black seams crawl on the wings. |
| `world/nycown__golden`, `wide/nycown__golden` | The hull is a flat, saturated blue, as if painted blue, while the whole city behind it is amber. Over Rio it is cream. It never belongs to the light around it. Fins are cardboard, wing markings are black smudges. |
| every sky | Contrails are straight, even white bars with blunt ends, like scratches on the glass. One in `outside-military` crosses a cumulus that should hide it. |
| boost | The flame is two crossed cards and a disc. From any angle but dead astern the cards show. |
| nav lights | Coloured balls 30 px wide in daylight (`photo-fighter`, green). |

What already works: live traffic. 29 families with true dimensions, winglets, flaps, gear, operator liveries (`lib/fly/fleet-types.js`, `live-aircraft-geometry.js`). The condensation physics in `lib/fly/vapor-fx.js:86-240` and the contrail formation law in `lib/fly/sky-trails.js:49` are right and stay.

## 2. Why

1. **The asset cap.** `scripts/build-fleet-fidelity.mjs:307` refuses more than 18,000 triangles or 650 KB. All 13 `player-*-hero-v5.glb` hold POSITION, NORMAL, COLOR_0, zero images, zero UVs, 9,000 to 18,000 triangles. Panel lines are procedural stripes on plane families (`lib/fly/airframe-detail.js:193`), so they cannot follow doors, chines or hinge lines, and they alias.
2. **Shapes from primitives.** Bodies are circles along a line, wings are boxes with a taper, gear is `CylinderGeometry` and `BoxGeometry` (`lib/fly/fleet-gear.mjs:23-49`), with leg length set by `clearance` 3 m for a 20 m fighter (`lib/fly/operations-profiles.js:4`).
3. **The black side** (corrected during M1). My audit simulated the `PHOTO_LIGHT` path, which ships **off**, so its numbers did not describe the game. Tested since in the exact baseline pose: occlusion off, metering, and the hull's probe at double strength each change the flank by a few code values at most. None of them is the cause. IMAGE found it: ambient light on lit materials is several times too weak, and the grade pushes shade to navy. IMAGE's `flyAmbient` repairs it for every material. What stays true on my side: the "pearl" paint has a baked albedo of 0.26 / 0.32 / 0.34 instead of about 0.55, with metalness 0.2. New models: albedo .45 to .6, metalness under .1, and my bounce term only while `FLY_IMAGE` is undefined.
4. **Effects are cards.** Exhaust: two crossed quads a nozzle (`lib/fly/aircraft-presentation.js:47`). Heat: two screen-space corridors only while boosting (`lib/fly/exhaust-heat.js`). Vapour: shells offset a few centimetres from the skin (`vapor-fx.js:375,428`). Trails: ribbons whose cloud test is a fraction of one 22 km slab march (`lib/fly/overlay-gate.js`).
5. **Six places load the model** (`PlayerPlane.jsx:259`, `HangarScene.jsx:32`, `GroundHangar.jsx:127`, `AdventureExperience.jsx:149`, `ModelTurntable.jsx:69`, `FlyMode.jsx:249`) through one resolver (`cinematic-earth.js:46`), and three layers repaint the material at run time (`gradeHullMaterial` at `PlayerPlane.jsx:171`, `applyFleetLivery`, `living-airframe`).

## 3. What the spike proved

| Question | Answer (measured on this machine, 4 threads) |
|---|---|
| Can code alone model a formidable jet? | Yes. 268,000 triangles from 20 section curves of 4 to 14 points each, plus three wings. Build 3 s, occlusion bake 17 s. |
| High-to-low baking? | Not needed. The painter knows every texel's position on the airframe in metres, so frames, ribs, doors, rivets, grime, heat and stencils are evaluated exactly, at physical width, with analytic coverage. No bake artefacts, no cage. |
| Speed | UV rasteriser in numpy: a 4096 G-buffer in **6 s** (Cycles took minutes per attribute). Paint 195 s, of which 100 s is noise I will compute at half size. |
| Texel density | 159 px/m on a 20 m fighter with every island unique. Chase needs 40 to 60, the hangar 70, a close-up 300. Beyond 2 m stencils soften: a tiled detail map covers skin grain, not lettering. |
| Mesh download | meshopt, 16 bytes a vertex: 0.69 MB at 117,000 triangles, 1.2 MB at 268,000. |
| Texture download | WebP at 4096: colour 0.36, occlusion/roughness/metal 0.40, normal 0.23, livery roles 0.07: **1.1 MB**. At 2048: 0.42 MB. |
| Encode to BC7/BC5 on arrival | with the shared `bcn.js`: 1.7 s for a 4096 colour map, 0.75 s for a normal; 0.48 s and 0.23 s at 2048. So the 2048 set is shown first. |

What it did not prove: likeness to a real type (the main risk, section 12), and the picture in the engine.

Defects still in the spike, to finish in M1: a step where the leading-edge extension meets the wing root and a small ripple above the intake (`final-intake.png`); the fan face reads black; stencils and door edges soften inside 2 m; plain inner faces on the gear doors; placeholder pilot and seat; no speedbrake; the canopy rail is a bare strip. `work/g_*.npy` (520 MB, the abandoned Cycles bake) is obsolete and can go.

Lessons already built in: mesh columns must follow creases (`vector_shape.sheet(foot=…)`) or highlights ripple; doors must be **cut from the finished skin** (`cut_convex`, `hinged`, `well`), so closed doors are flush and painted through; relief must be about three times life to read.

## 4. How others do it, and what I take

- **Microsoft Flight Simulator 2024** maps a small or medium aircraft's whole length on one sheet and spends decals and detail maps on the rest; budget for LOD0 up to 250,000 vertices, 65 materials ([airframe textures](https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/aircraft/airframe/airframe-textures-and-materials/index.md), [general principles](https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/aircraft/aircraft-modeling-general-principles/index.md)). I take: one uniform atlas, detail tile, LODs by screen size. I do not take 65 materials: three draws.
- **Ace Combat 8**: sunlight moving on the canopy, contrails and exhaust as the speed and weight cues ([interview](https://geekculture.co/ace-combat-8-wings-of-theve-interview/)). I take: glass that catches the sun, and vapour that answers the stick within 0.1 s.
- **Shock cells**: first cell length `L = 1.306 D sqrt(Mj² − 1)` (the textbook Prandtl-Pack result; I have not opened a primary source for the constant).
- **Contrails**: Schmidt-Appleman formation as shipped; width by diffusion, `W = 2 sqrt(2 (σ0² + 2 D t))`, D = 15 m²/s.
- **Moving parts in one draw**: the project's own traffic shader indexes a part table per vertex (`fleet-material.js` VERT_PART). I use the same idea for the hero.

## 5. The design

### 5.1 Airframe pipeline: `art/finish/aircraft/`

Moves the spike into a library and one script an aircraft.

```
lib/airlib.py     Prof (faired profiles), smax/smin, 64A and 4-digit sections, Patch, Foil (cropped tips), fillet, tube, lathe
lib/skin.py       Tri, trim, cut_convex, walls, hinged, well, sheet (columns follow creases), pack (islands in metres)
lib/parts.py      petal nozzle, duct + lip + fan, wheel, oleo, scissors, bogie, canopy + rail, seat + pilot, blade, propeller
lib/tube.py       airliner kit: stations → superellipse body, wing-body fairing, nacelle, pylon, T or low tail, windows, doors
lib/uvraster.py   texel → triangle, barycentrics; dilate; 3-D value noise
lib/painter.py    line, frames, strings, door, stamp, paint(role), wear, heat, relief; half-size noise (target 60 s)
lib/blender.py    parts → objects, per-vertex occlusion (Cycles, vertex target, 48 samples), review renders
aircraft/<slug>.py   tables, parts, paint calls; 250 to 350 lines each
pack.mjs          raw.glb → <slug>.glb (LODs, part ids, quantise, meshopt); textures through scripts/finish/pack-textures.mjs
verify.mjs        the gates in section 13
build.sh <slug>   all of it
```

### 5.2 The asset: `public/finish/aircraft/<slug>/`

**`<slug>.glb`** (EXT_meshopt_compression, KHR_mesh_quantization), three meshes, one draw each:

| Mesh | Attributes | Content |
|---|---|---|
| `skin` | POSITION i16n, NORMAL i8n, TEXCOORD_0 u16n, `_PART` u8 | everything painted: body, wings, controls, door skins |
| `hard` | POSITION, NORMAL, `_PART` u8, `_MAT` u8, `_AO` u8n | gear, wells, nozzles, ducts, fan, cockpit, probes; palette of 32 materials |
| `glass` | POSITION, NORMAL, `_PART` | canopy, windows, lamps |

three's loader lower-cases custom attributes: they arrive as `_part`, `_mat`, `_ao`.

Each index buffer holds LOD0 then LOD1. LOD1 (18,000 triangles or fewer) is what shadow maps draw: `onBeforeShadow` sets `drawRange` to LOD1, `onAfterShadow` restores it. No extra mesh, no extra draw.

**`<slug>.json`** (manifest): `length, span, height, clearance`; `parts[]: {name, parent, pivot, axis, drive, range, travel}` (at most 48); `palette[32]: [r,g,b,rough,metal,emit]`; `engines[]: {pos, dir, radius, type}`; `tips`, `lights`, `strips`, `eye`, `gear {mounts, points, wheelRadius, noseWheelRadius}`; `house {hull, trim, accent}`; `field` (vapour map bounds); `groups {canopy, cockpit}`.

**`skin-2k/`, `skin-4k/`**: texture packs, `array: false`, `wrap: clamp`:

| Map | Kind | Channels |
|---|---|---|
| `col` | color, alpha | paint **detail**, not colour: what panels, grime, wear and stencils do to the paint, 1.0 stored as .5 linear; A = trim role |
| `orm` | data | R occlusion, G roughness, B metal, A = accent role |
| `nrm` | normal | xy, BC5. three r185 rebuilds z itself (`USE_PACKED_NORMALMAP`) |

**`field.png`** 256x128 (one wing, mirrored): R height of the upper surface, G chord fraction, B suction weight, A coverage. Baked from the same shape functions.

Budget an aircraft: GLB 1.2 MB or less, textures 2 MB or less, **3.5 MB typical, 6 MB hard limit**. Video memory 64 MB at 4096 (three maps of 21.3 MB), 16 MB while on 2048. Only the flown aircraft and the one in the hangar are loaded. Large aircraft share islands left and right except where there is lettering; a 747 then gets about 55 to 75 px/m, and chase shows it at 14.

### 5.3 Run time: `lib/fly/finish/aircraft/`

- `manifest.js`: table of 13, `aircraftFacts(id)`, `heroGear(id)`, `preloadHero(id)`. For an aircraft without a new model my `World` mount renders today's `PlayerPlane` inside its own group (bounce term added in `photo-aircraft.js`), so every milestone works. SCREENS' seam at `PlayerPlane.jsx:129` still matters for those.
- `hero.js`: `loadHero(id, gl)` returns a counted, shared asset (GLB through three's `GLTFLoader` with `MeshoptDecoder`; 2K pack, then 4K). `class HeroRig { object, update(state, dt), setLivery(key), setWipe(t), dispose() }`.
- `hero-rig.js`: `rigState(flight, out, dt)` turns the flight into actuator positions with real rates (ailerons and tail 80°/s, flaps 8°/s, speedbrake 40°/s, petals 1.2 s, gear 5.5 s: doors 0 to .22, legs .18 to .82, small doors shut .85 to 1). Then 48 matrices: `parent · T(pivot) · R(axis, k·range) · T(−pivot) · T(travel·k)`. Allocation-free.
- `hero-material.js`: `MeshPhysicalMaterial` with one patch:
  ```glsl
  attribute float _part; uniform mat4 uPart[48]; uniform vec2 uNozzle;      // open 0..1, heat 0..1
  // beginnormal: objectNormal = mat3(uPart[int(_part+.5)]) * objectNormal;   begin: transformed = (uPart[..]*vec4(transformed,1.)).xyz;
  // livery, instead of map_fragment. t = col.a, a = orm.a; the house colours are just the first livery
  vec3 paint = mix(mix(uPaint[0],uPaint[1],t),uPaint[2],a);                  // hull, trim, accent (wipe: mix of two sets)
  diffuseColor.rgb = col.rgb * 2. * mix(paint, uBareMetal, metal);           // no division, so dark trim stays clean
  // detail tile under 25 m: vUv * atlasMetres * .5
  // hero bounce, after lights_fragment_end:
  reflectedLight.indirectDiffuse += mix(uBounce[1],uBounce[0],Nw.y*.5+.5) * BRDF_Lambert(diffuseColor.rgb) * ao;
  ```
  Existing patterns (`livery-paint.js` tactical, camo, airline, splinter, sport) feed `uPaint`, so every earned livery keeps working. White marks on the fins take the hull role, so they follow the livery too. The spike's atlas still holds absolute colours; the painter divides by the role colour before writing. Clearcoat .30 / .18 on paint; metal keeps none. Samplers: 3 maps, 1 detail, 1 environment, 3 or 4 shadow: 9.
  Glass: premultiplied single draw: reflection plus sun glint as colour, `1 − tint` as alpha.
- `hero-light.js`: `uBounce` on the CPU: raise shaded irradiance to at least `k·E_sun` with k = .17 by day (2.5 stops), .22 at low sun, coloured by the probe's cloud and ground means; at night a floor from moon and city glow so the shape never leaves the sky.
- `components/fly/finish/aircraft/HeroAircraft.jsx`: the component SCREENS asked for: `<HeroAircraft id livery gear canopy lights env={{texture,intensity,sun}} onReady/>`. `mounts.jsx` `World` = flying hero (pose through `poseAircraftRig`, `registerCameraModel`, `flight.aircraftVisual`), `Root` = effects.

Moving parts on fighters: ailerons, flaperons, slats, tail, rudders, speedbrake (both rudders out plus spine panel), petals, gear with doors, canopy, fan. Airliners: slats, Fowler flaps, spoilers, reversers, bogies.

### 5.4 The fleet

Real types are modelled from published dimensions, then checked against ratios, not impressions (section 13). No national insignia or airline names on player aircraft.

| # | id, name | Kit | Dimensions and source | Class |
|---|---|---|---|---|
| 1 | fighter, **Vector** | fighter | 20.0 x 14.0 m, fictional; `aircraft/vector_shape.py` | must (done to 80 %) |
| 2 | f35, **F-35A** | fighter, one engine | 15.7 x 10.7 x 4.38 m, wing 42.7 m², tail span 6.86 m: [Lockheed fast facts](https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/documents/F-35/F35FastFacts5_2020.pdf), [USAF](https://www.af.mil/About-Us/Fact-Sheets/Display/Article/478441/f-35a-lightning-ii/). Bump intakes, 25° fins, saw-tooth nozzle, forward-hinged canopy | must |
| 3 | warbird-prop, **Mustang** | prop | P-51D 9.83 x 11.28 m, 21.8 m², propeller 3.40 m, NAA/NACA 45-100 section: [Smithsonian](https://www.si.edu/object/north-american-p-51d-30-na-mustang%3Anasm_A19600300000), [Virginia Tech](https://archive.aoe.vt.edu/mason/Mason_f/P51DMustang.pdf). Fuselage stations not found yet | must |
| 4 | cargo, **Leviathan** | tube | 747-400F, 70.7 x 64.4 m: [Boeing D6-58326-1 Rev F](https://www.boeing.com/content/dam/boeing/boeingdotcom/commercial/airports/acaps/747-400_Rev_F.pdf) section 2; `fleet-types.js` b747 | must |
| 5 | military, **Talon** | fighter | 17 x 13.6 m, fictional: heavy twin, tandem intakes under a broad flat back, square nozzles | must |
| 6 | c17, **C-17** | tube, high wing | 53.0 x 51.75 m: [USAF](https://www.af.mil/About-Us/Fact-Sheets/Display/Article/1529726/c-17-globemaster-iii); height 16.79 m and sections from `fleet-types.js` c17 (body diameter to verify) | should |
| 7 | airliner, **Stratoliner** | tube | 57 x 59 m, 787-8 class; `fleet-types.js` b787, raked tips | should |
| 8 | concorde, **Concorde** | tube body + deck sheet wing | 25.56 m span, root chord 27.66 m, body 2.88 m wide: [Heritage Concorde](https://heritageconcorde.com/airframe-dimensions). Length 61.66 m in the game; the site lists 62.10 m for production aircraft: check | should |
| 9 | flying-wing, **Umbra** | deck sheets only | 18 x 44 m, fictional | should |
| 10 to 13 | Skylark, Meridian, Dart, Whisper | prop, tube, fighter, foil | present lengths and spans | could |

Shared parts: the deck-sheet and trunk code serves 1, 2, 5, 8, 9 and Dart; the tube kit serves 4, 6, 7, 8 and Meridian; gear, wheels, doors, seat and pilot serve all.

**Rule**: a new aircraft replaces the old one only when it beats it in all four review views. No half-finished type ships.

### 5.5 Engines: `plume.js`

One draw for all engines: a 20-sided open tube a nozzle, ray-marched 20 steps in nozzle space (z along the jet, metres), jittered by the frame index, additive over depth.

```
NPR = p0/p∞ from Mach and altitude (3 to 6);  Mj² = 6.667·(NPR^.2308 − 1), hot gas γ 1.30;  L = 1.306·D·sqrt(Mj²−1)
core radius  rc(z) = R(.93 + .10 cos(2πz/L) e^(−z/5L));   shear layer grows .11 per radius
Mach disks   Σ exp(−((z/L−k−.5)/.13)²) exp(−(r/.42rc)²) .74^k      white-gold
oblique shocks between them, .35 of that, orange;   body blue-violet;   edge deep orange, breaking up with fbm at jet speed
length 7 R dry, 26 R wet
```
Reheat lights in five rings over .35 s with one bright pulse. Petals open. Duct, flameholder and petals glow by blackbody ramp with a 6 s cool-down (`uNozzle.y`, `hard` emissive). In daylight the flame is faint and the diamonds show; at dusk it blooms. Dry thrust: heat haze only, plus thin smoke on Concorde and the Mustang's start-up.

**Heat haze**: `heat.js` exports uniforms and `vec2 finishHeat(vec2 uv, float distM)` for IMAGE's composite: up to 4 tapered capsules in screen space, always on with thrust, 3 px at most at 1440 lines, never on nearer pixels.

### 5.6 Air: `vapor.js`

Keep the physics (`vaporTargets`, `airMoisture`, `isaAir`), fed by FLIGHT's real load, angle of attack, Mach and humidity. Replace the pictures:

- **Wing and LEX vapour**: a box over both wings, 14 steps. Height over the skin and chord come from `field.png`; density `B · smoothstep(onset, full, S) · exp(−(h/h0)²) · noise`, plus two LEX vortex cores that lift off, wander and burst aft at high angle of attack. Attack .07 s, release .22 s.
- **Transonic cone**: a shell round the body whose shock moves aft from .5 L at M .93 to .75 L at M 1.02: soft front, crisp rear face, a small one at the canopy. Passing M 1 in moist air it flashes once and tears off: the boom moment, with FLIGHT's sound and camera.
- **Tip vortices**: one ribbon pair, 2 x 96 points, .12 m growing to .45 m, twisting; .8 s in dry air, 6 s in moist.
- Light: sun transmittance through the volume (2 taps), forward scatter (g .6), bounce as on the hero. White, never grey smoke.

### 5.7 Trails: `trails.js` (from `fleet-trails.js`, same feed and GPU ring)

Keep formation, wind drift, vortex merging, persistence by level. Change the picture: 1.2 wingspans of clear air behind the engine; diffusion width; edges broken by noise into puffs, then curtains; density and self-shadow across the width from the sun direction; ends that thin over 4 km instead of stopping; occlusion by SKY's transmittance to the trail's depth; far trails fade by energy, never brighter than thin cirrus. The player's CPU ribbons (`Contrail.jsx`) go.

### 5.8 Lights: `lights.js`

Lens geometry in `glass` with emission, plus one glare draw sized by brightness against the exposure: a point by day, a star at night. Strobes are 50 ms double flashes that also light the skin beside them. Formation strips glow from dusk (they are raised strips in `hard`, not texture). Landing lamps get a soft beam in mist and at night.

### 5.9 Traffic

- `fleet-material.js`: one shared `traffic-detail` pack (1024, panels, rivets, window frames; 1 MB) mapped in metres from the existing station and chord coordinates; roughness and normal only, so liveries do not change. Windows get depth (one parallax step) and lit cabins at dusk. The hero bounce term. Metal leading edges and lips.
- Type codes F35, C17, P51 fly as LOD1 of my new models.
- Turning fans, real exhaust cones, heat haze for the nearest one.
- Nothing else: the geometry is good.

### 5.10 Cost at 5120x1440 (rendered 3413x960)

| | GPU ms | CPU ms | Draws |
|---|---|---|---|
| Hero (80,000 px) and glass | .10 | .10 | 3 |
| Hero in shadow maps (LOD1) | .05 | .03 | 2 a cascade it touches |
| Plume, vapour, cone, tips | .18 when all are on, .02 in cruise | .10 | 0 to 4 |
| Trails, lights | .08 | .12 | 3 |
| Traffic | .10 | .35 | 18 (today's cap is 30) |
| **Total** | **.51** (budget .6) | **.70** (budget .8) | about 28 |

These are estimates from pixel counts, not measurements. The first real numbers come at M1 with `gpu-passes.cjs`.

## 6. Seams (shared files)

| File, place | Need |
|---|---|
| `components/fly/FlyScene.jsx:2675` after `pilotExterior.current.visible = !pilotNow` | `runtime.pilotView = pilotNow;` so my mount knows the seat view |
| `components/fly/FlyMode.jsx:249` `useGLTF.preload(aircraftPresentation(…).url)` | when `FINISH_AIRCRAFT_ON`: `preloadHero(id)` |
| `lib/fly/operations-profiles.js:22` `operationsProfile(id)` | merge `heroGear(id)` over the row when `FINISH_AIRCRAFT_ON` (FLIGHT to agree: clearance, wheel radii, contact points) |
| `lib/fly/render-view.js`, `aircraft-pose.js` | read only: the pose stays shared |
| IMAGE's motion-vector pass | my patch as a GLSL chunk plus last frame's `uPartPrev[48]` and matrix |

`replaces.js`: `PlayerPlane`, `Contrail`, `PlayerGroundShadow`. `TrafficLayer` and `TrafficTracers` stay mounted; I own and edit those files under the flag.

## 7. Contracts

**I give**

| Name | To | Content |
|---|---|---|
| `<HeroAircraft …/>` | SCREENS | as asked in `screens.md`; origin = `flight.pos`, metres, nose −Z, +Y up; `gear`, `canopy` 0..1; `uLiveryWipe` through `setWipe(0..1)` |
| `aircraftFacts(id)` | SCREENS, FLIGHT, COCKPIT | `{lengthM, spanM, heightM, clearanceM, eye:[x,y,z], engines:[{pos,radiusM}], tips, gearPoints}` |
| `public/finish/aircraft/<slug>/<slug>.glb` | SCREENS | final meshes for baked hangar shadows |
| `heroGear(id)` | FLIGHT | `{clearance, wheelRadius, noseWheelRadius, gearMounts, gearPoints}` in metres |
| `HEAT_UNIFORMS`, `finishHeat(uv, distM)` | IMAGE | uv offset |
| `heroMotion` `{glsl, uniforms}` | IMAGE | previous position of any vertex; instanced traffic carries `aPrevMatrix` |
| `runtime.aircraftFx` `{reheat, vapor, cone, boomAt}` | FLIGHT | 0..1 and seconds, for sound and shake |
| outside of the aircraft in the seat view | COCKPIT | in `runtime.pilotView` I draw the hero without groups `cockpit` and `canopy`, so wings and nose are real through the glass |
| `buildLiveAirframe(family, 'far')` | LAND | already exists: 400 to 1,500 triangles for parked airliners |

**I need**

| Name, unit | From |
|---|---|
| `flight.aero = { n, alpha (rad), beta (rad), mach, qbar (Pa), rh (0..1), tempK, spool (0..1), reheat (0..1) }` | FLIGHT |
| `flight.controls = { roll, pitch, yaw (−1..1), flaps, slats, brake, gear (0..1) }`; event `sonic` at M 1 up | FLIGHT |
| motion vectors for moving parts and instanced traffic; a reactive mask for plume, vapour and trails, or a pass after the resolve at native size (I prefer the mask) | IMAGE |
| a display curve that does not push shade below what AgX gives: 1/12 of sunlit white at 80/255 or more (today 76). My bounce term does the rest, so shadows in the city stay as deep as the owner likes them | IMAGE |
| emission above 1 reaching bloom: plume 4 to 12, strobes 30, in units where sunlit white is about 1 | IMAGE |
| a shadow cascade fitted to the hero, 2 cm a texel or better; LOD1 through `onBeforeShadow` | whoever owns sun shadows |
| `scene.environment` with cloud light in it; sun visibility at the hero (cloud shadow) 0..1; `skyTransmittance(uv, distM)` in GLSL | SKY |
| `runtime.stage.heroShown` | SCREENS |
| `runtime.pilotView` (boolean) | orchestrator seam |

## 8. Switch off or delete

- With the flag on: `living-airframe`, `airframe-detail`, `painterly-aircraft`, `gradeHullMaterial`, `fleet-gear`, `createEngineExhaust`, `exhaust-heat`, the CPU ribbons, `PlayerLights`.
- Kept for phones, Medium and Low: v5 and v3 models and all of the above.
- Not free to delete yet: the 41 `player-*-v1` and `-v2` files (8.9 MB). Four v1 URLs are named in `lib/fly/player-aircraft.js:140-159`, and `scripts/verify-adventures.mjs:62,73`, `verify-player-expansion.mjs` and three build scripts still refer to that generation. Repoint those first; not part of this pass.

## 9. Milestones

**M1, first two hours: the Vector is real in the game.**
Pipeline moved to `art/finish/aircraft/`; Vector finished (forebody panels, closer stencils, rig, LOD1); `hero.js`, `hero-material.js`, `hero-rig.js`, `hero-light.js`; `World` mount; `HeroAircraft` for SCREENS; first plume. The other 12 fly as today, with the bounce term, so none is black. Mergeable alone.

**M2: the full design.**
Order: F-35A, Mustang, Leviathan, Talon, with effects in between while the painter runs (vapour and cone, tips, trails, lights, heat), then C-17, Stratoliner, Concorde, Umbra; gear, doors, flaps and canopy animated; traffic surface; motion vectors; every livery on new models.

**M3: polish.**
Skylark, Meridian, Dart, Whisper; F35, C17 and P51 traffic; weathering by hours flown; wet skin in rain; review of every effect at noon, golden hour and night.

Pace, from this session: the Vector took about 40 minutes of agent time over two sittings, 11 of them with the painter running. I plan 20 to 45 minutes for each further aircraft (the first of a kit costs most), about 4.5 hours for the nine, and 4.5 hours for run time, effects, traffic and checks. Painting runs beside coding.

## 10. Order of work inside M1

1. Library split, half-size noise, `pack.mjs`, `verify.mjs`.
2. Vector tables: more forebody frames, canopy bolts, visible fan face, speedbrake, dry-bay detail; roles; `field.png`.
3. Loader and material on a bare mount; compare with the Blender review render in the same light.
4. Rig from today's flight fields (`bank`, `pitch`, `dynamics.lateral`, `.pull`, `operations.gear`), switch to `flight.controls` when it lands.
5. The two occlusion captures (section 2, item 3), then bounce, shadow LOD, pilot view, stage flag.
6. Plume. Measure. Merge.

## 11. What I will not do

No missiles or weapons. No third-party models, photos or fonts beyond the system font used to rasterise stencils (to be replaced by the game's own licensed face, see open questions). No new flags beyond `FINISH_AIRCRAFT`.

## 12. Risks and how I will see them

| Risk | Sign | Answer |
|---|---|---|
| A real type does not look like itself | ratios off by more than 2 %; the owner says so | dimension table and silhouette ratios in `verify.mjs`; build the most recognisable angle first; keep the old model until the new one wins |
| Nine is too many | fewer than five done at 60 % of the time | stop at the last finished one; the order is by value |
| 4K maps arrive late | average colour or 2K for more than 2 s after launch | 2K first (0.5 s to encode); ask for the pack at the hangar pick and on the title |
| BC7 blocks on dark trim | steps on fins in close-up | trim at albedo .02 or more; check PSNR; `raw` for one map if needed |
| New ground clearance (3.0 to 2.36 m) breaks runway checks | `scripts/verify-ops-*` | land it with FLIGHT in one commit |
| Vapour or plume shimmer under temporal reconstruction | crawling in a film strip | reactive mask; noise that moves with the air, not per frame |
| Bounce looks like a lamp | hull brighter than nearby cloud shade | cap at .6 of the probe's brightest direction |
| Uniform arrays | link error | 48 matrices = 192 vectors of 1,024 or more on this driver; checked at load |

## 13. Acceptance

1. **Shade**: `fleet/photo-<id>` pose at noon: mean of the shaded flank between 80 and 150, blue minus red under 45. Today: 6 / 18 / 36.
2. **Side by side**: for every new aircraft four frames (hangar quarter, chase, rear quarter, 5 m close-up) against `baseline/fleet`. Ship only if better in all four.
3. **Gates** (`verify.mjs`, no GPU): dimensions within 1 %; doors closed flush within 2 mm; wheels on the ground plane within 5 mm; engine stations inside the nozzle; all manifest parts present and neutral at zero; LOD0 at most 130,000 triangles, LOD1 at most 18,000; under 6 MB; at least 2,800 texels along the aircraft's length (fighter 140 px/m, 747 40 px/m).
4. **Vapour**: at rh .8 and 6 g the wing smokes, at 1 g nothing; cone only between M .90 and 1.06; both tested on the CPU against `vaporTargets`.
5. **Motion**: film strip with rolls, gear, reheat and boom: no pop, no smear on control surfaces, no crawling seams.
6. **Trails**: none in front of a nearer cloud; no blunt ends.
7. **Cost**: at 5120x1440 over Manhattan .6 ms GPU or less for everything here, .8 ms main thread, at most 30 draws.
8. **Hangar**: first aircraft visible in under 1 s after the pick (2K set).

## 14. Open questions

1. The Vector changes shape completely: 20.0 x 14.0 m (was 17.8 m span), pearl, midnight and copper kept. Is the owner happy with the new house jet? (`final-chase.png`)
2. FLIGHT: may I set clearance and wheel positions for the new models through `heroGear`?
3. IMAGE: reactive mask, or a pass after the resolve?
4. Who owns sun shadows, and can the hero have its own fitted map?
5. Which licensed typeface should stencils use? The spike used a Windows system font for its bitmap.
6. `SCAFFOLD.md` says there is no KTX2 encoder here. There is one: `.graphics-review/premium-tools/ktx/bin/toktx.exe` (v4.4.2, runs). I plan on the shared WebP packs as told; this is only for the record.
