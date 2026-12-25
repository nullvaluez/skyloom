# PHYSICS: the air, the ground, the edge and the touch

Switch `FINISH_PHYSICS`. Code `lib/fly/finish/physics/` plus the core (`finish/flight/{core,airframes,adapter}.js`). Everything here is main-thread maths: no draw, no texture.

**Verdict.** The aircraft is good, the world does not answer it. The air is a photograph. The runway is a second, older game: an aircraft that weighs 300 t in the air loses its weight 500 m above the field, follows a table and is judged by an if. Nothing pushes, carries, grips or scrapes. One set of forces for everything that touches the aircraft (air, tyre, skin, water) changes that, and lets every landing, ridge and wake come out of the same few laws instead of scripts.

## 1. What the player sees today
| | |
|---|---|
| Yosemite, 2,350 m | 900 m of cliff with the sun on it, and the jet passes it as it passes the sea: not one twitch. |
| JFK | Six runways one cannot use. In free flight one lands only by slowing down inside an invisible funnel; then the flight model is swapped and the nose is a number again. |
| Wind | 25 kt in the report moves clouds and flags. The aircraft does not know. |
| Behind a 747 | Nothing. |
| Touchdown | The aircraft is put on the plane of the runway, speed runs down by a table, `heave` is drawn afterwards. Off the paving: "Try again". |
| Stall | `stall` goes to 1 and the nose nods. |
| A wingtip on the ground | Either nothing or the full crash, from the centre line's sweep. |

## 2. Rules
1. **One body, forces only.** Air, tyre, strut, skin and water all add force and moment to the one core at 120 Hz. No mode owns the motion, so nothing is handed over and nothing can jump. In clean air away from the ground every new term is exactly zero: FLIGHT's precision table stays bit for bit.
2. **The pilot asks, the aircraft tries, the world answers.** The line is held against the ground by the same law that holds it now; what the air does is felt as load, bank and sound in the 0.5 to 8 Hz band and corrected below it.
3. **Easy is a helper that uses the controls, never a cheat in the forces.** Flaps, trim speed, flare, decrab, runway keeping, brakes. Handling "Pilot" takes the helpers away and nothing else changes.
4. Every law carries the source it is checked against.

## 3. The air: `runtime.airMass` (air-mass.js, gusts.js, relief-flow.js, thermals.js, wakes.js)
- **Wind.** 10 m wind of the hour from `runtime.sky` (else `weather.wx`). `W(h) = W10 (h/10)^a` to 600 m, a = .11 sea, .15 land, .28 between towers; above, growth toward a mid-latitude jet (x2.6 at 9 km) until the weather answer carries real winds aloft (wish 1). It turns 20 degrees with height (Ekman). The core flies in it: crab, drift, ground speed and airspeed are different things from now on.
- **Gusts.** Dryden forming filters of MIL-F-8785C for u, v, w and p, q, r, driven by a seeded generator once a 120 Hz step: exact spectrum, no table, no field to store. Near the ground `sigma_w = 0.1 W20`, `L_w = h`; above 2,000 ft L = 533 m. Every source adds its own `sigma` and length: rotor, towers, cumulus, cloud, rain.
- **Relief.** Wind over a slope climbs: `w = W . grad h` per scale (60, 180, 540, 1,620 m along the wind), each scale fading with height as potential flow says (`exp(-agl/s)`). Two ground questions a frame, eight for a full picture. Behind a steep edge the flow separates: inside the wedge below the crest the wind turns round, sinks and tumbles.
- **Thermals.** Allen (NASA 2006) for height, width and core strength; `w*` from the sun, no lift over water, at night or under overcast. They stand under the cumulus SKY draws (`cloudAt` above the aircraft, leaned with the wind); in blue air on their own grid. Between them it sinks.
- **Rain** pushes down 1.5 to 4 m/s in shafts and spreads near the ground.
- **Wakes.** Every live airliner within 15 km leaves two vortices along its real track: `G0 = 4 M g / (pi rho V b)`, sinking about 2 m/s, two-phase decay (faster in rough air), Burnham-Hallock core. The wing is sampled at five stations: that gives lift, roll and yaw. EFFECTS and AIRCRAFT may draw from the same list (`airMass.wakes`).
- **Ground effect.** Induced drag exists; new is what follows for lift: the downwash that disappears takes incidence with it, so the slope of the lift curve grows as the aircraft sinks into half a span. That is the flare.
- **Setting.** "Turbulence" scales gusts, rotor and wake; never the wind. Timed runs: `airMass.calm = true` (GAME may give a run its own weather).

## 4. The wheels (wheels.js, ground.js, landing.js, referee.js)
- **Struts**: spring and damper per leg from the leg's own static load (Raymer: 90 % main, 10 % nose; 1/3 of travel at rest), bottoming stiff. **Tyres**: slip angle up to a friction circle, spin-up at touchdown (smoke, chirp), lock and skid under the brakes, hydroplaning at Horne's speed on a wet runway. Nose-wheel steering and rudder on one key; brakes on Space.
- **What lies below**: runway plane from the catalogue, paving, else the terrain's own triangle and slope. Kinds: runway, asphalt, concrete, grass, soil, sand, snow, ice, rock, water; each with rolling drag, grip, softness and an ISO 8608 roughness one feels in the struts.
- **Configuration**: flap, slat, gear, spoiler and reverser are real states with rates, lift, drag and trim in the rows of `airframes.js`. G moves the gear, by itself on an approach.
- **One landing, no mode**: preset 1 slows to `Vref` as soon as the gear is out; flaps follow speed; below 1.2 s of height the helper trades sink for incidence, straightens the crab and lets it sit; spoilers, wheel brakes and reversers bring it to a walk. 2 or 3 and it goes again. Beach, field, road, ice: the same, where the ground carries it.
- **Referee**: `FlightOperations` keeps its phases, events and names for HUD, logbook, audio, lights and guidance, but reads them from the wheels. `ops/{ground,air}-step`, `runway-model`, `touchdown` run only with the switch off (golden checks untouched).
- A tail-dragger sits on three points and wants to swap ends; the helper's feet hold it, a "Pilot" uses his own.

## 5. The edge (core.js)
- The wing becomes two halves. Each sees its own incidence (roll, yaw, gust, wake) on the one lift curve. Below the stall the sum is today's number. Past it the falling half stalls deeper and drags more: buffet, wing drop, autorotation and spin come out of the curve and are not written anywhere. Recovery too: stick off, foot against, it flies.
- Fly-by-wire jets and heavies keep their limiter. Skylark, Mustang, Dart and Whisper can be held past it by whoever keeps pulling: buffet first (their warning), then a wing goes. Hands off is out in under a turn and a half.
- Limits with character: Mustang's compressibility and heavy ailerons, the 747's shaker, Concorde's vortex lift and its drag at low speed, the Umbra's flat glide, F-35 and Vector post-stall. Thirteen rows against published stall, top speed low and high, climb, best turn and take-off run (`verify-physics-table.mjs`; the table goes to the record).

## 6. The touch (hull.js, takes over from `crash-system.js` while the switch is on)
Nine points (nose, belly, tail, fin, tips, engines) and the wheels against ground, buildings (`queryColumns` + triangles), tree tops and water. Contact returns place, normal, speed into and along the surface. A scrape is friction and a push: it costs speed and paint and yaws the aircraft (`finishFlight.touch(hit)`, sparks for EFFECTS). Above the airframe's limit it is `finishFlight.impact(hit)`, FLIGHT's rewind. Water: a tip digs in and turns you; belly first, flaps out, below `1.1 Vref`: it planes, stops and floats.

## 7. What others read
`flightState` (FLIGHT's object, `readAircraft` extended): `wind gust turb buffet beta stall` live; new `wheels[3] { load, travel, slip, skid, spin, on }`, `surface`, `surf.flap slat gear spoiler reverse`, `airVel tas eas` through the air, `vel` over the ground; events `touchdown { sink, g, side, kind } liftoff bounce tyre scrape splash gear-down gear-up wake`. `runtime.airMass { wind(out, x, y, z), at, wakes, calm }`.

## 8. Seams
| Where | What |
|---|---|
| `operations-runtime.js` | build the service, put it on `operations` and `flight` |
| `flight-operations.js` `advance` | first line: the referee answers while the switch is on |
| `flight-model.js` `manualDynamics` | true for the core always |
| `FlyScene.jsx` | G key; hull sweep instead of `crashSys.update` |
| `finish/flight/state.js` `readAircraft` | the fields above (FLIGHT's file, its seam) |
| `chase-rig.js`, `ops-presentation.js` | read struts and wheels from the state |
**Wishes**: (1) winds at 925/850/700/500/300 hPa, 10 m gusts and boundary-layer height in the weather answer (SKY edits that route). (2) NATURE: height of the tree tops at a point. (3) LAND: `landKindAt` early; until then grass on land, sand by the shore.

## 9. Cost
Core 8 us, gusts 3, wheels 6 (near the ground only), wakes 5, two ground questions 40, one cloud or column question 20: **about 0.1 ms a frame**, budget 0.35. Nothing allocated per frame.

## 10. Milestones
- **M1, one aircraft in moving air**: wind, gusts, relief, thermals, wakes, ground effect; wheels, configuration, take-off and landing on any mapped runway by the core for all types; referee; films at JFK and Yosemite.
- **M2, the edge and the touch**: halves of the wing, stall, spin, table of thirteen; hull contacts, scrape, ditching; grass, beach, road, ice.
- **M3, polish**: tail-dragger, runway texture, reverser and spoiler timing, tuning by film, winds aloft.

## 11. How I know it works
Node, `scripts/finish/verify-physics-*.mjs`:
1. Air: ISA table; Dryden spectra of 20 min of gusts within 1.5 dB from 0.2 to 10 /L; wind profile; relief against the exact potential flow over a ridge (15 %); Allen's profile; 747 wake `G0` 560 to 650 m2/s, sink 1.7 to 2.2 m/s.
2. Precision: FLIGHT's table unchanged in calm air; in 15 kt and setting 0.6 the avenue weave stays under 1.5 m, wings level under 0.65 s.
3. Wheels: static travel, bounce, stopping distance and turn radius against formula; take-off run of the 13 within 25 % of published ones for the same weight; a parked aircraft in 40 kt stays put for a minute.
4. Bot: 13 types, final from 5 km, 0, 15 and 25 kt across, 3 seeds: on the paving, under 3 m/s, stopped on the runway; same with hands off below 30 m.
5. Edge: stall speeds within 6 % of `sqrt(2W/(rho S CLmax))`; spin enters, is steady, leaves in 1.5 turns; ten minutes of random stick in 40 kt over rough ground without NaN, sinking through or a jump in the drawn pose.
Films from the brief, seen by me before anybody else.

## 12. Risks
| Risk | Then |
|---|---|
| The owner finds the wind annoying | setting; jets already filter it (load alleviation 40 %) |
| Terrain below the wheels is coarse or late | wheels stand on what `getElevationAt` answers; a jump is eased in over 0.3 s, never a launch |
| Old HUD and checks expect the old machine | the referee fills the same names; switch off = old game |
| Two leads in one file (`state.js`, `service.js`) | mine is one function, merged often |
