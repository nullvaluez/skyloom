# FLIGHT: how it flies, how it is filmed, how it sounds, what there is to do

Switch: `FINISH_FLIGHT`. Code: `lib/fly/finish/flight/`. Line numbers of `FlyScene.jsx` are those of the `finish-int` worktree; all others are the same there and on `main`.
Prototypes and measurements are in `audit/flight/` and are meant to be ported, not reinvented: `core.mjs`, `airframes.mjs` (13 types), `rig.mjs`, `course-spike.mjs`, `score-spike.py`. Every number below marked *measured* comes from a script there; the rest are targets.

**What is proven and what is not.** The core, the rig, the course builder and the score generator run today as Node and Python prototypes, with the numbers below. Nothing here has run in the browser yet, and nobody has listened to the sound.

**Verdict.** The world is ready for a great flight game; the flying is not. The jets have no lift limit and no energy, eight of thirteen types are not simulated at all, the camera never leaves one spot, flight is silent apart from an engine loop, there is no replay, and nothing in the game has a clock, a rival or an ending. One physical core with honest arcade help, one composed camera rig, a director with replay, a real mix with music, and one kind of activity done properly will change the game more than any amount of tuning.

---

## 1. What the player sees today

| Frame | Blunt reading |
|---|---|
| `wide/nycown__golden`, `rio__golden`, `yosemite__forenoon` | Superb land, and a jet pinned dead centre, dead level, seen from exactly behind with its wings edge-on. It covers the very thing you fly toward. All three could be the same screenshot with another backdrop. |
| `screens/07`, `08`, `outside-fighter` (16:9) | The aircraft is 0.22 of the frame height wide. It reads as a cursor, not as the hero. |
| `screens/05` to `10` | Minute one is a dark cockpit holding 350 kt and 5,577 ft. 28 seconds pass and nothing asks anything of the player. |
| film strips, Rio | In a turn the horizon tilts and the aircraft stays nailed to its spot. The burner takes it to 1,383 kt at sea level and the picture hardly changes: distance 68 to 71 m, lens 60 to 64 degrees (measured). |
| Sound | An engine loop and filtered noise. The Music slider in the pause menu moves nothing in flight. |
| Scenic flights | Gates are flat ellipses painted on the HUD, at most 65 px, 306 m in radius for a Vector. You cannot miss, and at the end you get a percentage. |

## 2. Why

| Cause | Where |
|---|---|
| No lift limit. The only cap is 12 g, so the Vector pulls 9.4 g from 70 m/s and holds 9.7 g for ever while climbing at 90 m/s (measured) | `flight-dynamics.js:128-204` |
| Thrust knows neither air density nor Mach: 750 m/s at sea level, same push at 11 km | `flight-dynamics.js:222-237` |
| The nose is the flight path (`this.path = f.pitch`). No angle of attack, no sideslip: it moves like a cursor on rails | `flight-dynamics.js:215`, `flight-model.js:116-124` |
| Eight types run a kinematic path. A 747 freighter pulls 6.2 to 8.9 g; a Skylark let go in a climb is still climbing 8 s later (measured) | `flight-model.js:173-302`, `flight-character.js:48-95` |
| Wind, gusts, thermals, ground effect: absent from the flight code | grep: only clouds, trails and the sea read `wx.windX` |
| Framing is a share of frame WIDTH, straight astern, with lag capped at 7 m, lead at 3.8 degrees, slide at 5 percent | `camera-framing.js:9-16`, `chase-camera.js:240-265`, `:287`, `:343` |
| Shake is multiplied by 0.10 in the shipped look: 0.02 degrees at full speed | `chase-camera.js:372` |
| Director and replay are empty: `cycle(){} cut(){} beat(){}`, both flags off | `camera-director.js:55-59`, `fly-constants.js:7570`, `:7632` |
| Music is muted whenever the aircraft has an engine recording and Challenge is off. All 13 have one | `JuiceSystems.jsx:312`, `:321` |
| Own aircraft has no direction, no Doppler, no distance delay; wind is one 2 s noise loop | `audio-engine.js:84-106`, `:250-263` |
| Mouse x is divided by half the width and y by half the height. On 5120x1440 the same hand movement turns 6 to 13 times less than it pulls (measured) | `input-controller.js:334-353`, `:457` |
| Rumble is four fixed pulses; the right stick, bumpers, B, X, Y do nothing | `input-controller.js:8-23`, `:401-429` |
| Gate size `max(100, 1.7 * cruise)`, score = centring only, no time, ghost or medal | `adventure-geometry.mjs:25`, `scenic-flights.mjs:157-168` |
| Hitting something throws you 2 km back and 400 m up behind a flash | `FlyScene.jsx:2541-2630` |

## 3. How others do it, and what I take

- **Ace Combat 8**: brake and throttle together in a turn give a [High-G turn that burns speed](https://samurai-gamers.com/ace-combat-8/ac8-high-g-turn/); below about 450 km/h the same buttons and a pull give a [post-stall manoeuvre](https://allthings.how/ace-combat-8-how-to-perform-a-post-stall-maneuver-psm/). Taken: one gesture, two results, always paid in speed.
- **War Thunder's [instructor](https://wiki.warthunder.com/Instructor/How_the_instructor_works)** and [MouseFlight](https://github.com/Unity3D-Projects/MouseFlight): the player says where, the machine does the flying. Taken: load-factor commands inside the core, and the cursor measured from where you are going.
- **Eiserloh, [Juicing Your Cameras With Math](https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing)**: shake from smooth noise, frame-rate independent followers. Taken: critically damped springs, shake as rotation from noise driven by real loads.
- **F-16 data** ([Mason, Virginia Tech](https://archive.aoe.vt.edu/mason/Mason_f/F16S04.pdf)) for wing loading, drag polar and thrust lapse of the jet rows; **[Allen 2006](https://ntrs.nasa.gov/citations/20060004052)** for thermals; **[Dryden, MIL-F-8785C](https://www.mathworks.com/help/aeroblks/drydenwindturbulencemodeldiscrete.html)** for gust scales; **[jet noise directivity](https://ntrs.nasa.gov/api/citations/19730024448/downloads/19730024448.pdf)** for where an engine is loud.
- **Trackmania** (medals, your own ghost, instant restart), **[Superflight](https://www.mobygames.com/game/98889)** (points for being close), MSFS 2024's low altitude challenge. Taken: a short line, a clear time, again in one key.

---

## 4. The design

### 4.1 One flight core for all thirteen aircraft
Files: `core.js`, `airframes.js`, `adapter.js`. Port of `core.mjs` (about 230 lines).

A point mass with attitude: gravity, lift, drag, side force and thrust move the aircraft at 120 Hz; the pilot only asks for load and roll; body rates follow with each type's own lag. Air from the ISA; `CL` linear to 0.75 CLmax, a parabola to the top, then a break; `CD = CD0(M) + K(M) CL^2 groundK + separation + brake + sideslip`; wave drag peaks past Mach 1; thrust falls with density (burning, fan and propeller laws). `groundK = r^2/(1+r^2)`, `r = 16 h / b`, is ground effect. 4 us a step (measured), so 8 us a frame.

What makes it an arcade game, stated openly:
1. **The stick asks for sideways g, not for a bank angle.** `latG = turn * sqrt(steerG^2 - 1)`, `bank = atan(latG)`. Half a stick is half a turn.
2. **Gap filler.** While the wings are still rolling toward the bank a turn needs (or back), a side force lends the difference, up to 4.6 g for jets and 0.7 to 0.9 g for heavies. It is zero in every settled turn.
3. **Let go and it levels**, close to the shipped rate (1.7 against 1.9 per second), except from climbs or dives steeper than 35 to 60 degrees, which are held. A loop stays a loop; an inverted aircraft left alone for 1.5 s rights itself.
4. **High-G**: brake and pull. 12 g and nearly twice the lift for as long as the speed lasts.
5. **Post-stall**: below 155 m/s, burner and brake and full pull. Vector full rotation, Talon and F-35 a cobra.
6. `agility: 1.15` on lift and g limits of the four jets. One number for the owner.
"Pilot" handling in Settings turns 2 and 3 off and lets the classics over-pull and drop a wing.

**Kept from the handling work the owner liked (45ab25ec):** the 120 Hz clock and interpolated drawing; the load limit in the plane across the flight path, with its 12 g ceiling now under High-G; the brisk level-off; Q and E body rolls and loops through the vertical; cruise power that gives up speed in a climb; the 0.3 s runway hand-off; the aircraft sliding on screen into a turn, which is now the rule of the whole camera.

**Precision, same stick, shipped against new (measured, `precision.mjs`, `precision-pitch.mjs`):**

| Vector at 350 kt | Shipped | New |
|---|---|---|
| Heading after a 0.1 s tap of D | 1.8 deg | 1.4 deg |
| Letting go of a full turn: time to wings level, extra turn | 0.73 s, 11 deg | **0.48 s, 4 deg** |
| Half-second pull, let go: level again | 1.50 s | **1.27 s** |
| Half-second push, let go: level again, height lost | 1.57 s, 53 m | **0.98 s, 17 m** |
| Height lost in a 2 s turn | 4 m | 5 m |
| Weaving avenue to avenue (30 m aside every 4 s), pilot with 0.2 s reaction | 0.1 m rms | 0.7 m rms |
| 60 m side-step, back on heading | **2.18 s** | 2.50 s |
| Turn key only, 3 s from 340 kt | 68 deg | 65 deg |
| Everything the jet has, 3 s | 113 deg, 142 m/s left | 108 deg, 132 m/s left (High-G) |

Measured at agility 1.0. The first prototype failed this test (side-step 3.07 s, weave 9 m on the harder slalom); rules 1 and 2 and a faster roll (280 deg/s) brought it here. The remaining 0.3 s is mostly the time to roll through 160 degrees. Slow flight follows the same pattern; heavies are deliberately slower than today.

**Performance (measured):** Vector Mach 1.2 (790 kt) low, 2.05 at 11 km, 180 to 377 m/s in 16 s on the burner, 30 deg/s with a full pull, 43 with High-G. Mustang 6.8 g, Skylark 3.9, Stratoliner 2.4 g and 4.5 deg/s. Whisper glides 42 to 1 and gains 179 m in two minutes in a 3.2 m/s thermal.

**Biggest visible change: at low level the burner tops out at 790 kt, not 1,458.** The energy is real now: a hard turn costs speed, unloading gives it back. The boost meter goes: it rationed the burner to 6 s, and physics now does the rationing.

**Adapter.** `FlightModel.configureDynamics()` (`flight-model.js:57`) builds it when the switch is on, for every type; `step()` returns after `this.dynamics.advance(...)`. It keeps the surface of `FlightDynamics` because sixteen files read it: `active, view{pos,orientation,heading,pitch,bank,path}, load, pull, margin, buffet, lateral, preset, loopInverted, maxLoad, vy, stalled, recovering, reset(), leaveRunway(f, vy), advance()`. Rules:
- `flight.pitch` is the nose; `flight.path` and `flight.track` are the flight path. `autopilot.js:173-189` reads the path.
- `reset()` turns nose into path (`f.pitch = path`, the difference fades out over 1.2 s through `presentation.pitchOffset`) only if nobody wrote `flight.pitch` since the last step. Otherwise it re-seeds from `flight.*` (warp, respawn, `shoot.cjs` holds).
- `leaveRunway`: path from `vy`, nose from the drawn attitude; the control law settles in 0.4 s.
- `cmd.speedOverride` (escort) uses the old acceleration limits, capped at Mach 1.8 and 1.25 `ne`, so intercepts still close. `instructor.js` turns a wanted velocity into `cmd.fly = { right, up }` in g, height first: the law the course bot uses (measured on 17.6 km of Yosemite).
- `resolveAircraft().cfg.speeds.boost` becomes the type's `ne` (405 for Vector), so every gauge, sound and effect that normalises by it reaches its top.
- `flight.setKinematic({pos, heading, pitch, bank, speed})` for the title; `launch({sec: 2.5})` holds the path level and accelerates from 45 m/s to cruise.

### 4.2 The air: `air-mass.js`
Off in timed runs, full in free flight, scaled by the Turbulence setting (default 0.6).
- **Wind** from `wx.windX/Z` at 10 m, `W(h) = W10 (min(h,600)/10)^0.14`.
- **Gusts**: four octaves of value noise along the distance flown (600, 250, 110, 45 m); vertical deviation `0.1 W20 (1 + 2 exp(-h/90))`. A 4 m/s gust is 0.27 g in a Vector, 0.55 in a Skylark (measured).
- **Thermals**: a 1.8 km grid, one jittered cell each, `w* = 2.6 sqrt(max(0, sinEl)) (1 - overcast)`, Allen's height profile. Under SKY's real cumulus once `runtime.sky.cloudAt` exists.
- **Slope lift** `W . grad(h) exp(-agl/250)`. **Cloud**: 2.5 m/s of turbulence times density.

### 4.3 The chase camera: composed, heavy, never in the way
File: `camera/chase-rig.js`, port of `rig.mjs`. `new ChaseCamera()` returns it when the switch is on, so `FlyScene.jsx:1189` does not change. Compare `framing-final.jpg`.

**One rule: the middle of the screen is where you are going.** The aircraft flies beside that line, seen from a few degrees off its tail, a little above, its fins cutting the horizon. The gap between two towers is never hidden behind your own jet.

| At cruise | 16:9 | 32:9 | Shipped 16:9 / 32:9 |
|---|---|---|---|
| Vertical lens (across) | 55 (86) deg | 46 (113) deg | 60 (92) / 60 (128) |
| Wingspan, share of frame height (width) | 0.50 (28 %) | **0.72 (20 %, 1,037 px)** | 0.22 / 0.39 |
| Over 40 m long | 0.56 | 0.79 | 0.29 / 0.50 |
| Eye off the tail, above the path | 9, 10.5 deg | 14, 10 deg | 0, 8 / 0, 14 |
| Aircraft centre, half heights from centre | -0.30, -0.27 | -0.58, -0.34 | 0, -0.08 / 0, -0.18 |
| Horizon above centre | 0.09 | 0.08 | 0.17 / 0.27 |
| Eye distance, Vector | 35 m | 30 m | 68 / 40 m |
| Turn and pull: span, centre, tilt | 0.49; -0.36, -0.42; 44 deg | 0.69; -0.59, -0.36; 34 deg | 0.24 / 0.40; near centre; 25 |
| Burner, 1.2 s after lighting | 0.39, lens +3 | 0.56, lens +3 | 0.21 / 0.37 |

Between and beyond: interpolate on aspect with `smoothstep(1.78, 3.4)`. The player's field of view setting is the 16:9 value (default 55); the wide one follows by the tangent ratio 0.815.

How it moves (all springs critically damped, exact for any frame time):
- The boom is the flight path seen through a spring (8 rad/s, at most 12 deg behind), so in a turn the eye swings to the inside and shows the top of the wing. The view axis leads the path by 0.25 s, at most 7 deg.
- Offsets live in the camera's own rolled frame, so the picture survives any bank. Tilt is 0.58 of the bank up to 44 deg at 16:9, 0.46 up to 34 at 32:9.
- **Side**: the aircraft lives on the outside of the last real turn and crosses over only after 0.35 s of turning the other way. No idle drifting.
- **Weight**: burner pushes the aircraft away (+24 % distance in 0.3 s, eased back), brake brings it in (16 %), g adds 20 %, speed 10 %. Bumps move the aircraft in the frame by up to 1.2 m, not the view.
- **Low or near walls** (below 320 m, or a wall within 200 m): offset shrinks by 55 %, lens +3, eye a little higher: judge the gap by the wings.
- **Terrain and walls**: eye at least 4 m and 0.3 spans above ground; two ground queries a frame (eye, mid boom). If a building column holds the eye, shorten the boom, then bring the offset in.
- **Box**: the aircraft's centre never leaves |x| < 0.36 / 0.62, -0.42 / -0.36 < y < 0.30.
- Kept: right-drag orbit, wheel zoom into the seat, runway framing (`chase-camera.js:192-206`), hangar avoidance. New: right stick orbit, `seed({eye, look, fovDeg})` with a 0.9 s blend, "Close" framing as 1.25 x span.
- **Shake** `camera/shake.js`: value noise, not sines; amplitude from `buffet` (0.35 deg, 11 Hz fighters, 7 Hz heavies), transonic band, burner light, touchdown, near ground (0.05 deg). Times the player's shake setting; zero with reduced motion, which also removes tilt, surge and lens changes.

### 4.4 The seat: `camera/seat-rig.js`
I accept COCKPIT's `runtime.seat` exactly as written in `cockpit.md` section 8: they own the numbers (`SEATS`), I own the motion. `new PilotCamera()` returns the rig, so `FlyScene.jsx:2694` does not change either. Motion: eye down 12 mm and forward 1.5 deg at 6 g, sideways 6 mm, forward 12 mm under braking, head leads roll by up to 3 deg and settles in 0.4 s, looks 6 deg into a held turn, buffet at most 0.15 deg. Reading zoom: hold **Z** or press the right stick, or wheel forward; wheel back past zero leaves the seat.

### 4.5 Views, director, replay
Files: `camera/shots.js`, `camera/director.js`, `replay.js`. `createCameraDirector()` returns mine; `cameraOwner()` already gives it the frame at `FlyScene.jsx:2690`.

**V** steps through chase, wing, fin, belly, drone, tower. **C** hands the camera to the director; you keep flying, and 0.4 s of real stick brings the chase back.

| Shot | Placement (L length, b span) | Vertical lens at 16:9 | Best when |
|---|---|---|---|
| wing | 0.46 b out, 0.18 L behind, looking forward and in, rigid with a little flex | 52 | pulling, cloud, sunset |
| fin | above the fin, looking forward over the spine | 60 | low, city |
| belly | below and ahead, looking back | 58 | under 120 m, gear, spray |
| flyby | fixed point 1.6 to 2.4 s ahead on the path, 18 to 45 m beside it, at least 2.5 m up; the lens holds the aircraft between 0.18 and 0.85 of the height | 62 to 9 | low, fast, burner, ring line |
| tower | on the highest ground or roof 350 to 900 m off with a clear line | 14 to 6 | turns, city or mountain behind |
| drone | orbit at 2.2 to 3.4 L, 6 deg/s, sun 100 to 150 deg off the axis | 30 | cruise |
| ship | 60 to 120 m abeam and ahead, small drift | 16 | golden hour, formation |
| high | 140 m above, looking down 80 deg | 38 | canyon, streets, own shadow |
| pair | today's `escort-shot.js` and `cinema-camera.js`, called unchanged | | a tracked aircraft close by |

At 32:9 every lens is multiplied by 0.82 (tangent).
**Director rules**: shots last 4 to 9 s; the new one differs by at least 30 deg or 1.6 x in size; screen direction is kept unless a frontal shot sits between; cuts land on events (reversal, burner, ring, leaving cloud). Candidates are scored on clear line of sight now and 2 and 4 s ahead (must), size (must), light, horizon in frame, a named landmark behind the aircraft, and not being one of the last two. Two ground queries a frame feed a rolling pool of candidates, so choosing costs nothing on the cut. Live, the path ahead is a constant turn; in a replay it is known, so a flyby can be placed exactly.

**Replay.** A ring of 90 s at 30 Hz: `Float64Array(4)` for t, x, y, z and `Float32Array(28)` for attitude, velocity, load, alpha, beta, Mach, power, surfaces, ground, flags: 390 kB. Playback holds the sim (`simHold 'replay'`, `sim-hold.js:18`) and writes the recorded pose into `flight.*` and `dynamics.view`, so terrain, shadows, bend and every effect follow by themselves; position by cubic Hermite with the recorded velocities, attitude by slerp. Traffic steps back with `traffic.shiftSec`. Default is the last 25 s, or the whole run up to 6 min (kept at 15 Hz). A start more than 6 km behind waits under a dip to black, at most 1.5 s. Leaving restores the live state and seeds the chase.
**Rewind.** Hitting something no longer throws you 2 km away. The frame freezes for 0.25 s with a thud, the world runs back 5 s in 1.3 s, and you have the aircraft again, wings and speed as they were. The same buffer does it. In a timed run it costs those seconds. Contact stays off for 5 s, as today (`CRASH.armDelaySec`).

### 4.6 Sound
Files: `audio/{graph,engine-voice,score,flybys,cues}.js`, `art/finish/flight/build-audio.py`, `public/finish/flight/audio/`. `use-fly-audio.js` builds `FlightAudio` instead of `FlyAudio`; same public names (`resume, setMuted, setMusicDuck, bus, click, uiFocus, ...`) plus `ui(name)`. Parameters move 30 times a second.

```
engine voice -> distance tap A/B -> air absorption -> pan -+
wind, gusts, whoosh-bys ----------------------------------+-> outside -> (canopy: low-pass 900 Hz, -9 dB when seated) -+
flybys (3 voices, retarded time, from airport-audio.js) ---+-> land echo (send = walls around you)                    +-> limiter -> out
cabin: air, breath, creak, rain, horn, gear, flaps ---------------------------------------------- inside ------------+
score (6 stems, one clock) ------------------------------ music (duck -4 dB under burner and High-G) ----------------+
```
- **Engine**: the recordings stay. Their three bands get directions: `fan = .35 + .65 ahead`, `core` and `exhaust` a lobe 30 to 40 deg off the jet axis. Fixed cameras hear the intake come, then the roar go.
- **Distance is a delay line** (`d / 340`): pitch shift falls out by itself. A cut cross-fades between two taps in 40 ms, so there is never a chirp.
- **Sonic boom**: chase and seat get one deep double thump at Mach 1; a fixed camera gets it when the cone passes (`angle <= asin(1/M)`).
- **Speed you can hear**: each tower, bridge or cliff passing within 60 m gives a short whoosh from its side, pitched by speed. Cheap, and it ties the sense of speed to the walls themselves.
- **Inside**: breathing above 4.5 g, creaks with load change, stall horn or shaker, rain from `runtime.sky.air`.
- No radio voices: system speech cannot be filtered or licensed for this. Squelch and tones only.

**First-party music: judged by numbers, since nobody can listen in this phase.** `score-spike.py` ran once (39 s of CPU). Targets, first run, and the same stems re-arranged and equalised with the tune an octave up (`remix.py`):

| Target | First run | After the arrangement pass |
|---|---|---|
| Loops with no seam (jump < 1 x the 99.9th percentile step) | 0.02 to 0.60 pass | same stems |
| In key (energy outside D major under 1 %) | 0.2 to 0.5 % pass | pass |
| Breathes: loudness range at least 4 LU | 1.0 to 1.1 **fail** | 12 / 10 / 6 pass |
| Three moods at least 4 LU apart | within 0.8 **fail** | 15 LU spread pass |
| Not muddy: 2.5 to 6 kHz at most 12 dB under 250 to 800 Hz | -18 to -24 **fail** | -7 to -8 pass |
| Tune at least 2 dB over the Vector at cruise, 250 Hz to 2.5 kHz | +1 dB with everything playing **fail** | +2 to +5 dB alone pass |

So the first render is not good enough to ship and the method is. Plan: score in D major at 90 BPM, 16 bars, six stems, something enters or leaves every four bars. **When it plays**: one pass at arrival, at sunset and at a new place, then two to four minutes of nothing; all the way through a run; a cadence on the result. Levels: engine -26 LUFS at cruise, -20 on the burner; music -26, -22, -18; peak -3 dB. **The owner has to listen first: until then the default is Runs only.**

| Files (Opus, made by our script) | Length | kB |
|---|---|---|
| 6 stems: air, strings, pluck stereo; pulse, drive, theme mono | 42.67 s each | 3,000 |
| Stings: arrival, discovery, medal x4 | 3 to 6 s | 300 |
| Ring chimes, five steps up the scale | 2.6 s | 260 (measured) |
| Wind calm, fast, buffet | 8 to 12 s | 360 (measured) |
| Boom, breath, burner light, impact, rewind, whoosh x4, gear, flaps, brake, creaks, canopy rain | | 700 |
| Hall and interface cues for SCREENS | | 200 |
| **Total**, fetched after the first key press | | **4.8 MB** (74 MB decoded, stems on demand) |

### 4.7 Hands: input, rumble, settings
Files: `stick.js`, `haptics.js`, `settings.js`.
- **Mouse**: both axes use one radius, 0.42 of the canvas HEIGHT (605 px at 1440), dead zone 3.5 %, exponent 1.45. Because the middle of the screen is where you are going, the cursor now simply says "there".
- **Pad** (SCREENS keeps Start and the D-pad): left stick steer, right stick look, RT power (burner past 60 %), LT brake, both plus pull High-G, LB and RB roll, A accept, Y next view, B director, L3 level, R3 zoom or recentre, View replay (hold: restart run).
- **Keys**: as today, plus Space brake, V view, C director, R replay, Backspace restart run, Enter accept, Z zoom. X stays "level", but needs no button on screen.
- **Rumble** every 50 ms: strong = 0.5 buffet + gusts + 0.12 burner + touchdown; weak = transonic + stall + ring tick.
- **Settings** (schema for SCREENS): Handling (Arcade, Pilot), Mouse (Steer, Keyboard only), Sensitivity, Invert pitch, Turbulence, Rumble, Camera (Beside the path, Centred), Film idle flights, Music (Always, Runs only, Off).

### 4.8 The game: Lines
Files: `runs/{catalog,run,ghost,records,first-flight,now}.js`, `runs/courses/*.json`, `mounts.jsx` `World`.

Eight activity systems exist (journeys, scenic flights, encounters, contracts, dailies, challenge, buzz, passport), each with its own store and card, none visible in the first minute, none with a time to beat. I do not add a ninth beside them. **One session, `runtime.run`, one start gesture, one result.** The new kind is done properly; the old ones either feed it or go quiet.

| Kind | What you do | Reward | State |
|---|---|---|---|
| **Line** | Rings down a real river, canyon, fjord or coast, against the clock, your own ghost beside you | Bronze, silver, gold, ace | new, M2 |
| **Low run** | The same corridor without rings: points for being low and close, more the longer you hold it | same four | new, M3 |
| **Landing** | A real runway in the real wind | graded from `ops/touchdown.js` | exists, result joined in M3 |
| **Alongside** | Hold station on a real flight | steadiness | exists (`encounters.mjs`), result joined in M3 |
| **Photo** | The landmark, in the frame, in the light | the postcard | exists, result joined in M3 |

**Courses.** Eleven, one for each featured place, 8 to 16 km, start and finish within 6 km of each other where the land allows, so restarting is instant.
Grand Canyon *Granite Gorge*; Manhattan *Hudson line*; Lauterbrunnen *Seventy-two waterfalls*; Rio *Round the Sugarloaf*; Tokyo *Rainbow to Sumida*; Yosemite *Merced line* (built: 17.6 km, 33 rings, tightest bend 855 m, 101 m lowest, measured); Sydney *Heads to the Bridge*; Dubai *Creek to the Palm*; Nāpali *Folded cliffs*; Geiranger *Seven Sisters*; Columbus *Circuit* (the lesson).
Building one: type 8 to 12 rough points, snap across the valley to the lowest ground, relax to a flyable curve, set height over a 90 m swath, then let the bot fly it in each class. Its time is ace; gold 1.06, silver 1.16, bronze 1.35. `scripts/finish/build-courses.cjs` does it **inside the running game**, with the elevation and buildings the game itself loaded (`getElevationAt`, `queryColumns`: at least 25 m above any roof within 60 m). Classes: jet, propeller, heavy (own bend limits; heavies fail tight valleys in the bot run and get their own shorter list).
`{ id, place, name, cls, lenM, line: base64 Int16 (0.5 m) from the origin, rings: [{ s, r }], start, par: { jet: [ace,gold,silver,bronze], ... } }`, about 4 kB each. Ring radius 60 m jets, 45 propellers, 90 heavies.

**In the air.** One amber line runs through the rings (SCREENS: amber always means "this is where you go"). Next ring bright, the two after it dim, the line fades at 2.5 km. Crossing is swept and timed inside the frame. Pass: chime one step up, ring opens and fades over 0.5 s, split against your best for 1.5 s. Miss: ring goes grey, plus 2 s, the run goes on. Ghost: a small glider shape with 3 s of white line, 10 Hz Int16 deltas, about 11 kB saved.
Drawing: ring = 96 x 2 strip, `mpp = 2 tan(fov/2) d / rows; halfW = max(0.9 m, 1.4 mpp)`, so it never thins below 1.4 px and does not crawl; three rings, line and ghost: 5 draws, 1,500 triangles. Drawn through `runtime.image.addOverlay` with a depth test when IMAGE offers it, otherwise in `World`. Height drop from `airDrop()`.

**Minute one** (a new pilot, "Fly now"): 0 s you have the aircraft, outside, music enters. 3 s the amber line lies ahead, one prompt: "Follow the line". 8 to 35 s five easy rings, the fourth asks for the burner, the last goes through the gap. 36 s the picture cuts to eight seconds of film: flyby, wing, wide. Time, medal, "Again" or "Keep flying". Returning pilots get one quiet prompt instead: "Enter: Hudson line, best 1:02".
**Minute ten**: the place has a Line, a low run, a photo and three things to discover; each result offers the next. A place is an evening's ten minutes, not a menu.
**Minute sixty**: your ghost, then the ace ghost, in three classes. And the thing that makes this game itself, **Now on Earth**: `nowOnEarth()` looks at the real sun and weather of the eleven places and names three: "Golden hour in Rio, 14 minutes left", "Snow in Lauterbrunnen", "35 kt crosswind in Columbus". Every evening the list is different because the planet is.
**Rewards**: medals per place light it on SCREENS's globe; totals unlock liveries (`LIVERIES`) and trail colours. No aircraft is ever locked.
Off by default: contracts, combo, near-miss points, session score. They score noise.
Saves: `fly-flight-runs-v1`, `fly-flight-settings-v1`, both added to `save-backup.mjs` `BACKUP_KEYS`.

---

## 5. The flight state: one object for everybody
`runtime.flightState`, `lib/fly/finish/flight/state.js`. Written once a frame, right after the flight step (`FlyScene.jsx:2511`, priority -50), before any camera. **Read only for everyone else.** The object and its vectors are never replaced. It is also filled on the ground, on the title rails, under the autopilot and in a replay, so nobody needs a special case.

| Field | Unit | Meaning |
|---|---|---|
| `frame`, `t`, `dt` | -, s, s | counter; clock of the pose shown: stops in a pause, **runs back in a replay**; its step |
| `mode` | `'free' 'ops' 'auto' 'rails' 'held' 'replay' 'rewind'` | who moves the aircraft |
| `pos`, `k` | x,z scene units, y m; units per m | absolute scene position; horizontal scale at this latitude |
| `q` | quaternion | body to true frame: +x right, +y up, -z nose |
| `heading pitch bank` | rad | nose; bank positive right wing down |
| `vel`, `airVel` | m/s | true frame, x east, y up, z south: over the ground, through the air |
| `track gamma` | rad | direction and climb angle of `vel` |
| `p qr r` | rad/s | roll right, nose up, nose right |
| `tas eas mach` | m/s, m/s, - | |
| `qbar rho oat` | Pa, kg/m3, K | dynamic pressure, density, air temperature |
| `alpha beta alphaMax` | rad | angle of attack, sideslip, stall angle now |
| `n ny ax` | g | along body up (1 in level flight), sideways, along the path |
| `stall buffet transonic highG psm` | 0..1 | |
| `spool reheat throttle`, `thrust` | 0..1, N | delivered, burner, asked |
| `stick {x, y, yaw, brake}` | -1..1, 0..1 | right, back, right |
| `surf {aileron, elevator, rudder}` | -1..1 | positive: roll right, nose up, nose right |
| `surf {brake, flap, slat, gear, nozzle}` | 0..1, nozzle rad | |
| `agl ground near nearSide` | m, m, m, -1..1 | clearance, elevation, closest wall (Infinity), its side |
| `low rush` | 0..1, rad/s | 1 on the deck; angular speed of the nearest surface, `tas / max(8, min(agl, near))` |
| `overWater` | boolean | |
| `wind gust` | m/s vectors | |
| `rh cloud rain turb` | 0..1 | humidity, density at the aircraft, rain, turbulence felt |
| `strain grey` | 0..1 | what the pilot's body feels |
| `view.id view.inside` | | shot name; seat or not |
| `view.cut` | integer | **+1 on every discontinuity**: cut, warp, rewind, seek. History older than this is void |
| `view.fovDeg view.near` | deg, m | mounted shots use a near plane of 0.4 m |
| `view.box {x, y, halfW, halfH, restX, restHalfW}` | half heights | the aircraft on screen, now and at rest |
| `view.fpv {x, y, on}` | half heights | flight path on screen |
| `events` | array, this frame only | `{type, ...}`: `sonic-up sonic-down burner-on burner-off high-g stall gear-down gear-up touchdown{sink,g} ring{i,splitMs} run-start run-finish impact rewind whoosh{side,distM} cloud-in cloud-out` |

Beside it: `runtime.seat` (COCKPIT's shape), `runtime.run`, `runtime.replay`.

## 6. Files
New, all under `lib/fly/finish/flight/`: `service.js state.js core.js airframes.js adapter.js instructor.js air-mass.js surroundings.js stick.js haptics.js settings.js replay.js camera/{chase-rig,seat-rig,shots,director,shake,spring}.js audio/{graph,engine-voice,score,flybys,cues}.js runs/{catalog,run,ghost,records,first-flight,now}.js runs/courses/*.json replaces.js`. `components/fly/finish/flight/mounts.jsx` (`World`: rings, line, ghost; `Shell`: plain readout while `runtime.hud` is missing).
`surroundings.js` does one job a frame in turn: ground 1.2 s ahead; ground 120 m either side (slope); `queryColumns(x, z, 160 k)` for the nearest wall; water and land kind.
`service.js`: `createFlightService({runtime, flight, input, operations, autopilot, chase, engine, rebase, crashSys, crashRef})`, built in `connectFlightOperations` (`operations-runtime.js:41`), published as `runtime.finishFlight { input(cmd, ctx), frame(dt, ctx), impact(hit), dispose() }`.
Edited, each behind `FINISH_FLIGHT_ON`: `flight-model.js:57-60,131`, `chase-camera.js:70`, `pilot-camera.js:20`, `camera-director.js:22`, `camera-mode.js:27`, `autopilot.js:101,139,161`, `operations-runtime.js:41,129-168`, `ops-presentation.js:110-120`, `sim-hold.js:18` (add `'rewind'`), `hooks/use-fly-audio.js:57,120-162`, `input-controller.js:401`.
`replaces.js`: M1 none; M2 `JuiceSystems`, `CrashFlash`.

## 7. Seams

| File, anchor | Need |
|---|---|
| `FlyScene.jsx:2215`, after `const cmd = input.read(!!flight.dynamics);` | block: `runtime.finishFlight?.input(cmd, { dt, paused, controlsBlocked, flyState });` It must stand before the `'c'`, `'p'`, `'v'` consumers at 2225, 2341 and 2369 |
| `FlyScene.jsx:2511`, after `runtime.presentation?.update(dt, flight, operations);` | block: `runtime.finishFlight?.frame(dt, { paused, worldHeld, opsOwnMotion, apCmd, flyState });` |
| `FlyScene.jsx:2541`, `if (hit) {` | condition becomes `if (hit && !runtime.finishFlight?.impact(hit)) {` |
| `player-aircraft.js:228`, `speeds: Object.freeze({ ...FLIGHT.speeds, ...` | block for the per-type top speed (AIRCRAFT may own the file) |
| `traffic-engine.js:296`, `const now = this.serverNow(clientSec);` | `serverNow(clientSec + (this.shiftSec \|\| 0))` |
| `save-backup.mjs:18`, `BACKUP_KEYS` and `validateRecord` | two keys and their check |
| `scripts/beta-checks.mjs`, `gameplay` | `finish/verify-flight.mjs` |

**Not needed, on purpose:** flight step (`:2487` calls `flight.step`, which routes inside `flight-model.js`), camera dispatch (`:2658`, `:2690`), chase (`:1189`, `:2705`), seat (`:2694`), boost meter (`:2428`: ignored by the core, `runtime.boost` overwritten in `frame`), pause (`:2196` already asks `simHold`).

## 8. Contracts
**I give**

| Name | To |
|---|---|
| `runtime.flightState` (section 5) | all. AIRCRAFT: `n alpha mach reheat rh surf t events`. COCKPIT: `stick n buffet`. SCREENS: `hudModel` source. IMAGE: `view.cut view.near view.inside`. SKY: `airVel cloud` |
| `runtime.seat` | COCKPIT |
| `runtime.run { state: 'idle' 'armed' 'running' 'finished', kind, courseId, name, ringIndex, ringCount, timeMs, bestMs, splitMs }`, `start(id)`, `restart()`, `leave()` | SCREENS |
| `runtime.showResult(result)` called with `{ kind, courseId, name, medal, timeMs, bestMs, trace, bestTrace, gates[], canReplay, next }` | SCREENS |
| `runtime.replay { state: 'off' 'loading' 'playing' 'paused', t, t0, t1, rate, canReplay, open(opts), play(), pause(), seek(t), setRate(r), nextShot(), setShot(id), close() }` | SCREENS |
| `flight.setKinematic(...)`, `runtime.takeControls()`, `runtime.chaseRig.seed({ eye, look, fovDeg })`, launch at 45 m/s with 2.5 s to cruise | SCREENS |
| `performanceFacts(id) { maxKt, turnDps, climbFpm }`, `lineCatalog(place)`, `nowOnEarth()`, `FLIGHT_SETTINGS` schema, `flightSettings()` | SCREENS |
| `runtime.audio.ui(name)`: `focus confirm back toggle tab error launch contactor door shutter stamp` | SCREENS, COCKPIT |
| `runtime.traffic.shiftSec` (s, 0 or negative) | AIRCRAFT |

**I need**

| From | What | If late |
|---|---|---|
| CITY | `runtime.satBuildings.queryColumns(x, z, r, limit, surfaces, minTopY)` returning `{x, z, topY, r}` for whatever replaces the buildings, and `registerBuildingLayer`. Crash, camera, whooshes and courses stand on it | nothing works near towers; **must** |
| IMAGE | clear history when `flightState.view.cut` changes; accept a near plane of 0.4 m; `addOverlay` with scene depth; motion blur from real motion, no radial smear, no streaks | rings in the scene; cuts ghost for a few frames |
| SKY | `runtime.sky.air` as in COCKPIT's list; `runtime.sky.cloudAt(x, y, z)` 0..1 on the CPU, under 20 us | `runtime.immersiveClouds.inside`; own thermal grid |
| AIRCRAFT | clock vapour and trails with `flightState.t` and hide anything newer than it; animate from `surf`; `modelSize {width, height, length}` through `registerCameraModel` | a trail ahead of the jet in replays |
| SCREENS | `runtime.hud`, `runtime.prompts`, `runtime.showResult`, `playerSettings()` (`fovDeg` default 55, `startInCockpit` false) | plain readout in my `Shell` |
| LAND | `runtime.waterAt`, `waterSurfaceAt`, `landKindAt` | water test only |

**Conflict to settle.** SCREENS places speed and height at `centre -+ R`, `R = max(430u, s/2 + 96u)`, assuming a centred aircraft. Mine lives beside the centre, on either side. It works for both with `R = (|view.box.restX| + view.box.restHalfW) * 540u + 96u`: 528u at 16:9, 798u at 32:9 (1,064 px), still inside the 16:9 centre (960u), and the numbers never move.
**Answers.** COCKPIT: yes to `runtime.seat`; zoom is Z. SCREENS: journeys (`AdventureExperience`) and the runway panel (`OperationsHUD`) stay, restyle them last; after M3 the `scenic-*` picks point at Lines.

## 9. Switch off or delete
With the switch on: `JuiceSystems` (combo, near-miss score, muted music), `CrashFlash` and the 2 km respawn, the boost meter, `SPEED_FEEL` streaks and smear, `music-director.js`, `immersive-audio.js` generic loops, contracts and dailies as prompts, scenic scoring. After the owner accepts the pass: `flight-dynamics.js`, `flight-character.js` thrust and glider steps, `scenic-motion.js`, the kinematic half of `flight-model.js`.

## 10. Cost
Budget 0.7 ms of main thread, 0 GPU. Estimate: core 0.01 (measured), state 0.01, air 0.03, surroundings and camera queries 0.12 (four ground queries at about 20 us, one column query), rig and director 0.05, replay record 0.01, run 0.02, sound 0.05: **about 0.3 ms**. GPU under 0.05 ms, only during a run. Draws 0, or 5 in a run. Download 4.8 MB after the first key.

## 11. Risks

| Risk | How I see it | What then |
|---|---|---|
| The owner misses 1,458 kt low down, or finds jets tame | his first ten minutes | `agility`, `HG.lift`; `ne` is one number per type |
| Side offset disturbs some players | same | setting "Centred" puts psi to 0; the size stays |
| Nose jumps at runway hand-over | gate: drawn pitch step under 0.5 deg a frame, both ways, 13 types | longer fade of `pitchOffset` |
| Escorts no longer close | gate: 8 km intercept of a 240 m/s target under 60 s for the four jets | raise the guided limits |
| Cuts show blurred history | `shoot.cjs` strip with C on, pop meter | `view.cut` is one integer; IMAGE tests it first |
| Eye inside a building | 60 s bot run at 90 m through Midtown: eye never below a column top | tuck the boom earlier |
| Terrain missing at a replay start | same, over the Merced line | longer dip, or start later |
| Music is not liked | owner listens | "Runs only" as default; flight still has its own sound |
| Old harnesses | `_boot.js` pins the pass off; without `window` the switch is false, so node gates test the old model | new gates carry the new one |

## 12. Acceptance
`scripts/finish/verify-flight.mjs` (node, seconds):
1. The precision table of 4.1 within: let go at most 0.55 s and 5 deg, side-step at most 2.6 s, avenue weave at most 1 m, hop level at most 1.35 s, High-G at least 100 deg in 3 s.
2. Performance: Vector Mach 1.15 to 1.25 at 500 m, 1.9 to 2.1 at 11 km; no type above `ne` by 3 %; hands off for 30 s within 5 m (Whisper: sink 0.6 to 1.0 m/s).
3. Same stick, same flight at 30, 60, 120 and 144 Hz; ten minutes of random stick for 13 types without NaN, without leaving the ceiling, without a stuck roll.
4. Rig: the cruise table of 4.3 within 0.03 at both aspects; flight path within 0.02 of the middle; the box never broken in the reversal script.
5. Replay: record, seek, close; the live state returns bit for bit. Rewind returns speed and heading of 5 s before.
6. Every course: bot clears it in its classes, lowest point over 25 m, all rings passed; medals ordered.
7. `flightState` has every field of section 5, finite, in all seven modes.

On the build with `shoot.cjs`, 5120x1440 and 2560x1440: `nycown`, `nyclow`, `hudsonlow`, `rio` at golden, `yosemite` at forenoon, `alps` at golden; strips `nyclow:10:180:1:0`, `nyclow:10:180:1:1`, `hudsonlow:15:250`, `yosemite:20:300`; the same with C on. Aircraft lit, big, beside the path; no pops; 95th percentile frame time within 0.3 ms of the switch off; `cpu-profile.cjs` shows the service under 0.7 ms.
For the owner: weave the avenues at 500 ft; loop; High-G round the Empire State; hit a roof; burner over the Hudson; Hudson line twice; R after a good turn; sound on.

---

## Milestones

**M1: it flies and it is framed (first hour or two).** `core`, `airframes`, `adapter`, `state`, `chase-rig`, `stick` (mouse radius, pad), `service` with `input` and `frame`, `ne` as top speed, autopilot through the path, `setKinematic`, `seed`, `launch`; sections 1 to 4 and 7 of the gate. About 1,300 lines, most of them already running as prototypes. Every aircraft flies differently and every screenshot changes. Needs only the first two seams; `view.cut` and `view.box` are live for IMAGE and SCREENS from here on.

**M2: the full design.** Merged in four steps, each a working game:
a. seat rig, shots, director, replay, rewind (third seam);
b. sound: graph, directions, delay, whooshes, generated effects, score, rumble;
c. air mass and surroundings;
d. Lines: builder, eleven courses, rings, ghost, medals, first minute, results.

**M3: polish.** Low runs; landing, alongside and photo joined to the same result; airport approaches flown by the core with flaps, gear and ground effect (`ops/air-step.js:10` delegates); Now on Earth in SCREENS's title and globe; thermals under the real clouds; idle flights filmed by the director; clip export if a 5120 px canvas can be recorded without dropping frames; tuning from the owner's list.
