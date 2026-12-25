# LAND: ground, streets, traffic, trees, shores, sea

Build plan for the land lead. Repo at 885b066b; scaffold names and its line numbers from `finish/int` (1e9b4334). File:line anchors were opened or searched in this phase. Those marked (digest) come from my predecessor's reading.
Evidence labels: **measured**, **read** (in code), **estimate**.

## Verdict

The ground has no street level because nothing in the game draws one. The terrain shader has a photo (blurred about 4 times at every distance), 9.5 m land classes and procedural noise. The street canvas from the vector tiles fixes that, and the same canvas can carry sharp photo, crisp shores, lamp light, runways and contact shade for one texture unit. That is the core of this plan. Nature at mid height stays as it is.

The sea needs a new wave source and new foam. WATER_DYNAMICS becomes the base for simulation (wind sea state, shelter, wakes, spray, height query), not for its optics.

## What the player sees today

- **nyclow forenoon (1,000 ft).** Lower Manhattan stands on brown camouflage. Broadway and West Street are dark voids. No kerb, pavement, crossing or lane. Battery Park is a black clump inside blurred yellow. The heliport's white pads hover on the water because the pier under them is not drawn. The island's edge is a soft ragged smear.
- **nyclow night.** Roads are orange blotchy ribbons that float over a black ground. Nothing on the ground is lit: no asphalt, no pavement, no park path under a lamp. This is the frame where a street level would add the most.
- **nycown golden (3,200 ft).** Rooftops carry it. Streets read as dark gaps, which is acceptable at this height, but the waterfront road is confetti.
- **powell forenoon.** Streaky smeared grass, a road that is a rough grey strip, bright green spikes among brown lollipops, and a 1.5 km reservoir with ocean swell and whitecaps and a knife edge.
- **napali noon.** Sawtooth shore, one tooth per 9.5 m mask texel. White specks on a uniform blue sheet. The cliffs and forest are good.
- **rio golden, yosemite, alps.** Strong. Do not repaint them. Rio's sea is good toward the sun and flat cobalt away from it.

## Why (root causes)

| # | Cause | Where |
|---|---|---|
| 1 | No surface layer between photo and buildings. `earthMaterial` knows 8 materials from a 9.5 m class map. Roads exist only as additive night ribbons 5 m above ground | `lib/fly/earth-surface-material.js:287-787`, `lib/fly/toy-world/sat-road-engine.js:864` |
| 2 | Photo resolution is tied to terrain geometry LOD. A 256 px tile splits at about 1.075 times its size, so a photo texel covers about 4.4 native pixels at every distance (62 degree fov, 1440 rows: 0.00083 rad a pixel) | `lib/fly/tile-sources.js:79-92`, TERRA_SHARP `fly-constants.js:5925-6010` (digest) |
| 3 | Noise fills the blur. Nine octaves in plan run on every pixel, water and city included, and up to nine 3D octaves more on rock | `lib/fly/wild/terrain-surface.js`, the two octave loops in `LAND` |
| 4 | Water mask is binary at 9.5 m, then bilinear. That is the sawtooth | `lib/fly/earth-surface-mask.js` (digest), `earthBand` in `earth-surface-material.js:97-150` |
| 5 | One sea for all water. No water body carries its own fetch, so a reservoir gets swell and whitecaps | `lib/fly/coastal-water.js` `seaSample` (stock path) |
| 6 | Leaf state comes from the photo's green/red ratio, not from the date | `lib/fly/wild/forest-engine.js:185-189`, `leafRatio` in `fly-constants.js:10210` |
| 7 | Evergreens are lifted: luminance clamp up to exp(.42*.6), times tone 1.95, times 0.8 to 0.86 gives about twice the leaf albedo of real spruce | `lib/fly/wild/forest-material.js` `wfTint`, tone `fly-constants.js:10212` |
| 8 | **Terrain is drawn as a transparent object.** three-tile's source defaults to `transparent = true` and nothing clears it | `lib/fly/vendor/three-tile/index.js:1921, 2450`; `lib/fly/prewarm.js:299` states it |
| 9 | Seven ground layers each run their own vector-tile worker and decode the same tile again | SatRoad, SatClutter, SatVeg, WildForest (two), EarthSurface, SatBuilding, SatSkyline |

### The render order question (my predecessor's open thread), settled

three r185 sorts, then **reverses the whole list** when depth is reversed (`three.module.js:8273-8290`). Two consequences:

1. `renderOrder` is inverted: a larger number draws first. The code half knows this (`sat-building-engine.js:1384-1390`, roads at -4).
2. Terrain sits in the transparent list at order 0, so it draws after everything opaque, **back to front**, with blending on. In hills that shades hidden slopes in full. Any depth-less layer with a positive order draws before the terrain and is then overwritten wherever ground lies behind it. Trails, smoke, glow points, billboards and rain escape because they are registered with the sky overlay pass (`sky-overlay-pass.js:74`). `SatHouseLights.jsx:229`, the plumes at `SatAmbientLife.jsx:297` and the airport beacons at `SatRoadLayer.jsx:327` (all order 4) are not registered, so they are probably erased over ground today (read, not observed on screen).

The canvas does not depend on this order: it is a texture sampled inside the terrain shader, rendered off screen before the main pass. But I will still fix it, because it costs GPU time and because a blended terrain cannot carry data in the alpha channel that IMAGE and SKY both want.

**Fix.** `material.transparent = false` on satellite terrain tiles, and `mesh.renderOrder = -(1 + bucket)` with bucket = clamp(round(4*log2(dist/200 m)), 0, 40), written once a frame per tile. Buildings (order 0) draw first, then terrain near to far. The bucket is needed because three sorts opaque objects by material id before depth, and every tile has its own material.

## How others do it, and what I take

- **Far Cry 4, Adaptive Virtual Texture** (Ka Chen, GDC 2015, https://gdcvault.com/play/1021761/Adaptive-Virtual-Texture-Rendering-in): terrain layers, roads and decals composited once into virtual texture pages, sampled cheaply each frame. Taken whole: this is the canvas.
- **Battlefield 3 terrain** (Widmark, GDC 2012, https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc12-terrain-in-battlefield3.pdf): clipmap indirection, a page budget per frame, coarser page while the fine one loads.
- **Bruneton and Neyret 2008, vector-based terrain** (https://evasion.inrialpes.fr/Publications/2008/BN08): roads and rivers as vectors, rasterised on the GPU into quadtree tiles. Same data as ours. I take the painter's order and the analytic road profile.
- **Bruneton, Neyret, Holzschuch 2010** (already cited in `coastal-water.js`): wave energy below the pixel moves into the BRDF. Kept.
- **Outerra shore waves** (Kemen, https://www.gamedev.net/blogs/entry/2249487-ocean-rendering): a distance-to-shore field drives wave direction, breaking and foam.
- **MSFS 2024** (https://www.pcgamer.com/games/sim/more-details-on-ms-flight-simulator-2024-including-full-3d-landscapes-in-30-biomes/): real 3D ground clutter by biome near the aircraft, photo beyond. I take the split, not the volume.
- **OpenMapTiles transportation schema** (https://openmaptiles.org/layers/transportation): class, subclass, oneway, ramp, brunnel, service, surface. No lane count, no width. Both must be inferred.

---

# The design

Switch: `FINISH_LAND_ON` from `lib/fly/finish-line.js`, fixed for the page, desktop High and Ultra. `FINISH_LAND_CFG.sea` is true by default, in my own owner block; set to false it brings back the released water while the rest stays on. Workers get the answer in their request.

Code lives in `lib/fly/finish/land/`; file names below without a path are there. Everything enters the scene through `World` in `components/fly/finish/land/mounts.jsx` (props `runtime, flight, origin, engine, scene`).

## 1. The ground canvas

A five-level clipmap of 256 px pages around the camera, `uLandCanvas`, a `sampler2DArray` RGBA8, 2048 x 2048 x 10 layers (five levels, two kinds). One texture unit.

**Pages are slippy tiles.** A page at zoom z is exactly one web map tile, so photo tiles fit one to one and every page has exactly one z14 parent vector tile.

| Zoom | Texel at the equator | Texel, New York | Half width, New York | Same size as a native pixel at |
|---|---|---|---|---|
| 19 | 0.30 m | 0.23 m | 232 m | 270 m |
| 18 | 0.60 | 0.45 | 463 | 540 |
| 17 | 1.19 | 0.91 | 927 | 1,090 |
| 16 | 2.39 | 1.81 | 1,853 | 2,170 |
| 15 | 4.78 | 3.62 | 3,706 | 4,340 |
| 14 | 9.55 | 7.24 | 7,412 | 8,700 |

- Five zooms are live at once: 19 to 15 below 250 m above ground, 18 to 14 above 300 m. `layer = zoom % 5`, so the switch re-renders one level only.
- At 1,000 ft the nearest visible ground is about 507 m away and one native pixel covers 0.42 m: zoom 18 serves it. At 300 ft the nearest ground is about 150 m away at 0.13 m a pixel, zoom 19 is magnified 1.8 times, and the material array (section 3) supplies what is finer.
- Result: 0.6 to 1.2 native pixels a texel, against 4.4 today.
- Windows lead the camera: centre = eye + view direction * 0.23 * window * (1 - |pitch|), snapped to pages.

**Kind A, colour** (`layer = zoom % 5`): `rgb` = sqrt(linear albedo), `a` = share of authored surface. Over water `rgb` = body colour and `a` = wave energy (section 5).

**Kind B, response** (`layer = 5 + zoom % 5`):

| Channel | Meaning | Encoding |
|---|---|---|
| r | lamp irradiance, relative to the pool centre | sqrt |
| g | contact shade near walls | linear, 1 = open |
| b | water coverage | linear |
| a | below .5: signed distance to shore, `.25 + d/(4R)`, R = 24 m at z19 and z18, 48, 96, 192, 384. From .5: far from any shore, `.5 + surfaceId/254` | read bilinear, then `texelFetch` for the id |

**Addressing.** `uv = scene.xz * uLandWin[i].z + uLandWin[i].xy`, with the offset computed in JavaScript doubles as `(anchor mod span)/span`. RepeatWrapping makes the torus, so derivatives stay continuous and no `fract` is needed. Float precision holds because scene coordinates stay within a few km of the floating origin.

**Filtering.** No mips: each level is the next one's mip. `anisotropy` is set by hand with `gl.texParameterf(TEXTURE_2D_ARRAY, TEXTURE_MAX_ANISOTROPY_EXT, 8)` after the first bind, because three skips it unless the min filter has mips (`three.module.js:11700`). Use LINEAR_MIPMAP_LINEAR with `TEXTURE_MAX_LEVEL = 0` so the texture is complete. If a driver ignores it, `LAND_TAPS 4` takes four taps along the long axis.

```glsl
uniform highp sampler2DArray uLandCanvas;
uniform vec4 uLandWin[5];   // uv offset x, z, uv scale, texel (scene units)
uniform vec4 uLandRect[5];  // window centre x, z, half width (scene units), layer
uniform float uLandShore[5]; // R of each level, true metres
uniform vec4 uLandPage[80]; // 5 * 64 birth times, < 0 = nothing there
uniform vec4 uLandMix;      // x on, y time, z exp2(uMipBias), w unused
float landId = 0.;          // surface under the dominant level
// Fine to coarse. Each level takes what it can resolve, the rest falls through.
// B.a leaves here as signed metres to the shore (R differs by level, so it is
// decoded before the levels mix); 999 = far from any shore.
float landSample(vec2 p, vec2 dx, vec2 dy, out vec4 A, out vec4 B) {
  A = B = vec4(0.); float left = uLandMix.x, best = 0.;
  float a = length(dx), b = length(dy), foot = max(min(a, b), max(a, b) / 8.) * uLandMix.z;
  for (int i = 0; i < 5 && left > .004; i++) {
    vec2 q = abs(p - uLandRect[i].xy) / uLandRect[i].z;
    float edge = 1. - max(q.x, q.y); if (edge <= 0.) continue;
    vec2 uv = p * uLandWin[i].z + uLandWin[i].xy, at = fract(uv);
    ivec2 g = ivec2(at * 8.); int n = i * 64 + g.y * 8 + g.x;
    float born = uLandPage[n >> 2][n & 3]; if (born < 0.) continue;
    float w = smoothstep(0., .08, edge) * smoothstep(0., .4, uLandMix.y - born);
    if (i < 4) w *= clamp(1. - log2(foot / uLandWin[i].w), 0., 1.);
    w *= left; if (w < .004) continue;
    vec2 gx = dx * uLandWin[i].z, gy = dy * uLandWin[i].z;
    vec4 k = textureGrad(uLandCanvas, vec3(uv, uLandRect[i].w + 5.), gx, gy);
    if (w > best) { best = w; float s = texelFetch(uLandCanvas, ivec3(at * 2048., int(uLandRect[i].w) + 5), 0).a; landId = s > .5 ? floor((s - .5) * 254. + .5) : 0.; }
    k.a = k.a > .5 ? 999. : (k.a - .25) * 4. * uLandShore[i];
    A += w * textureGrad(uLandCanvas, vec3(uv, uLandRect[i].w), gx, gy); B += w * k;
    left -= w;
  }
  float got = uLandMix.x - left; if (got > .004) { A /= got; B /= got; } return got;
}
```

Typical pixel: one or two levels, 3 to 6 fetches (the id fetch is free of filtering). Lines thinner than a texel arrive as lower contrast, area-averaged once in the page, so they cannot crawl. That is the whole answer to "no sub-pixel lane markings that flicker".

### Rendering a page (`lib/fly/finish/land/canvas.js`, `canvas-shaders.js`)

Priority -46 in the frame loop, before the terrain update. State saved and restored exactly as `ForestGround._capture` does (`lib/fly/wild/forest-ground.js`). Four targets, about ten draws:

1. **Scratch A**, 1024 x 1024 RGBA8, no blending, edges by `discard`: 16 samples a texel, no MSAA. `a = (surfaceId + 1)/255`. Order is the painter's order: photo quad (M2), block fill, ground polygons, capsules, top polygons.
2. **Scratch B**, 512 x 512 RGBA8, one colour mask a draw: water polygons into b; wall edges into g (MIN); lamp pools into r (ADD, linear * .5); shore segments into a (MIN, unsigned distance).
3. **Resolve A** into the page rectangle of layer z % 5: average of 16 taps, `a` = share with id > 0.
4. **Resolve B** into layer 5 + z % 5: 4 taps, sign from water coverage, id from the centre sample.

Because a page is drawn once and then only sampled, its shaders may be rich. All patterns are functions of absolute tile coordinates, so a page that comes back is identical.

**Budget.** At most 2 pages a frame in flight, 12 under the loading curtain. Need at 250 m/s, New York: z18 17 pages/s, z17 9, z16 4.3, z15 2, z14 1, and z19 34 when it is live. That is 33 a second high, 66 low. A page is about 0.25 ms of main thread (estimate from the forest's captures), so 0.1 to 0.3 ms a frame on average.

**Arrival.** A page is published only when its kit (and in M2 its photo, or 3 s) is there, then fades in over 0.4 s above the coarser level. Pages are invalidated (`birth = -1`) before their slot enters the window again. Nothing swaps in one frame.

## 2. The street kit (`lib/fly/finish/land/streets.js`, `land.worker.js`)

A new worker pair for land alone. It reads the same persistent Cache API store by name (`TILE_PIPELINE.cache.name`), so nothing is downloaded twice, and it does not touch `vector-tile.worker.js`, which CITY will be rebuilding.

`streets.js` is pure (no DOM, no flags) and is the cleaned-up version of the spike, `audit/land/spike/street.mjs`. CITY and the forest worker may import it.

Two kits per z14 tile:

- **lite**, for z15 and z14 pages: polygons, roads of class tertiary and up with class widths, runways.
- **full**, for z19 to z16 pages, vehicles and furniture: everything below. Needed within about 1.9 km, 9 to 16 tiles.

**Algorithm (full)**
1. Rasterise buildings and water into a 2048² mask (0.9 m). Skip buildings with `render_min_height > 2`.
2. Chains per road, tunnels and bridges skipped (bridges have decks, section 7). Merge pieces of one class that meet end to end, so lanes run through a tile.
3. Crossings from a 40 m segment grid.
4. **Corridor**: every 8 m cast both ways to the nearest wall (max 26 m), take the 35th percentile a side. Every 24 m look for a parallel carriageway and stop at half its distance, which leaves the median open. Use a second grid without service roads for that search.
5. Carriageway = corridor minus pavements, clamped by class: minor 5 to 10.5 m, tertiary to 13, primary and secondary to 21. Without walls, class defaults. Lanes = round(width / class lane).
6. Items: kerbs, lane lines, centre line, edge lines, zebra bars, stop lines, parking bays, lamps every 30 m, street trees every 9.5 m where the pavement is 2.4 m or wider, parked cars, lane paths.

**Measured** on real tiles, cold Node process, parallel search fixed (scratch run today):

| Tile | Corridors | Whole kit | Polygons to triangles | Capsules | Ground / building tris | Parked, moving, lamps, trees |
|---|---|---|---|---|---|---|
| Battery | 237 ms | 288 ms | 56 ms | 26,437 | 17,057 / 10,656 | 3,533 / 2,111 / 1,197 / 1,327 |
| Hudson | 364 | 442 | 43 | 26,050 | 10,090 / 7,540 | 4,858 / 2,649 / 1,373 / 1,984 |
| Midtown | 563 | 638 | 39 | 40,780 | 8,890 / 21,339 | 10,213 / 5,902 / 2,689 / 4,405 |
| Paris | 821 | 884 | 71 | 31,852 | 5,584 / 22,630 | 5,145 / 3,364 / 1,810 / 1,904 |
| Powell | 65 | 95 | 6 | 16,257 | 399 / 528 | 118 / 982 / 1,564 / 42 |

Sixteen Midtown tiles on two workers is about 5 s, nearest first. Lite kits skip steps 1, 3 and 4.

**Data layout** (`kit-format.js`), all in tile units * 7 (0.065 m in New York, 0.085 at the equator), Int16:

| Buffer | Bytes each | Fields |
|---|---|---|
| capsule instance | 16 | x0 z0 x1 z1 int16; width cm uint16; along-start dm uint16; kind, seed, end caps, cell uint8 |
| ground vertex | 8 | x z int16; id, tone, flags, spare uint8 |
| wall edge | 12 | x0 z0 x1 z1 int16; flags (street, shop), height m, spare |
| lamp | 8 | x z int16; heading, kind, radius, spare uint8 |
| vehicle | 16 | x z int16; heading uint16; type, tint, lane index uint16, start, speed, flags |
| lane point | 16 | x, z, heading, distance to next stop line, float32 (half floats step by 1 m at tile size) |

Instances are sorted by z16 cell (16 a tile, Hilbert order), then painter's order. A page draws only its cell's range. About 1.4 MB a dense tile.

**Surface colour. The spike's pavements were 0.40 albedo: twice too bright.** Real values, linear: city concrete .20 to .27, granite .24, asphalt pavers in New York parks .10, worn asphalt .065 to .10, fresh .045, worn paint .45, lawn .05 to .08, dirt .12. On top, in the page shader:

- **Pavement**: slabs 1.5 m aligned to the road (the capsule knows along and across), +-12 % a slab, a tone per block from its seed, darker gutter 0.5 m, stains, litter under trees. Plazas pick one of five pavings by polygon seed: concrete, granite bands, dark hex, brick, gravel.
- **Asphalt**: polished wheel tracks at +-0.8 m from the lane centre, darker centre strip, patches (12 % of 7 m lengths, +-15 %), seams, manholes, worn paint.
- **Lawn**: three scales of tone, worn lines along path edges, mowing bands on pitches only, shade under trees.
- **Place**: every authored colour is multiplied by the region's hue and value from the z11 colour reference (`uR25Ref`, seamless by construction): `hue = ref/luma(ref)`, `paint *= mix(vec3(1), hue, .35) * clamp(pow(luma(ref)/.16, .25), .85, 1.15)`. In M2 the page has the real photo and lawns take 60 % of its local detail, pavements 25 %, asphalt 12 %.
- **Region table** (`region.js`, about 14 boxes): side of driving, yellow or white centre line, zebra style, paving palette, lamp colour, taxi colour, bleached asphalt in deserts.
- **Suburbs keep their photo.** Block fill has weight `smoothstep(.18, .35, built share)` on a 64 x 64 grid. In Powell only roads, drives and pitches are authored.

## 3. The terrain shader (`lib/fly/finish/land/ground-shader.js`)

**M1** patches the existing text: three insertions behind a compile-time `land` constant in `buildSurface` (`earth-surface-material.js:287`), each a single line there.

1. End of the colour block, after `WILD_CITY_GROUND` (line 655), before `diffuseColor.rgb = max(authored,vec3(0.0));`. `wtN` and `mineralN` are scoped inside their own blocks, so read the slope again; `wtG` is a global (it exists only with `wild`, which land requires) and can be scaled:
```glsl
float landUp = normalize(vHillNW).y; // guard as line 557 does
vec4 LA, LB; float landGot = landSample(vEarthFlat, dFdx(vEarthFlat), dFdy(vEarthFlat), LA, LB);
float landPaint = LA.a * landGot * (1. - LB.b) * smoothstep(.55, .80, landUp);
authored = mix(authored, LA.rgb * LA.rgb * landPlace(), landPaint) * mix(1., LB.g, landGot);
wtG *= 1. - landPaint; earthMaterialWeight *= 1. - landPaint;
earthCanopyAmount *= 1. - landPaint; cinemaRockAmount *= 1. - landPaint;
earthWater = mix(earthWater, LB.b, landGot);
```
2. Roughness: `mix(roughnessFactor, landRough(landId), landPaint)`; near a shore the id is 0 and gives .85.
3. Before the water block: `outgoingLight += diffuseColor.rgb * uLandLamp * LB.r * LB.r * landGot;`

**M2** replaces the text. `buildSurface` returns `buildLandSurface(shader, …)`: only the Ultra and High cinema path, no painterly, showcase or legacy branches. Water pixels skip the land block; pixels with `landPaint > .99` skip both noise loops. The wild rock, crown, dune and snow code is kept as it is, because it is what makes Yosemite and Rio good.

**Texture units.** Ultra uses all 16 today (measured by an earlier run: `ultra-terrain.json`, digest).

| Unit | Today | M1 | M2 |
|---|---|---|---|
| map, uLodFadeMap, uR25Relief, uR25Ref | 4 | 4 | 4 |
| uEarthClasses, uEarthAppearance | 2 | 2 | 2 |
| uCinematicColor, uCinematicDetail | 2 | 2 | replaced by `uLandMat` 1 |
| uNGMap (night light map, 2 km) | 1 | **dropped, `uLandCanvas` takes it** | uLandCanvas 1 |
| uLandWaves | | | 1 |
| uTsMap, uPskyView, uCoastReflection, envMap | 4 | 4 | 4 |
| directionalShadowMap | 3 | 3 | 3 (1 with IMAGE's atlas) |
| Total | 16 | 16 | 16, or 14 with the shadow atlas |

Dropping `uNGMap` = not calling `applyNightGroundReceiver(m, 'terrain')` at `FlyScene.jsx` in the tile hook. Lamp light then reaches 3.7 km instead of 1 km. Everything else that uses the map keeps it.

**`uLandMat`**: one 512² RGBA8 array with mips, 14 layers: rg normal, b height, a albedo ratio. Colour stays with photo and canvas, so the material can never repaint a place. Layers: short grass, meadow, crop rows, ploughed soil, forest floor, gravel, rock, sand ripples, snow, asphalt, concrete, foam lace, reed or wetland, dry scrub. Authored by `art/finish/land/bake-ground.py`: scattered Blender geometry (blades, stones, clods), orthographic Cycles bake of normal, height and occlusion, tileable by wrapping the scatter. Four threads.
- Delivery: PNG layers through `scripts/finish/pack-textures.mjs` to WebP in `public/finish/land/ground/`, loaded with `loadTexturePack`. .5 to 1.7 MB to download at the scaffold's rate.
- **Format: ask for an uncompressed option (`encode: 'none'`, RGBA8).** Normal x, normal y, height and albedo ratio do not vary together, and BC7's four-channel mode fits each block with one line through all four, so it would band the normals. 14 layers of 512² cost 19 MB as RGBA8, which is worth one texture unit.
- If that option is not wanted: BC5 for the normals plus BC7 for height, albedo and occlusion (those do vary together), about 10 MB, two units. That needs IMAGE's single cascade sampler first.
- Layers start as their average colour, so terrain shows a flat material for a moment, never a hole.
- 512² is enough: repeats are 2 to 4 m, under 1 cm a texel.

## 4. Photo pages (M2)

Each z19 to z15 page also gets its own Esri tile through the land worker (fetch, gap check from `imagery-gap.js`, decode, 8 x 8 low-pass, transfer the bitmap). Missing or late: the parent page's quarter, magnified.

**No capture seams.** Fine detail comes from the page, broad colour from one source:
`albedo = base14(p) * refGain(p) * clamp(page(p) / low(p), .35, 2.6)`.
`base14` = the z14 photo at 19 m a texel in a 1024² torus (one capture per 2.4 km, already matched to the z11 reference by the same ratio as `r25RefRatio`, `world-bend.js:2151`). `low` = the page's own 8 x 8 low-pass in a 64 x 64 texel torus per level, bilinear across pages.

Once the canvas covers the near field, terrain tiles need no imagery past z16: `satMaxZoomFor` returns 16 while land is on. The DEM ends at z16 anyway (`tile-sources.js:91-105`), so z17 and z18 tiles are crops of the same geometry. This removes the near ring of small terrain tiles: fewer draws, matrices and textures, which is main-thread time (estimate 50 to 90 draws over Manhattan; measure).

z19 photos only load below 250 m above ground and 200 m/s; otherwise z19 pages use the z18 photo with full-resolution paint.

## 5. Water

### Does WATER_DYNAMICS become the base? Half of it.

| Part | Decision |
|---|---|
| `ocean-waves.js` shelter rays, `ocean-swell.js` exposure, wind drift | keep, drives wave energy |
| `water-grid.js`, `water-wake.js`, `water-spray.js`, `waterSurfaceAt` | keep, only while under 60 m over water |
| `ocean-optics.js`, Blender 64² fields with four hand-made mips in the class atlas | replace |

What blocks it, checked in the code and its record:

1. **Whitecaps: still true, and worse than the note says.** `ocean-optics.js:16-21`: `windFoam` returns 0 when wind is 7 m/s or less, or when a pixel covers .55 m or more, fading from .15 m. So there is no low-pass. `pixelM` is the long side of the footprint, about .7 m at the bottom of the frame at 1,000 ft and 1440 rows, so a 10 m/s sea seen from there has no caps at all. (The released sea has the opposite fault: specks at 5 m/s.)
2. **Cost.** Its own matched runs: 66.3 against 58.6 fps, and in reverse order 72.3 against 60.5. "There is no performance sign-off." The isolated GPU fixture is neutral (0.277 ms each), so the loss is probably on the main thread.
3. **Look.** "Intentionally dark away from sunrise glare", body `vec3(.004,.018,.029)`, no shallows, no breaking at the shore, one exposure value for all visible water.
4. Three frozen shader comparisons in `verify-sea-seams` fail, with and without it. Re-freeze after the rewrite.

### New wave source: `uLandWaves` (`lib/fly/finish/land/waves.js`)

A 256² x 3 RGBA16F array, redrawn each frame by three full-screen draws that sum real waves, then one mip build.

- Periods 512, 64 and 8 m, all dividing the 4,096 m phase the floating origin carries. 64 waves each, wavelengths 30 to 250, 4 to 30 and .35 to 4 m, wave vectors on the lattice, stratified in angle. Deep water dispersion, frequencies rounded to 2 pi / 1024 s so time wraps cleanly. Wind changes amplitudes (JONSWAP, cos^2 spread), never wave vectors: the rule `ocean-waves.js` already follows.
- Channels: `rg` slope, `b` height, `a` **foam coverage**.
- **Foam is the low-pass.** The crest compression (Jacobian) is thresholded in the texture, at a level set in JavaScript so its mean equals Monahan's coverage for the wind (`whitecapCoverage` and `crestThreshold` already exist, `coastal-water.js:36-46`). It is evaluated at t, t - .5 s and t - 1.1 s so caps leave a fading trail. Mips then average coverage, which is linear, so a cap smaller than a pixel becomes its exact mean. Nothing is gated and nothing sparkles.
- The array is anisotropic and trilinear in hardware, which replaces 8 to 20 manual fetches in the current preview.
- Repetition: the first cascade is read twice, straight (8/4096) and with the integer matrix (6, 5, -5, 6)/4096, weight .5. Gust lanes of 1 to 2 km scale slope by +-35 %.
- `waterSurfaceAt` evaluates the first 64 waves in JavaScript at one point.

Cost: 3 draws, about 0.12 ms GPU and 0.1 ms main thread (estimate).

### Shading (`lib/fly/finish/land/water-shader.js`)

- Reuse `seaSunBRDF`, `seaMeanFresnel`, `seaAxisVariance`. Unresolved slope variance per cascade comes from a table computed from the wave list for each mip, not from a guess. Direct sun clamped at 8, because the frame is accumulated over time.
- **Each body its own sea.** Wave energy `e` from the kit, in A.a over water: ocean 1, river .35, lake .10 to .5 by size, dock .15, pool .02, multiplied by the CPU shelter estimate. Cascade gains e², e, .5 + .5e. Whitecaps need e > .6.
- **Body colour**, baked in A.rgb: deep by region (z11 water reference), then a shallows ramp by shore distance, 60 to 120 m, only on soft shores (sand, wetland, bare rock within 20 m). Quays and river walls get none.
- **Shore**: soft shores get a wet sand band 0 to 12 m inland (albedo * .55, rough .35, painted in the page) and two or three foam lines moving in: `phase = d/14 + t/7 + noise(along)`, width shrinking to the beach, scaled by e. Hard shores get a dark wet line and thin wash.
- Parallax by wave height for the first two cascades under 150 m, two steps. Distant water takes its colour from roughness, not from stripes.
- Reflection: keep `uCoastReflection` until IMAGE offers a history or screen-space source. It costs the main thread about 6 % at High (IMAGE's figure), so I would like to retire it.

## 6. Things that stand on the ground

All read their height from the forest's ground maps (`wfHeight`, `forest-ground.js`), so they sit on the drawn terrain with no CPU queries and no draping. `WildForestLayer` publishes them as `runtime.groundMaps`.

**Vehicles** (`vehicles.js`). One car topology lofted in Blender (`art/finish/land/build-vehicles.py`, vertex colours, no texture, one GLB in `public/finish/land/`) into six shapes (sedan, SUV, hatch, van, box truck, bus) stored as six position attributes; the instance's type picks one. Two levels: 340 triangles to 350 m, 48 to 1,500 m, shrinking out over the last 15 %. One draw per visible cell range, at most 12. Beyond that parked cars are **painted into z16 pages** at the same place in the same colour, so the hand-over is invisible.
- Moving: `s = start + speed * t` along a lane texture (RGBA32F, 1024 wide, `texelFetch` and lerp, a point every 8 m), fading over 25 m at chain ends. North-south and east-west roads get opposite 60 s green phases, so streams pulse.
- Flow by hour: a density uniform from local time, about 20 % at 04:00.
- Night: headlight and tail emissive, a 14 x 6 m additive pool ahead of cars within 800 m, and points at least 1.5 px wide with energy scaled by footprint out to 5 km.

**Street furniture** (`furniture.js`): two lamp types, signal mast, bus shelter. One geometry, 90 triangles at most, within 900 m.

**Piers and sea walls** (`shoreline.js`): mapped pier polygons and any building footprint over water become a deck 2.5 m above the water with side walls to -3 m; hard shores get a 1.8 m wall with a light cap. One vertex-coloured mesh a tile, 1 to 4k triangles. This puts ground under the heliport, the ferry terminal and the boxes in the Hudson.

**Trees.** The forest engine is good and stays. **Its mount has to move first:** `WildForestLayer` is mounted by `SatVegLayer.jsx:441`, which is mounted by `SatBuildingLayer.jsx:338`. If CITY puts `SatBuildingLayer` in its `replaces.js`, every tree disappears, and with them `runtime.groundMaps`, boats, porch lights and parcel homes. So `World` mounts `WildForestLayer` from M1, and `SatVegLayer` skips it while `FINISH_LAND_ON`. Changes:
- `season.js`: leaf-on, autumn, grass green and snow line from latitude, height and the **game date**, not from the photo. New York today is bare; the owner flies the real calendar.
- Evergreens: tone 1.95 to 1.35 for conifers, luminance lift capped at 1.15, green pulled to grey-blue. Cypress and fir leave parks and yards in temperate America.
- Bare crowns: finer twig cards, colour (.13, .115, .10), 55 % coverage, so winter woods read as haze and not as brown cauliflower.
- Street and park trees from `streets.js`, called inside the forest worker. Spread of size sigma .22, three or four species per place, groups in parks, none on roofs.
- M3: Blender models for eight species at 1,500 to 2,500 and 350 triangles in the same unit frame (`aCard`), so the in-page impostor bake works unchanged. Exported by `art/finish/land/build-trees.py`.

**Airports**: runway, taxiway and apron polygons, thresholds, numbers, centre and edge lines painted as kit items from the `aeroway` layer and `runway-catalog`. Runways get rubber at the touchdown zone. The draped `LivingAirports` mesh is switched off for land tiers, which removes its CPU draping.

## 7. Roads on bridges
`WpBridgeLayer` keeps its decks. It is mounted by `SatRoadLayer` (`SatRoadLayer.jsx:307`) and reads that engine's chunks, so `SatRoadLayer` stays mounted and I fade its ribbons from inside. They get the same asphalt and lane functions from the road's own uv. The ground page leaves bridges and tunnels out.

## 8. One night language, shared with CITY

`lib/fly/finish/land/night-palette.js` is the only source. Built on the existing lamp split in `night-lighting-policy.js:9-19`.

| Light | Colour (linear) | Scene radiance at full night |
|---|---|---|
| Street lamp, sodium regions | 1.00 .49 .15 | lit pavement .06 to .10 at the pool centre |
| Street lamp, LED cities (New York, Los Angeles, Paris, London, Tokyo) | 1.00 .79 .57 | same |
| Shop front at pavement level | 1.00 .72 .42 | 2.0, spills 5 m onto pavement at 35 % of a lamp |
| Homes | 1.00 .60 .28 | .5 to 1.2 |
| Offices | .85 .92 1.00 | .4 to 1.0, whole floors |
| Headlight / tail | 1 .93 .82 / 1 .06 .03 | 6 / 1.5 |

Rules: lamps are warm or neutral by region, never icy. Pavement is lit by lamps and shop fronts, not by windows higher up. Streets are the brightest continuous lines in the frame, windows the brightest points.

**Where a building meets the pavement.** The terrain at the wall's foot is level zero for the shop front. LAND paints the pavement up to the wall, with contact shade `1 - .55 * exp(-d/2.2 m)`, and fills under the footprint. CITY takes walls at least 4 m below the lowest ground under the footprint and draws no ground, kerb or street light of its own.

---

# Milestones

**M1. Streets under the city.** Canvas with paint only (no photo pages); full and lite kits; terrain made opaque and sorted; the three shader insertions; lamp light and contact shade; canvas shoreline in cities. Old road ribbons faded out inside the canvas, `SatClutterLayer` off. *Seen:* asphalt, lanes, crossings, pavements, park paths and lawns in New York, Paris and Tokyo from 300 to 3,000 ft, and lit streets at night. `replaces.js`: `['SatClutterLayer']`. The forest mount moves to `World`. Can merge alone.

**M2. The full design.** Photo pages and z16 terrain imagery; `uLandMat`; the rewritten shader; vehicles, furniture, piers; new water with shores and lakes; season and tree fixes, street trees; painted airports. `replaces.js` adds `'SatGroundDetailLayer'` (its scrub is re-fed from the kits; today it reads the veg engine under `SatBuildingLayer`) and, once IMAGE has a source, `'CoastalReflectionRig'`. Order: photo pages, water, vehicles and furniture, trees, shader cleanup, piers, airports. Each merges on its own.

**M3. Polish.** Blender tree models; stop lines and signals for traffic; wet streets from SKY's wetness; corner radii at crossings; bridge deck lanes; boat wakes; tuning of far night lights.

Cut first if time runs out: Blender trees, bus shelters, corner radii, signals.

# Files

Create in `lib/fly/finish/land/`: `region, season, night-palette, streets, kit-format, kits, canvas, canvas-shaders, photo-pages, ground-shader, waves, water-shader, vehicles, furniture, shoreline, runways` (`.js`) and `land.worker.js`. `components/fly/finish/land/mounts.jsx` and small components beside it. `art/finish/land/{bake-ground,build-vehicles,build-trees}.py`. `scripts/finish/verify-land-{kit,canvas,waves,season}.mjs`. Assets in `public/finish/land/`.

Edit, old files only I touch: `earth-surface-material.js`, `earth-surface-engine.js`, `coastal-water.js`, `ocean-*.js`, `water-*.js`, `lib/fly/wild/forest-*`, `lib/fly/wild/terrain-*`, `sat-road-engine.js`, `living-airports.js`, `earth-scenery.js`, `SatRoadLayer`, `WildForestLayer`, `WpBridgeLayer`, `EarthSurfaceLayer`. `LivingAirports` and `earth-scenery` are built inside `EarthSurfaceLayer`, not named in LEGACY, so they are switched off there.

# Seams in shared files

Anchors by text, because line numbers move. Numbers are from `finish/int`.

| # | File | Anchor | What goes there |
|---|---|---|---|
| 1 | `components/fly/FlyScene.jsx` | tile hook, the line `applyNightGroundReceiver(m, 'terrain');` (1664) | becomes `if (!FINISH_LAND_ON) applyNightGroundReceiver(m, 'terrain');`. A one-line change, not an empty block: it frees the texture unit the canvas needs |
| 2 | same | directly after `applyR25Terrain(m);` (1668) | empty block LAND; mine: `if (FINISH_LAND_ON) prepareLandTile(m, model);` (opaque) |
| 3 | `lib/fly/prewarm.js` | `addTerrainWarmMeshes`, 298-311: the `for (const transparent of ...)` line and its `applyNightGroundReceiver` line | opaque only, and the same condition as 1. The warmed program must be the drawn one, or boot pays a second 20 s link |
| 4 | `lib/fly/r25-ground.js` | `buildR25TerrainTwin`, the `applyNightGroundReceiver(m, 'terrain');` line (117) | the same condition |
| 5 | `lib/fly/tile-sources.js` | first line inside `satMaxZoomFor(tier)` (79) | empty block LAND; mine in M2: return 16 |
| 6 | `components/fly/SatVegLayer.jsx` | `{wpTrees && (wildForestActive() ?` (441) | `wpTrees && !FINISH_LAND_ON` for the forest branch |
| 7 | `lib/fly/toy-world/worker/wild-forest.js` | (a) the `const rows = new Uint32Array(n * n * 4)` line; (b) directly before `blocks[(bj * B + bi) * 2] = total;` | two empty blocks LAND: room for, and rows of, street and park trees |
| 8 | `lib/fly/toy-world/vector-tile.worker.js` | the `if (detail === 'wild-forest')` branch (928) | empty block LAND: passes the decoded tile to `streets.js` when the request asks |

Not needed: `world-bend.js`, `terrain-engine.js`, `Effects`, `FlyEffectComposer`, `PlayerPlane`. The terrain draw order is set each frame from `World` on the resident tile meshes (`gatherTerrainMeshes`).

# Contracts

**LAND gives**

| Name | Type and unit | To |
|---|---|---|
| `runtime.groundMaps.uniforms`, GLSL `wfHeight(vec2 sceneXZ, float eyeDist)` | metres above the sea, -1e5 = none | anyone placing things on ground |
| `lib/fly/finish/land/streets.js` `roadChains(vt, mPerUnit)`, `corridors(chains, solid)` | true metres; `{widthM, lanes, walkLeftM, walkRightM, oneway, cls}` | CITY (street-facing walls) |
| `nightPalette(lat, lon)` | the table above, linear RGB, scene radiance | CITY, IMAGE |
| `runtime.season` `{leaf, autumn, green, snowLineM}` | 0 to 1, metres | CITY (roof snow), SKY |
| `runtime.waterAt(x, z)`, `runtime.waterSurfaceAt(x, z, out)` | absolute map metres; `out.height` m, `velocity` m/s, `dx`, `dz` | FLIGHT, AIRCRAFT |
| `runtime.landKindAt(x, z)` | 'asphalt', 'concrete', 'runway', 'grass', 'soil', 'sand', 'rock', 'snow', 'water', null | FLIGHT (touchdown, audio) |
| `runtime.land.ready` | true when zoom 18 to 16 pages in view are drawn | loading curtain |
| terrain in the opaque list, `renderOrder` -1 to -41 | buildings and props stay at 0 or above | all |
| in the terrain fragment: `float landSunShare` (direct / total), `float landReactive` (0 land, .35 water, .7 foam and glitter) | 0 to 1 | IMAGE and SKY, whoever gets alpha |

**LAND needs**

| Name | From |
|---|---|
| Seams 1 to 8 above; `encode: 'none'` (RGBA8) per map in the texture packs | scaffold |
| `uMipBias` (log2 of internal over native rows, about -.58), and one decision on what scene alpha means | IMAGE |
| All sun cascades behind one sampler. Not a blocker: I fit in 16 without it, but SKY's cloud shadow map then has no unit on terrain | IMAGE |
| GLSL `skyRadiance(vec3 dir, float roughness)`, `cloudShadow(vec2 sceneXZ)`; uniform `uWet` 0 to 1; wind in `runtime.weather.wx.windX/windZ` m/s | SKY |
| Tell me when `SatBuildingLayer` goes: parcel homes, porch lights and boats (`SatParcelHomes`, `SatHouseLights`, `SatAmbientLife`) hang under it and need an owner | CITY |
| Walls 4 m below the lowest ground; no ground, kerb, lamp or street light; the shop-front rule as a pure function `isShopEdge(props, edge)` | CITY |
| A static low-poly airliner set for mapped stands (could) | AIRCRAFT |

# Delete or switch off (land tiers)

Through `replaces.js`: `SatClutterLayer` (M1), `SatGroundDetailLayer` and `CoastalReflectionRig` (M2). Inside my own files: `LivingAirports` pavement; the scrub and stones of `earth-scenery.js` (the dark specks on open grass, probably; confirm by hiding the mesh); day seam of `SatRoadLayer` and its night ribbons inside 3.2 km; `applyNightGroundReceiver` on terrain; `uCinematicColor`, `uCinematicDetail` on terrain; `coastalWater`'s glitter cells and `windFoam`; painterly, showcase and `uCinema < .5` branches of the terrain text; `SCENERY_DETAIL` street pages, which this replaces.

# Budget (5120 x 1440, internal 3413 x 960, Manhattan)

| Item | GPU ms | Main thread ms |
|---|---|---|
| Terrain and sea shading | 1.2 to 1.6 | |
| Trees | .5 | .35 |
| Vehicles, furniture, piers | .2 | .1 |
| Page rendering | .15 to .3 | .1 to .3, cap .6 |
| Waves | .12 | .1 |
| Kits and photo uploads | .05 | .15 |
| Class atlas engine, ground maps | .05 | .3 |
| **Total** | **2.3 to 2.8 of 3.2** | **1.1 to 1.3 of 1.6** |

All estimates. Basis: today's whole scene pass is 14.2 ms at 16.6 million pixels, so about 2.8 ms at 3.28 million with buildings included; the new text drops work on water and paved pixels. The share fits.

Memory: canvas 168 MB, materials 19, kits up to 35, lanes 4, waves 2, scratch 5; The old scan arrays stay in memory while buildings use them (`satellite-architecture-material.js`), so about 20 MB comes back only when CITY's facades replace them. z17 and z18 tiles give back more. If IMAGE's buffers make this tight, 1536² layers (6 x 6 pages) cost 94 MB instead of 168. Download: under 2.5 MB. Triangles in view: +0.35 million.

# Risks and how to detect them

| Risk | Detection and answer |
|---|---|
| Layers that were hidden behind the terrain appear when it turns opaque (house lights, plumes, beacons) | Night frames before and after, layer by layer. Retune or remove in the same commit |
| Page hitches in fast turns | `__flyStats.land.pages`, `pageMs`; 95th percentile under .6 ms in a 360 degree turn at 250 m/s |
| Paint on cliffs stretches | faded by slope from .80 to .55; check Rio's coast road |
| Inferred widths wrong (FDR, West Street) | ten named streets in `scripts/finish/verify-land-kit.mjs` against known widths, +-25 % |
| Photo pages of another season than the base | detail ratio is clamped; compare seams over Powell and the Alps |
| More imagery requests | count tiles per minute before and after z16 terrain; stop z19 photos first |
| Array anisotropy ignored by ANGLE | read back `getTexParameter`; fall back to `LAND_TAPS` |
| Moving cars smear in the accumulated frame | no motion vectors from me; check at 500 ft with IMAGE |
| Terrain batching (`terrain-draw-batch.js`) stops matching | `__flyUltraCPU.stats.batched` must not fall |
| CITY retires `SatBuildingLayer` before the forest mount has moved | trees vanish everywhere. The move is in M1; `__flyStats.wild.forest.trees` must stay above 0 over Powell |
| Context loss | redraw all pages from kits, as `ForestGround.reset` does |

# Acceptance

1. **Same poses, same names**: nyclow forenoon and night, nycown golden, paris, powell, napali, rio, tokyo dusk, yosemite. Yosemite and Rio must not lose anything.
2. **New poses**: Midtown street at 500 ft; Hudson at 30 m, wind 5 and 10 m/s; JFK at 2,000 ft; Copacabana at 800 ft; Powell reservoir at 1,000 ft.
3. In nyclow a stranger can name five streets, count lanes on West Street and find a crossing. No floating pads.
4. Reservoir: no swell, no caps. Open sea at 10 m/s from 1,000 ft: caps visible; mean coverage within 30 % of Monahan's 1 %, tested on the CPU copy of the waves at every mip.
5. **Calm in motion**: 10 s at 250 m/s over Midtown and over the Hudson. `scripts/finish/shoot.cjs --strip` shows no block changing more than 6/255 in one frame; on road pixels the 99.5th percentile of reprojected luminance change stays under 8/255.
6. **Shore**: no step longer than 1 m along the Battery sea wall at 1,000 ft.
7. **Cost**: `scripts/finish/gpu-passes.cjs` and `cpu-profile.cjs` at `--size=wide`, switch on and off: land share within budget, draws not above today's 226 in the scene pass, 95th percentile frame time no worse.
8. Sampler census on Ultra: 16 or fewer, linked, no console errors. Land off: today's text and program key byte for byte.

# Open questions

1. Scene alpha: SKY wants the direct-sun share, IMAGE a reactive mask. I can write either, not both.
2. Photo pages raise imagery requests on arrival (up to 320 tiles of about 18 KB, 6 MB) and in flight (17 to 33 a second at 250 m/s), partly offset by z16 terrain. Is that acceptable for the keyless provider?
3. Who owns `SatParcelHomes`, `SatHouseLights`, `SatAmbientLife` (boats, plumes) and `SatCityGlow` once `SatBuildingLayer` is retired? I assume CITY for the first two, and I can take the boats.
4. `uCoastReflection`: may I remove it when IMAGE has a replacement?
5. Season from the date changes how familiar places look today: bare trees in New York in December. I recommend it.
