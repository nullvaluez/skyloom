# IMAGE: renderer core, temporal reconstruction, light in the shade, final picture

Build plan for `finish-image`. Line numbers are `finish/int` (1e9b4334) unless noted. "Measured" is a number from this machine or from a script in `audit/image/`; "estimate" is mine.

## 0. Verdict

- Stay on three 0.185.1 and WebGL2. Replace the composer, the governor and the sun shadow rig with our own frame graph.
- Render the world at 0.5 to 1.0 of native (two thirds at 5120x1440), rebuild native resolution over time, and let the render scale absorb load instead of removing scenery.
- The black shade has three causes, in this order: ambient light too weak against the sun (1.6 times at golden hour, 4 times at noon), a grade that pushes shadows to navy, a vignette on top. All three are fixed at the source. A test with real Midtown footprints shows the city keeps its deep shadows and gets its colours back (section 4.8).
- Expected at 5120x1440 over Manhattan: GPU 28 ms to about 10 ms after M1. Main thread: 8.6 profiled ms a frame can go; 5.0 to 5.6 of them are mine.

## 1. What the player sees today

1. **Shade is navy, then black.** `nyclow__forenoon`: the avenue between the towers and the whole park floor are one dark blue. In four of five daytime frames, pixels of code 8 to 40 have a blue to red ratio of 3.6 to 5.6 (Paris 2.0). Open shade in a photograph is about 1.4 to 1.8.
2. **The aircraft is a silhouette.** `fleet/photo-fighter`: hull side (6, 18, 36) in front of a cloud at (224, 231, 239).
3. **Tunnel vision.** The frame edges lose a quarter of their light and the corners two thirds (`Vignette offset .25 darkness .55`, `Effects.jsx:406`). On 32:9 that is most of the side view: white clouds go grey at the edges of `wide/yosemite__forenoon`.
4. **Highlights are capped.** Nothing in the day frames passes 250; sunlit cloud tops sit at 224 to 241.
5. **Shadows do not reach the city.** From 975 m the streets carry no readable sun shadows.
6. **Stutter.** In flight at 5120x1440: median 27 ms, 95th percentile 55 to 60. When the load rises, the governor removes scenery, which is the owner's worst complaint.
7. Yosemite and Rio are strong. The new picture must not flatten them.

## 2. Why

| Cause | Where | Evidence |
|---|---|---|
| Sun to shade ratio is wrong | `cinema-environment.js:62-63` (`fill` .18, `environment` .62), re-scaled by `architectural-daylight.js`, `look-grade.js:94`, `look-shadow.js:269`, `wild/air.js:195`; then per material `envMapIntensity` .25 to .85 | Shipped sun wall : shade wall = 22:1 at 25 degrees of sun, 18:1 at 45. Clear-sky daylight (IES) gives about 9:1 and 6:1 |
| Grade is five stacked curves in display space | `hdr-grade.js:149-176`, `wild/mood.js:164`; tint at `hdr-grade.js:121` | At EV -3 grey becomes 29 and skylit grey (16, 32, 60); at EV -4 (6, 16, 35) |
| Vignette | `Effects.jsx:406` | above |
| Hero paint is not pearl | `player-vector-hero-v5.glb`: base (.34, .41, .44) x vertex colour .8 = albedo .26 | With the shipped light it lands at EV -3.6 in shade; measured -4.0. **AIRCRAFT must repaint.** |
| **Not** a cause: ambient occlusion | `N8AO.jsx`, radius 56 m, exponent 5.45 | I suspected it and emulated its loop on a fighter: raw AO .99, loss under .1 EV |
| Shadow texels | `CinemaShadowRig.jsx`: 3 x 2048 maps stretched to 8 km, fitted to whole frustum slices | On 32:9 the middle cascade spans about 11 km: 5.4 m a texel. Most of it covers sky |
| GPU cost | 1.5x supersampling: 7680x2160 = 16.6 MP | scene 14.2 ms, cloud march 6.4 |
| Main thread | see 4.13 | 20.7 ms busy a frame with the profiler attached (639 frames, 1600x900) |

## 3. How others do it

- **Temporal upscaling.** Karis 2014 (https://advances.realtimerendering.com/s2014/) and Salvi 2016 (https://developer.download.nvidia.com/gameworks/events/GDC2016/msalvi_temporal_supersampling.pdf): jitter, reprojection, variance clip in YCoCg, tone-weighted blending. FSR2 (https://gpuopen.com/manuals/fidelityfx_sdk/fidelityfx_sdk-group__ffxfsr2): sample-count accumulation, reactive mask, Halton phases = 8 / scale². three's `TAAUNode` (https://threejs.org/docs/pages/TAAUNode.html.md) uses a 9-tap Lanczos2 resolve but is WebGPU only.
- **Occlusion.** XeGTAO (https://github.com/GameTechDev/XeGTAO, MIT): 3 slices x 6 samples cost 1.4 ms at 4K on an RTX 3070.
- **One sun, one atlas.** three r186 added `SunLight` with four cascades in one atlas (https://github.com/mrdoob/three.js/pull/34221). We take the idea, not the upgrade: our shader patches are anchored to r185 text.
- **Tone.** Gran Turismo 7's operator, adopted by BeamNG in 2026 (https://documentation.beamng.com/modding/lighting/tonemapping/): one operator that keeps hue, exposure before it, grading apart. BeamNG also uses local exposure. **I tried that on our frames and reject it: it washes the city out.**

## 4. The design

### 4.1 Frame graph and files

`Effects` and `PerfGovernor` go into `lib/fly/finish/image/replaces.js` in M1. `mounts.jsx` exports `Root`, which creates one `ImagePipeline` and renders from `useFrame(..., 1)`. No EffectComposer. A small facade `{ inputBuffer, outputBuffer, depthTexture, passes, setSize, render, setMainCamera }` goes to `registerComposer` (`step-safe.js:95`) and `window.__flyComposer`, because preflight, photo capture and the lounge use those handles. `gl.__flyMainDraw` keeps its shape (`FlyEffectComposer.jsx:209`): boot, terrain staging and the cockpit read it. `facade.render(0)` is how photo mode asks for a picture, twice at most; it therefore draws 8 jittered frames at scale 1 and resolves them, after a cut, before it returns.

| Order | Stage | Owner | Size | Jitter | Writes |
|---|---|---|---|---|---|
| 100 | sun atlas | image | 4096² depth | no | `flySunAtlas` |
| 200 | cockpit opaque, own projection, depth band | cockpit | render | yes | scene colour, depth |
| 300 | world: opaque, cut-out, transparents that sit on the ground | all | render | yes | `scene` RGBA16F + D32F |
| 400 | depth pyramid, occlusion | image | render | yes | `flyDepthLin`, composite A |
| 500 | sky: aerial, cloud shadow, clouds, mist | sky | render | yes | composite B |
| 600 | canopy glass, rain on glass | cockpit | render | yes | composite, alpha = 1 - reactive |
| 700 | **resolve** | image | output | no | history RGBA16F, velocity RG16F (M2) |
| 800 | native layer: trails, plumes, letters, HUD symbols, rain streaks | aircraft, screens, cockpit, sky | output | no | resolved colour |
| 900 | motion blur, bloom, sharpen, exposure, operator, dither | image | output | no | canvas |

`scene` is never overwritten after stage 300, because its alpha carries the tag (4.4). Composites ping-pong between two more targets. At 3413x960: three RGBA16F and two D32F = 105 MB; output history 2 x 59 MB. Together 223 MB, against about 400 MB for today's 7680x2160 colour and depth buffers.

Files in `lib/fly/finish/image/`: `pipeline.js` (stages, targets, facade), `view.js` (4.2), `resolve.js`, `movers.js`, `scale.js`, `shader-gate.js`, `frame-block.js` (4.7), `skylight.js`, `occlusion.js`, `sun-shadows.js`, `display.js`, `lens.js`, `legacy-hosts.js` (runs `ImmersiveCloudPass`, `AerialPerspectiveEffect`, `SkyOverlayPass`, N8AO until their owners replace them), `api.js` (all that others import). Gates: `scripts/finish/image-reproject.mjs`, `image-operator.mjs`, `image-gate.cjs`.

Preflight: `createComposerPreflight(gl, scene, camera, facade)` works as it is; it needs only `passes` and `inputBuffer`. Our quads expose `scene`, `camera` and `fullscreenMaterial` so it warms them.

### 4.2 View data and reprojection

`view.js`, first thing in the priority 1 callback: `camera.updateMatrixWorld()`, then in doubles

- `eye = camera.position + origin.anchor` (absolute). A rebase therefore cancels by itself.
- `M` = linear part of `camera.matrixWorld`, `V` = linear part of `matrixWorldInverse`. Under TRUE_SCALE these are anisotropic (`true-scale.js`), so never build them from the quaternion.
- `C = near/(far-near)`, `D = far*near/(far-near)`; linear distance = `D/(depth + C)`; sky is `depth == 0`.
- Jitter `j` in render pixels, Halton(2,3) - .5, phases `ceil(8/scale²)` (18 at two thirds). A texel (i, k) was sampled at `(i + .5 + j.x, k + .5 + j.y) / renderSize`. Apply for stages 200 to 600 only: `P[8] += 2*j.x/RW; P[9] += 2*j.y/RH; projectionMatrixInverse = inverse(P)`, and put the exact old matrices back after 600. Labels and picking never see jitter.

Reprojection in the shader, camera-relative, so that all numbers are small:

```glsl
// uM, uV: this frame's M and last frame's V; uInv = 1/(P00,P11) now; uPrj = (P00,P11) then; uMove = eye - prevEye (absolute)
// uBend = (eye - bendCentre).xz now, (eye - prevBendCentre).xz; uK = bend k now, then
vec3 flyPrevClip(vec2 ndc, float depth, float dist) {          // dist = D/(depth+C), or the cloud's own distance
  vec3 o = uM * vec3(ndc * uInv * dist, -dist);
  if (depth > 0. || dist < 5e5) {
    vec2 a = o.xz + uBend.xy, b = o.xz + uBend.zw;
    o.y += uK.x * dot(a, a) - uK.y * dot(b, b);                 // take this frame's curvature off, put the last one's on
    o += uMove;
  }
  vec3 v = uV * o; return vec3(uPrj * v.xy / -v.z, -v.z);
}
```

**Measured** (`reproject-proof.mjs`: exact doubles against emulated float32, 5 m to 300 km, 750 m/s, 60 degrees/s, a 10 km rebase in that very frame, changing k0 and field of view): error at most .001 output pixel, .003 with the bend 60 times stronger. In Enhanced the bend term itself is worth .01 pixel at most; it stays because it is free and covers every style.

**Cuts.** History is dropped when `warpEpoch`, camera mode owner, main camera or output size changes, when someone calls `cutHistory()`, or when the eye moves more than `max(50 m, 4 x expected)` or turns more than 25 degrees in a frame. For the first 3 frames after a cut the kernel widens (Gaussian, sigma .6 output px).

### 4.3 The resolve

One pass at output size. Constants come from the simulation in `spike/taau*.py` on a real city frame.

1. Nearest depth of a 5-tap cross (reversed: the largest); that texel's tag and depth give the motion for this pixel.
2. Previous position: tag id > 0 uses `uMoverClip[id] * vec4(ndc, depth, 1)`; else `flyPrevClip`, with the cloud's distance and wind when the sky says the cloud covers the pixel (transmittance < .5) or depth is 0.
3. Current colour: 3x3, Lanczos2 in output pixels, clamped to the 3x3 minimum and maximum. Work on `c/(1 + max(c)*exposure)` in YCoCg.
4. History: 5-tap Catmull-Rom, plus an unsharp of `.22 * .5*(4fx(1-fx) + 4fy(1-fy))` times (centre - neighbour mean). f is the fractional position.
5. Variance clip: Gaussian 3x3 moments, 1.0 sigma moving, 1.75 parked.
6. Disocclusion: stored previous distance < .97 x expected - 1 m means "was covered": weight 0.
7. Blend: `beta = clamp(sum of weights, 0, 1)`; `N = min(prevN, Nmax)`; `a = beta/(N + beta)`; store `N + beta`. `Nmax` = 24 parked, 8 above half a pixel of motion, 10 on water, times `1 - reactive`. NaN or infinity: take the current colour.

What the simulation says, two thirds scale, 1.4 px of motion a frame:

| Variant | dB | sharpness (1 = ideal) |
|---|---|---|
| native, one sample, no AA | 25.8 | 1.52 (aliasing) |
| bicubic history, 16 frames | 28.2 | .59 |
| Lanczos both, 8 frames, final sharpen | 29.8 | .73 |
| same, **no clamp at all** | 30.0 | .76: softness comes from resampling, not from clamping |
| with the .20 unsharp | 29.6 | **.98** |
| parked, 24 frames | 32.8 | .88 |

In motion, scale .55 to 1.0 all land between 28.3 and 30.0 dB: **resolution steps will not show in flight.** 

**Not proven: that it beats today's supersampling in motion.** In this test today's method wins: 40 dB and flicker 1.6 codes, against 29.6 dB and 3.2 for ours moving and .5 parked (one raw sample: 8.5). The test image has no detail finer than a third of a pixel, which flatters supersampling; real geometry does. Only the GPU can settle it, so the side by side with today, in motion, is the first check of M1a. If ours loses, raise the floor of the scale to .77 (about +1.3 ms) before touching the sharpening.

### 4.4 Tags and movers

Alpha of the scene target carries two things: which rigid body, and how much of the pixel's light is indirect.

```glsl
float flyTag(float indirectShare) { return 2. * float(FLY_MOVER) + clamp(indirectShare, 0., .996); }   // FLY_MOVER defaults to 0
// decode: id = floor(a*.5); s = a - 2.*id;  s >= 1. means an old material that wrote alpha 1: world, share .4
```

- Every lit three material gets it without work: the pipeline patches `ShaderChunk.opaque_fragment` under `FLY_IMAGE`. The share is luma of `reflectedLight.indirectDiffuse + .5*indirectSpecular` over luma of `outgoingLight`. Unlit materials write share 0.
- Blending must not touch the tag: during stage 300 a wrapper on `gl.blendFuncSeparate` replaces the alpha factors with (ZERO, ONE). When the lock goes on or off, call `state.setBlending(CustomBlending, AddEquation, OneFactor, ZeroFactor)`: `WebGLState.js:749` then forgets its cache.
- Uses: occlusion darkens only the indirect share; SKY's cloud shadow darkens only `1 - share`; the resolve picks the motion.
- `uMoverClip[id]` (ids 1 to 7) = previous clip from current (ndc, depth): `P' V' W' W^-1 V^-1 P^-1`, built in doubles, uploaded once. It works for any projection, so the cockpit fits with its own.
- M1: `tagMover(flight.playerRig, 1)` runs from my side whenever the rig changes. Nobody has to act for the player aircraft to be sharp.

### 4.5 Native layer

Objects on layer 30 are drawn after the resolve at output size, unjittered, blended into the resolved colour. A full-screen pass first writes output-size depth from the render depth (`gl_FragDepth`, nearest; .2 ms, only if the layer has something visible). History is not touched, so thin bright things neither ghost nor blur. In M1, `SkyOverlayPass` runs here with everything already registered on layer 29 (contrails, exhaust, smoke, tracers, far traffic, glow points, propeller discs, rain); `setOverlayGate` then gets the output size. `PoiLetters` moves here through `toNative()`.

### 4.6 Dynamic resolution

- `initialRenderDpr()` (`render-resolution.js:27`, mine) returns `min(devicePixelRatio, 2)` with the switch on: no supersampling. The canvas never changes size again; DPR steps end.
- Steps: 1, .92, .84, .77, .72, .667, .62, .58, .54, .50. Start at `clamp(sqrt(3.4e6/outputPixels), .58, 1)`: .68 at 5120x1440, .96 at 2560x1440, 1 at 1080p. The last three target sets are kept, so going back and forth allocates nothing.
- Input: `EXT_disjoint_timer_query_webgl2` around the whole pipeline, one query in flight per frame, median of 9. Target = .75 of the presented interval (12.5 ms at 60). Over target for 20 frames: down one step, two if over 1.3x. Under .8x for 150 frames: up one. At most one change in 1.5 s, never during a cut.
- Without the extension: if frames are late and `lastWorkMs()` is under 60 % of the interval, the GPU is the cause: step down.
- CPU-bound frames never lower the scale. At the floor for 8 s the only further step is `setCinemaEffectLevel(1)` (cloud steps). **Scenery is never removed.** `holdGovernor` and `__flyGovPin` hold the scale.

### 4.7 Shader gate and frame block

`installImageRenderer(gl, camera)` runs in `FlyCanvas` `onCreated` before anything compiles (seam 1). It wraps `gl.shaderSource` on the main context only, so the hangar canvas is untouched. On the final text it:

1. adds `#define FLY_IMAGE 1` and the uniform block `FlyFrame` after the precision lines;
2. fragment shaders: `texture2D` maps to an overload with `flyF.time.w` as mip bias (log2 of the render scale, -.58 at two thirds);
3. moves known screen patterns every frame: `gl_FragCoord.xy` inside `wbBayer4`, `wfDither`, `cloudSampleJitter`, `interleavedGradientNoise` and the `.06711056` hash becomes `(gl_FragCoord.xy + flyF.dither.xy)`. The offset walks the 16 cells of a 4x4 tile, so an existing screen-door fade averages to its exact opacity;
4. M2: hoists shared uniforms. For each name given to `hoistUniforms({ uCinemaKey: holder, ... })` the declaration is removed and `#define uCinemaKey flyF.uCinemaKey` added. The block has an instance name, so three sees `FlyFrame.uCinemaKey`, finds no such key and never uploads it.

The block is `layout(std140)`, bound once a frame at binding 0, which every program uses by default (nothing in the repo uses uniform buffers). `flushFrameBlock()` compares about 700 floats and uploads only on change, before each `render` of the frame. After stage 900 the block goes **neutral** (no ambient, no jitter, image-based diffuse back on) until the next frame, so a scene with its own lights, such as today's cockpit, keeps its look.

Global samplers (sun atlas, last frame's colour, linear depth) sit on texture units 29 to 31, which three never allocates. `gl.useProgram` sets the sampler uniform once per program. They still count toward the 16 per fragment shader.

Cost: every program text changes once, so each player pays one round of shader compiles on the first visit, including the ground program's 24 s link. Merge it before LAND's new ground program to pay once. `wild/shader-keeper.js:38` reads `getShaderSource`, so it keeps working.

### 4.8 Light in the shade

`skylight.js`, called at the end of `updateCinemaFrame` (after `cinema-frame.js:88`). It replaces the pile of multipliers with one physical relation. Units: scene-linear irradiance, where today's sun is 5.44 at 25 degrees.

- Sky irradiance on level ground, clear air with scattered clouds, by sun elevation: -6: .004, -3: .02, 0: .07, 3: .34, 7: .49, 12: .62, 20: .78, 26: .87, 45: 1.09, 65: 1.22 (IES clear-sky diffuse x .0684 per klx x 1.15). Overcast blends to `.079*(.3 + 21 sin el)`.
- Sky colour at luminance 1: day (.84, 1, 1.43), golden (.74, .98, 1.62). The atmosphere model's own blue to red ratio of 4.2 is too blue for a white-balanced frame.
- Ground bounce `D = albedo * (sunE * sinEl + U) * .9`, albedo from LAND's local ground colour, default (.17, .16, .15).
- Five-colour ambient: up `U`, down `D`, side `T = .5(U+D)`, toward the sun `S = .5(1.15U+D)`, away `A = .5(.9U+D)`. `flyAmbient(n)` = `n.y²*(n.y>0 ? U : D) + s²*(s>0 ? S : A) + (1-n.y²-s²)*T`, with `s = dot(n.xz, sun azimuth)`.
- Strength `SHADE`: noon .66, forenoon .70, golden .87, dusk and night 1. Movers get 1. **This is the dial for the owner's taste.** I tested .7 and 1.0: both keep the streets black.
- Shader: `lights_fragment_begin` (three's and `CSMShader`'s copy) adds `flyAmbient(n) * flySkyShare` to `irradiance`; `lights_fragment_maps` skips `getIBLIrradiance` when the block is live. That ends the hidden `envMapIntensity` dimming for diffuse light and saves the lookup. Specular still uses the environment map. The hemisphere light goes to 0.

**Measured** (`city-light-*.jpg`: Midtown footprints and heights, ray-marched sun and sky visibility, today's light and grade against the new):

| Mean code | today | new |
|---|---|---|
| shaded walls, 25 degrees | (25, 51, 94) | (43, 53, 83) |
| shaded streets, 25 degrees | (3, 25, 62) | (22, 28, 48) |
| shaded walls, golden | (41, 80, 141) | (55, 77, 127) |
| whole frame p1 / p5 / p95, 25 degrees | 18 / 21 / 207 | 22 / 26 / 208 |

Contrast is unchanged; the navy is gone. A flat lift without visibility greys the city (`tone-nycown-noon.jpg`, lower row), so the light never ships without occlusion. Hero side at 25 degrees: measured (6, 18, 36) today; computed (45, 59, 78) with the new light on today's paint and (91, 101, 118) on a paint of albedo .5.

### 4.9 Occlusion

`occlusion.js` replaces N8AO in M2. Linear depth with 5 mips (R32F, .1 ms), then ground-truth occlusion at render size: 2 slices x 4 steps a side, noise rotated by frame, radius `clamp(.08 * distance, 1.2 m, 60 m)`, occluders fade out over the radius so an aircraft never darkens the city below it. One 5x5 depth-aware blur; the resolve removes the rest. Applied to the indirect share only:

`v = max(V, ((V*a + b)*V + c)*V)` (multi-bounce after Jimenez for albedo .35: a .382, b -1.037, c 1.655), `colour *= 1 - share*(1 - v)`. No exponent.

60 m is enough: in the Midtown test, a 60 m search at strength .7 gives the same darks as full physical light with true sky visibility (p1/p5 23/27 against 22/27). So no separate city height field.

### 4.10 Sun shadows

`sun-shadows.js` replaces `CinemaShadowRig` in M2. One directional light in the scene (`runtime.sunLight`, `castShadow = false`), one 4096x4096 depth atlas (32-bit, compare on):

- Row 0: hero 1024² at x 0, cockpit 1024² at x 1024 (COCKPIT draws it), regional terrain 2048x1024 at x 2048 (M3, takes over `TerrainShadowRig`).
- Rows 1 to 3: ground slices, 4096x1024 each. Clip the view frustum to the slab from ground - 60 m to the tallest nearby building; split near distance to 9 km geometrically; light-space x follows the camera's right axis, so a slice is wide and shallow like the view. Snap to texels. At 2 km a texel is about 2 x 1 m, against 5.4 m today.
- Drawn by three itself: per row set `atlas.scissor` and the shadow's viewport, then `gl.shadowMap.render([light], scene, camera)`. `customDepthMaterial`, instancing and culling stay as they are. Casters are drawn without the world bend; receivers take their own bend off before the lookup.
- Every frame: hero, slice 1. Alternate frames: slices 2 and 3, each keeping the matrix it was drawn with. Above 4.5 km over the ground only the hero.
- Lookup in `lights_fragment_begin` for the light that matches the sun's direction: 5 taps rotated by `flyDither()`, slices joined by dither over 8 % of their length, bias 1.2 texels along the normal.

The ground program goes from three shadow samplers to one, and from three BRDF evaluations to one. The predecessor's notes put direct light at 8 of the ground program's 24 s link.

### 4.11 Display

One pass, one operator. It keeps today's approved look above EV -2 and changes the toe, the shade tint, the vignette and the very top. Fit against eight real frames, on the pixels above EV -2 that are not navy shade (58 to 87 % of each frame): mean difference 5.6 codes at noon, 5.4 forenoon, 1.8 golden, 3.5 night. Sheet: `operator-sheet.jpg`. Constants: `operator.json`.

```glsl
float flyCurve(float t) {                       // t = log2(x/.18)
  float g = t + (1.-S)*.45*log(1. + exp((T1 - t)/.45));        // below T1 the slope falls to S: open toe
  g -= (1.-SH)*.6*log(1. + exp((g - 1.6)/.6));                 // shoulder
  return 1./(1. + (1./V0 - 1.)*exp2(-N*g));                    // already display-encoded
}
vec3 flyDisplay(vec3 x) {                       // x = scene-linear * exposure * 2^EV
  x = mix(x, vec3(luma(x)), CROSS); vec3 c = vec3(flyCurve(..r), flyCurve(..g), flyCurve(..b));
  // saturation: (S0 + BLUE*wB + GREEN*wG + WARM*wR) * (1 - .35*sat) * mix(SATTOE, 1, ss(.06,.30,y)), limited to the gamut
  // then + (shR, 0, shB) * shade mask + (ltR, 0, ltB) * light mask      exact masks: spike/tone.py op()
}
```

| | EV | N | V0 | SH | S | T1 | S0 | BLUE | GREEN | WARM | shR / shB |
|---|---|---|---|---|---|---|---|---|---|---|---|
| noon (45+) | -.12 | 1.25 | .58 | 1.16 | .62 | -2.3 | 1.26 | .14 | .25 | -.05 | 0 / .008 |
| forenoon (25) | -.09 | 1.28 | .595 | .95 | .62 | -2.3 | 1.26 | .20 | .25 | -.06 | 0 / .010 |
| golden (7) | -.12 | .90 | .577 | 1.10 | .88 | -2.8 | 1.60 | .40 | .25 | -.09 | -.006 / .026 |
| night | .63 | 1.04 | .508 | .74 | .80 | -4.0 | 1.20 | .11 | .25 | .04 | -.004 / .020 |

Interpolate by sun elevation; twilight blends golden to night between 0 and -10. **First job in M1b:** dump the real HDR buffer for these poses and rerun `spike/fit2.py`. My inputs were 8-bit frames run backwards, which is unreliable where red was clipped: water and night sky.

- **Exposure.** `e.exposure` moves out of `cinemaEnvironment` (it becomes 1 there, so the aerial and cloud passes stop applying it) into the display pass. M3 adds adaptation of at most -.5 to +.6 EV from a 1x1 target, .5 s up, 1.2 s down, snapping on cuts, no read-back.
- **Vignette** goes. A lens falloff of 5 % at the very corner stays.
- **Bloom** (`lens.js`): 7 levels from half output size, 13-tap down, 9-tap tent up, no threshold, mixed at .035 day, .06 dusk, .10 night; input clamped at 64 x mid grey. The sun disc keeps its real strength and is hidden by clouds, so glare comes from this chain.
- **Motion blur** (M2): 8 taps along the velocity, shutter .35 of the frame, at most 24 px, only above 2 px; movers and cockpit excluded; off with reduced motion. It replaces the radial smear of `SpeedLines.jsx`.
- **Sharpen**: RCAS form, .3 parked to .6 moving, before the operator. **Dither** ±.5 code, triangular. No film grain, no SMAA.

### 4.12 Reflections

M2 gives `flyReflect(vec3 viewPos, vec3 reflDirView, float rough)` returning radiance and confidence: 16 screen steps and 4 bisections through last frame's linear depth, colour from the resolved history. Only materials with `#define FLY_REFLECT 1` declare the two samplers. Water first, wet runways second; glass and aircraft take SKY's probe, because what they mirror is mostly off screen. For LAND's water it replaces the planar pass (1.07 profiled ms of main thread); misses fall back to SKY's probe.

### 4.13 Main thread

`nyc.cpuprofile`: Manhattan at 180 m/s, 1600x900, 639 frames, 20.7 ms busy a frame with the sampler on; assume about .8 of that without it. Render call 9.45, frame callbacks about 6, HUD label canvas 1.05, native code 3.0. (`inspectCinemaResources`, .29, is only there because the profile ran with `graphicsReview=1`.)

| # | Change | Now | Saves | Who | When |
|---|---|---|---|---|---|
| 1 | Frame block: `upload` 2.5 and `refreshMaterialUniforms` .3. On the ground program 139 of 145 custom uniforms are the same for every tile | 2.8 | 2.0 | image | M2 |
| 2 | Ground queries: 1.28 a frame of `getGroundAt` over all engines. Ask once per tile, in the worker | 1.3 | 1.1 | city, land | their M1 |
| 3 | Planar water reflection | 1.07 | 1.07 | land + `flyReflect` | M2 |
| 4 | Static subtrees out of the scene walk: `projectObject` 1.16, matrix updates 1.0. Chunk roots get `matrixAutoUpdate = matrixWorldAutoUpdate = false` | 2.2 | 1.0 | image rule, all | M2 |
| 5 | Sun atlas: shadow maps 1.55, material registration .23 | 1.8 | 1.0 | image | M2 |
| 6 | HUD label canvas: redraw on change, at most 30 Hz | 1.05 | .85 | screens | their M1 |
| 7 | Fewer materials and draws, sorted by program. `setProgram` is 4.4 inclusive | | .6 | city, image | M2 |
| 8 | Preflight: check an eighth of the objects a frame plus the changed ones | .61 | .5 | image | M2 |
| 9 | Post chain: 14 quads with fixed state instead of effect passes (estimate) | .9 | .5 | image | M1 |
| | **Total** | | **8.6 profiled, about 7 real** | | |

Rows 1, 4, 5, 8 and 9 are mine: 5.0 profiled. Row 7 is shared with CITY.

### 4.14 Engine

- **WebGPU:** no, not now. three issue 30560 is still open (latest numbers 15 Sep 2026, r186, M4 Max: 2.88 ms submit against 2.20, 80 % more GL calls on the WebGL2 fallback), and forum thread 91904 reports 2x CPU and 5 to 10x first-frame cost on many-mesh scenes. It would buy compute (culling, histogram), cheaper bindings in theory and more texture slots. It would cost every shader patch we have. Look again when 30560 closes.
- **Unreal:** the brief is out of date. 5.9 shipped an experimental browser export on 10 Dec 2026 (https://app.cinevva.com/news/2026-12-13-unreal-5-9-browser-export, https://forums.unrealengine.com/t/web-platform-experimental/2852880): WebAssembly and WebGPU, mobile renderer, no Nanite, no virtual shadow maps, code projects only. Still no: it is a rewrite for a weaker renderer.
- **Unity 6 web:** same rewrite, same answer.
- Do not upgrade three during this pass.

## 5. Cost at 5120x1440, Manhattan (estimates, except "today")

| GPU ms | today | after M1 | finished, my share |
|---|---|---|---|
| world | 14.2 | 3.9 | land, city, aircraft |
| clouds, composite, aerial | 9.4 | 3.1 | sky |
| sun shadows | 1.5 | 1.5 | 1.0 |
| occlusion | in "rest" | .3 | .55 |
| resolve | | .8 | .8 |
| native depth | | .2 | .2 |
| bloom, motion blur, display | 1.6 with SMAA | .5 | .8 |
| **total** | **28** | **about 10** | **2.35 + 1.0 shadows** |

The world figure uses a fit of today's cost (1.3 ms fixed + .78 ms per megapixel). My share is .35 over the 2.0 budget; motion blur (.25) is the first thing to go. Main thread: .4 ms, as budgeted. One 4096² depth atlas is 64 MB, against 63 MB for the three maps today.

## 6. Milestones

**M1: reconstruction.** Two merges. The first is what everybody builds on.
- *M1a (about 1 hour, mostly builds and captures; merge at once):*
  1. `shader-gate.js` and `frame-block.js` with time, dither, mip bias. Check: all programs compile.
  2. `view.js`, `pipeline.js`, `legacy-hosts.js` at scale 1, no jitter. Check: same picture as before, apart from SMAA.
  3. `resolve.js` at scale 1, then two thirds; tag, blend lock, `tagMover` for the player; cuts. Check: film strips side by side with today's build at `nycown`, `nyclow` and `yosemite`, 180 m/s and a 30 degree/s turn.
  4. Layer 29 overlays and letters into the native stage.
  5. `scale.js`, `render-resolution.js`, retire `Effects` and `PerfGovernor`.
- *M1b (about 40 minutes):* `display.js` with the operator refitted on HDR dumps, vignette gone, new bloom, `skylight.js` with `flyAmbient`. N8AO stays as it is until M2; it already keeps the new light out of the streets.
- Works at the end: chase view, photo mode, lounge, warps, title, all hours. Known gap: today's cockpit draws straight on the canvas and is aliased until COCKPIT moves to stage 200.

**M2: the full design.** Sun atlas; occlusion; uniform hoisting; static scene walk; preflight; motion blur; `flyReflect`; movers 3 to 7 for close traffic; velocity target. Retires `CinemaShadowRig`, N8AO.

**M3: polish.** Exposure adaptation; photo mode that accumulates 32 jittered frames at 2x (takes over `PhotoCapture`); regional shadow tile (takes over `TerrainShadowRig`); contact shadows and softer penumbra on the hero; sharpening and scale floor tuned on the owner's monitor.

## 7. Contracts

Everything is imported from `lib/fly/finish/image/api.js`. In GLSL write `#include <fly_image>` after `#include <common>`. Lit three materials get the ambient light, the sun shadow and the tag automatically.

### 7.1 What each kind of thing must do

| Thing | Do this |
|---|---|
| Static world, opaque | Nothing. Write depth. `gl_FragColor.a = flyTag(share)` in your own ShaderMaterial (share 0 if unlit) |
| Rigid mover (aircraft, close traffic) | `tagMover(root, id)` once, `setMover(id, matrixWorld)` each frame after the final pose. `MOVER.PLAYER` = 1 (I do both until AIRCRAFT takes over), `MOVER.COCKPIT` = 2, 3 to 7 close traffic: `allocMover()` / `freeMover(id)` |
| Many small movers (cars, boats, far traffic) | Nothing. Keep them at least 1.5 render px wide with `flyPointPx`, and let light fall with coverage |
| Deforming or spinning parts, wind in trees | Nothing. Slow deformation is handled by the clamp |
| Cut-out (leaves, fences) | `flyAlphaClip(alpha, .5)` instead of `if (a < .5) discard`. No alpha-to-coverage. Mips must keep coverage (the texture packs do) |
| Fades between levels of detail | Incoming `flyFadeIn(k)`, outgoing `flyFadeOut(k)` with the same k: together they cover every pixel. Over at least .4 s |
| Transparent on the ground (road light, decals) | Normal pass, `depthWrite: false` |
| Transparent in the air (trails, plumes, letters, propeller disc, rain streaks) | `toNative(object3D)`: output size, sharp, depth-tested, no ghosting |
| Glass | Stage 600. Write alpha `1 - reactive`: .6 where drops move, 0 elsewhere |
| Surfaces that change by themselves (screens, flashing light) | `gl_FragColor.a = flyTag(share)`, and in stage 600 or your own composite lower alpha there |
| Water | `flyTag(0.)` and `#define FLY_WATER 1`: no occlusion, short memory |
| Noise and dither | `flyDither()`. Never `gl_FragCoord` on its own, never a per-frame `Math.random` seed |
| Patterns on the ground or walls | Lock them to `flyWorldXZ(scenePos)`; fade detail finer than `2.*flyPx(dist)` |
| Bright sub-pixel detail | Keep a pixel's radiance under 60 x mid grey unless it is a light |

### 7.2 GLSL in `fly_image`

`float flyDither()` (0 to 1, exact over 16 frames), `flyFadeIn(float k)`, `flyFadeOut(float k)`, `flyAlphaClip(float a, float cut)`, `vec4 flyTex(sampler2D, vec2)` and `flyTexArray(sampler2DArray, vec3)` (mip bias; `texture2D` is remapped for you, plain `texture()` is not), `float flyPx(float dist)` (metres per output pixel), `float flyPointPx(float metres, float dist, float minPx)`, `vec2 flyWorldXZ(vec3 scenePos)` (scene units, stable across rebases), `vec3 flyAmbient(vec3 nTrue)`, `float flySunShadow(vec3 viewPos, vec3 nView)` (M2), `float flyTag(float share)`, `vec4 flyReflect(vec3, vec3, float)` (M2, needs `FLY_REFLECT`). Global `float flySkyShare`: set it below 1 before the lights chunk where you know the sky is blocked (baked occlusion, height above the street, a cabin).

Block `flyF`: `time` (s, frame, dt, mip bias), `dither`, `res` (render xy, output zw, px), `jitter` (now xy, last zw, render px), `eye` (scene xyz, w = scene units per true metre), `anchor` (floating origin modulo 45056 in xy), `bend`, `sunDir` (true space), `sunE` (irradiance rgb, w = exposure), `amb[5]`, `wet` (rain 0..1, wetness 0..1, snow 0..1, wind m/s).

### 7.3 JavaScript

- `flyView`: `{ frame, dt, eye, prevEye, view, projection, projectionJittered, jitter, renderW, renderH, outW, outH, scale, cut }`. Valid from priority 1, stages 100 to 900. Eyes are absolute metres in doubles.
- `addStage({ name, order, run(ctx) })` returns a remover. `ctx`: `{ gl, camera, view, scene, color, depth, depthLin, target, swap() }`. Read `color`, draw into `target`, call `swap()`. Restore GL state through three.
- `toNative(object)`, `tagMover`, `setMover(id, matrixWorld, { view, projection, depthRange })`, `cutHistory(reason)`, `withNeutralFrame(fn)` for a scene with its own lights.
- `setCloudInfo(texture, { windXZ })`: RG16F, r = distance to the cloud in scene units / 1000, g = transmittance.
- `hoistUniforms(holders)`: shared uniform objects, the same object in every material.
- Events: `imageScaleChanged(scale)`, `imageCut(reason)`.

### 7.4 By area

- **SKY** gives: stage 500 with alpha 1 (or 1 - reactive in lightning), `setCloudInfo`, `skyState = { sunE:[r,g,b], skyUp:[r,g,b], horizonSun, horizonAway, exposureHint }` in scene-linear irradiance or radiance, not exposed; the environment map at physical scale with `environmentIntensity = 1`; rain, wetness, snow, wind. Gets: jitter, matrices, tag alpha for the cloud shadow (`colour *= 1 - (1-share)*(1-cloudSun)`), dither. Sample your cloud history at unjittered uv.
- **LAND** gives: local ground albedo within 500 m (rgb, 1 Hz), ground height under the view, tallest nearby building or null; water that is blue by its own shader, because the grade no longer paints dark pixels blue. Gets: two texture units back in the ground program (M2), `flyReflect`.
- **CITY** gives: `cityTopM` near the view; opaque facades with `envMapIntensity = 1`; night windows that hold a footprint of 1.5 px. Gets: shadows to 9 km, 60 m occlusion.
- **AIRCRAFT** gives: hull albedo .45 to .6, metalness under .1 on paint; trails, plumes, propeller discs in the native layer; mover calls. Gets: full-strength ambient light, own shadow tile.
- **COCKPIT** gives: stage 200 (opaque, depth in the reserved band .9 to 1), stage 600 (glass), HUD symbols in the native layer, `setMover(2, …)` with its projection. Gets: mover 2, shadow tile, output-size depth.
- **FLIGHT** gives: final camera, field of view and shake before priority -1; `cutHistory` on hard cuts. Gets: motion blur.
- **SCREENS** gives: settings `motionBlur` 0 to 1 (default .5), `renderScaleFloor`; hides the old DPR rungs. Gets: `flyView.projection` (unjittered) for labels.

## 8. Seams in shared files

1. `components/fly/FlyCanvas.jsx`, `onCreated`, right after line 256 (`installUltraSubmission`): `if (FINISH_IMAGE_ON) installImageRenderer(gl, camera);`
2. `lib/fly/cinema-frame.js`: after line 88 (`updateWildMood`) an IMAGE block `if (FINISH_IMAGE_ON) applySkylight(e, runtime, dt)`; after line 76 (`applyPhysicalSky`) a SKY block if SKY wants one. Skylight must run last.
3. `components/fly/FlyScene.jsx:3810` `<directionalLight ref={sunRef}>`: stays the only directional light and the first in the scene. Lamps are point, spot, baked or emissive.
4. No edits to `Effects.jsx`, `FlyEffectComposer.jsx`, `PlayerPlane.jsx`, `world-bend.js`.

## 9. Delete or switch off (while FINISH_IMAGE is on)

M1: `Effects`, `PerfGovernor`, vignette, SMAA, `HDRGradeEffect`, `FilmGradeEffect`, SpeedLines smear, supersampling. M2: `CinemaShadowRig`, N8AO, CSM, terrain uniform skipping in `ultra-submission.js`. M3: `PhotoCapture`, `TerrainShadowRig`. Bypassed by `skylight.js`: the fill and environment multipliers of `look-grade`, `look-shadow` and `wild/air`.

## 10. Risks and how to see them

| Risk | Detection | Answer |
|---|---|---|
| Ghosts behind aircraft, wings, bridges | `strip` with history on and off; count pixels brighter by 12 codes behind the trailing edge | tag missing; disocclusion test |
| Shimmer on city edges | jump-and-back count per 10,000 px over .6 m steps, must stay at or under today | longer memory, wider kernel |
| Soft in motion | gradient energy against a 16-sample still, at least .9 | unsharp up to .25, scale floor to .72 |
| A material writes odd alpha | debug view `__flyImage.view('tag')` | `flyTag` |
| Labels tremble | the camera is jittered outside stages 200 to 600 | assert the matrices are restored |
| City looks washed out | p5 at or under 42 and p95 - p5 at least 160 in `nycown@noon` | SHADE down to .55 |
| Water or night sky turns grey | mean blue/red of water at least 1.8 | LAND's water colour, operator refit |
| First visit compiles longer | boot time at first load, `shader-keeper` log | merge M1a before the new ground program |
| GPU timer missing or lying | `__flyImage.stats.gpuMs` null | interval rule in 4.6 |
| Context loss | force it in review | rebuild targets, block, sampler map |

## 11. Acceptance

- `node scripts/finish/image-reproject.mjs`: maximum error .01 px in every case.
- `gpu-passes.cjs --pose=nycown --size=5120x1440`: sum at most 12 ms after M1, before other areas add cost.
- `shoot.cjs --size=wide --strip=nycown:8:180:.3`: median at most 16.7 ms, 95th percentile at most 22 (55 to 60 today), at most two scale changes after the first 3 s, no pop.
- Stills `nycown@noon,forenoon,golden,night`, `nyclow@forenoon`, `yosemite@forenoon`, `rio@golden`, `cruise@noon`: blue/red of pixels between code 8 and 40 between 1.0 and 2.2; no edge darkening beyond the 5 % corner falloff; sunlit cloud tops at least 230 at noon and in the forenoon.
- `nyclow@forenoon/orbit:90:-6:30/fighter`: hull side at least 40 with today's paint and 85 with the new one, bottom at least 35.
- Orbit round the aircraft at 60 degrees/s: no trail behind it. Parked for 1 s: wires of the George Washington Bridge unbroken.
- Rebase flight (12 km straight), warp, cockpit in and out, photo mode, lounge: no smear, no black frame.
- Switch off (`?flags=-FINISH_IMAGE`): the game before the pass, unchanged.

## 12. Open questions

1. **Frame rate on the 120 Hz monitor.** Ultra is paced at 60 today. I plan for a steady 60 with a 12.5 ms GPU target. 120 would need about 6 ms and half resolution. Keep 60?
2. **SHADE.** Judge first at .66/.70/.87 on real frames; it is one number.
3. **Order of merges.** M1a before LAND's ground program, so that players compile once.
4. **Cockpit gap.** Between my M1 and COCKPIT's M1 the cockpit view is aliased. Acceptable on the integration branch?

Evidence in `audit/image/`: `reproject-proof.mjs`, `operator.json`, `operator-sheet.jpg`, `city-light-{forenoon,golden,noon}.jpg`, `tone-*.jpg` (first curve and the flat-lift trap), `spike/` (all scripts).
