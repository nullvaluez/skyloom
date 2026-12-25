# COCKPIT: the first-person view of every aircraft

Owner: COCKPIT. Switch: `FINISH_COCKPIT` (`lib/fly/finish-line.js`). Code: `lib/fly/finish/cockpit/`, `components/fly/finish/cockpit/`, `art/finish/cockpit/`, `public/finish/cockpit/`. Port 3506.

## Verdict

Rebuild. Today's cockpit is a separate picture pasted over the finished frame: it is drawn on the canvas after the grade, lit by three invented lamps, made of JavaScript boxes, with text painted on a 256 px canvas. No tuning reaches Ace Combat 8 from there. The Blender spike does (`cockpit/spike-forward-16x9.jpg`, `cockpit/spike-forward-32x9.jpg`, `cockpit/spike/side.png`), and this phase settled its one open question, how baked light can move in real time.

**Six interiors, thirteen aircraft.** In order: Vector, F-35A, Stratoliner, Mustang (M2), then Skylark, Whisper (M3). The other seven are layouts built from those six.

What was tested in this phase, on the CPU, and what was not:

| Claim | Evidence |
|---|---|
| Baked light follows any sky | Four numbers per vertex against path tracing under two skies the bake never saw: 10.3 % and 13.0 % error on the surfaces the pilot can see (bake noise alone 8 to 10 %). Plain occlusion: 36 %. `cockpit/light-transfer-proof.jpg`, `spike/transfer-check.log` |
| Sunlight bouncing in the cabin | Rough: 76 % error, correlation 0.66 to 0.75. Kept, because it is only about 11 % of the shade light, so the shade total stays within about 15 % |
| More than half of a modelled interior is never seen | Seen from the head box: 140,145 of 264,890 triangles, 45 % of vertices |
| First-party lettering is sharp and bright over white cloud | `cockpit/spike/hud-proof.png`, one to one pixels at 1440p |
| GPU and CPU cost, early-z saving, look in motion | **Not measured.** Every ms below is an estimate until M1 runs |

## What the player sees today

Frames: `baseline/fleet/cockpit-*.png`, `sheet-cockpit.jpg`, `cockpit/spike/sheet-heavy.jpg`.

- **Vector** (the default aircraft): a dim olive slab fills the lower half at noon while the city outside is in full sun. No sun patch. HUD glass 250 px wide on a 2560 px frame, its digits about 10 px high and pale over buildings, its horizon 7.7 degrees off the real one. Placards such as COMMUNICATIONS are stretched sideways and cut by their own levers. Below the displays: flat grey.
- **Talon, Dart, Mustang**: the same tub in three tints. Dials are small coins on a blank board.
- **F-35A**: the best one. A good wide display, but it looks like a web dashboard glued to a tray, and the tray has no material.
- **Stratoliner, Leviathan, Meridian, C-17, Concorde**: display titles run under the glareshield, buttons hide behind outlets, the FMS covers the engine page, compass rings are ellipses. STEERING and WINDOW LATCH are the largest text on screen.
- **Umbra**: grey wedges. **Skylark**: a window post through the best part of the view. **Whisper**: the view is lovely, the tub is an untextured shell.
- Everywhere: no pilot, no reflection in any glass, no rain, no light moving across the panel in a turn.
- 5120x1440: 62 degrees vertical is 130 degrees across, so the outer thirds are smeared to 5.6 times their size.

## Why (root causes)

1. **Drawn outside the picture.** `components/fly/PilotInterior.jsx:136` runs in `addAfterEffect`, clears depth (`:225`) and draws to the canvas (`:221-226`). `FlyEffectComposer.jsx:433-435` has switched tone mapping off by then. So: no tone curve, exposure, bloom or shared anti-aliasing, and the world behind the panel is fully shaded first and then thrown away.
2. **Invented light.** `PilotInterior.jsx:47-51` and `:190-199`: a hemisphere, a sun and a "bounce" with hand-set strengths. Nothing reads the cloud over the aircraft or knows that a footwell is dark.
3. **Geometry from code.** About 3,900 lines of `BoxGeometry` calls (`light-cockpits.js`, `transport-cockpits.js`, `cockpit-model.js`, `f35-interior.js`, ...).
4. **Displays are small canvases.** `cockpit-instruments.js`: 256 px cells, all re-uploaded about every 45 ms, one square cell stretched over wide screens.
5. **The HUD is a picture on glass.** Fleet HUDs are an atlas cell at a fixed place, so they cannot agree with the world. Only the F-35 projects its symbols (`panoramic-displays.js`, `drawVisor`).
6. **Camera.** `pilot-camera.js:23` tilts 14 degrees (horizon 29 % from the top, panel takes half the screen); `:106` holds 62 degrees vertical at every width.

## How others do it, and what I take

- **Ace Combat 8**: beads running along the canopy, ice after a long time in cloud, sun on the glass, interiors that differ by era ([Xbox Wire](https://news.xbox.com/en-us/2026/06/15/ace-combat-8-wings-of-theve-mixes-anime-and-aviation/), [PC Gamer on the cloud system](https://www.pcgamer.com/games/action/ace-combat-8-will-feature-custom-cloud-tech-but-not-just-for-prettier-skies-i-personally-am-not-particularly-interested-in-improved-visuals-without-improved-functionality)). Taken: glass as a state machine that remembers cloud and rain.
- **DCS**: [displays and warning lamps as light sources](https://forum.dcs.world/topic/219469-displays-and-warning-lights-as-light-sources), [live canopy reflections](https://forum.dcs.world/topic/272171-new-dynamic-canopy-reflections-for-the-hornet). Taken: display glow as a baked light group in live colour; a small live cube of the cabin.
- **MSFS**: its forum is full of [rain that moves the wrong way on side windows](https://forums.flightsimulator.com/t/flight-design-ctsl-rain-moves-vertically-on-side-windows/729925). Taken: the glass mesh carries an airflow direction; rain never uses screen space.
- **Precomputed radiance transfer** (Sloan, Kautz, Snyder, SIGGRAPH 2002), cut down to order one and stored per vertex. "Heartfelt" on Shadertoy is non-commercial; the rain here is my own.

---

# The design

## 1. Where the cockpit is drawn

One change of order, everything else follows.

```
clear -> cockpit DEPTH -> world -> cockpit COLOUR -> AO, haze, clouds -> TAA resolve -> cockpit GLASS -> bloom, tone, sharpen -> HUD (native, display space)
```

- **Depth first** hides the covered part of the world (about 45 % of the frame) from its expensive shaders. **Colour comes after the world**, not before: three draws `scene.background` as a full-screen quad with `depthTest: false` (three.module.js `WebGLBackground.addToRenderList`), which would paint over a cockpit that was already coloured.
- **Depth band.** Composer depth is 32-bit float, reversed (1 near, 0 far). The world's near plane is 2.5 m. The cockpit is drawn with its own projection (near 0.05, far 20) inside `gl.depthRange(0.97, 1.0)` (0 to 0.03 without reversed depth). Any depth at or above 0.97 is cockpit. The world gives up only 2.50 to 2.58 m, where nothing is drawn. Step at 1 m: about 0.04 mm. three never calls `depthRange`, so I set and restore it around my draws.
- Haze and clouds read the band as "2.5 m away" and leave it alone, with no change to their code. AO skips it, because its occlusion is baked.
- **Clears.** `FlyEffectComposer.jsx:318` turns `autoClear` on and three then clears inside every `render()`; a `Color` background forces a clear even with it off. The wrapper clears once, sets `autoClear = false`, and replaces a colour background by a clear colour for the draw.
- Programs are `RawShaderMaterial`, `lights: false`, in a private `Scene`, so three's light state never changes for the world.

```js
// lib/fly/finish/cockpit/scene-pass.js, used at FlyEffectComposer.jsx:161, or called from IMAGE's own graph
render(gl, target, ...rest) {
  const c = cockpitFrame.current;              // null outside the seat
  if (!c) return super.render(gl, target, ...rest);
  this.clearPass.render(gl, target); c.depth(gl, target);
  withoutClears(gl, this, () => super.render(gl, target, ...rest));
  c.color(gl, target);
}
```

**Aircraft whose new interior is not ready yet** draw their old scene inside `c.color()`, with the same band. Its three materials then write linear light into the HDR target. All thirteen gain exposure, tone curve, bloom and TAA in M1, and nothing is left behind if time runs out.

## 2. One vertex format, three draws

An interior is one interleaved vertex buffer plus an index: labels, moving parts and pilot included. No lightmap and no second UV set. That removes the texture question for light altogether; SCAFFOLD's packs are needed only for one small shared detail pack.

| Bytes | Attribute | Content |
|---|---|---|
| 0-7 | `aPos` i16x4 | position over the cabin box (0.04 mm steps); w = part id (6 bits) and bend weight (10 bits) |
| 8-11 | `aNrm` i16x2 | octahedral normal |
| 12-15 | `aUv` f16x2 | metres on the surface; atlas UV on displays and glyphs |
| 16-19 | `aAlb` u8x4 | albedo, material id |
| 20-23 | `aSky` u8x4 | sky transfer: direction x 3, sqrt of strength |
| 24-27 | `aSun` u8x4 | sunlight bounce transfer, same coding |
| 28-31 | `aGrp` u8x4 | flood light, display glow, console light, edge wear |

- **Materials**: `uMat[24]` = roughness, metalness, detail layer, bump; `uWear[24]` = colour and amount under the paint.
- **Moving parts**: `uPartA[48]` (pivot, angle) and `uPartB[48]` (axis, slide). Stick, throttle, gear lever, flap lever, needles, switches, fan and hands turn in the vertex shader. No extra draws.
- **Bend weight** blends a vertex between the cabin and its part, so a sleeve follows a hand without a skeleton.
- File: `<id>.bin`, a JSON header and the two buffers. `assets.js` fetches it and hands typed arrays to two `BufferAttribute`s: nothing to parse on the main thread, first upload under the loading curtain.
- About 140,000 vertices and 200,000 triangles: 6.9 MB raw, an estimated 3 to 4 MB with Brotli, fetched only for the aircraft being flown.

Draws: depth 1, colour 1, labels 1 (blended), sun shadow 1, displays 1, cabin cube face 1, glass 1, HUD 1. **8**, plus 1 for AIRCRAFT's exterior seen from the seat.

## 3. How the baked cabin reacts to live light

This answers the orchestrator's question exactly. Baking is in Blender Cycles, to vertices, with flat albedo. Everything below is a sum of uniforms in cabin axes, set once a frame. Nothing is re-baked or swapped, so nothing can pop.

**Baked.** Under a sky of uniform white and three skies brighter to one side (x, y, z): direct plus bounced light gives `T0` and the vector `T1` (`aSky`); the bounced part alone gives `B0`, `B1` (`aSun`). Then one bake per light group.

**Live, fragment shader:**

```glsl
vec3 E = max(vec3(0.), t0*uL0 + t1.x*uL1x + t1.y*uL1y + t1.z*uL1z);                 // sky and ground, soft
E += uKey * uKeyEye * max(0., b0 + 3.*dot(b1, uKeyDir)) / 12.566;                    // sunlight already bounced once
E += uKey * uKeyEye * max(0., dot(N, uKeyDir)) * shadow(vPos) / 3.1416;              // the hard sun patch
E += g.x*uFlood + g.y*uGlow + g.z*uConsole;                                          // lamps and displays
vec3 col = albedo*(1.-metal)*E + ggx(N, V, uKeyDir, rough)*uKey*uKeyEye*shadow(vPos)
         + textureLod(uCabin, reflect(-V, N), rough*5.).rgb * fresnel(N, V, f0);      // live cabin cube
```

| Event | What changes | What the pilot sees |
|---|---|---|
| **Sun moves, aircraft turns** | `uKeyDir` = sun direction times the inverse body rotation, every frame. The cabin's own 2048 px shadow map redraws when it moves more than 0.25 degrees or a hand moves | A hard-edged patch, shaped by arch, headrest and helmet, sweeps over the panel; the unlit side lifts softly as light bounces |
| **Bank, climb** | `uL0` and `uL1` hold the sky and ground colours turned into cabin axes | Blue skylight slides off one wall while warm ground light climbs the other |
| **Cloud shadow** | `uKeyEye` = sun left after the cloud above the eye, 0 to 1, eased over 0.15 s; the sky terms stay | The patch melts away, the cabin turns cool and soft but not black, then snaps warm again |
| **Inside cloud** | `uKeyEye` near 0; `uL0` rises to the cloud's own light, `uL1` near 0 | Shadowless white light from every side |
| **Dusk, night** | The key is the sun or the moon, as in the rest of the game. `uFlood`, `uGlow`, `uConsole` rise as the sky falls below 0.03. `uGlow` is the average colour of the display pages, so a red warning page tints the coaming red | Dark cabin, lit lettering, glow on gloves and glareshield, displays mirrored in the canopy |
| **Lightning** | `flash {dir, color, power}` is added to `uL0` and `uL1`. At night the shadow map is also aimed at the flash for its 60 to 250 ms | Blue-white from the side of the strike, frame shadows thrown once across the panel |

- **Sun shadow**: orthographic over a 1.2 m sphere, 1.2 mm texels, a 9-tap tent filter; casters include an unseen helmet and shoulders.
- **Cabin cube**: 128 px, one face a frame, drawn with the soft terms only, sky from `skyRadiance`. A reflection vector that hits the cabin gets the cabin, so occlusion comes free. Glass and gloss both use it.
- **Fit to the eye**: a real cabin is far darker than the world outside. `uCabin` (start 1.35 by day) lifts the soft terms only, never the sun patch: open shade, deep shadows.
- **Noise**: the spike baked 48 samples and shows faint blotches on large walls (night and lightning panels of the proof). Ship 256 samples and one smoothing step between coplanar neighbours. Bake time on 4 threads: about 3 minutes for a draft, an estimated 20 to 30 final.

## 4. Surface: wear, detail and lettering

- **Edge wear is geometry.** Bevels are modelled; the build stores convexity per vertex (`calc_face_angle_signed`). Shader: `edge = smoothstep(.35, .65, wear*.75 + detail.a*.5)` blends paint to primer or bare metal, roughness to 0.36. Heavier where hands go: throttle, canopy lever, sill, seat edge.
- **Detail pack**, one for all aircraft: 8 layers of 512 px (0.24 mm texels), two maps: normal (BC5) and rough/height/scratch (BC7). Layers: satin paint, wrinkle paint, stitched vinyl, Nomex cloth, webbing, brushed alloy, rubber, glove leather. Drawn by `art/finish/cockpit/detail.py`, packed by `pack-textures.mjs`. 5.6 MB in video memory, about 1 MB to download.
- **Lettering**: a first-party single-stroke font, 48 glyphs, already written (`spike/stroke-font.mjs`). It gives the rounded strokes of an engraved panel and of a stroke-written HUD. At load it becomes one 512 px distance-field atlas for placards, displays and HUD. Coverage: `clamp((hw-d)/fw+.5,0.,1.)*min(1.,2.*hw/fw)`: a stroke thinner than a pixel fades instead of flickering.
- **Size rule**: anything to be *read* is at least 7 mm on the panel (11 px at 2560x1440, 14 px at 5120x1440). Smaller placards are texture; the big stretched ones go.

## 5. Displays

`displays/batch.js`: one instanced quad draws capsules, arcs, boxes, discs, triangles and glyphs from typed arrays (48 bytes each) into a 2048x1024 atlas with mipmaps. No canvas, no re-upload. F-35A: one 2048x820 page.

- A page redraws only when something moved by half a pixel. Limits: flight and navigation 60 Hz, engines 10 Hz, radio and systems 2 Hz.
- Pages: flight (PFD), navigation (coast and airports from the Atlas data, live traffic), engine, systems, radio keypad, flight control unit, round dial faces. Needles are geometry.
- Values come only from SCREENS' `hudModel(runtime)`, read once a frame, so panel, HUD and outside HUD can never disagree. Nothing shows a number the game does not have: no invented fuel or oil.
- Panel shader: mip bias from IMAGE, 8x anisotropy, brightness set against exposure (`uDisplay = k / exposure`), cabin cube reflection, faint fingerprints that catch the sun.
- **Attitude**: `attitude.js` has one function, `skyToCabin(bodyQuat)`. HUD ladder, PFD ball and standby horizon all use it, and the camera uses the same `body`. The spike picture's banked PFD over a level world was a stand-in and cannot happen here.

## 6. HUD

- **Drawn last**, after tone mapping, at native resolution through IMAGE's `addOverlay` (SCREENS uses the same hook). No temporal smear, no grain. This removes the dim, noisy glass of the spike, which was Cycles sampling.
- **Bright on anything**: stroke 1.9 px, colour (96, 255, 150), with the picture dimmed by up to 34 % in a 3 px halo. This is what `hud-proof.png` shows over white cloud and over Manhattan. At night the dimming goes and a faint 6 px glow replaces it.
- **Conformal**: direction with true elevation e and heading h, `v = conj(body*head) * (sin h cos e, sin e, -cos h cos e)`, then this frame's unjittered projection. `body*head` lives in true proportions (`true-scale.js`), so it holds at every latitude.
- The zero line is the true horizon, as in a real HUD, so at 1,000 to 3,000 ft it stands 0.56 to 0.97 degrees above the visible edge of the Earth, always parallel to it. The flight path ring sits on it in level flight.
- **Sizes**: speed and height 0.95 degrees, boxes 2.7 degrees half-width (the proof's 2.0 is too tight for "2,850"), secondary 0.62. Field 25 by 20 degrees, clipped to the combiner outline with a soft edge and hidden behind cockpit by the depth band.
- **F-35A**: no combiner. Helmet symbology fills the view; more than 20 degrees off the nose it shrinks to speed, height, heading and an arrow to the nose. **C-17**: combiner. **Mustang, Dart**: reflector sight with a lit ring. **Airliner, light, glider**: none.

## 7. Glass and weather

The canopy is AIRCRAFT's own glass mesh, copied at build time, with three values per vertex: airflow direction, distance to the seal, thickness. One draw after the TAA resolve, before bloom, reading a half-size copy of the picture for refraction and the depth band as a mask.

- **Dry**: cabin and sky reflection by Fresnel; displays mirrored at night; fine scratches that light up only near the sun, where they lie across the direction to it; a dust veil toward the sun, at most 4 % of its light.
- **Rain**: drops on the glass, never on the screen. Three cell sizes (6, 11, 22 mm) in glass coordinates; each cell holds one drop, a lens that refracts the picture upside down with a bright rim. Above 60 m/s runners leave along the airflow, faster with speed, with short beaded trails.
- **Ice**: grows inward from seal and frame, feathered, never over the middle third. **Mist**: soft bottom corners after a fast descent from cold air.

`glass-state.js`, pure and testable, dt in seconds, all values clamped 0 to 1:

```
wet  += dt * (.8*rain + .25*inCloud*(tempC > 0) - wet*(.12 + airspeed/180))
ice  += dt * (tempC in -20..0 ? inCloud/75 : 0) - dt * ice * (tempC > 2 ? 1/8 : 1/40) * !inCloud
mist += dt * (.4*coldSoak*humid - mist/12)
```

Two programs, dry and wet, both compiled under the curtain. Rain, ice and mist appear only when the real weather or cloud says so.

## 8. Seat, lens and head: one interface with FLIGHT

COCKPIT owns the numbers (`seats.js`), FLIGHT owns the motion. FLIGHT publishes `runtime.seat` every frame in place of `PilotCamera`; until then I fill the same object from `pilot-camera.js`.

```ts
runtime.seat = {
  active: boolean,          // the seat owns the camera this frame
  body: Quaternion,         // aircraft to TRUE frame: real pitch, bank, heading
  head: Quaternion,         // look, tilt, G, buffet: head to cabin
  eyeShift: Vector3,        // metres in cabin axes, inside seat.headBox
  fovDeg: number,           // vertical, after player setting and zoom
  yaw: number, pitch: number, zoom: number,   // radians, radians, 0..1
}
SEATS[id] = { eye:[x,y,z], tiltDeg, headBox:{x:[-.16,.16],y:[-.06,.05],z:[-.12,.10]}, yawMax:2.88, lean:[.11,.02,-.03], shell }
```

- **Lens**: horizontal field `H = clamp(90 + 13.5*(aspect - 1.778), 78, 114)` degrees; vertical `= 2*atan(tan(H/2)/aspect)`. 16:9: 90 across, 58.7 vertical. 32:9: **114 across, 46.8 vertical**; edge stretch falls from 5.6 to 3.4 times. The player's setting scales H.
- **Tilt**: 7.5 degrees at 16:9 and 6 at 32:9, so the horizon sits 38 % from the top at both (today 29 %).
- **Motion I suggest**, all off with reduced motion: down 12 mm and forward 1.5 degrees at 6 g; sideways 6 mm; head leads the roll by up to 3 degrees and settles in 0.4 s; buffet at most 0.15 degrees at 9 to 14 Hz, so displays stay readable; turbulence from `runtime.sky.air.turb`.
- **Check-six**: past 100 degrees the head leans by `lean`, up to 165 degrees. Interiors are modelled all round: headrest, aft deck, arch. The fins come from AIRCRAFT. **Zoom**: holding the look key eases the lens to 34 degrees to read a panel.

## 9. The interiors

Canopy frames must match the outside. AIRCRAFT's new Vector has a **frameless bubble with one arch behind the seat** (`aircraft/work/clay-hangar.png`), so the Vector gets **no front bow at all**: the thick posts of the 32:9 spike go. Where a real bow exists it covers at most 2.2 degrees (64 px at 5120x1440).

| Order | Interior | Character | Shared by |
|---|---|---|---|
| 1 | **Vector** | Two 200 mm displays, up-front keypad, combiner HUD, sidestick right, throttle left. Dark gull grey walls, black panels, yellow and black canopy lever | **Talon**: slim bow, one display and round dials, centre stick, blue-green |
| 2 | **F-35A** | One 500x200 mm display, helmet symbology, thin transparency bow, clean dark panels | |
| 3 | **Stratoliner** | Six displays, glareshield control unit, overhead panel, pedestal with levers, yoke, sheepskin seats, first officer's side visible | **Leviathan**: four throttles, tan. **Meridian**: narrow, leather, three displays. **C-17**: HUD, stick, olive. **Umbra**: low windows, black, four displays. **Concorde**: narrow, wall of dials |
| 4 | **Mustang** | Interior green over bare metal, bakelite, round dials, reflector sight, throttle quadrant, sliding canopy | **Dart**: jet dials, blue-grey, fixed windscreen frame |
| 5 | **Skylark** | High-wing light aircraft: two displays, yokes, door with a window, cloth and vinyl | |
| 6 | **Whisper** | White shell, five dials, huge canopy, yaw string, red and yellow handles | |

**The empty grey areas.** The spike's walls and frame are blank. Each shell gets, from the kit: breaker panel (24 breakers, two pulled), oxygen regulator with blinker and hose, utility lamp on a coiled cord, map pocket with a checklist, clamped cable loom, air vents, ribs with rivets, canopy lever, sill latches, mirrors, standby compass, approach lights beside the HUD, stencilled notices, kick marks and scuffs. No flat area larger than 12 by 12 cm in the default view. The coaming lip becomes 22 mm (it was 40 and hid the keypad), with a lit strip under it.

**Pilot.** Hands must show without looking down, so the Vector's throttle and sidestick stand forward and high: `(±.36, -.30, -.45)` m from the eye, 39 degrees to the side and 27.5 down. That is the lower corners at 16:9 and the bottom edge at 32:9. Gloves are built from finger capsules, merged (1.2 mm voxels), smoothed, then given seams, knuckle pads and a cuff; three grips (stick, lever, yoke). Sleeves with folds at elbow and wrist; thighs, kneeboard and harness when looking down. Hands move with the real controls, and the left hand leads the throttle by 60 ms. About 14,000 triangles, one pilot in four outfits. If gloves do not pass at one to one, M2 ships sleeves and gloves in shadow low in the frame, never mannequin hands in the light.

**Triangles before hidden faces are cut**: toggle 220, guarded toggle 420, knob 300, push key 90, breaker 110, annunciator 120, dial 900, display bezel 4,000, throttle 6,000, stick 5,000, seat 9,000, pilot 14,000, walls and structure 30,000. Shipped: at most 200,000 seen.

## 10. Build line (`art/finish/cockpit/`, Blender headless, 4 threads)

1. `kit.py` (from the spike, 195 lines) and `parts_*.py`. 2. `shell_<name>.py`, `layout_<id>.py`: what goes where, 80 to 200 lines each. 3. `mesh.py`: join; split faces to 30 mm, then to 7 mm wherever sky visibility jumps; make the head box the only lamp and delete every face it cannot light; compute wear. The refinement is proven in `spike/transfer.py`, the hidden-face test in `spike/transfer-check.py`. 4. `bake.py`: 8 transfer bakes, 3 or 4 light groups. 5. `pack.mjs`: writes `<id>.bin`, checks budgets, box, part ids and label sizes, fails loudly. 6. `preview.py`: Cycles stills at both screen shapes over a real frame, for judging before the game sees it.

Sources: `lib/fly/finish/cockpit/` holds `frame.js`, `scene-pass.js`, `material.js`, `light.js`, `assets.js`, `parts.js`, `seats.js`, `attitude.js`, `hud.js`, `glass.js`, `glass-state.js`, `font.js`, `displays/{batch,atlas,pages/*}.js`, `replaces.js`. `components/fly/finish/cockpit/mounts.jsx` exports `Root`. It replaces `PilotInterior` (including the hangar's early staging through `hangarCockpitId`) and mounts the old one itself for an aircraft without a new file.

# Milestones

**M1, about two hours: the cockpit joins the picture.** Scene pass, depth band and clears; old interiors drawn through it; new lens and tilt; Vector from the spike with the front bow removed, thin lip, larger displays, throttle and sidestick forward, vertex light at 48 samples, sun patch, cloud shadow and night groups; PFD, navigation and keypad pages; the new HUD. *Visible*: the default aircraft goes from olive slabs to the spike's picture with a moving sun patch and a sharp conformal HUD; twelve others gain exposure, tone and bloom. Works without any other area.

**M2: the full design for four interiors.** Vector to full content (walls, wear, detail pack, lettering, pilot), F-35A, Stratoliner, Mustang; cabin cube; glass with reflections, scratches, rain, ice, mist; lightning; hand and needle motion; check-six.

**M3: the fleet and polish.** Talon, Meridian, Leviathan, C-17, Dart, Umbra, Concorde as layouts, then Skylark and Whisper; 256-sample bakes; F-35A off-nose symbology; second look at every aircraft at 32:9.

Cut line: whatever is not finished keeps its old interior inside the new picture. The game works after every milestone.

# Contracts

**I give**

| Name | Unit | For |
|---|---|---|
| `cockpitFrame.current.depth(gl, target)`, `.color(gl, target)` | draw calls | IMAGE: after the clear and before the world; after the world and before AO |
| `cockpitFrame.current.glass(gl, input, output, depthTexture)` | HDR, output size | IMAGE: after the resolve, before bloom |
| `runtime.cockpit.active`, `.ready` | boolean | all |
| `runtime.cockpit.depthMin` = 0.97 | raw reversed depth | IMAGE, SKY: at or above it is cockpit |
| `runtime.cockpit.viewProj`, `.prevViewProj` | Matrix4, unjittered; clip z = (depth - 0.97) / 0.03 | IMAGE: reprojection of cockpit pixels |
| `runtime.cockpit.glassRect` `{x,y,w,h}`, `.shows` `{speed,height,heading,ring,ladder,map}` | CSS px, booleans | SCREENS: hides its own marks while mine show |
| `runtime.cockpit.cabinPoint` `[x,y,z]` | metres | FLIGHT: hum, switch and rain sounds |
| `SEATS[id]` | metres, degrees | FLIGHT, AIRCRAFT |

**I need**

| From | What | Until then |
|---|---|---|
| IMAGE | the two calls round the world render, and the glass slot | my wrapper at `FlyEffectComposer.jsx:161`; no glass effects before M2 |
| IMAGE | `runtime.image.jitter` `[x,y]` in clip units: my projection must carry the same offset | 0 |
| IMAGE | `runtime.image.mipBias` (about -0.58 at two thirds scale) | -0.5 |
| IMAGE | reprojection by `prevViewProj` at depth 0.97 and above; display pixels write alpha 0.5 = trust history less; AO skips the band | neighbourhood clamp |
| IMAGE | `runtime.image.addOverlay(fn(gl, camera), {order})`, `runtime.image.depth`, `.exposure` | `useFrame` priority 50 after the composer, composer depth |
| FLIGHT | `runtime.seat` (section 8); no speed-line smear or heat haze from the seat | filled from `PilotCamera` |
| SKY | `runtime.sky.light` `{sunDir, sunColor, zenith, horizon, ground, moonDir, moonColor}`, linear; GLSL `skyRadiance(dir, roughness)` | `runtime.cinemaEnvironment` |
| SKY | `runtime.sky.air` = `{ sunEye 0..1, inCloud 0..1, rain 0..1, snow 0..1, tempC at the aircraft, humid 0..1, turb 0..1, flash:{dir,color,power} }`, 10 Hz or faster, flash every frame | `runtime.weather.wx`: `precipT`, `overcastT`, `tempC` minus 6.5 per km |
| SKY | rain streaks not drawn closer than 3 m in the seat | depth hides most |
| AIRCRAFT | per aircraft: `canopy` glass mesh, frame lines and widths, nose skin from the windscreen to 3 m ahead (inside the 2.5 m near plane, so I draw it), its paint values; exterior node `userData.seat = 'hide'` on canopy, frame, pilot and tub | cut from the current GLB; exterior hidden as today |
| AIRCRAFT | wings, nose and fins shown from the seat: `setSeatView(true)` | none visible, as today |
| SCREENS | `hudModel(runtime)`; no pills, minimap or place names over the panel | read the flight state directly |

# Seams in shared files (scaffold 1e9b4334)

1. `components/fly/FlyEffectComposer.jsx:161`: `new RenderPass(scene, camera)` becomes `createScenePass(scene, camera)`, unless IMAGE replaces the composer.
2. `components/fly/FlyScene.jsx:1178`: after `const pilot = useMemo(...)`, publish `runtime.pilot = pilot`.
3. `components/fly/FlyScene.jsx:2675`: `pilotExterior.current.visible = !pilotNow` becomes a call that lets AIRCRAFT keep wings and nose.
4. `components/fly/FlyScene.jsx:2694`: `pilot.update(...)`, FLIGHT's seat rig.
5. `components/fly/Effects.jsx:727`: the condition that ends in `runtime.worldLoading` also takes `runtime.cockpit?.active`, so nothing smears the panel.
6. `lib/fly/finish/cockpit/replaces.js` = `['PilotInterior']`.

# Delete or switch off

With the switch on, `PilotInterior` mounts only for aircraft without a new file. Once all thirteen have one: `cockpit-*.js`, `light-cockpit*.js`, `transport-cockpits.js`, `f35-interior.js`, `f35-flight-deck.js`, `panoramic-*.js`, `pilot-displays.js`, `fleet-interior.js`, `public/materials/{cockpit-v1,f35-cockpit-v2}` (about 3,900 lines). `pilot-seat.js` stays: the store and the hangar use it. `verify-f35-cockpit.mjs` and `verify-fleet-cockpits.cjs` test the old deck and must run with `?flags=-FINISH_COCKPIT`.

# Budget (5120x1440, internal 3413x960): estimates, to be measured in M1

| | GPU ms | Note |
|---|---|---|
| depth, sun shadow | 0.14 | vertices only |
| cabin colour, labels | 0.35 | 1.5 to 1.8 M pixels, 6 texture reads |
| displays, cabin cube | 0.09 | |
| glass dry / wet | 0.15 / 0.35 | native size |
| HUD | 0.03 | |
| **Total** | **0.76 / 0.96** | budget 0.8; heavy rain goes over by 0.16 |

The hidden part of the world is saved from shading; I claim nothing for it until measured. Main thread: 0.35 ms (state 0.05, pages 0.15, draws 0.10, uniforms 0.05) of 0.4. Video memory about 48 MB: interior 7, detail 6, display atlas 11, shadow 8, half-size copy 15, rest 1. Download: 3 to 4 MB per aircraft, 1 MB shared.

# Risks and how to detect them

| Risk | Detect | Answer |
|---|---|---|
| Depth band wrong under ANGLE | read depth at a panel pixel and a sky pixel at first draw: at least 0.97, and 0 | fall back to today's pass |
| Something clears between depth and colour | the same check: panel depth lost | the wrapper owns all clears |
| Cockpit swims against the world with TAA | film strip, slow look left and right | jitter and `prevViewProj` tests with fixed numbers |
| Smearing digits | strip in a climb, crop of the height tape | display alpha hint, sharper clamp |
| First cockpit frame stalls | frame log on the first cut to the seat | six programs compiled and buffers uploaded under the curtain; stay outside until `ready` |
| Blotchy walls at night | night and lightning stills | 256 samples, smoothing |
| Sill line inside and outside differ | overlay of both sections in the build | canopy and sill come from AIRCRAFT's file |
| Hands look like a mannequin | one to one crop | rule in section 9 |
| Too much for one builder | M2 not complete when merging starts | order of section 9; old interiors remain |

# Acceptance

1. **Stills** at 2560x1440 and 5120x1440, noon, golden, night: `nycown@golden/cockpit`, `rio@golden/cockpit/f35`, `yosemite@forenoon/cockpit/warbird-prop`, `alps@golden/cockpit/airliner`, then all thirteen on one sheet. Panel no darker than two stops below the ground outside; no black areas without detail; no flat area over 12 by 12 cm.
2. **Attitude test** (node, 200 random attitudes, latitudes 0 to 70): HUD zero line, PFD horizon and projected world horizon parallel within 0.1 degree and 0.5 px. In the game: HUD line against the horizon found in the depth buffer, offset equal to the Earth's dip within 2 px.
3. **Light sweep** (node): sun through 360 degrees, dusk to night, cloud 1 to 0 to 1: no uniform steps more than 2 % between frames, except lightning.
4. **Turn strip**, `nycown@golden`, 6 s at 60 degrees of bank: the sun patch crosses the panel without steps or crawling edges; no pop in the frame log.
5. **Readability**: speed, height and heading readable from a half-size screenshot, over cloud, city and night sky.
6. **Weather**: two minutes in cloud below zero: ice from the edges, middle third clear, gone within a minute outside. Rain runs aft on front and side glass.
7. **Cost**: `gpu-passes.cjs` cockpit total at most 0.8 ms dry; whole frame from the seat not slower than from outside at the same place; main thread at most 0.4 ms.
8. **Switch off**: `?flags=-FINISH_COCKPIT` is today's cockpit.

# Open questions

1. IMAGE: will it replace the composer in its first milestone? If so I hand over `depth()` and `color()` instead of wrapping `RenderPass`.
2. FLIGHT: does it accept `runtime.seat`, and which key holds the reading zoom?
3. AIRCRAFT: can frame lines and nose skin come for all thirteen, or first for the four of M2?
4. Orchestrator: the HUD zero line shows the true horizon, slightly above the visible one, as in a real aircraft. Say if you want it on the visible edge instead.
