# AIRPORTS: everything inside the fence

Switch `FINISH_AIRPORTS`. Code `lib/fly/finish/airports/`, `components/fly/finish/airports/`, art `art/finish/airports/`, port 3517.

**Verdict.** The map knows almost everything about an airport and the game shows almost nothing of it. For Kennedy the tiles we already download hold 207 taxiway pieces with their letters, 28 aprons, 127 numbered gates, 330 buildings, 1,403 road pieces; the catalogue holds both ends, width, displaced thresholds and lights of 14,094 runways. What is missing is one system that turns this into a place. Four systems each draw a part of it today, on four different heights.

## 1. What the player sees today, and which system draws it
| System | When | What |
|---|---|---|
| `AirportOperationsLayer` | always, 4 nearest runways, 16 km | a grey plank a runway with dashes, on its own plane |
| `LivingAirports` (in `EarthSurfaceLayer`) | always | mapped lines as strips of one width, .65 m above the terrain, healed vertex by vertex on the main thread; a taxiway is a thin grey line with no fillets |
| `SatRoadLayer` class 7 + beacons | night | additive light ribbons along the runway, 5 m up |
| `lib/fly/airfield/*`, `airport-set/*`, `fleet-parked` | only in the observation lounge | markings, stands, bridges, parked aircraft, vehicles. Good, and nobody flying sees it |
| `RUNWAY_FLIGHT` / `AirportAreas` | never (flag off) | the lounge ground for one runway |

Result at `jfk forenoon`: a tan field with grey lines. No fillets, rubber, yellow lines, numbers one can read, aircraft, tower; terminals as dark slabs. At night no airport at all.

## 2. The idea
**The terrain itself becomes the airport.** One worker turns tiles, catalogue and elevation into one *field*: a smooth height for everything inside the fence, a map of the pavement, its paint, lamps, stands and buildings. Everything else reads that field. Nothing floats, nothing fights the terrain for depth, nothing is healed by the main thread.

1. **One height, S(x, z)** (`grade.js`). On and beside a runway it is PHYSICS' plane, exactly. Elsewhere on paving it is the elevation model with roofs, trees and noise taken out, blended over 60 to 200 m into the real terrain outside. Terrain tiles that touch a field get a regular grid of vertices on S (their simplified triangles span a whole runway today). Wheels, cars, buildings, aircraft and lamps stand on the same function (`engine.setGroundProvider`, `operations.ground`).
2. **One sheet for the ground** (`sheet.js`, one draw a field). A grid over the paving, blended onto the terrain, that reads a distance map of the pavement edge (16 bit, 1 to 2.7 m a texel). Distances make fillets, shoulders, edge lines, dirt and the mown strip exact and free of steps from 2 m to 10 km without a texture of the paint. Runways are drawn from their record, analytically: surface, joints, grooves, patches, tar, rubber by touchdown statistics, all markings of FAA AC 150/5340-1 and ICAO Annex 14 by region, numerals in the real shapes.
3. **Marks** (`marks.js`, one instanced draw): taxiway centre lines with fillet curves, enhanced lines before a holding position, holding positions, stand lead-ins, stop bars, safety lines, surface painted signs, vehicle roads across the apron, tyre curves. Each fades by its true width in the picture, so a 15 cm line neither crawls nor vanishes.
4. **Lamps** (`lamps.js`, one draw in the native layer). Every lamp is a point with an intensity in candela, a colour, a beam and a rhythm: edge, threshold, end, centre line, touchdown zone, approach system with the rabbit, PAPI (white over red by the true angle, 3 arc minutes of pink between), taxiway blue and green, stop bars, signs, beacon, masts. Brightness is intensity over distance squared through the air; below a pixel and a half only the energy falls. On a wet runway the same points come back as streaks under themselves.
5. **Buildings** (`buildings.js`): footprints inside the fence leave CITY's layers and get airport shapes: pier and hall with a glass band and roof plant, hangar with doors and a vault, cargo shed with docks, tower from a kit, tanks, garages. Great airports get a hand-written page on top (`places/kjfk.js`: TWA, the tower, Terminal 5). CITY's sheets and material where they fit, own kit parts from Blender (jet bridge, tower cabs, masts, stairs).
6. **Fleet** (`fleet.js`): one batched mesh a field with the live traffic's airframes in their real paint for the airlines that really use the place, nose to the gate, by the clock (full at night, two thirds by day). A stand empties when a live aircraft or the player takes it.
7. **Life** (`life.js`): vehicles that serve a stand and drive the mapped apron roads in the vertex shader, one or two taxiing, one lined up, one landing when the live feed has nobody, windsock on PHYSICS' wind, birds.

The lounge keeps its own ground until this one is better from its window (milestone 3), then the older one goes.

## 3. From data to field (worker, pure modules that node can test)
`field.worker.js`: tiles (shared tile store, nothing twice) and LERC elevation z13, then
`layout.js` runways, taxi graph, names, stands, classes of airport, military or small; `edge.js` raster of the paving, closing for fillets, exact distance transform; `grade.js` S; `marks.js`, `lamps.js`, `stands.js`, `buildings.js` typed arrays. About .4 to .8 s of worker time for Kennedy, nearest airport first. The tone of each pavement comes from the satellite photo below it, so concrete is light and asphalt dark where they really are, and a grass strip is found by its colour.

## 4. Near and far
| Distance | Drawn |
|---|---|
| to 28 km (6 fields at most) | lamps |
| to 22 km | sheet, buildings (far shape) |
| to 9 km | marks, parked aircraft (far shape) |
| to 2.5 km | aircraft and vehicles in full, bridges, signs, people |
A field is built and uploaded in slices under .5 ms and appears at 25 km, where it is a few pixels high.

## 5. Files and seams
| Seam | What |
|---|---|
| `replaces.js` | `AirportOperationsLayer`, `AirportAreas` (discovery of runways and `OperationsGuidance` are mounted by my World) |
| `EarthSurfaceLayer.jsx` | no `LivingAirports` while the switch is on (one line) |
| `operations-terrain.js` | asks the field for the height and gives the tile its grid (one call) |
| `SatRoadLayer.jsx` | its runway ribbons and beacons stand down (one line) |
| `SatBuildingLayer` / worker request | footprints inside a finished field are mine (request field, M2, with CITY) |
| `runtime.airfields` | `{ at(x, z), kindAt, stands, lamps }` for PHYSICS (kind of paving and height everywhere), LAND (`landKindAt`), SCREENS (gate, taxiway name), LIGHT (masts), GAME |
| `queryColumns` | wrapped: buildings, masts, parked aircraft of the field |

What PHYSICS should read from me: `operations.ground` (contract of `ops/contact.js`) gives `{ kind: runway / taxiway / apron, height, airport }` for all paving, not only runways, so an aircraft can taxi to a stand on concrete; PAPI is set to its own aiming point (300 m, 3 degrees).

## 6. Cost at 5120x1440
| | Graphics card | Main thread |
|---|---|---|
| sheet and marks, on the ground | .35 ms | 2 draws |
| lamps, twice when wet | .05 | 1 |
| buildings, bridges | .1 | 2 |
| fleet, vehicles | .15 | 2 to 4 |
| uniforms, choice of fields, stands | | .05 ms |
Three fields in view: 16 draws at most, because far ones have sheet and lamps only. Tiles re-gridded as they load: about 1 ms each, only at an airport, instead of today's healing. Memory: 10 to 14 MB of texture for Kennedy, 2 for a country strip. Downloads: kit under 3 MB.

## 7. Milestones
- **M1 Kennedy from the air to the runway**: field, S, sheet, runway, marks, all lamps, wet reflections, gates full of aircraft. The same code for every airport in the world.
- **M2 Terminals, towers, hangars, bridges, signs, apron light, vehicles; the places** (Kennedy, LaGuardia, Newark, Columbus, then the others).
- **M3 Life and use**: movers, taxi to a stand and shut down, small fields, military, lounge on the same ground.

## 8. How I know it worked
Node (`scripts/finish/verify-airports-*.mjs`): S equals PHYSICS' plane on every runway to 1 mm and is continuous everywhere; no stand, building or lamp on a runway or taxiway; every gate has its stand; markings against the published sizes; PAPI colours against the angle; 14,000 runways give valid records; bad and empty tiles give a runway anyway.
Pictures: the poses of the brief from `tools/poses.json`, each beside the published game; a strip at 80 m/s down the approach; the ground at 2, 60, 500 and 5,000 m without flicker. Would a pilot nod?

## 9. Risks
| Risk | Then |
|---|---|
| Catalogue and map disagree on where a runway is | the catalogue wins (PHYSICS lands there); mapped taxiways are joined to it |
| Catalogue height wrong by metres | S blends over 200 m; the worst are listed by the check and corrected in `places` |
| The terrain comes in coarse and late | the grid is on S at every level of detail; the sheet is lifted by a small share of the eye height, in depth only |
| Two brightnesses of ground side by side | the sheet takes its tone from the same photo |
