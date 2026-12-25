# HOMES: suburbs, small towns, villages, farms and everything beside a house

Lead HOMES, branch `finish/homes`, switch `FINISH_HOMES`, port 3516. Written 24 December, 20:40. Evidence: **measured** (own node scripts in `finish/homes/tools`), **read**, **estimate**.

## Verdict

Powell looks abandoned because the map has no houses there, and the game knows it only as a gap. But the aerial photograph the game already streams shows every roof, drive, pool and fence. So the houses come from the photograph: a small detector finds each roof, its size, direction and colour, the map gives the street it faces, and one instanced, fully parametric house is built on that spot. The house covers its own picture, the real driveway and lawn lie round it, and the owner finds the own street. Where the photo is blind (trees, snow, no picture) homes are laid out by rule along the streets.

## What the player sees today

- `powelllow` forenoon: office park as long grey sheds, black blotches where the lots are, no home, no drive, no lawn. Homes of the old layer are 32-triangle boxes on random parcel points: not on the street, not facing it, five colours.
- Night: a black plate, a few orange dots on random points.

## What the data holds (measured, z14 tiles)

| Place | footprints | of them house size | minor roads | residential ground | house numbers |
|---|---|---|---|---|---|
| Powell west 4410/6192 | 181 | 87 | 27.9 km (room for about 1,900 lots) | 1.68 km2 | 57 |
| Powell east 4411/6192 | 57 | 16 | 23.6 | 0 | 3 |
| New Albany 4419/6201 | 1,569 | 1,188 | 26.7 | 2.2 | 143 |
| Phoenix, Chandler | 2,537 / 3,074 | 1,550 / 2,040 | 33 / 44 | 2.4 / 2.6 | 325 / 1,480 |
| Warwick, Solihull | 2,289 / 1,688 | 1,840 / 1,430 | 16 / 15 | .7 / 1.2 | 226 / 109 |
| Colmar, Provence | 1,255 / 999 | 860 / 430 | 9 / 9 | .8 / .4 | 100 / 1 |
| Setagaya, Nerima | 13,275 / 10,368 | 10,400 / 7,400 | 76 / 61 | - | 34 / 33 |
| Melton, Sydney north-west | 179 / 335 | 27 / 198 | 18 / 27 | .6 / 3.1 | 249 / 447 |
| Curitiba, Pune | 510 / 3,109 | 240 / 2,360 | 47 / 63 | .8 / .2 | 2,211 / 3 |

So three cases: mapped well (Phoenix, Britain, Japan), mapped not at all (Powell, Melton, Sydney, Curitiba), half. The `poi` layer names what is not a house: parking, school, place_of_worship, fuel, swimming_pool, pitch by sport, playground, fast_food, grocery. `landuse` holds pitches, schools, retail, cemeteries; `landcover` golf courses.

The photo at z17 (.91 m a pixel over Ohio) separates roofs and roads from yards by greenness alone (`look/sig17.jpg`): every house is a dark blob in the green, the map takes the roads away. z18 adds nothing for this, z16 loses size and direction.

## The design

```
vector tile (shared store) -+-> streets, mapped footprints, uses, points -+
aerial photo z17 (shared) --+-> what the ground is made of, roofs --------+-> lots -> homes, paint, props
```
All of it in one worker of my own a z14 tile (`lib/fly/finish/homes/homes.worker.js`), nearest first, out to 2.6 km. No new source. Requests: z17 pages come from the store the terrain and NATURE's pages fill; NATURE already asks for the inner 1.8 km, so mine are the ring outside, and only pages a residential street touches.

1. **Ground classes** (`ground.js`): green, dark, asphalt, concrete, roof-like, pool, soil, at .9 m, thresholds from the tile's own histogram.
2. **Roofs** (`roofs.js`): what is not green, minus roads, mapped footprints and drives; centre-surround peaks, then an oriented rectangle grown round each (position, size, turn), turned to the street where the evidence allows both. Colour = median of the roof. Checked against mapped footprints in well-mapped tiles (recall and precision in `verify-homes.mjs`).
3. **Lots** (`lots.js`): each roof gets the street it faces, a front, a lot (half way to the neighbours, to the back fence), a garage side (where concrete runs to the kerb), a drive. Streets without a readable photo get lots by rule from the region's table; a street the photo shows empty stays empty.
4. **Region and period** (`styles.js`): about 14 rows by place and by what the map and the roofs say (lot width, house size, curl of the streets, height above the sea). A row is numbers: storeys, pitch, roof stuff and colours, walls, porch, dormers, chimney, garage, fence, hedge, pool, night colour.
5. **One house, every house its own** (`house-model.js`, `house-material.js`): a mesh whose vertices are placed in the vertex shader from 64 bytes a home: body, wing, front gable, roof kind and pitch, eaves, porch with posts, dormers, chimney, bay, steps. Windows, doors, garage doors, siding, brick, shingles and tiles are drawn by the fragment shader with lines that fade before they shimmer. Three levels of one shape (about 420, 90, 26 triangles): near to 260 m, middle to 1,100 m, far to 2.6 km, where a home rises out of its own picture over 400 m. Ground height from `runtime.groundMaps` in the vertex shader: no draping, no per-frame work.
6. **Paint** (`paint.js`): own items in LAND's canvas pages: drives, front walks, patios, beds, mown lawns, pool, contact shade, striped lots, courts, lamp pools at porches. One hook in `canvas.js`.
7. **Things that stand** (`props.js`): cars in drives and lots, fences, hedges, sheds, play sets, trampolines, bins, mail boxes: one more instanced mesh of parts. Trees keep out of houses by a small mask texture NATURE's shader may read (one line there), and garden trees and hedges go to NATURE as places.
8. **What is not a house** (`places.js`): from `poi` and `landuse`: steeple on a church, silo and barn on a farm, water tower, fuel canopy, goals and tracks. Boxes and offices stay CITY's buildings; I give them their striped lot with cars, dock doors, signs.
9. **Night and Christmas**: every home has its own evening: porch lamp, one to three lit windows, a television, dark ones; levels fall towards midnight. From 1 December to 6 January strings of light on about two homes in five in Christian countries: eaves, porch, a lit tree, all in the house shader.

Mapped homes: M1 leaves them to CITY. In M2 a footprint of a home (one storey class, 45 to 400 m2, made of rectangles, not in a row) becomes a home of mine in both rings by one pure test that CITY's worker calls too, so a street looks like one street.

### Never two houses on one plot
Mapped footprints of the same tile and its neighbours are cut out of the photo evidence before anything is placed (grown by 1.5 m). The old `SatParcelHomes` and `SatHouseLights` are not mounted while the switch is on.

## Seams outside my folders

| File | Change |
|---|---|
| `SatVegLayer.jsx` / `SatBuildingLayer.jsx` | parcel homes and house lights: not while `FINISH_HOMES_ON` |
| `finish/land/canvas.js` | `extra` layers: a colour and a response mesh of another area, drawn after LAND's own (about 8 lines) |
| `finish/nature/tree-material.js` | a tree whose foot is on a home's mask stands down (2 lines, when NATURE is in) |
| `city/worker/near.js`, `sat-skyline-stand-ins.js` | M2: skip footprints `isHome()` takes |

Contract out: `runtime.homes = { ready, stats, at(x, z) }`; collision columns through `registerBuildingLayer`.

## Cost (5120x1440, estimates)

| | Graphics | Main thread | Draws |
|---|---|---|---|
| Homes, 3 levels, about 6,000 within 2.6 km, .35 M triangles | .30 ms | .05 | 3 (+2 shadow) |
| Props | .12 | .04 | 3 |
| Mask, paint in pages | .03 | .02 | 1, only on change |
| Total | **.45 of .6** | **.11 of .35** | **7 to 9 of 14** |

Worker: 250 to 500 ms a suburban tile, own thread, nothing where the map has no residential street. Memory: 64 bytes a home, under 1 MB a tile with paint. Download: no art in M1; imagery about 1 MB a suburban tile, half of it already in the store.

## Milestones

1. **Powell** (tonight): detector, lots, homes in three levels, drives and lawns, night and Christmas light, old layers off. Judged at `powelllow`, the test street at 150 m, 1,000 and 3,000 ft, forenoon, golden, night.
2. **The rest of the street**: props and cars, striped lots with cars, schools and pitches, churches, pools; mapped homes taken over; regions (England, France, Phoenix, Tokyo, Melton, Sydney).
3. **Farms, malls, trailer parks, cemeteries, golf; Germany, Brazil, India; polish.**

## How we will know

- Overlay of the detected roofs on the photo: at least 85 % of the homes a person counts in the test tile, under 6 % false ones, centre within 2.5 m. In tiles with mapped footprints the same against the map.
- The test street: same number of houses, same roof colours, drives on the right side.
- Strip at 120 m/s and 150 m over Powell: pop meter 0; one tile's homes appear only beyond 2.2 km.
- `?flags=-FINISH_HOMES` is the game before.

## Risks

| Risk | Answer |
|---|---|
| Photo with leaves on, snow, haze, tan desert | thresholds from the tile itself; quality score a tile; rule-made lots where it is low |
| Photo and map shifted against each other by some metres | shift estimated a tile from the roads (they are grey in the photo) |
| The roof's photo shows beside the 3D house | the house takes the detected size, eaves out; paint of lawn over the rest |
| Three-storey blocks taken for homes | over 420 m2 or longer than 34 m is not a home: CITY's case or a place |
| Page repainted when homes arrive late | pages of z17 and finer wait for homes at most 6 s, then fade in as they do now |

## For the owner to decide (nothing of this is built in)

Open footprint layers would make mapped homes complete where the photo is blind:
- **Overture Maps, buildings.** Readable without a key as one PMTiles archive (`overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/<release>/buildings.pmtiles`, z13 has everything), by byte range, straight from the browser. Licence **ODbL**, credit "© OpenStreetMap contributors, Overture Maps Foundation" plus Microsoft, Google and Esri community sources. Their own page calls these tiles an inspection set, "not designed to be a production-ready cartographic basemap": no promise of service. Release paths change every month.
- **Microsoft Global ML Building Footprints.** Licence now **CDLA Permissive 2.0** (credit only, no share-alike), covers the United States, some heights. No key, but files of a whole level-9 square: it would need our own cutting and hosting.
- My proposal: ship the photo detector; if you want more, a cut of Microsoft's set for chosen regions on our own storage, cached through our own route.
