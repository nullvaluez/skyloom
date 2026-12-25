# CITY: design and build plan

Area: every building from data to pixel, near and far, day and night. Switch: `FINISH_CITY` (one, already in the scaffold).

Evidence made for this document, all in `audit/city/`:

| File | What it is |
|---|---|
| `shots/before-after-battery.jpg` | today's frame over the proposal: same tile data, same camera |
| `shots/battery-day-wide.png`, `battery-day-close.png`, `battery-golden-close.png`, `battery-night-close.png`, `paris-day.png`, `towers-day.png` | the spike, Cycles on the CPU |
| `blender/facade_kit.py` | models a facade family and bakes its maps. Four families done: `ny_masonry`, `curtain`, `deco`, `haussmann` |
| `maps/*-preview.png`, `*-A/B/C.png` | the baked sheets, 512 px |
| `tools/city-build.mjs` | the proposed generator, run on real recorded tiles. Draft of the worker module |
| `blender/city_block.py` | the proposed shading, limited to what the runtime can do: flat quads, 512 px maps, one sun, one bounce, glass that sees the sky and one virtual facade. No ray-traced neighbours |
| `tools/pack-size.py`, `tile-stats.mjs`, `worker-measure.mjs`, `towers-probe.mjs`, `dump-shaders.mjs` | measurements quoted below |

What the spike does not prove: frame cost, shimmer in motion, and the look under the game's own air, clouds and grade (Blender's AgX curve is softer than ours). The streets, trees and cars in it are LAND's spike.

---

## 0. The owner's question: throw it out and start over with Blender?

**Yes for everything you see on a building. No for where it stands and how tall it is.**

- **Keep the footprints and heights.** They are the real city, and they are good: 94 % of Midtown's features carry a mapped height, 40 % a colour or material, and tall towers arrive as many parts with real setbacks. Whole Blender buildings would be the wrong buildings: only 52 % of Midtown footprints are near-perfect rectangles (area at least 95 % of their box), 34 % fall below 90 %.
- **Throw out the look.** Every facade in the world today is one rectangle a cell, repainted by eleven later passes. Replace it with a library of facades modelled in Blender and baked to texture, mapped by a new generator with true storeys and bays.
- **Blender also makes** the roof plant, dormers and crowns (instanced), and the crowns of a few famous towers. Famous towers get their shape from short recipes, not from sculpted models, so they wear the same facades as their neighbours at every distance.
- **Proof it is practical:** one script, 35 to 70 lines a family, bakes a family in 50 seconds on 8 threads. The new generator's own work takes 239 ms for the Battery tile and 440 for Midtown; the whole worker build we ship takes 937 and 1,378 (section 4.3 says what is not in my figure).

## 1. What the player sees today

- **nyclow forenoon (1,000 ft).** One wallpaper: dark square holes in a flat plate, nearly the same on a 1920s loft, a 1970s office and a ferry terminal. No ground floor, no top floor, no cornice, no depth. One World Trade Center is a square box. A 374 m slab is solid brick red. One tower is lime green. Glass towers are flat teal cards with thin lines. Roofs are bare. Buildings stand in the harbour without ground (LAND adds the piers).
- **nyclow night.** Punched cards. Each window is either full on or off, all the same size and brightness, orange or ice blue by building. Whole faces look like QR codes. No lobbies, no crowns, no red obstruction lights.
- **nyc golden (1,700 ft).** Solid red and solid green blocks among tan ones, every roof the colour of its walls, empty roofs. The Empire State Building is at least 35 % too tall.
- **nycown (3,200 ft) and wide.** Colour noise instead of districts. Shapes are right, surfaces say nothing.
- **Paris golden.** No mansard, chimney, balcony, shopfront or courtyard life: flat tan slabs with green-tinted lids, and a brick patch in the middle of a limestone block.
- **Tokyo dusk.** A huge windowless grey cube with four lit squares, each the size of a house. Towers as punched cards over a carpet of blue boxes; the far city is another colour than the near one.
- **Powell.** A suburb reads as scattered white crumbs.

## 2. Why

| Cause | Where |
|---|---|
| A facade is `pane.x * pane.y`: one rectangle a cell, 8 families for the planet | `satellite-architecture-material.js:258-289`, `building-profiles.js:6-15` |
| Eleven more passes edit that text and repaint each other (five others wait behind flags): 858 lines, 123 uniforms, 48,000 characters for a flat rectangle | `satellite-architecture-material.js:544-614` |
| The storey does not know the building's height, so ground and top floors cannot differ | `aBuildingStyle` is family, seed, wall flag only, `building-profiles.js:81`, `emit.js:46-63` |
| Bays restart at every wall edge and are cut at corners; curves break into slivers | `emitBody`, `emit.js:114-145` |
| No wall knows it is a party wall. Exactly coincident ones are cut away (2,088 walls on the Battery tile), but the part left above a lower neighbour carries windows, and near misses stay | `resolveArchitectureWalls`, `architecture-surfaces.js:43` |
| From 48 m up an untagged tower draws its family from an eight-sided die, with no upper limit. The shipped worker makes the 375 m tower an "apartment" in brick `#824738` | `building-profiles.js:16,58`, palette `colour.js:622-626`, probe `tools/towers-probe.mjs` |
| Only blue counts as glass. The lime tower is a green glass tag, `#90b993`, painted on as wall | `tagMaterial`, `colour.js:819-850` |
| The tile already says the material and we ignore it. OpenMapTiles writes 17 `building:material` values as exact colours (`#bd8161` brick, `#5a81a0` glass, `#d3c2b0` concrete, `#b4a995` stone, `#b7b1a6` metal, `#dadbdb` plaster) | `tagMaterial`, `colour.js:819-850`, reads all but blue as paint |
| Roof shapes are not in the tile. One World Trade Center comes as four corner parts extruded to 417 m | tile 14/4823/6160 |
| Landmark models are scaled by 1.35 | `fly-constants.js:2078`, `MonumentModels.jsx:367`, `landmarks-3d.js:535,554` |
| Near, far and horizon take their look from different code paths | near bytes in `emit.js`, far bytes in `sat-skyline-stand-ins.js`, horizon bytes in `fill-gen.js:99-116` |

## 3. How others do it, and what I take

| Source | Taken |
|---|---|
| X-Plane facades: bottom, middle, top rows and left, centre, right columns allocated from the outside in ([format](https://developer.x-plane.com/article/x-plane-10-facade-fac-file-format-specification/)) | The row rule: ground, second, typical, belt, top, blank |
| Interior mapping, van Dongen ([article](https://www.gamedeveloper.com/programming/interior-mapping-rendering-real-rooms-without-geometry)) | Rooms behind glass by ray and box, one texture read. And the same trick turned outward: the facade across the street, seen in the glass |
| OpenMapTiles [building.sql](https://raw.githubusercontent.com/openmaptiles/openmaptiles/master/layers/building/building.sql) | Material decoded from its exact colours |
| Marvel's Spider-Man ([talk](https://gdcvault.com/play/1026496)), Epic's [City Sample](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration), [Streets GL](https://github.com/strandedkitty/streets-gl) | Direction only (a modular kit placed by rules, facade arrays in the browser); I did not study them in detail |

---

## 4. The design

```
OpenFreeMap z14 ─ existing worker fetch ─ admission, structures, heights (kept)
                                             │
                              characterOf()  one function: family, tint, storeys, seed
                        ┌────────────────────┼─────────────────────┐
                 cityNear() mesh      cityFar(): towers as prisms   horizon fill (survey)
                 + roof-plant list    + one box per low building    + one box per cell
                        └──────── one material, one facade library ┘
```

### 4.1 The facade library

**A sheet** is 4 bays wide (repeats) and 4 storeys tall (the shader picks a row). Two sheets a family:

| Row, from the bottom | `shaft` | `trim` |
|---|---|---|
| 0 | typical A | ground storey: shops, lobby, entrance in one bay |
| 1 | typical B | second storey |
| 2 | typical C (variation, air conditioners) | top storey with cornice or crown |
| 3 | belt, balcony or plant storey | blank wall (party walls, narrow runs) |

**Maps**, 512 px a layer, 128 px a bay (4 cm a texel):

| Array | Channels | Format |
|---|---|---|
| `uKitA` | rgb = albedo, tintable parts normalised to 0.5 linear; a = tint mask | BC7 sRGB |
| `uKitD` | r roughness, g glass, b AO, a relief (0.5 = wall face, 1 m each way) | BC7 linear |

No normal map: at our distances it held almost nothing, and the relief channel gives both the bevel light and the shadow. This saves a third of the memory and one sampler.

Final wall colour: `mix(A.rgb, A.rgb * 2.0 * tint, A.a)`. Brick, cream and teal come from the building, stone trim, frames and iron from the sheet.

**Families** (id, bay x storey in metres). Bold = baked already. *M1* = needed for the first milestone.

| id | Family | m | id | Family | m |
|---|---|---|---|---|---|
| 0 | house_us *M1* | 3.6 x 2.9 | 16 | warehouse: steel sash, concrete frame | 5.0 x 5.0 |
| 1 | house_eu | 3.2 x 2.8 | 17 | shed: corrugated, dock doors *M1* | 6.0 x 6.0 |
| 2 | rowhouse_ny: brownstone | 2.6 x 3.4 | 18 | retail strip and big box | 6.0 x 4.5 |
| 3 | tenement: fire escapes *M1* | 2.7 x 3.2 | 19 | parking deck | 6.0 x 3.0 |
| 4 | **ny_masonry** | 3.2 x 3.6 | 20 | **haussmann** | 2.55 x 3.25 |
| 5 | prewar_apt | 3.0 x 3.1 | 21 | paris_modern | 3.3 x 2.8 |
| 6 | **deco** | 2.9 x 3.65 | 22 | london_stock | 2.7 x 3.2 |
| 7 | postwar_white: balconies | 3.4 x 2.9 | 23 | med_render: shutters | 3.0 x 3.0 |
| 8 | slab_brick: towers in the park | 3.3 x 2.8 | 24 | panel_east | 3.2 x 2.7 |
| 9 | precast_grid: 1965 to 90 office *M1* | 3.2 x 3.7 | 25 | jp_tile: balconies, outside stairs | 3.0 x 3.0 |
| 10 | stone_80s | 3.0 x 3.9 | 26 | jp_lowrise: narrow shops, signs | 3.2 x 2.8 |
| 11 | intl_bronze: Seagram type | 2.9 x 3.8 | 27 | hk_tower: small windows, bays | 2.9 x 2.8 |
| 12 | **curtain** | 3.0 x 4.0 | 28 | latam_tower: deep balconies | 3.6 x 2.9 |
| 13 | curtain_fin | 3.0 x 4.1 | 29 | brick_raw: unrendered block | 2.8 x 2.7 |
| 14 | ribbon: ribbon windows | 6.0 x 3.8 | 30 | gulf_tower | 3.2 x 3.6 |
| 15 | civic: school, hospital, museum | 4.0 x 4.5 | 31 | souk_render: small openings | 3.4 x 3.2 |

Plus 12 shared layers: gravel, silver coat, white membrane, pavers, green roof, standing-seam zinc, slate mansard with dormers baked in, clay tile, shingle, corrugated metal, roof plant, crown stone. And 16 rooms at 256 px (M3).

**Cost, measured on the four baked families** (`tools/pack-size.py`): A lossy WebP 20 KB, D lossless WebP 107 KB, so **254 KB a family**.

| | Download | Video memory |
|---|---|---|
| One layer (two maps, mips) | 0.13 MB | 0.70 MB |
| New York: 14 families + 12 shared layers | **5.2 MB** | 46 slots allocated = **32 MB** |
| Whole library, if a player visits every region | 9.8 MB | still 32 MB (slots are reused) |
| Everything resident at once, if slots prove too fiddly | 9.8 MB | 53 MB |

D must stay lossless: lossy WebP halves the colour resolution, which smears four unrelated masks into each other.

**Loading by region.** `REGION_FAMILIES[regionKey(lat, lon)]` (region keys exist: `colour.js:795`) names 10 to 14 families. The array has 46 slots; `uFam` holds family to slot, so a swap is one uniform write. A tile reports the families it uses; its birth waits for them, at most 1.5 s, so no wall turns from flat to detailed in view. A family leaves only when no resident tile uses it.

**Art rules.** Relief at least 6 cm or it vanishes. Top-row cornice between 0.4 and 0.9 m. Glass is authored as a mask, never as blue paint. No text on signs. Two faults of the first bake are corrected in script and sheets (deco piers over the top windows, black corners at Haussmann's window heads; the renders still show them). Open: curtain's plant storey is too blue because its louvres face up, and deco's belt is too shy.

### 4.2 Character: one function, three rings

`lib/fly/finish/city/character.js`, pure, imported by both workers and the horizon fill:

```js
characterOf({ hM, areaM2, narrowM, part, tags, landuse, cls, region, sid, cell })
  -> { fam, tint: [r,g,b] /* sRGB bytes */, storeys, seed, roof, crownLit }
```

Order of evidence:
1. **Material colours of OpenMapTiles** (exact match): glass, brick, stone, concrete, metal, plaster, wood.
2. **Any other tagged colour.** Cool or green on a building over 25 m is the glass: it tints the coating (`tint * 0.62`). Under 0.36 value it is dark glass and takes a dark blue or teal. Everything else is the wall paint. Saturation above 0.3 is trimmed as today (`tagMaterial`).
3. **Class from the existing law** (`truthClass`, `typology.js:471`): house, terrace, apartment, block, civic, industrial, bigbox, shed.
4. **Height by region and era**, weighted: New York 60 to 150 m = curtain .25 to .5 by plate size, deco, stone_80s, precast, intl_bronze, masonry. **Nothing over 150 m is ever guessed as brick or render.** Brick over 90 m only in New York and Chicago on plates under 1,200 m².
5. **Block coherence**: the existing 96 m cell draw decides rows of terraces and apartments.

**Glass is blue or teal first, then silver, one tower in seven bronze, and never two bronze towers in one block cell.** The first spike frames had warm neutral reflections and "black" towers in their literal colour, and the front row of the Battery came out brown, which the owner has ruled out. Walls keep their hue: no pass may lower the saturation of brick, cream or teal with distance; distance belongs to SKY's air.

**What each place draws from** (`REGION_FAMILIES`; every region also has 15, 17 and 18):

| Region key | Families, most common first |
|---|---|
| manhattan | 4, 5, 3, 6, 12, 9, 7, 10, 11, 13, 2, 8 |
| brooklyn and US row-house cities | 2, 3, 4, 8, 5, 0, 12, 16, 9 |
| temperate, southwest, pacific (US suburbs and downtowns) | 0, 14, 9, 12, 4, 10, 13, 16, 19 |
| paris | 20, 21, 1, 9, 12, 14 |
| london | 22, 8, 10, 1, 9, 12, 13, 16 |
| europe, mediterranean | 1, 23, 24, 21, 9, 12, 14, 16 |
| japan | 26, 25, 9, 12, 14, 10, 13 |
| hongkong, east-asia | 27, 25, 12, 13, 9, 10, 24 |
| latam (Rio, Sao Paulo) | 28, 23, 29, 9, 12, 14 |
| arid (Dubai, Cairo) | 31, 30, 12, 13, 29, 14 |
| tropical, africa | 31, 29, 28, 9, 12, 16 |
| oceania | 0, 1, 14, 9, 12, 13 |

All parts of one structure share the result (`relateStructures`, `structures.js:337`, gives the shared id; the seam id keeps the two halves of a cut building equal).

### 4.3 The generator

`lib/fly/finish/city/worker/near.js`, called at the top of `buildSatBuildings` when the request carries `options.city`. It reuses `admitFootprints`, `relateStructures`, `suburbanContext`, `heightOf`, `buildSatWater` and replaces `emit.js`, `roofs.js`, `colour.js`.

1. **Height raster.** 2048² Uint16 over the tile (0.9 m), polygons with base under 2.5 m. 57 to 98 ms measured. One reused 8 MB scratch buffer.
2. **Runs.** Consecutive short edges (under 2.2 bays) turning less than 24 degrees are one facade, so bays run evenly round a curve. `bays = max(1, round(L / bay))`; a run under 0.62 bay is blank.
3. **Party walls.** Three probes 1.1 m outside each wall. Neighbour as tall: no wall. Lower: the wall starts at its roof and is blank. Measured on three tiles: 17 to 19 % of walls are hidden, another 6 to 22 % start above a neighbour.
4. **Street or rear.** A wall that sees a mapped road within its first 25 m, or open ground, gets the trim rows. A rear or court wall gets typical rows only and no cornice.
5. **Storeys.** `n = max(1, round(h / storey))`; the wall's uv is (bays, storeys), so floors always land exactly on the roof.
6. **Top.** Single-body buildings over 34 m and 17 m wide get a plant room *inside* the mapped height (8 m on towers, 4.6 m otherwise). Paris stops its walls 3.4 m below the mapped height and carries a mansard. Pitched roofs for houses reuse `roofProfile` and `offsetRings` (`district-roofs.mjs:63,81`), which handle concave plans.
7. **Detail range**, past `auxiliaryIndexCount` and so never in the shadow pass: parapet inner faces (4 vertices an edge, buildings at least 8 m wide and 9 m tall), cornice strips 0.5 m proud on the 600 largest.
8. **Walls go down 6 m** below the anchor ground; the existing footings (`footStart`, `footBottom`, `footXZ`) lower them further on slopes.

**Vertex, 28 bytes, all 4-byte aligned** (today 25 + 4, with three 3-byte attributes D3D11 has to expand):

| Attribute | Type | Content |
|---|---|---|
| `position` | Int16n x4 | 1/16 m lattice, as today |
| `aBendAnchor` | Int16n x2 | as today |
| `uv` | Int16n x2 | walls: bays, storeys at 1/128 (+-256). Roofs: metres / 8 |
| `normal` | Int8n x4 | xyz, 0 |
| `color` | Uint8n x4 | tint sRGB, 255. Name kept so the roof-photo patch still finds it |
| `aCity` | Uint8 x4 | family or roof layer, seed, kind, storeys |

`kind` bits: 0-2 = wall, roof, slope, plant, parapet; 3 = lifted part (no ground rows); 4 = blank; 5 = street side; 6 = hero; 7 = lit crown.

Winding is made consistent, so the material becomes `FrontSide`. The `prep` block (`runStart`, `runAnchor`, `runMinY/MaxY`, `runR`, `regions`, `regionRunStart`, `regionRuns`, `foot*`, `posQ`, `uvQ`, `posComps`) keeps its shape: draping, footings, contact repair, culling and collision columns do not change.

| Tile | Bodies, today / proposed | Worker ms, today / proposed | Body triangles, today / proposed | Mesh MB, today / proposed |
|---|---|---|---|---|
| Battery 4823/6160 | 1,237 / 2,154 | 937 / 239 | 56,600 / 33,800 | 5.1 / 2.0 + detail |
| Midtown 4824/6157 | 3,348 / 4,556 | 1,378 / 440 | 89,400 / 71,700 | 7.4 / 4.6 + detail |
| Paris 8296/5636 | - / 2,762 | - / 348 | - / 64,100 | - / 4.0 + detail |

Not like for like: today's figure is the whole build with one warm-up run, mine is the generator alone in plain Node (no height model, structures, water or photo), and it admits small parts that today's area floor drops. I expect 400 to 800 ms in the real worker.

### 4.4 The material

`lib/fly/finish/city/material.js`. A `MeshStandardMaterial`, so sun, shadows, environment and IMAGE's changes to three's chunks keep working. About 250 lines and 45 uniforms instead of 858 and 123. It keeps from today only: the bend with its fade (`applyBendAnchorSat`, `applyBendAnchorSatSkyline`), the tile coverage discard, the quantised decode, `hdrGuardSurface`, and the **city height field** of `wild/city.js` (`wcMass`), the part worth keeping.

```glsl
vec4 c = floor(vCity + .5);                       // family, seed, kind, storeys (never `flat`: slow on ANGLE)
vec4 F0 = uFam[int(c.x)*3], F1 = uFam[int(c.x)*3+1], F2 = uFam[int(c.x)*3+2];
// F0 bayM, storeyM, slotShaft, slotTrim | F1 recessM, glassF0, window bottom, top | F2 beltMode, a, b, minStoreys
vec2 uv = vCityUv, gx = dFdx(uv), gy = dFdy(uv);  // before any fract, floor or branch
float n = c.w, s = clamp(floor(uv.y), 0., n - 1.), trim, row;
cityRow(F2, s, n, c.z, hash(c.y, s), trim, row);
float lod = .5 * log2(max(dot(gx,gx), dot(gy,gy)) * 16384.) + uMipBias;   // 128 texels a bay
float guard = .5 * exp2(clamp(lod, 0., 5.)) / 128.;                       // no bleeding from the row above
float fy = clamp(uv.y - s, 0., 1.);                                       // not fract: below ground and on the roof edge it would wrap
vec2 at = vec2(uv.x * .25, (row + clamp(fy, guard, 1. - guard)) * .25);
float slot = lod > 5. ? F0.z : mix(F0.z, F0.w, trim);                     // a sub-pixel bay is the shaft's mean
vec4 A = textureGrad(uKitA, vec3(at, slot), gx*.25*uMip, gy*.25*uMip);
vec4 D = textureGrad(uKitD, vec3(at, slot), gx*.25*uMip, gy*.25*uMip);
```

```glsl
void cityRow(vec4 R, float s, float n, float kind, float r, out float trim, out float row) {
  trim = 1.;
  if (blank(kind)) { row = 3.; return; }
  if (!lifted(kind) && s < .5) { row = 0.; return; }
  if (!lifted(kind) && s < 1.5 && n > 4.5) { row = 1.; return; }
  if (s > n - 1.5 && n > 3.5) { row = 2.; return; }
  trim = 0.;
  bool belt = R.x < 1.5 ? (s == R.y || s == n - R.z) : (s == floor(n*R.y + .5) || s == floor(n*R.z + .5));
  row = n >= R.w && belt ? 3. : r > .8 ? 2. : mod(s, 2.);
}
```

**Shadow inside the reveals.** Four reads of the relief toward the sun in the wall's frame (T = up x N, L = (Lt, Lb, Ln)), at ray heights .06, .15, .32, .75 m: `q = uv + d / max(Ln, .16) * vec2(Lt / bayM, Lb / storeyM)`; the pixel is shaded where `relief(q) > relief(uv) + d - .03`. The row is chosen again for `q.y`, so a cornice shades the storey below. Sills, piers, balconies and awnings all cast. The result multiplies the direct light only. It fades between `lod` 3.5 and 4.5 to the average `recess * (|Lt|/w + Lb/h) / Ln` on glass, so nothing switches. Beyond about 300 m it costs nothing.

**Street canyon.** Kept from `WALL_LIGHT` in `wild/city.js:130-170`: sky seen above the opposite roofs, bounce from lit walls, and for the far ring the height at which the sun clears the roofs. That last term is what stops the far city from glowing while the near one is in shade (Tokyo dusk).

### 4.5 Glass

The most visible material in a modern city, and today a flat card.

- **True metres first.** Scene horizontals are stretched by 1/cos(latitude), so view and normal are divided back (`uCityK`) before any ray, as `wild/city.js:179-183` does today.
- **Reflection above the roofline:** SKY's `skyReflect(dirTrue, .05)` (until M2 of SKY: `scene.environment`), with a per-pane tilt of up to .011 rad (.025 on old sashes), coat colour `mix(1, tint / max(tint), .62)`, F0 from the family: .05 to .10 for punched windows, .24 for curtain walls.
- **Reflection below it:** the ray meets a virtual facade 26 m away: `hit = (uv.x*bayM + R.t*k, height + R.up*k)`, `k = 26 / max(R.out, .12)`. Its roofline comes from `wcMass` (real roofs round here) varied per 31 m lot. Under it the pane shows that facade, read from our own sheet at mip 3; under 0 m, the street. It slides with the camera as the real thing does. One extra read. Its mean at a distance is a cool grey (.25 .285 .32), never tan.
- **Behind it:** a dark room (.008 to .085), and in 34 to 42 % of windows a blind drawn to a random depth, both dimmed by the coating.
- Everything that varies pane by pane eases to its mean as a pane drops from three pixels to one. The spike showed why: without this, dark towers turned to salt and pepper.

M3 adds rooms: ray against a box of one bay, one storey, 5 m deep, one read from `uRooms`, only where a bay is over 24 px.

### 4.6 Night

Colours and radiance from LAND's table (`nightPalette`), one language for both.

- **Offices**: a floor is split into tenants of 6 to 9 bays. A tenant is lit or not; .82 of its bays are on, .10 carry night light. A third of floors dark.
- **Homes**: one room at a time, warm, each with its own lamp level and curtain. Curtained rooms glow at .42.
- **Ground**: shop fronts 2.0 where `isShopEdge`, lobbies .8. This is the bright line at the foot of the city.
- **Brightness within a window** rises to the ceiling (.75 to 1.5), levels follow a power curve, so a few rooms are bright and most are dim.
- **Hours**: `uCityHour` drives occupancy. Offices .55 at 18:00, .18 at 22:00, .07 at 02:00. Homes .15 at 17:00, .50 at 20:30, .30 at 22:30, .05 at 02:00. Every window has its own switching time, spread over 90 minutes, so lights change one at a time.
- **No checkerboard at distance, no flicker.** With `k = log2(2 * windows per pixel)`, radiance is `mean + (group(k) - mean) * exp2(-k)`, blended between floor(k) and floor(k)+1. Groups double in size as the tower recedes: the total light is constant and the sparkle never goes below two pixels.
- **Rain**: `uSkyWet` darkens roofs and ground storeys (albedo x .75) and lowers their roughness to .35.
- **Crowns and beacons**: floodlit top storeys where `crownLit`; red obstruction lights on roofs over 60 m, from the plant kit (steady under 110 m, 30 flashes a minute above).

### 4.7 Roofs and the plant kit

Roof colour is the building's real roof from the aerial photo (kept: `look-roofs.js`, `look-roof-patch.js`), multiplied with a roof layer in metres along the longest edge. Kind from class and photo brightness.

`art/finish/city/plant_kit.py`, one baked layer, exported as one small binary (about 60 KB). The worker lists pieces a tile (x, y, z, yaw, scale, type, tint; 16 bytes), about one per 260 m² of flat roof, on the building's own axes, clear of the edge.

| Pieces | Triangles | Drawn to |
|---|---|---|
| Water tank, chiller bank, cooling tower, mast, lift room, window crane | 120 to 320 | 1,500 m |
| Air handler, stair room, dormer (two), chimney stack, solar rows, Rio cistern | 40 to 100 | 800 m |
| Fan, vent row, skylight, dish, condenser | 12 to 36 | 400 m |

`CityKitLayer` (my `World` mount) holds one instanced draw a piece type, 17 draws, one material. Buffers refill when the player has moved 120 m, 0.3 ms a slice. Pieces grow in over 0.4 s at the edge of their range. They cast into the nearest cascade only. The Battery tile lists 3,237 pieces, Midtown 7,435; within range that is about 6,000 instances and 220,000 triangles.

### 4.8 Famous towers

A recipe is data: position, yaw, size, facade family, tint, and a list of sections. It is emitted into the tile mesh like any building, so it has collision, shadow, night windows and the far ring for free.

```js
{ id: 'one-wtc', lat: 40.71300, lon: -74.01322, yawDeg, fam: 'curtain', tint: '#3d5563',
  drop: 34,                                  // mapped parts whose centre is within the base polygon grown by 3 m go
  loft: [[0, sq(61.6, 0)], [57, sq(61.6, 0)], [417, sq(43.6, 45)]], ring: 417, mast: [417, 541], light: 'beacon' }
```

Between two sections with different corners the loft makes triangles, with storeys level and bays measured from each face's centre line. The spike does exactly this for One World Trade Center.

- **M2, twelve:** One World Trade Center, Chrysler, One Vanderbilt, Bank of America Tower, 30 Hudson Yards, Citigroup Center, 432 Park, Steinway Tower; Transamerica, Salesforce Tower; 875 North Michigan; the Shard.
- **M3:** Gherkin, 20 Fenchurch, Leadenhall, One Canada Square, Woolworth crown, 56 Leonard, 8 Spruce, Wilshire Grand, US Bank Tower, Aon, Bank of China, IFC 2, ICC, Shanghai Tower, World Financial Center, Jin Mao, Taipei 101, Petronas, Burj Al Arab, Emirates Towers, Messeturm.
- The twelve existing models (Empire State, Willis, Burj Khalifa, Eiffel and the rest) stay, at **true height**: the 1.35 goes when the switch is on.
- Only crowns that a loft cannot make (Chrysler's arches, the Woolworth) become Blender pieces of up to 3,000 triangles.
- A recipe is allowed only where the tile maps the tower. Nothing is invented.

### 4.9 Far city and horizon

- **Towers keep their shape.** Bodies of 60 m and up, and heroes, leave the far worker as the same prisms the near worker makes (same function, no detail range), one mesh a skyline group. Midtown has 1,193 such polygons, most places none. The skyline is then identical on both sides of the handoff.
- **Low buildings stay one box each**, 6 triangles, wearing the same sheets. The box computes its bays and storeys with the same rounding, so the pattern matches.
- **The horizon fill** maps its eight old family bytes through `uOldFam[8]`, set by region.
- **Handoff**: the existing coverage mask and dither birth stay. Because colour, family, storeys, seed and light now match, there is little left to see.
- The photo atlas that paints street photos onto far boxes goes in M2; roofs keep their photo colour per building.

### 4.10 Suburbs and houses

Real footprints of houses get families 0, 1, 2, 3, 22, 26 with pitched roofs (tile, shingle, slate), 0.4 m eaves and chimneys. `SatParcelHomes` (houses where the map has none) swaps its canvas texture for the same sheets in M3. `SatHouseLights` and `SatCityGlow` are mine too: the glow stays, house lights fade where real windows are lit. **`SatBuildingLayer` is not retired**, so everything mounted under it (`SatVegLayer`, `SatParcelHomes`, `SatHouseLights`, `SatAmbientLife`) keeps running; `replaces.js` stays empty. The boats and plumes of `SatAmbientLife` may go to LAND whenever its sea wants them.

### 4.11 Where a building meets the pavement

Agreed as LAND wrote it: the terrain at the wall's foot is level zero for the shop front; LAND paints the pavement up to the wall with contact shade and fills under the footprint. I take walls 6 m down (they asked for 4), draw no ground, kerb or lamp, and darken nothing on the ground myself. I export `isShopEdge`.

---

# Milestones

**M1. New walls everywhere.** The material and eight families on the geometry we already have; no worker change.
1. `facade_kit.py` to `art/finish/city/`, the two open faults fixed, four more families (house_us, tenement, precast_grid, shed), six roof layers; pack.
2. `material.js`: rows, tint, reveal shadow, glass, canyon, night. Bays and storeys from `vFacadeMetres`, family from the old byte through `uOldFam`. Wall colour and material code decoded exactly as `applyWorldLook` does (`satellite-architecture-material.js:91-95`: near in the style byte, far in the red channel, stand-ins in the family byte).
3. Early returns in the two factories, so near, far, horizon, fade twins and prewarm switch together.
4. Landmarks at true height.

*Seen:* real facades with depth, reflecting glass and lit rooms at night, in every city, near and far alike. Not yet: top floors and cornices, whole bays at corners, and the red and the lime tower, whose colours come from the old worker until step one of M2. Mergeable alone.

**M2. The city rebuilt.** In this order, each mergeable: `characterOf` in all three rings; `near.js` (party walls, runs, storeys, crowns, mansards, roofs, new vertex); far prisms; plant kit; twelve recipes; families to 24; beacons and crowns.
*Seen:* the pictures in `audit/city/shots/`.

**M3. Polish.** Rooms; families to 32; the other recipes and Blender crowns; parcel houses; roof snow from `runtime.season`; tuning of far night light.

Cut first if time runs out: rooms, families 19, 24, 29 and 31, recipes outside New York, San Francisco, London and Chicago.

Measured baking time: 50 s a family on 8 free threads, about 4 minutes on 4 busy ones, unattended.

# Files

**Create** in `lib/fly/finish/city/`: `replaces.js` (stays empty), `families.js` (table, regions, `uFam`), `character.js`, `material.js`, `library.js` (pack, slots, residency), `recipes.js`, `shop-edge.js`, `kit-layer.js`, `worker/near.js`, `worker/far.js`, `worker/walls.js`, `worker/roofs.js`, `worker/raster.js`, `worker/pack.js`. `components/fly/finish/city/mounts.jsx` (`World` = `CityKitLayer`). `art/finish/city/facade_kit.py`, `plant_kit.py`, `bake.mjs`. `public/finish/city/`. `scripts/finish/verify-city-{families,near,far}.mjs`.

**Edit** (mine): `satellite-architecture-material.js`, `sat-stand-in-material.js`, `sat-building-engine.js`, `sat-skyline-engine.js`, `sat-stand-ins.js`, `worker/sat-buildings/index.js`, `worker/sat-skyline-stand-ins.js`, `look-roof-patch.js`, `worker/look-roofs.js`, `horizon-fill/carpet-engine.js`, `landmarks-3d.js`, `MonumentModels.jsx`, `prewarm.js` (its building lines), later `SatParcelHomes.jsx`.

# Seams

| File | Anchor | Change |
|---|---|---|
| `lib/fly/satellite-architecture-material.js` | first line of `createSatelliteArchitectureMaterial`, :143 | `if (FINISH_CITY_ON) return createCityMaterial({ distant, lighting, fadeUniform, instanceCoverage });` It must return the same `userData.architecture = { distant, uniforms }` with `uArchitectureNight`, `Lighting`, `Detail`, `Tiles[24]`, `TileCount`, `NearFade`, `TileK[24]`: the setters at :617-650, `_syncTwin` and the carpet read them |
| `lib/fly/sat-stand-in-material.js` | first line of `createStandInMaterial`, :280 | early return; reuses `standInVertexGLSL` for size, fade and coverage, own tail for bays and storeys |
| `lib/fly/toy-world/worker/sat-buildings/index.js` | first line of `buildSatBuildings`, :37 | `if (tileCtx.options.city) return buildCityNear(tileCtx);` |
| `lib/fly/toy-world/worker/sat-skyline-stand-ins.js` | after `lookFarPrepare(admitted, tileCtx)`, :407 | tall bodies to `out.satTall`, the rest through `characterOf` |
| `lib/fly/toy-world/sat-building-engine.js` | requests :1321 and :2431; `_geometryStep` :3663 | `city: cityRequest()` in the options (`{ v: 1 }`: a worker reads no switch); `if (bld.city) return cityGeometryStep(this, S, p, bld)` |
| `lib/fly/toy-world/sat-skyline-engine.js` | request :1633; group build beside :964 | same option; add and drape the prism mesh |
| `lib/fly/landmarks-3d.js` :535, :554, `components/fly/MonumentModels.jsx` :367 | `LANDMARKS_3D.scaleBoost` | `monumentBoost()`: 1 with the switch, else 1.35 |
| `lib/fly/look-roof-patch.js` | `writeAll` :155, `startFade` :164 | stride from `attr.itemSize` |
| `lib/fly/prewarm.js` | :322-327 | the `aCity` attribute and the new variants |
| `vector-tile.worker.js`, `FlyScene.jsx`, `world-bend.js` | none | options already pass through `tileCtx.options` |

# Contracts

**CITY gives**

| Name | Type and unit | To |
|---|---|---|
| `lib/fly/finish/city/shop-edge.js` `isShopEdge(props, edge)` | pure; `props {hM, areaM2, cls, landuse}`, `edge {lenM, roadClass, roadM}` to boolean | LAND |
| `runtime.satBuildings.queryColumns(x, z, r, limit, surfaces, minTopY)`, `registerBuildingLayer` (`building-contact.js`) | unchanged: absolute map metres in, `{x, z, topY, r}` out. Plant rooms and recipe towers are included, small roof plant is not | FLIGHT, AIRCRAFT |
| `runtime.city.ready` | true when the families of all visible tiles are resident (bounded 6 s) | loading curtain |
| `runtime.city.stats` | `{families, slots, tall, plant, buildMs}` | review tools |
| Window radiance | HDR scene units of LAND's table: rooms .4 to 1.2, shops 2.0, beacons 6 | IMAGE (bloom threshold about 1) |
| Buildings | opaque, `renderOrder` 0, write depth, still in the world, no per-frame noise, no haze or fog of their own; scene alpha is the direct-sun share, through three's `opaque_fragment` | IMAGE, SKY |
| `SatParcelHomes`, `SatHouseLights`, `SatCityGlow` | owned by CITY; `SatBuildingLayer` stays mounted | LAND |

**CITY needs**

| Name | From |
|---|---|
| Texture pack with a fixed number of slots: `loadTexturePack(url, { slots: 46 })`, `pack.request(name) -> Promise<slot>`, `pack.release(name)`, `pack.average(name)`. If it only takes whole arrays I allocate all 76 layers (53 MB). Lossless WebP allowed for the data map. Encoded blocks cached between visits, so the second start pays no encoding | scaffold |
| `uMipBias` (log2 of internal over native rows, about -.58) and `uMip = exp2(uMipBias)` | IMAGE |
| three's shadow chunk names kept (`getShadow`, `directionalShadowMap`, `vDirectionalShadowCoord`), or one GLSL function `float sunShadow()`. Cascades must reach 1,500 m for tower shadows at low sun | IMAGE |
| `scene.environment` holding the live sky with its clouds, 256 px faces, and below the horizon a lit-city tone (about .2 of the sunlit value), not black. Glass seen from above looks *down* | SKY |
| GLSL `skyReflect(vec3 dirTrue, float rough)` with `uSkyPano` for glass, `uSkyWet`. Not a blocker: `scene.environment` stands in for M1 | SKY |
| `nightPalette(lat, lon)`, `streets.js` corridors (street or rear walls), `runtime.season.snowLineM`. A request on the palette: offices as a range from 1 .86 .66 to .90 .95 1.0, at most a third at the cool end; one icy white is what looks wrong today | LAND |

# Budget (5120 x 1440, internal 3413 x 960, Manhattan)

Estimates, not measurements. Basis: today's whole scene pass is 14.2 ms at 16.6 million pixels, about 2.8 ms at 3.28 million.

| Item | GPU ms | Main thread ms |
|---|---|---|
| Near ring, 16 tiles | .9 to 1.2 | .35 |
| Far prisms, boxes, horizon | .5 to .7 | .35 |
| Plant kit | .15 | .15 |
| Landmarks | .1 | .05 |
| Uniforms, library, night clock | | .1 |
| **Total** | **1.7 to 2.2** (share 2.4) | **1.0** (share 1.2) |

Tile finalize stays inside the shared streaming budget and gets cheaper (fewer vertices, no expansion on upload). Draws: +17 for the plant kit, +10 to 14 far prism groups. Drawn triangles in Manhattan: near .7 M, far prisms up to .35 M, boxes capped at 1.0 M (today 1.5 M), plant .22 M. Fragment samplers in use: environment, DFG table, three cascades, `uKitA`, `uKitD`, `uRooms`, `uSkyPano`: 9 of 16.

If the share does not hold: first drop the reveal shadow to two reads, then the plant kit's small pieces, then cap boxes at .7 M.

# Delete or switch off (while the switch is on)

Not applied any more: `city-facades.js`, `architectural-realism.js`, `night-rhythm.js`, `look-facade.js`, `flight-facade-relief.js`, `world-facade-lighting.js`, `district-light.js`, `photo-architecture.js`, the building half of `bay-surfaces.js` and `bay-roof-shadow.js`, the `city` block of `scenic-light.js`, `applyDaylightSurface` and `applyPainterlySurface` on buildings, `applyNightGroundReceiver` on buildings, wall albedo and finish in `wild/city.js`. `uCinematicColor` and `uCinematicDetail` leave the buildings; with LAND's change they need not load at all. In M2: the far photo atlas, `emit.js`, `roofs.js` and `colour.js` for the new path. Delete the files once the owner has signed the pass off.

# Risks, and how to detect them

| Risk | Detection | Answer |
|---|---|---|
| Shimmer or moire on repeating bays | film strip of a slow orbit, `nyclow@noon/orbit:35:12:45`; pixel change inside buildings with a still sun | mips and row guard, `textureGrad` on continuous uv, pane variation fades to its mean |
| Near and far differ again | flight across the ring edge with `--strip`; mean colour of a 200 px band on both sides within 4 % | one `characterOf`, one material; a node test asserts equal bytes for the same building from both workers |
| Tiling shows on long walls | wide frame over Queens and Paris | column offset per wall, three typical rows, per-building tint, grime from height |
| Slot swapping glitches | warp New York, Paris, Tokyo, back | tile birth waits for its families; else allocate all layers |
| BC7 encoding at first start is slow | boot trace: time to all 40 layers | cached blocks; curtain waits at most 6 s, average colour behind it |
| Compile stall at first use | `renderer.info.programs` after the reveal does not grow | prewarm near, far, box, horizon hole, plant and depth variants |
| Wrong family looks silly (a school as a loft) | contact sheets of 12 cities by family tint | class first, region weights second; keep a neutral family for "unknown" |
| Recipe hides a changed or missing tower | recipe requires a mapped body of at least .8 of its height at that point | else the mapped parts are drawn |
| Switch off is not the old game | `scripts/world-pass-worker-proof.mjs --check` | all edits are early returns |

# Acceptance

1. `nyclow@noon`, `nyc@golden`, `nycown@golden`, `paris@golden`, `tokyo@dusk`, `rio@golden`, `powell@forenoon`, and `nyclow@night`, all in the wide size, beside today's frames. In each: ground floor, typical floors and top floor can be told apart on every building nearer than 600 m.
2. One World Trade Center tapers. No building over 150 m is brick. No solid red or green slab. Empire State Building measures 443 m against its neighbours.
3. At least 9 families visible in `nyclow`, 6 in Paris, 7 in Tokyo.
4. Glass towers show the sky above the local roofline and buildings below it, and both move with the camera.
5. Night: 15 to 35 % of office windows lit at 20:00; correlation of neighbouring lit windows along a floor above .5 for offices and below .2 for homes (today's independent coin toss gives about 0 everywhere); shop line continuous on avenues.
6. Pops: `--strip=nyclow:20:180:15:0` and a boost run down the Hudson. No frame where more than 0.3 % of building pixels change by more than 24 levels, streaming included.
7. Cost: city passes at most 2.4 ms GPU at 5120 x 1440 and 1.2 ms main thread in flight; no new long task over 8 ms.
8. Worker: at most 800 ms for Midtown; texture memory at most 34 MB; download for New York at most 6 MB.
9. Switch off: worker output byte-identical, frames unchanged.
10. Collision, contact shadow and landing on roofs behave as before (`queryColumns` tests).

# Open questions

1. The tile has a 374 m tower on the 2 World Trade Center site. I draw what is mapped, in glass. Does the owner want it?
2. The Empire State Building will look smaller, because it will be true. The owner should hear that before seeing it.
3. Who owns the reach of the sun cascades? Long tower shadows at golden hour need 1,500 m.
4. Can the texture pack work with slots? It decides between 32 and 53 MB.
5. Roof colours come from the aerial photo and are kept. Acceptable when LAND repaints the ground around them?
