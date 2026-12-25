# LANDMARKS: design and build plan

Area: what people fly there for. Towers, monuments, bridges, stadiums in their real shape, by day, in low sun, lit at night. Switch `FINISH_LANDMARKS`, port 3511, branch `finish/landmarks` (has CITY's M1 merged).

## 1. Verdict
Throw the landmark layer out and build it again as one system: our own scripts write the shapes from published dimensions, one engine draws them at any distance, one material (CITY's, extended) lights them. Nothing here waits for CITY's new worker.

## 2. What the player sees today (baseline and CITY M1 frames)
- **Brooklyn Bridge**: two white lines and two white posts, traffic light lying on the water beside it, and its real towers standing in the river as office blocks with lit windows (the map's pier outlines, extruded by the building worker).
- **One World Trade Center** a square box, **Chrysler** a stump, 432 Park and Steinway generic slabs, no crown lit anywhere.
- **Empire State**: five stacked boxes that shrink like a wedding cake. The real one is a slab on a five-storey base. Square windows on plaster; the piers and steel that make it are missing.
- **Eiffel** reads, but dark, blocky and unlit from inside. **Willis** a black card.
- Up to 1.7 MB a model, vertex colours only, no material detail, no floodlight. Collision: triangles of the drawn model, so that part is right already.

## 3. Why
Each landmark is a picture of a tower (a GLB with painted vertices) with its own shader (`cinematic-models.js`), beside a city with real facades. Bridges are one archetype for the planet. The worker does not know that a mapped outline is a bridge pier.

## 4. Design

### 4.1 One pipeline, three ways of making a shape
`art/finish/landmarks/` in plain Node (no Blender slot needed, seconds a landmark, anybody can run it again):
- `kit.mjs`: the geometry kernel. True metres, x east, y up, z south. Walls with storeys and bays, lofts between sections with different corners, arches, vaults, extrusions, lathes, lattice members, tubes, signed-distance figures with marching cubes for statues.
- `span.mjs`: the bridge generator. Deck with lanes, kerbs and trusses, approach viaducts, towers, main cables as true catenaries under load (parabolas), hangers, stays, lamps, traffic lanes.
- `<place>/<name>.mjs`: one file a landmark, sources and dimensions at the top. A **recipe tower** is 20 to 60 lines, a bridge about 80.
- `bake.mjs`: ambient occlusion and floodlight per vertex by ray casting (three-mesh-bvh), levels of detail, collision parts, quantising, meshopt. Output `public/finish/landmarks/<place>.bin` + `index.json`.
- `sheets.py` (numpy, no Blender): facade and surface sheets in CITY's format (A colour + tint mask, D rough/glass/occlusion/relief), 512 px.
- `lab.cjs`: a page with the real material and the real sky, drawn on the processor, for the eye. No GPU slot.

Blender only where a sculpted figure needs it (Liberty, Christ), by our own script. No downloads.

### 4.2 Engine
`lib/fly/finish/landmarks/engine.js`, mounted from my `World`.
- **By place.** `index.json` lists places with a centre and radius. A place loads at 45 km and is freed at 70 km. Everything of one place is one vertex buffer.
- **Levels.** Three a landmark: near (to about 1.2 km), middle (to 5 km), far (to the horizon, 100 to 800 triangles, the silhouette and its colours). The index buffer holds only the levels in use; it is rebuilt when a level changes. During a change both levels draw for 0.5 s, dithered against each other (`flyFadeIn/Out`; Bayer until IMAGE is in).
- **Draws a place:** solid, wires, lights, vehicles: 4, plus shadows. Two places are never in view together in practice, so 4 to 8.
- **Standing.** Position and bearing are fixed in map coordinates and measured on the map's own outlines. Ground height comes from the drawn terrain once it is sharp and eases by at most 2 m/s if it changes. Bridges stand on the water level, their ends reach down into the ground.
- **Bend.** Towers drop as a body at their foot, bridges per vertex, as the ground does.
- **Takeover.** `sites.js` (pure data) says what a landmark replaces: the old model or archetype by name, and the mapped outlines the building workers must leave out. The old model stands until the new one is on the card.

### 4.3 Material
CITY's `createCityMaterial` gives the wall: storeys, reveals with cast shadow, glass with sky and street, rooms at night. Mine wraps it (`material.js`) without editing it: own attributes instead of the worker's, own sheet library (CITY's families plus the famous facades: Empire State bays with steel mullions, Chrysler brick, 432 Park's concrete grid, Woolworth terracotta, One WTC's prismatic glass), and a second kind of surface for everything that is not a facade:
granite ashlar, limestone, brick, concrete, painted steel with rivets, stainless steel, bronze, green copper, terracotta tile, asphalt with lanes, soapstone, gold. Each is a sheet with relief, read in metres, so a wall at 10 m has joints and stains. Metals reflect `skyRadiance`.

### 4.4 Night
Three groups of lamps a landmark, baked per vertex as light received (shadowed, falling off with distance, from below): floodlight, crown, accent. The engine gives each group a colour and a level every frame. So the Empire State's crown follows the date (24 December: red and green, 4 July: red, white and blue, plain white otherwise), the Eiffel Tower is lit from inside in gold, sparkles for five minutes on the hour and turns its beam, the Verrazzano wears its necklace. Lamps, necklaces and red beacons are points of at least 1.5 pixels whose energy falls with distance, drawn at native size.

### 4.5 Wires
Cables, hangers and stays are camera-facing ribbons with the true diameter, never thinner than one pixel; below that their opacity falls instead (nothing crawls, nothing thickens to a white bar). They take the same air as the land.

### 4.6 Collision
Each landmark brings 5 to 60 simple solids (deck pieces of 60 m, tower legs, shafts). They answer through `registerBuildingLayer`, so `queryColumns` returns them as `{ x, z, topY, bottomY, r }` with triangles: one flies under the deck, between the legs, round the statue. Main cables count, hangers do not.

## 5. Order of work
| | Places |
|---|---|
| **M1** | the system; **Manhattan I**: Brooklyn Bridge, One WTC, Empire State with its crown, Chrysler |
| **M2** | **Manhattan II**: Manhattan, Williamsburg, Verrazzano, Queensboro and George Washington bridges, One Vanderbilt, 432 Park, Steinway, Central Park Tower, 30 Hudson Yards, Citigroup, Bank of America, Woolworth, Liberty; **Paris** (Eiffel, Arc de Triomphe, Louvre, Montparnasse, Sacre-Coeur, Notre-Dame); **Rio** (Christ, cable car, Maracana); **Sydney** (Opera House, Harbour Bridge, tower); **Dubai** (Burj Khalifa, Burj Al Arab, the Palm); **Tokyo** (Tokyo Tower, Skytree, Rainbow Bridge) |
| **M3** | San Francisco (Golden Gate, Bay Bridge, Transamerica, Salesforce), London (Tower Bridge, Elizabeth Tower, Shard, Eye, Gherkin), Chicago (Willis, Hancock, Marina City), Hong Kong, Singapore; the other old models; polish |

## 6. Files
Mine: `lib/fly/finish/landmarks/{sites,engine,material,wires,lights,night,contact,replaces}.js`, `components/fly/finish/landmarks/mounts.jsx`, `art/finish/landmarks/**`, `public/finish/landmarks/**`, `scripts/finish/verify-landmarks.mjs`; and the old `monument-*`, `landmarks-3d`, `MonumentModels`, `LandmarkMonuments`, `WpBridgeLayer`.

**Seams** (a line or two each)
| File | Change |
|---|---|
| `finish/city/request.js` | the building request says whether landmarks are on |
| `finish/city/worker/corrections.js` | calls my `dropOutlines(items, tileCtx)` |
| `monument-models.js` `isMonumentSuppressed` | also true for names my engine has taken over |
| `WpBridgeLayer.jsx` | my deck lines count as drawn decks, so the light on the water goes |
| `earth-scenery.js` | trees keep out of my outlines (a list, as today) |

## 7. Contracts
Gives: `runtime.landmarks = { ready, standing: [{ id, name, x, y, z, topY }], decks: [...], stats }`; every solid through `queryColumns`; `bridgeLine(id)` (centre line and soffit height) for GAME's courses. Needs: CITY's `createCityMaterial` text anchors (held by my check), `nightPalette`, `skyRadiance`, `toNative`, `flyFadeIn/Out`.

## 8. Cost
| | GPU ms, 5120x1440 | Main ms |
|---|---|---|
| Solids, 250,000 triangles at most | .2 | .05 |
| Wires, lights, vehicles | .15 | .05 |
| Level changes, night | | .05 |
| **Sum** | **.35** (share .4) | **.15** (share .2) |

Download: 1 to 3 MB a place, sheets 4 MB once, under 25 MB for all. Video memory: sheets 25 MB, 8 MB a place.

## 9. Risks
| Risk | Answer |
|---|---|
| Lattice towers and hangers shimmer | wires fade by coverage; far lattice is a panel with measured coverage, dithered in place, never per frame |
| A tower stands beside its mapped outline | position, bearing and size are fitted to the map's own outline by script, and the check fails over 2 m |
| CITY rewrites its shader | the check builds my shader text from theirs and compiles the anchors |
| Two of one thing, or a hole | takeover only when the new one is uploaded; the check walks every site against recorded tiles |

## 10. How I know it worked
Beside the baseline and the real thing in mind: `nyclow@noon,golden,night`, `midtown@golden,night`, `hudsonlow@golden`, a strip under the Brooklyn Bridge at 150 m/s, orbits at 60 to 150 m round five landmarks, silhouettes at 15 km, no pop over a level change, `gpu-passes` with the switch on and off. Then the question: would somebody who lives there nod?
