# SKY: clouds, air, sun, weather, night

Verdict: rebuild the clouds and the air; keep the physical sky underneath. The Hillaire 2020 tables in `lib/fly/atmosphere/` are correct and stay. The cloud field, its light, its upsampling and the five haze layers on top of the sky are the problem, and they are replaced by one field, one light model and one air. A CPU prototype of the new clouds is finished and calibrated against a path tracer. Its pictures are in `audit/sky/sheet-final.png` (sun ahead, sun behind, over a deck, forenoon) and `strip2.png` (through a cloud); its code, `render2.mjs`, is the reference for the shaders.

Cost: today the march (6.4), the composite (1.7) and the aerial pass (1.3) take 9.4 ms over Manhattan at 5120x1440. The new sky is estimated at 1.8 ms over a city and 2.2 with valley mist, at the 3413x960 render size. Budget: 2.2.

Line numbers are from commit 885b066b (main). `Effects.jsx` and `FlyScene.jsx` shift by a few lines in the scaffold, so there the anchor text counts.

## 1. What the player sees today

| Frame | What is wrong |
|---|---|
| nycown noon | Two navy-black hollows hang over the city, blue enough to look like holes in the cloud. Lit parts are flat white with no form. Edges fizz. White dashes sit along the horizon. |
| nycown golden, wide | The cloud faces are combed vertically like fur. Everything is one tan tone: no bright side, no dark side. The same cloud arrangement as at noon and at night. |
| paris golden | The worst combing: a brown curtain over the Eiffel Tower. |
| rio golden | The best frame, but the sun is behind these clouds and they are lit from the front. They should be dark with burning edges. |
| yosemite | A crisp left edge, then a white slab with a navy hole in it. The valley mist ends in straight stripes. |
| alps golden | A blurred cotton mass with dotted edges. Dark streaks run level across the left mountain, and the mist at the left edge is cut off like a slab. |
| cruise noon | From above the clouds are pure white with no shading at all. Past them, equal white dashes to the horizon, then a hard white band. The sky shows bands. |
| tokyo dusk | Four cartoon puffs. A flat wedge with straight edges overhead. |
| nyclow night | Decent colour, but the city does not light the clouds above it. |
| In motion | Entering a cloud does nothing but filter the wind sound. Rain is drawn as vertical streaks that travel with the aircraft, so at 250 m/s it stands still. |

In the first minute a player notices, in this order: the clouds look like foam and not like clouds; the light on them does not agree with the sun; nothing happens when you fly into one.

## 2. Why

1. **Vertical combing.** `immersive-cloud-pass.js:98` multiplies x and z by the Mercator scale before reading the noise, and height stays in metres (line 115, CLOUD_CALM, keeps that). Features are therefore 1.32 times too tall for their width in New York and 1.52 times in Paris. Tested with the port: the ratio of horizontal to vertical detail goes from 0.79 at scale 1 to 0.94 at 1.52. Without the outline warp it stays at 0.95, so the warp is not the cause. The real frames agree: 0.64 in Rio, 0.94 in New York, 0.90 in Paris.
2. **Navy holes.** The light depth toward the sun also darkens the sky light: `living-clouds.js:388` (`exp(-cloudShade*uLookVol.x...)`). What is left is `cloudLower` = (.10, .15, .24) from `cinema-environment.js:71`, a navy, tinted cooler again at `living-clouds.js:409`. Five light taps at fixed distances (`wild/air.js:117`) give the hole its hard outline.
3. **Soft, formless body.** Extinction is 0.0027 per metre (`immersive-cloud-pass.js:263`); real cumulus is in the order of 0.05 to 0.1. You look hundreds of metres into the cloud before it closes, so all relief averages out. The noise texels are 85 m (body) and 32 m (erosion), and a five-tap blur (`cloud-reconstruction.js:20`) runs with no history to restore detail.
4. **Light from the wrong side.** With so little extinction no part of a cloud is in the shade of another, so nothing separates the sunlit side from the far side. Measured in Rio, looking toward the sun: the cloud bodies are 7 times brighter than the sky beside them, and their edges only 1.3 times brighter than the bodies.
5. **One sky for everything.** Base 1500, thickness 2300 and cover 0.41 to 0.74 are constants (`cinema-environment.js:84`). The feed asks only for total cover (`app/api/weather/route.js:172`). The layout is fixed to the map with a 131 km period (`immersive-cloud-pass.js:669`), so each place has one arrangement for ever.
6. **Three different airs.** Land gets physical air, weather, clarity, mist, the Wild Air slab and the hour's hue (`AerialPerspective.jsx:565`, `wild/mood.js:131`). Near clouds get air only up to the slab entry (`immersive-cloud-pass.js:445`). Far clouds get 55 percent of a third law (`living-clouds.js:201`). They cannot agree at the horizon.
7. **Far dashes.** Beyond 42 km the deck is a single sample on a shell (`living-clouds.js:224`).
8. **Cost.** Every density read costs 13 to 15 fetches and every lit sample repeats it six times: 575 fetches per pixel in the wide view, 6.4 ms.

## 3. How others do it

- Guerrilla, Nubis Evolved and Nubis Cubed (https://www.guerrilla-games.com/read/nubis-evolved, https://www.guerrilla-games.com/read/nubis-cubed): a coarse cloud shape carved by finer noise, distance fields to skip empty air, light depth stored in a grid. Taken: all three, with a 2-D map in place of their voxels.
- Unreal volumetric render target, mode 0 (https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine): trace at a quarter, rebuild at half over time, recommended for flying through clouds. Taken: the scheme, one step finer because our march is cheap.
- takram three-clouds (https://www.npmjs.com/package/@takram/three-clouds): volumetric clouds with a temporal resolve in three.js on WebGL2. Proof that it works in our renderer.
- Hillaire 2020, sky and aerial perspective tables (https://diglib.eg.org/handle/10.1111/cgf14050): already in the game. New: the look is baked into the tables, not added per pixel.
- Ace Combat 8 (https://www.pcgamer.com/games/action/ace-combat-8-will-feature-custom-cloud-tech-but-not-just-for-prettier-skies-i-personally-am-not-particularly-interested-in-improved-visuals-without-improved-functionality): clouds as terrain you read and use. Taken: tall separate towers, gaps to aim for, a reason to go in.
- MSFS 2024 players complain that lightning does not belong to visible storms (https://forums.flightsimulator.com/t/where-are-the-thunder-and-lightning/478677/480). Ours comes only from a cell that is drawn.
- Order of magnitude of extinction: Hess and others 1998, OPAC (https://www.cfa.harvard.edu/hitran/HITRAN2012/Aerosols/papers/hess_opac_1998.pdf). I use it as a scale only; .055 was chosen by eye and by the reference.

## 4. The design

### 4.1 Data, generated on the GPU at boot (no download)
`cloud-data.js` renders these once behind the boot curtain, with integer hashes so that every card gets the same sky.

- **Noise**, 128 x 128 x 128 RGBA8 with mips, drawn as 128 slices. Formula: `field2.mjs`.
  - R: hemispheres `sqrt(1-F1*F1)` on 4 and 8 cells per tile, `a*.62 + b*(.35+.65*a)*.38`. Hemispheres give round crowns and sharp creases; cones do not.
  - G: the same on 16 and 32 cells. B: ridged Perlin on a bent domain (wisps). A: smooth Perlin.
  - Scale each channel from its (lo, hi): R .4309 .9719, G .4615 .9709, B .3485 .9271, A -.3484 .3938. Means after that: .662 .649 .556 .470.
- **Cloud map**, 1024 x 1024 RGBA16F with mips, tile L = 47,186 m. R: distance in metres to a cloud's edge, positive inside. G: distance to the border between closed cells (stratocumulus). B: top height 0..1 with every turret in it. A: age.
  - Source: 3,750 discs from a fixed seed (`field2.mjs`, all lengths times .72), in families with heavy-tailed sizes (many small, few giants), satellites downwind, small cumulus in rows, clear lanes. This is what fixes "all towers the same size" and "evenly speckled". `map2.png` shows it from above.
  - Drawn as instanced quads: depth test keeps the largest distance and its age, a second draw with MAX blending adds the tops, then two 3x3 blurs.
- **Coverage table**: 17 offsets in metres per cloud kind, so that "27 percent" means 27 percent (`coverage2.json`).

### 4.2 The field (`cloud-glsl.js`)
Positions are true metres in an **air frame** that drifts with the wind, both axes alike, so the combing cannot come back. The eye's place in it is integrated on the CPU in double precision: `air += delta(scene)/k - wind*dt`. It must not be computed as absolute position divided by k, because k changes with latitude and over New York the whole sky would slide by about 850 m per km flown north. Noise tiles are L/18, L/104 and L/664 (2621, 454 and 71 m), whole parts of L, so wrapping never shows.

```glsl
float dome(float h,float d,float T,float Rd){          // metres inside a cloud top T high; continuous at h==T
  float q=clamp(d/Rd,0.,1.), dv=(T*sqrt(1.-(1.-q)*(1.-q))-h)*.62;
  float dl=h<T? d-Rd*(1.-sqrt(1.-(h/T)*(h/T))) : -length(vec2((h-T)*.7,max(0.,Rd-d)));
  return dv>0.&&dl>0.? dv*dl/length(vec2(dv,dl)) : dv<0.&&dl<0.? -dv*dl/length(vec2(dv,dl)) : min(dv,dl);
}
// p: air frame xz, y above the base. T0: tallest top (m). dCu: coverage offset (m).
vec4 e=textureLod(uSkyMap,(p.xz-p.y*uSkyLean)/L,lodMap);
float T=max(120.,T0*max(.07,e.b)), w=smoothstep(.55,.95,e.a);              // w: how dissolved
float D=dome(max(p.y,0.),e.r+dCu,T,.5*T+90.);                              // cumulus; stratocumulus by a 90 m smooth max
D=min(D,p.y*.9+6.);                                                        // flat base
float A1=min(380.,.46*T), A2=min(92.,.2*T), ramp=mix(.34,1.,smoothstep(.04*T,.42*T,p.y));
if(D<-(.43*A1+.45*A2+46.)) return empty(D);                                // safe skip distance
vec4 n=textureLod(uSkyNoise,p/2621.+o1,l1);
D+=1.25*(A1*ramp*(mix(n.r,n.b,w*.55)-.662)+A2*mix(.55,1.,ramp)*(mix(n.g,n.b,w*.8)-.649))+(n.a-.47)*46.*(1.-smoothstep(0.,.25*T,p.y));
vec4 m=textureLod(uSkyNoise,p.zxy/454.+o2,l2);                             // only when D>-40 and the pixel can show it
D+=1.25*(46.*mix(.6,1.,ramp)*(mix(m.r,m.b,w)-.662)+12.*(m.g-.649));        // a third read at 71 m within 600 m of the eye
float rho=smoothstep(0.,max(15.*mix(1.,2.4,w),1.1*foot),D)*mix(.62,1.,clamp(2.*p.y/T,0.,1.))*mix(1.,.5,w);
```
Each octave fades to its mean when a pixel no longer resolves it (ranges in `render2.mjs`). Extinction is .055 per metre, crease value .72*(.55 R + .45 G) + .28 R2.

`dome` is the version to port. The first one jumped at h = T and shaved every billow off flat; `crop-a.png` against `crop-d.png` shows it.

### 4.3 The light
Fitted to a path-traced reference in three light situations (`fit2.mjs`, `fit2.json`). The average colour is now within 13 percent of the reference in each; before the fit it was up to twice too bright. Single patches of 8x8 pixels still scatter by about 40 percent, partly noise of the reference. Constants, final:

- Sun: `gain * sum over 4 orders o of b^o * phase(mu, c^o) * exp(-t*a^o) + tail/(1+tailK*t)`, with t = 1.077 tau, gain 2.032, a .497, b .490, c .673, tail .035, tailK .027; phase = 84 percent Henyey-Greenstein g .653 and 16 percent g -.05, g times c^o.
- Thin skins: factor `mix(1, .45+.55*(1-exp(-(D+6)/90)), .7*(.5-.5*mu)+.12)`. Creases: `mix(.66,1.16,smoothstep(.34,.82,crease))`, 75 percent on sun, 100 on sky.
- Sky from above `.325*(.488+.512*exp(-.024*tauUp))`, ground from below `1.2*(.2+.8*exp(-.005*sigma*y))`.
- Two rules of taste on top. Below 20 degrees of sun, light that has gone deep turns from orange to mauve: `mix(E, lum(E)*(.98,.94,1.34), .85*low*(1-exp(-.16*tau)))`; the reference itself is tan there, and the owner does not want brown. And a narrow lobe burns the edges: `.10*HG(mu,.88)*exp(-1.1*tau)`.
- `E` at the base and at the top come from the CPU transmittance table, so tops stay lit after the ground sunset. `low` = 1 below 6 degrees, 0 above 20.

**Light volume** (`light-volume.js`): 256 x 256 x 32 RG8, 40 km wide around the player, fixed to the air frame with wrapped addressing. R = optical depth toward the sun, G = straight up, stored as `1-exp(-tau/12)`. Four slices per frame, so everything is new after eight frames. Beyond 17.6 km it eases to a height rule. Close to the eye three short taps (16, 56, 130 m) add the crisp shadow in the creases. When the sun is below the horizon the taps leave through the base, which lights the undersides at sunset.

### 4.4 March, rebuild, composite (`sky-pass.js`)
One `Pass`, in the place of today's cloud pass. Sizes for the owner's screen; targets are capped by pixel count, so it is also affordable before the IMAGE work lands.

| Step | Size | What |
|---|---|---|
| Trace | 1707x480 | Ray through one of the four pixels of each 2x2 block, changing every frame. Stops at the farthest scene depth in its footprint, at 180 km, at 1.2 percent transmittance or after 180 steps. Skips by `.72*|D|` in empty air; in cloud steps of one pixel footprint (at least 6 m), 2.2 times longer once 65 percent is absorbed. All steps jittered. Two outputs: light with transmittance (RGBA16F), front and mean distance in metres (RG16F). |
| Shafts | 853x240 | Share of sunlit air along the ray to 25 km, 12 reads of the light volume. |
| Rebuild | 3413x960 | Take the traced pixel, or reproject the history by the cloud's own mean distance minus wind, clipped to the mean and 1.25 deviations of the 3x3 new samples. Up to 10 samples kept, 4 inside cloud. Restart on a cut. |
| Composite | render size | See below. |

Only `textureLod` and `texelFetch` in the loops: a derivative inside a loop makes the D3D compiler unroll it.

The composite per pixel: scene colour; cloud shadow; mist and night lights (`livingGround`, kept); air `scene*T + S`; for empty pixels sky, sun, moon and stars; then clouds. Clouds need no edge filter: with pixel distance z, front f and mean m, the cloud in front of the pixel is `Tz = pow(T, clamp((z-f)/max(2*(m-f),30),0,1))`, light scaled by `(1-Tz)/(1-T)`. That keeps the aircraft, ridges and towers clean and lets peaks stand in cloud.

**Cloud shadow** on land, sea, city, aircraft and cockpit is one read of the light volume along the sun. It removes only sunlight: `scene *= 1-share*(1-visible)`, share = the pixel's direct-sun share from the scene alpha (section 9). Without that channel share is a constant .62. Because it applies to the aircraft too, the sun leaves the airframe in the cloud and returns on the way out.

### 4.5 One air (`air-tables.js`)
Two small tables per frame replace all haze layers:
- **Sky view** 256 x 144: physical sky, plus night floor, city air, weather veil and the hour's hues from the WILD_MOOD table, all applied once here. `cinemaSky(ray)` becomes one fetch and keeps its name, so water, glass and the environment map follow by themselves. Rule by day (sun above 16 degrees, eased from 4): red at most .93 of green, blue at least 1.10 of green in the last degrees. No pink and no white band.
- **Air volume** 64 x 64 x 32 (exists): for each direction and distance S and T, containing the physical air, the ground haze slab, the hour's hue for thin air and the melt into the sky behind. Land, city, sea, near and far clouds read the same table, so they meet at the horizon.
- By day T is grey (its luminance): distance takes contrast, never colour. That is what removes the pink from clouds 100 km away. Below 16 degrees T turns coloured again and the far field glows.
- The haze of the table is multiplied by `1-.35*city` and by the existing cruise factor .45 above 7,500 m. No fog in or near a city: reported visibility only feeds the wild valleys, as today.

### 4.6 The weather decides, the city stays visible (`weather-map.js`)
The feed gains low, mid and high cover, dew point, CAPE and freezing level; the METAR branch keeps its cloud base, which is thrown away today.

| Input | Effect |
|---|---|
| no data | fair weather: 24 percent, base 1,250 m above ground, tops to 1,700 m above base |
| low cover under 65 % | cumulus, cover = .10 + .0026 x percent (at most .27), thickness 1,500 to 2,600 m with heat, up to 4,800 with CAPE |
| low cover from 65 % | stratocumulus deck 55 to 93 percent, 380 to 680 m thick, some towers through it. Always leaves gaps unless it rains. |
| codes 95 to 99, or CAPE over 1,500 with rain | one to three storm cells with an anvil, 12 to 45 km away |
| mid and high cover | altocumulus sheet at 4,500 m, cirrus at 9,500 m |
| temperature minus dew point | base = 125 m per degree, between 900 and 3,200 m |

**City rule**: with `city` from `skyglowAt()`, cumulus cover is at most .24 and the base at least 1,150 m (3,800 ft) above ground. A real overcast may come down to 650 m over a city, 450 m elsewhere. Cover and base ease over 20 to 45 seconds; only a warp snaps.

**Arrival rule**: on boot and warp the CPU tries 64 offsets of the cloud map and keeps the one with open sky overhead, two or three towers 4 to 9 km ahead of the nose and the city clear. The cover stays as reported; only the arrangement, which nobody can know, is chosen. So each arrival is composed and no two places share a sky.

### 4.7 Flying into a cloud
- Extinction is thinned to 16 percent within 30 m of the eye and rises to full at 480 m. At true density the inside is a flat grey card (`strip2.png`, upper row); thinned, a window opens and wisps stream past (lower row).
- Light inside is raised by up to 1.9 near the eye, and the third noise octave gives the wall fine structure from 600 m on.
- A 16 x 1 probe target reads density at the nose and ahead, light at the aircraft and transmittance toward the sun, read back asynchronously two or three frames late. It feeds `inside`, `moisture`, `turbulence`, `sunVisible` (section 9), so audio, flight, canopy and glare react to the same cloud the eye sees.
- The burst out into the sun: aircraft light returns through the cloud shadow, moisture streams off, and `inside` gives IMAGE the cue for exposure.

### 4.8 Rain, snow, storms
- `precip.js` replaces PrecipLayer: 3,500 streaks in a box round the camera, axis and length from rain speed minus camera speed over 1/60 s, so at speed they rush at you. Below the base and under cloud only. Snow the same with sway at low speed.
- Rain curtains: a thin grey density below storm cells and thick deck, inside the same march.
- `lightning.js`: strokes start only inside a drawn cell, 2 to 4 pulses in half a second, lighting the volume from its position (`c*1e6/(r*r+1.6e5)*exp(-r/1100)`). While a flash changes, the history weight goes to .6 so it does not smear. It sends an event with distance for thunder.
- `wetness` rises in 40 s of rain and dries in 5 minutes, for land and city materials.

### 4.9 Night
- Cloud bases take the light of the real city below: a 64 x 64 texture over 40 km, averaged once a second from the VIIRS atlas already in CPU memory (the way `updateCityBearing` reads it).
- Moon as key light through the same volume; Milky Way, twinkle and moon phase are kept (`night-sky.js`).
- M3: about 110 bright stars at their real places, so Orion and the Plough are there at the right hour, over a denser faint field, and a faint green airglow line above cloud at night.

### 4.10 Reflections of the sky
`uSkyPano`, 512 x 256 with mips, holds sky and clouds from the player's position, 16 columns refreshed per frame. Sea, glass, canopy and airframes read it, and the environment map is baked from it, so clouds appear in water and on metal.

## 5. Files

New, all mine: `lib/fly/finish/sky/` with `state.js` (per-frame values, `runtime.sky`), `uniforms.js`, `cloud-data.js`, `cloud-glsl.js`, `light-volume.js`, `sky-pass.js`, `composite-glsl.js`, `air-tables.js`, `weather-map.js`, `probe.js`, `precip.js`, `lightning.js`, `night.js`, `pano.js`, `replaces.js`; `components/fly/finish/sky/mounts.jsx` (`Root` = SkyRig); `scripts/finish/sky/` for checks.

Edited, mine: `cinema-sky.js`, `cinema-environment.js`, `atmosphere/*`, `wild/mood.js`, `wild/air.js`, `wild/mist.js`, `ground-mist.js`, `living-ground.js` (export the GLSL block, jitter the mist steps, which cures the level streaks), `weather-model.js`, `use-fly-weather.js`, `app/api/weather/route.js`, `SkyDome.jsx`, `AtmosphereRig.jsx`, `CinemaEnvironmentRig.jsx`, `PrecipLayer.jsx`, `AerialPerspective.jsx`.

One switch: `FINISH_SKY`. Off is the game as it is now.

## 6. Cost at 5120x1440, render 3413x960

The rate comes from today's pass: 575 fetches per pixel x 2.07 MP in 6.4 ms = 186 billion fetches per second. The prototype counts 58 2-D and 58 3-D fetches per ray.

| Part | Estimate |
|---|---|
| light volume, tables, panorama, probe | 0.20 ms |
| trace, 0.82 MP x 116 fetches | 0.51 ms at that rate; planned 0.95 because the formats are wider |
| rebuild | 0.25 ms |
| shafts | 0.03 ms |
| composite with air, shadow, sky | 0.40 ms |
| valley mist where there is any | 0.35 ms |
| **Total** | **1.8 ms over a city, 2.2 with mist**, deep inside cloud about 2.8 |

Main thread 0.25 ms, 12 to 14 full-screen draws. Video memory about 120 MB: noise 10, map 11, light 4, trace 10, history 79, rest 5. Download 0. If it runs over, the trace drops to 1280x360 first (minus 0.4 ms) and nothing else changes.

## 7. Seams

| File and place | Need |
|---|---|
| `components/fly/Effects.jsx`, `const clouds = useMemo(() => sat && immersiveOn('clouds') ? new ImmersiveCloudPass(flightCamera,runtime) : null` | with FINISH_SKY_ON build `SkyPass` instead |
| `components/fly/Effects.jsx`, in `buildPassList`: `if (aerialOn) list.push({id:'aerial'` | leave the aerial effect out with FINISH_SKY_ON (from M2) |
| `lib/fly/cinema-frame.js:90`, before `runtime.cinemaEnvironment=e;` | a named block that calls `finishSkyEnvironment(e, runtime, state, dt)` |
| `lib/fly/cinema-frame.js`, `if(WILD_MOOD_ON)Object.assign(CINEMA_UNIFORMS,...)` | a named block that adds my table textures to `CINEMA_UNIFORMS` |
| `lib/fly/overlay-gate.js`, `setOverlayGate` | IMAGE plans to move the overlays; until then my pass has the same `uniforms` and `target` names |

`SkyPass` keeps what others read: `runtime.immersiveClouds.inside`, `runtime.cloudWarm`, `runtime.retryCloudWarm`, `runtime.physSky.programWarm` (world readiness), `setTier`, the lounge mask, photo-mode freeze, exhaust heat and the HDR guard. `e.cloudBase`, `cloudThickness` and `cloudCoverage` stay filled for `vapor-fx.js` and the adventures.

## 8. Milestones

**M1, clouds end to end** (first merge). `cloud-data`, `cloud-glsl`, `light-volume`, `sky-pass` with trace, rebuild and composite, `state` with the present weather values, the arrival rule, the first seam. Sky, aerial effect and exposure stay as they are; cloud shadow uses the constant share. The player sees new clouds at every hour, correct light, no combing, no holes, clouds to the horizon in one piece. Order: data and a debug view of the map; field in the trace with flat light; light volume and light; rebuild; composite; arrival rule; frames.

**M2, the whole sky.** One air and the new tables, aerial effect out, direct-sun share, weather map with layers and city rule, inside-cloud event with probe, shafts, city light on clouds, stratocumulus deck, panorama and environment map, rain and snow, mist jitter.

**M3, polish.** Storm cells, lightning, rain curtains, altocumulus and new cirrus, real stars and airglow, a second reading of the map against repetition from cruise, wetness tuning, final budget pass.

Each step is one switch away from the old sky and leaves the game working.

## 9. Contracts

I give (all on `runtime.sky`, refreshed before the composer runs; uniforms in `SKY_UNIFORMS`):

| Name | Unit | For |
|---|---|---|
| `inside` 0..1, `moisture` 0..1, `turbulence` 0..1, `updraftMps` | at the aircraft | FLIGHT, COCKPIT, AIRCRAFT, IMAGE |
| `sunVisible` 0..1 | sun through cloud, at the camera | IMAGE glare, COCKPIT |
| `wetness`, `precip` ('none', 'rain', 'snow'), `precipT` 0..1; `uSkyWet` | | LAND, CITY, AIRCRAFT |
| `flash` 0..1, `onLightning(fn)` with `{distanceM, bearingRad, power}` | | FLIGHT audio, IMAGE, COCKPIT |
| `windX`, `windZ` m/s (east, south); `cloudBaseM`, `cloudTopM` above sea; `cover` 0..1 | | FLIGHT, AIRCRAFT, SCREENS |
| `light = {sunDir, sun:[r,g,b], sky:[r,g,b], ground:[r,g,b]}` | scene-linear irradiance at the player, sky with clouds; same scale as `cinemaEnvironment` (key 5.58, sky 4.96) | IMAGE |
| `cloudColor` RGBA16F (light, transmittance), `cloudDepth` RG16F (front, mean distance in true metres), unjittered, render size | | IMAGE resolve and overlay gate |
| GLSL `vec3 cinemaSky(vec3 dirTrue)` | sky radiance, unchanged name | LAND, CITY, AIRCRAFT |
| GLSL `vec3 skyReflect(vec3 dirTrue,float rough)`, `uSkyPano` | sky with clouds (M2) | LAND sea, CITY glass, AIRCRAFT, COCKPIT |
| GLSL `void skyAir(vec3 dirTrue,float distM,out vec3 S,out vec3 T)` | the one air | anything drawn after my pass |

I need:

| What | From |
|---|---|
| `runtime.view = {jitterNdc:[x,y], frame, renderW, renderH, outputW, outputH, cut}` and a projection matrix without jitter. Until it exists I take jitter 0 and detect cuts myself. | IMAGE |
| **Direct-sun share in the scene alpha**: opaque lit materials write `direct/(direct+indirect+emissive)` by luminance, unlit ones 0. One edit of three's `opaque_fragment` chunk does it for all standard materials; custom shaders write it themselves. AO can use the same channel to spare sunlit ground. AO must pass alpha through. | IMAGE owns the chunk; LAND, CITY, AIRCRAFT their custom shaders |
| Who multiplies exposure. Today it happens in the aerial effect. I multiply by `runtime.view.preExposure`, or by `cinemaEnvironment.exposure` if that is missing. | IMAGE |
| No haze, fog or distance fade of their own in any material | LAND, CITY, AIRCRAFT |
| `SkyPass` keeps its place in the chain, after AO and before the overlays, with HDR colour and depth as input, also if IMAGE replaces `Effects` | IMAGE |
| Wet look from `uSkyWet` | LAND, CITY |
| Droplets on glass from `moisture` | COCKPIT |
| Buffet from `turbulence`, thunder from `onLightning` | FLIGHT |

## 10. What goes away with the switch on

The old march, filter and composite (`immersive-cloud-pass.js`, `living-clouds.js`, `cinema-cloud*.js`, `cloud-reconstruction.js`), `light-shafts.js`, the cloud and haze parts of `look-layers.js`, `look-atmos.js`, `wild/air.js` and `wild/mood.js` (its table stays as data), `aerial-clarity.js`, `sky-depth.js`, the Enhanced aerial effect, the cloud patch in `look-shadow.js`, and by name in `replaces.js`: `AtmosphereRig` and `PrecipLayer`. `SkyDome` stays mounted for Neon and draws nothing under the composite.

Dead already, to delete after the owner signs off: `bay-clouds.js`, `photo-cloud-*.js`, `photo-cumulus-volume.js`, `flight-cloud-relief.js`.

## 11. Risks and how they show

| Risk | Sign | Answer |
|---|---|---|
| Ghost trails behind the aircraft or at ridges in fast turns | film strip `nycown` with full stick | shorter history when a pixel moves more than 1.5 px; the depth formula, not the history, makes the edge |
| Grain in thin old clouds (visible in the prototype with 5 samples) | still at rest for 1 s, compare two frames | blue-noise offsets; less dissolving, `w` capped at .8 |
| Long shader link on D3D | boot log, `cloudWarm` time above 1.5 s | the field is one function called in loops, never inlined per tap; compile behind the curtain as today |
| Clouds slide or jump at a rebase or on a long flight north | strip across a rebase; probe value before and after | the integrated air frame of 4.2 |
| The sky repeats from cruise | `cruise` pose, look for equal groups 47 km apart | regional cover noise in M2, second map reading in M3 |
| A cloud over the city hides it | `nycown`, `midtown`, `paris` at 1,000 to 3,000 ft | city rule and arrival rule; checked by number below |
| Other areas do not write the alpha share | cloud shadows black in the shade | constant share per material until they do |
| Fetch rate worse than estimated | `gpu-passes.cjs` in M1 | trace size drops first |

## 12. Acceptance

Stills and strips with `scripts/finish/shoot.cjs`, baseline beside each.

1. `nycown@noon`, `nycown@golden`, `paris@golden`, `rio@golden`, `yosemite@forenoon`, `alps@golden`, `cruise@noon`, `tokyo@dusk`, `nyclow@night`, wide versions of the first and of Rio. Each has to win against the baseline without discussion.
2. No combing: `aniso.mjs` on Paris and New York golden at most .80 (today .90 and .94, prototype .74 to .77).
3. No holes, New York at noon, linear light: the darkest twentieth of the cloud has at least 22 percent of the brightest (today 6, prototype 27), and there blue is at most 2.2 times red (today 5.7, prototype 2.05).
4. Sun ahead (Rio): bodies at most 1.2 times the sky beside them (today 7, prototype .95), edges at least 3 times the bodies (today 1.3, prototype 4.9). Never brown: in the shaded half red at most 1.45 times blue for 98 percent of pixels (today 2.0 to 3.3, prototype 1.0 to 1.4). `measure2.mjs` takes these.
5. Forenoon horizon: red below green, green below blue, no visible band; at cruise no step larger than 3 of 255 between neighbouring rows of sky.
6. City visible: in fair weather, clouds cover at most 5 percent of the pixels below the horizon at 1,000 to 3,000 ft over New York, Paris and Tokyo, and open sky directly above on arrival.
7. Through a cloud (`incloud` strip): the aircraft stays readable, brightness changes over at least 0.4 s on entry, nothing pops; pop meter no worse than in clear air.
8. Weather answers through `--wx`: clear, 30, 60, 100 percent, rain, snow, code 95; each clearly different, none hides the runway or the city completely unless it is real overcast.
9. Cost at the owner's size: sky total at most 2.4 ms parked over Manhattan and 2.8 inside cloud (`gpu-passes.cjs`), main thread at most 0.3 ms.
10. `?flags=-FINISH_SKY` gives today's picture.

## 13. Order of value

Must: M1; one air; weather map with city rule; inside-cloud event; cloud shadows by share; deck at sunset. Should: shafts, panorama, rain at speed, city light on clouds, mist jitter. Could: storms with lightning, altocumulus, real stars, airglow, second map reading.

## 14. Open questions

1. Open-Meteo's free service is for non-commercial use, and the extra fields raise each request from one to about one and a half calls. The route already accepts a paid key through its environment variables. Decision for the owner before launch.
2. Real low cloud over a city: I hold the base at 650 m above ground or higher, which bends the truth on bad days. Agreed?
3. A weather choice in the settings (Live, Fair, Broken deck, Storm) would let every player see the best skies on any day. It needs a row from SCREENS and one value from me.
4. IMAGE and I must agree on the alpha channel and on exposure before M2.
