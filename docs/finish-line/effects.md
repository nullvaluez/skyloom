# EFFECTS: what aircraft do to the air and the water

Owner of this document and of the build: the EFFECTS lead. Paths are relative to the repo.

## 0. Verdict

Everything transparent round an aircraft is a card or a painted texture today. It is replaced by five small systems that ask the same physics one question, "how much water condenses here, how hot is it here", and draw the answer as light in a volume. The physics is real (isentropic cooling against the dew point), so the rule the player learns is the pilot's rule: pull hard in warm wet air and the jet disappears in its own cloud.

## 1. What the player sees today

| Frame | What is wrong |
|---|---|
| `flight/film/turn-hd.jpg` (7 g over New York) | Vapour is white paint on the wing, with hard spots, no thickness, no wake. From each tip runs a straight white wire. |
| `flight/film/burner.jpg` (Rio, burner) | Two flat blue beams that run out of the lower edge. No beginning, no end, no light on the tail, no shimmer. |
| `aircraft/strip/*film2` (new plume, M1 of AIRCRAFT) | Right idea: cells, cores, a fraying edge. Too short of drama from 30 m, on or off in one step, nothing behind it bends. |
| `fleet/photo-*`, `outside-*` | Contrails are white bars with blunt ends; the trail of the player starts at the nozzle. |
| Mach 1 | A grey bell for a second, no event. Nothing on water or trees. |
| Night | Lamps are lit lenses of 3 pixels. A strobe lights nothing. A landing light has no beam. |
| 8 m over the Hudson | A faint double line on the water, 160 round puffs. |

## 2. The design

Folder `lib/fly/finish/effects/`, mounted from `components/fly/finish/effects/mounts.jsx`.

### 2.1 `air.js`: the air at the aircraft (pure numbers, tested in node)
Surface temperature and humidity come from the weather service (`relative_humidity_2m` is already fetched), else from a small climate table by latitude, season and distance from water. Upward the mixed layer keeps its water: temperature falls 9.8 K/km, dew point 1.8 K/km, so humidity climbs to 100 % at the cloud base and falls off above it; inside a cloud (`sky.air.inCloud`) it is saturated. If SKY publishes a real `air.humid`, it wins. `condense(cp, mach, air)`: pressure p(1 + .7 M² Cp), isentropic temperature, saturation (Magnus) gives grams of water a cubic metre, and that gives extinction per metre. Nothing else decides whether vapour appears.

### 2.2 `airframe.js`: where the air is thin
One row an aircraft: wing (root, kink, tip: leading and trailing edge, height), body section, vortex origins (strake, chine, tip), nozzles, smoke. Measured from the models by a script, checked by the gate. From lift coefficient, angle of attack and Mach it gives four Cp: wing sheet, leading-edge vortex cores, tip cores, transonic belt.

### 2.3 `vapor.js`: one volume, one draw
A box round the aircraft, marched in body metres against a copy of the scene's depth, so fins, canopy and pilot stand in it correctly.
- **Wing sheet**: starts behind the leading edge at the root and creeps outboard and forward with load; thickens aft; behind the trailing edge it is eaten away into rags that run off with the flow.
- **Strake vortices**: two bright cores that lift off the leading-edge extension, wind up (helical streaks) and burst; the burst point walks forward with angle of attack.
- **Transonic belt**: bell with a soft front and a hard rear face, standing at .5 L at Mach .93 and moving aft; its reach grows as 1/(1 - M²)^(1/3), a small one sits on the canopy. At `sonic-up` it flashes once and tears off: for .25 s the cloud stays in the world and the aircraft flies out of it.
- **Light**: sun through the volume (2 taps), forward scatter, sky above, ground below, from `runtime.sky.light`. Golden hour makes it gold with blue shade. Never grey.
- Noise is one 64³ texture made on the graphics card at boot; it runs aft with the air at a speed the eye can follow, never a new pattern a frame.

### 2.4 `ropes.js`: everything that stays behind in the air
One ring buffer and one draw for all aircraft: strake and tip vortices, contrails, engine smoke. A point is written once (place, birth, kind, strength, wind); the vertex shader ages it.
- **Vortex ropes**: .1 m cores with a helical grain, life .8 s in dry air to 6 s in moist, kink and burst.
- **Contrails** for the player and real traffic (feed of `TrafficContrails`, formation by Schmidt-Appleman as today): nothing for 1.5 spans behind the engine, two or four plumes, wound into a pair at 5 s, the pair wavers with the Crow wavelength (8.6 spans) and links into puffs at 40 to 90 s, then spreads and shears into a curtain for up to 12 minutes in supersaturated air. A few steps through the tube give billows with a lit and a shaded side; the sun as seen from the trail's height colours them after ground sunset.
- **Smoke**: the same ribbon with soot instead of ice, for Dart, Leviathan, C-17 and Concorde without burner.

### 2.5 `fire.js` (from AIRCRAFT's `plume.js`), `heat.js`
- Five rings light one after another in .35 s with one bright kick, shut in .2 s; petals follow. Shock cells from pressure ratio, shorter and fainter with speed, longer with height. Blue-violet body, white-gold disks, orange rim; strength is absolute, so it is faint at noon and blinding at dusk. Every burner type, old models included. Mustang: twelve short blue-yellow exhaust flames that are seen at night, a puff at full throttle.
- `runtime.aircraftFx.fire` lights the tail (AIRCRAFT's lamps) and fog, cloud and rain round the jet (a halo with the extinction of the air).
- Heat haze: the picture behind the jet is copied in its rectangle and drawn again bent, always on with thrust, never over nearer things.

### 2.6 `lamps.js`: one instanced draw for every lamp of every aircraft in view
Candela over distance squared against the exposure: a point by day, a star at night. Sectors (red, green, tail) as in life, 50 ms double strobes that light the skin beside them, landing lamps 600,000 cd in a 12 degree beam, drawn as a cone in rain, mist and cloud.

### 2.7 `wash.js`: water and ground below 30 m
- A 512² map that travels with the aircraft and is computed on the card: foam that decays, ripples, the pressed-down trench, the boom ring. LAND's sea reads it with one sample (`WASH_GLSL`), NATURE's grass and leaves read the same map to bend.
- `spray.js`: 2,000 soft particles, one draw, motion computed from birth in the vertex shader: rooster tails and mist over water, sand over desert, powder over snow, leaves over wood.
- The boom ring runs out at the speed of sound and shows as white line on water, as a wave through trees, as dust on sand.

### 2.8 Later
Rain that beads and runs along the hull, ice on leading edges, wing flex (hook in AIRCRAFT's material).

## 3. Rules kept
Every mesh through `toNative` (`registerSkyOverlay` until IMAGE is merged); depth and picture are copied by my own meshes just before they draw, so no pass changes. Pooled, no allocation in flight. Levels are functions of `flightState` with rise and fall times, never timers. In the seat view the wing sheet and the ropes stay visible, the belt fades within .3 s. Phones, Medium, Low and the switch off keep the old game.

## 4. Seams

| File | Need |
|---|---|
| `components/fly/finish/aircraft/mounts.jsx` | its plume only without my switch; `setFire(runtime.aircraftFx.fire)` |
| `PlayerPlane.jsx`, `living-airframe.js` | old burner, lamps and vapour only without my switch |
| `TrafficTracers.jsx` | `TrafficContrails` only without my switch |
| `TrafficLayer.jsx` | its light points only without my switch; a list of visible aircraft for lamps |
| `hero-material.js` | four lamp positions beside `uFire`, for strobes and beacon (with AIRCRAFT) |
| water material | `aircraftWash()` in place of `disturbWater()` (with LAND) |
| `replaces.js` | `Contrail`, then `WaterStrike` |

I give: `runtime.aircraftFx = { fire, vapor, cone, boomAt, boomPos }`, `WASH_UNIFORMS`, `WASH_GLSL`, `airNow(runtime)`.

## 5. Cost at 5120x1440 (estimates from pixels and steps; measured at hand-in)

| | GPU ms | CPU ms |
|---|---|---|
| Vapour, all levels on, 1,400 x 500 px, 24 steps | .12 | .03 |
| Fire and haze | .06 | .02 |
| Ropes: 72 contrails, 6 vortex ropes | .07 | .10 |
| Lamps, beams | .02 | .04 |
| Wash and spray (below 30 m only) | .08 | .05 |
| Cruise: ropes and lamps far away | .04 | .10 |

## 6. Milestones

1. **The pull, Mach 1 and fire**: 2.1, 2.2, 2.3, vortex ropes, 2.5 for all burner types, old effects retired. This is what one feels in every turn.
2. **The sky and the night**: contrails for player and traffic, smoke, lamps, beams, boom ring in the air.
3. **Water and ground**, then 2.8.

## 7. How I will know it worked

1. `scripts/finish/verify-effects.mjs`: at 1 g cruise nothing in any air; 7 g at 25 °C and 75 % gives a white wing, at 15 % only the cores; the belt lives between Mach .90 and 1.06; a contrail forms above about 8,000 m on a normal day and never low; all levels rise and fall without a step at any frame rate; thirteen rows complete.
2. A lab page draws the real shaders on the processor with the real models: every shape is looked at from behind, above, the side and three metres before it sees the game.
3. In the game beside the published one: 7 g over Rio and over the Grand Canyon, Mach 1 low over the ocean, burner at dusk over Manhattan from 30 m and 5 m, contrails at sunset over Chicago, 8 m over the Hudson, a landing light in rain. Film strips without pops.
4. `gpu-passes.cjs` with the switch on and off: .35 ms at most with everything on, .05 in cruise.

## 8. Risks

| Risk | Sign | Answer |
|---|---|---|
| Vapour hides the way ahead | the flight path is covered longer than .5 s | the camera stands aside of the path; density falls near the eye and behind the tail |
| White lump instead of cloud | no shape inside, flat shade | two sun taps, more erosion, lower extinction before more noise |
| Depth copy at 5120 wide | more than .03 ms | copy only the rectangle on the screen |
| Always the same picture | every turn looks alike | humidity of the place and the hour decides; noise seed runs with the flight |
| IMAGE changes exposure or order | too bright or in front of clouds | one exposure uniform, one register call, both in `overlay.js` |
