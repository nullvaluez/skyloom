# Finish Line

The plan and the record of the largest pass on Skyloom so far. Started on 24 December 2026 from the published game (`885b066b`). Seventeen leads, one area each, from design to finished build: eight from the start, six more after the owner had flown a preview on the evening of 24 December, three more that night. All seventeen designs are in [docs/finish-line](docs/finish-line).

**Status (25 December, 09:30):** on `main` at the owner's word, as one commit made from build n48. Every switch is ON for desktop High and Ultra. The working history and the pieces of the last hours that nobody has seen in the game stay in the local branch `finish/int`. **[Section 11](#11-where-to-pick-up) says where to pick up.**

## 1. What is asked, and when it is done

The owner asked for a heavy overhaul of the whole game that brings it across the finish line: better visuals than anything before, an immersive arcade feel with accurate physics, performance intact, and all of it judged on a desktop at Ultra.

It is done when:

1. On the owner's screen (5120x1440) a flight over Manhattan holds 60 frames a second: median at most 16.7 ms, 95th percentile at most 22 ms. Today it is 27 and 55 to 60.
2. Every standard frame wins against the published game side by side, without discussion.
3. Nothing pops, flickers, smears or swaps in flight. Scenery is never removed to save time.
4. Every area can be switched off for one page load, and phones, Medium and Low play the game as it was.
5. The check suite is green, and the owner has flown it.

## 2. Where the game stands

Measured on the RTX 5080, Ultra, the production build of the published game.

| | Today | Why |
|---|---|---|
| Owner's screen, Manhattan, parked | 28 ms a frame, all of it graphics card | The game draws 7680x2160 pixels, half as much again as the screen has in each direction |
| The same in flight | median 27 ms, worst 80 to 249 ms | The same, plus streaming |
| 1600x900 | 8 to 16 ms | Waits on the main thread, not on the graphics card |

What an art director would circle, in this order: the aircraft (tubes and flat plates, black in the shade), the city (one wallpaper of square windows on every building, no street level), the clouds (foam with navy holes, combed into fur at sunset), shadows that crush to blue-black, the cockpit (flat slabs, stretched lettering), the hangar (an old mobile game) and menus that read as web forms. The landscapes, Rio and Yosemite above all, are already strong and must lose nothing.

Earlier passes were tuned at 1600x900, by changing constants. This one is judged at 5120x1440 and replaces the systems that are dated.

## 3. Decisions that shape everything

1. **The game stays in the browser, on three.js 0.185.1 and WebGL2.** Unreal 5.9 has had an experimental browser export since 10 December 2026, but only with its mobile renderer, without the features one would want it for, and it would mean rewriting about 240,000 lines. Unity is the same rewrite. three's WebGPU renderer still costs more main-thread time per object than WebGL, and that is our scarcest resource.
2. **Pixels are spent better.** The world is drawn at about two thirds of the screen's resolution and rebuilt to full size from several frames. That pays for everything else in this plan. When the load rises, the drawing resolution gives way for a moment; buildings and trees never do.
3. **Blender makes the art, scripts make the Blender files.** Facades, aircraft, cockpits, the hangar, cars and trees are modelled and baked by our own scripts, so every asset is ours and can be made again.
4. **The city keeps its real footprints and heights and gets new buildings on them.** The mapped outlines are the real city, and whole Blender buildings would be the wrong buildings. What one sees on a building is thrown out: 32 facade families modelled in Blender, real storeys, ground floors, cornices, glass that reflects, roof plant, and famous towers in their true shape.
5. **The aircraft are modelled again.** Nine of thirteen as hero models built from sections and painted per texel; the other four if time allows. An old model goes only when the new one wins in all four review views.
6. **One flight model for all thirteen aircraft**, with real lift, drag and energy, and honest arcade help on top. The handling the owner praised on 22 December is the contract: the same stick gives the same precision.
7. **Truth stays.** Real terrain, real land cover, real weather, real traffic. Nothing is invented that the data does not support.

## 4. The eight areas

| Area | Switch | What the player gets |
|---|---|---|
| **Image** | `FINISH_IMAGE` | A sharp, calm picture at full frame rate. Shade with colour in it instead of navy black. Sun shadows that reach the city. No tunnel vision at the edges of a wide screen. |
| **Sky** | `FINISH_SKY` | Clouds with crowns, creases and burning edges that agree with the sun, clouds one can fly into, one air from the wingtip to the horizon, weather that decides the sky, rain that rushes at you, storms with lightning in the cloud it comes from. |
| **City** | `FINISH_CITY` | Buildings with ground floors, storeys and cornices in their own materials and colours, glass that shows the sky above the roofline and the street below it, lived-in windows at night, roofs with plant and water tanks, the famous towers in their real shape. |
| **Land** | `FINISH_LAND` | Streets with lanes, crossings, pavements and moving traffic, lit at night; sharp ground near the aircraft; crisp shores and quays; a sea with real whitecaps and lakes that are calm; trees that follow the season. |
| **Aircraft** | `FINISH_AIRCRAFT` | New hero models with panels, doors, gear and moving surfaces, painted at 4K; engine flames with shock diamonds, vapour over the wing in a hard pull, a cone at the sound barrier; contrails that spread and break up. |
| **Cockpit** | `FINISH_COCKPIT` | A cabin that belongs to the picture: a sun patch that crosses the panel in a turn, live displays, a sharp head-up display that agrees with the world, hands on the controls, rain and ice on the glass. |
| **Flight** | `FINISH_FLIGHT` | Aircraft with weight and energy; a composed camera that puts the aircraft beside the way ahead instead of in front of it; a film director and replay; rewind instead of a respawn 2 km away; a full sound mix with music; timed lines through eleven real places with medals and one's own ghost. |
| **Screens** | `FINISH_SCREENS` | One amber line that always shows where you are and where you go. A title over the live world, a real hangar that stands at the destination and opens its doors on it, launch in one shot, flight numbers that stay readable over anything, the whole Earth as the map, a camera instead of a photo slider. Everything works with a gamepad. |

Since 24 December, 17:45, six more areas. They took over parts of the lists above that deserve a lead of their own:

| Area | Switch | What the player gets |
|---|---|---|
| **Pace** | `FINISH_PACE` | Steady frames: half the main-thread work, no stall over 50 ms in flight, loading in seconds, half the memory. The picture stays the same to the pixel. |
| **Nature** | `FINISH_NATURE` | Trees one believes at 60 metres, sharp ground with a structure of its own, rock and snow close by, a season that follows the date. |
| **Landmarks** | `FINISH_LANDMARKS` | The famous towers, monuments and bridges of the eleven featured places in their real shape, floodlit at night, to fly under and round. |
| **Effects** | `FINISH_EFFECTS` | Vapour in a hard pull, the cone and flash at Mach 1, flames with shock diamonds, contrails that live, light at night, wakes on water. |
| **Physics** | `FINISH_PHYSICS` | Wind, turbulence, ridges and wakes that are felt; one aircraft from parking to cruise, landing on any runway in free flight; stall, spin and contact that mean something. |
| **Game** | `FINISH_GAME` | Timed lines through real places with medals and one's own ghost, a first minute that hooks, low runs, landings and photographs that count. |

And three more that night, since 19:55:

| Area | Switch | What the player gets |
|---|---|---|
| **Light** | `FINISH_LIGHT` | Sun shadows that stand still from the wingtip to the far hills, light that a street sends back up its walls, shade in the city's own colours. |
| **Homes** | `FINISH_HOMES` | Suburbs of real houses on their real lots: roofs found in the photograph, garages, drives, churches, schools, malls with full car parks, ball courts, Christmas lights in December. |
| **Airports** | `FINISH_AIRPORTS` | One airport out of one plan: terminals with lit halls, jet bridges, airliners at their gates, marked aprons, masts, a control tower, and the lounge to watch it all from. |

Each area is built in three milestones. After each one the game works and is better than before.

| | Milestone 1: visible end to end | Milestone 2: the full design | Milestone 3: polish |
|---|---|---|---|
| Image | Rebuilding over time and flexible resolution, then the new tone and shade light | One shadow map set to 9 km, occlusion, screen reflections, motion blur, less main-thread work | Eye adaptation, photo stills, final tuning on the owner's screen |
| Sky | New clouds at every hour | One air, weather map, inside a cloud, rain and snow, city light on clouds | Storms, high cloud layers, real stars |
| City | New facades on today's shapes, near and far | New shapes: storeys, corners, crowns, roofs, plant, twelve famous towers | Rooms behind glass, more families and towers |
| Land | Streets, pavements, parks and lamps under the city | Sharp photo ground, traffic, shores, new sea, seasons, airports | Tree models, wet streets |
| Aircraft | The new Vector; no aircraft black in the shade | F-35A, Mustang, 747 freighter, Talon, then four more; all effects | The last four, new models in live traffic |
| Cockpit | The cabin inside the picture, the new Vector cockpit and head-up display | Four finished interiors, pilot, glass, rain, ice | All thirteen |
| Flight | The flight core, the camera, input | Director, replay, sound, wind, Lines | Low runs, landings, "Now on Earth" |
| Screens | Title, flight display, pause and settings | Hangar, launch, globe, photo, results | Journal, dossier, final bakes |

## 5. One frame, in order

1. Sun shadows: the aircraft, the cabin, three slices of ground out to 9 km.
2. Cockpit depth, so that the world behind the panel is not shaded for nothing.
3. The world: land, city, trees, water, traffic, at the flexible resolution.
4. Cockpit colour.
5. Occlusion, on indirect light only.
6. Sky, air, clouds and their shadows.
7. Rebuilding to the full size of the screen from this frame and the ones before.
8. Things that must stay sharp: flames, vapour, trails, rings, place names.
9. Canopy glass with reflections and rain.
10. Bloom, exposure, tone.
11. Flight numbers and cockpit symbols, last, at full size.

## 6. Budget at 5120x1440, in flight over Manhattan

| Area | Graphics card, ms | Main thread, ms |
|---|---|---|
| Land | 3.2 | 1.6 |
| City | 2.4 | 1.2 |
| Sky, clouds, weather | 2.2 | 0.3 |
| Image: occlusion, rebuilding, bloom, tone | 2.35 | 0.4 |
| Sun shadows | 1.0 | 0.8 |
| Aircraft, traffic, effects | 0.6 | 0.8 |
| Cockpit (instead of the aircraft outside) | 0.8 | 0.4 |
| Flight, camera, sound, activities | 0 | 0.7 |
| Screens and flight display | 0.2 | 0.6 |
| Renderer and streaming | 0 | 3.0 |
| **Total** | **about 12** | **under 10** |

These are targets. Every milestone is measured with its switch on and off, and the numbers go into the record below.

## 7. How the work runs

- `finish/int` is the integration branch. Each lead builds on `finish/<area>` in its own worktree and owns its folders: `lib/fly/finish/<area>/`, `components/fly/finish/<area>/`, `art/finish/<area>/`, `public/finish/<area>/`, `scripts/finish/verify-<area>*.mjs`.
- `lib/fly/finish-line.js` is the only reader of the switches. An area retires old parts of the game by name in its `replaces.js`; the scene mounts them only while nobody has taken them over.
- What one area gives another is a named module, held by `scripts/verify-finish-line.mjs`.
- A milestone is handed in with frames beside the published game, a film strip and measured cost. It is merged into `finish/int`, built, shot again and judged there; critique goes back to the lead before the next milestone starts.
- Merge order for milestone 1: Image first (everything else is drawn into its frame), then Flight, Sky, Land, City, Aircraft, Cockpit, Screens as they arrive.

Tools, all in `scripts/finish/`:

| Tool | Use |
|---|---|
| `judge.cjs` | builds this worktree, shoots it and sets every frame beside the published game |
| `shoot.cjs` | stills, orbits, cockpit views, film strips with frame times and a pop meter |
| `gpu-passes.cjs`, `cpu-profile.cjs` | cost per pass on the graphics card, cost per function on the main thread |
| `screens.cjs`, `fleet.cjs` | a walk through all screens; all thirteen aircraft |
| `slot.cjs` | one queue for builds, Blender and captures, held back while memory is short |

## 8. What changes for the player

These are deliberate, and the owner should know them before release:

- **Top speed down low falls from 1,458 to about 790 knots** (Mach 1.2). Up high it is Mach 2. Speed is real now: a hard turn costs it.
- **Landmarks stand at their true height.** They were drawn 1.35 times too tall, so the Empire State Building will look smaller. Live traffic far away stands at its true height too.
- **The Vector has a new shape**, 20 by 14 metres, in the same pearl, midnight and copper.
- **Trees follow the calendar.** New York and Ohio are bare in December.
- **The aircraft flies beside the middle of the screen**, so the way ahead is open. A setting brings back the centred view.
- **Hitting something rewinds five seconds** instead of throwing the aircraft 2 km back. Backspace does the same at any time.
- **Contracts, combo, near-miss points, the score and the boost meter are gone from free flight.** Timed lines, medals, landings, low runs, photographs and paints to be won take their place. Old progress is kept on the device; `?flags=-FINISH_GAME` shows the old layer.
- **The weather is the real weather.** On a grey day in Ohio the sky over Powell is grey. The settings offer Fair, Broken deck or Storm instead of Live.
- **New to do:** an aircraft carrier in five waters with catapult and wires, lines over eleven places, Homecoming over Columbus, landings on any runway in free flight, replays and short films with sound, a photo mode that works like a camera.

## 9. Open for the owner

1. **The next release.** This pass went to `main` on 25 December at the owner's word. What comes after it waits for another word.
2. **Music.** The score is made by our own script and judged by numbers only. Somebody has to listen. Until then it plays only during timed runs.
3. **Weather service.** Open-Meteo's free tier is for non-commercial use, and the new sky asks it for more. A paid key can be set on the server.
4. **60 or 120.** Ultra is planned for a steady 60. A choice of 120 at lower drawing resolution can follow.
5. **House footprints.** Homes are found in the aerial photograph, by our own code. An open data source (Overture under ODbL, or Microsoft's footprints under CDLA Permissive 2.0) would fill the places where trees hide the roofs. Nothing of it is in the game.
6. **A damaged object in the local Git repository** (`c588a27a`, the packed `player-meridian-hero-v1.glb`). The file itself is healthy in every worktree. Until the object is repaired nobody should run `git gc` or `git repack` here; a fresh clone should cure it.

## 10. Record

| Date | What | Result |
|---|---|---|
| 24 Dec | Published game measured and photographed; check suite 90 of 90 green | the baseline for every comparison |
| 24 Dec | Shared base: switches, mounts, takeover lists, texture packs, tools, contracts | `27a13082` |
| 24 Dec | Eight designs accepted, milestone 1 started | [docs/finish-line](docs/finish-line) |
| 24 Dec | **Cockpit, milestone 1** merged: the cabin inside the picture, the new Vector cockpit, live displays, a head-up display on the true horizon | `0291762f`. From the seat over Manhattan, 5120x1440: 30.1 to 19.1 ms on the graphics card, one run, part of it from the narrower lens (114 degrees instead of 130). The head-up display's directions match the game's camera to the pixel in three level poses; 200 banked and pitched attitudes are checked by calculation only |
| 24 Dec | **Flight, milestone 1** merged: one flight core for all thirteen aircraft, the chase camera beside the path | `aabe63c1`. Vector: 60 m side-step 2.20 s (published 2.18), wings level 0.48 s after letting go, 0.16 to 0.39 ms of main thread. Nobody had flown it by hand when it was merged |
| 24 Dec | **Aircraft, milestone 1** merged: new Vector, F-35A and Mustang; light on the shaded side of the other ten | `684587ee`. Cost not measured yet, the Mustang seen only in Blender |
| 24 Dec | The owner flew a preview of seven areas (without Image) and asked for six more leads: "Take this to the limit" | 24.9 ms median low over Manhattan at 5120x1440 with other work on the PC |
| 24 Dec | **Land, milestone 1** merged: street widths, lanes, crossings, pavements, park paths, quays, streets lit at night | `97aa79f7`. Manhattan, 5120x1440: 26.2 ms with it, 28.4 without (one reading each). Still open: the sea and its night reflections, moving traffic, trees on mapped lawns |
| 24 Dec | **Image, milestone 1a** merged: a frame of our own in place of the composer. The world is drawn at about 3416x960 and gathered over time into 5120x1440 | `4d52425d`. In motion equal to 1.5x supersampling against a 48-sample reference (32.2 dB to 30.4) at a fifth of its pixels |
| 24 Dec | **Sky, milestone 1** merged: new clouds with a drawn light and shadow, composed arrivals, the air at the aircraft | `85a3ae05`, joint with Image `247fcd85` |
| 24 Dec | **City, milestone 1** merged: eight facade families from Blender, one material from the street to the horizon, glass that mirrors its sky, windows lit building by building | `9b41536c`. Tokyo at dusk still loses to the published game: the low city is one pale carpet |
| 24 Dec | The seven merged areas measured at 5120x1440, parked, per pass | Manhattan from 3,200 ft **6.2 ms** of graphics card (published 27.9), low over the tip 7.3 ms. Main thread 11.6 and 16.4 ms with other work on the PC: it is the limit now. Six wide frames without an error at 16.7 ms. Check suite: 94 files green, six reds explained (one load, four old checks pinned to the old city, one real: buildings could wait for ever for a facade library that was never opened, `13ead78d`) |
| 24 Dec | **Screens, milestone 1** merged: title, flight display, pause, settings, first paint | `8e385cff`. Large calm type and one amber line; at 32:9 the fin still nearly touches the speed figure |
| 24 Dec | **Flight, milestone 2a** merged: the pilot's head, nine shots with a director, six minutes of recording with a replay and a rewind after an impact, sound with distance and direction | `9e40b68b`. 0.27 to 0.29 ms of main thread. The rewind and the sound have been checked in node and in rendered files, not yet in the running game |
| 24 Dec | **Effects, milestone 1** merged: cloud that grows from the wing with load and humidity, the cone at Mach 1, reheat with shock diamonds and heat haze | `328c1e10`. The pull was filmed in the game; Mach 1 and the burner only on the lab page, cost not measured |
| 24 Dec | The owner tested the build of milestone 1 (`8e385cff`) and had no notes | the next one is `b629006b` |
| 24 Dec | **Landmarks, milestone 1** merged: One World Trade Center, the Empire State with its crown lit by date, the Chrysler, Brooklyn Bridge with its necklace, six more towers of New York, the Verrazzano | `66196873`. One draw a place, a 2.3 MB download plus surfaces. Cost not measured yet |
| 24 Dec | **Pace, milestone 1** merged: a draw the renderer knows already sends only what differs; one index of the scene for matrices, culling, shadows and preflight | `ed6de156`. Low over Manhattan, 1600x900, off and on eight times in turns on one page: main thread 17.6 to 12.3 ms in flight, 13.0 to 9.7 parked, frames 18.8 to 13.4 ms apart. 200,000 draws compared with three.js one by one: equal |
| 24 Dec | **Cockpit, milestone 2** merged: the Vector's final cabin, a pilot's hands, a canopy with drops, frost and mist; the F-35A as a draft | `684cdaee`. Open: a stray helmet behind the head-up display at golden hour, figures too pale over bright cloud, 15 s to load |
| 24 Dec | **City, milestone 2, first step** merged: windows by floor, block and use; Midtown 2.8 times as bright as in the published game | `6120b792`. The new building generator (party walls, cornices, setbacks, mansards, tanks) runs on a bench and comes next |
| 24 Dec | **Image, milestone 1b** merged: white-gold clouds, shade that can be read, exposure by hour and view, occlusion of our own; no vignette, no grain | `4ab672e5`. Six passes of the old chain are gone. Not looked at yet: flames and bridge lamps at the new exposure, the lounge, photo mode |
| 24 Dec | The owner asked for three more leads ("improve the visuals"): Light, Homes, Airports. Seventeen in all | switches, mounts and pins `36666793` |
| 24 Dec | **Aircraft, milestone 2, first part** merged: Leviathan and Talon in a new shape, every aircraft at its true height, wings that flex | `5bcb1d82`. Five of thirteen are new |
| 24 Dec | **Nature, milestone 1** merged: 23 modelled trees and 5 stands, the season of the real date, the aerial photo sharp down to z19 | `0b3b0fbe`. Draw lists 0.22 to 0.42 ms. A strip at 60 m over the Smokies had 30 frames over 50 ms on a busy PC: motion is not proven. Bare trees beyond 250 m are too pale |
| 24 Dec | **Sky, milestone 2, steps 1 and 2** merged: one air for land, sea, towers and cloud; a second shape of clouds; the real weather decides the sky | `552d4a38`. Dusk is too much one salmon, clouds at night are pale cut-outs, too few stars: sent back |
| 24 Dec | **Pace, the fault**: with the short way on, ground was drawn with another tile's textures over New York and the sea and park paths were lost. Off from `d0046b56`, found (a mesh without a position was left out) and on again | `18ececa7`. The audit now compares textures and what is left out: 3,356 draws set up twice, 0 faults |
| 24 Dec | The build of `18ececa7` compared with the short way to a draw on and off, 2560x720, five places | the same picture; frames 25 to 16.6 ms and 25 to 8.4 ms apart with other work on the PC. In one run (off) the new landmarks never came and the old cream towers stood there for 70 s: a race, open with Landmarks |
| 24 Dec | **Effects, milestone 2** merged: Mach 1 as a hoop that closes with a snap, fire by the hour, ice trails for the player and the traffic overhead, lamps by candela | `3e6c01c1`. Far traffic stands at its true height now (the toy world lifted it 2.5 times). Cost not measured. The burner still looks like a string of beads, spray is written but switched off |
| 24 Dec | **Game, milestone 1** merged: *Three Bridges*, 22 km down the Hudson, over the Empire State and under two bridges; the first minute; medals, ghosts, results | `e64a8110`. Filmed in the game by a bot: 29 of 29 rings in 63.3 s. 0.06 ms of main thread, four draws. The stripe between the rings is too faint |
| 24 Dec | **Flight, milestone 2b** merged: the sound of others, wheels and water; a score the pilot conducts; a replay as an mp4 with sound, a print-size photo; cameras that see the wall and never film an empty sky | `0a3ac34d`. 0.2 to 0.35 ms of main thread by timers. The music needs the owner's ears |
| 24 Dec | **Physics, milestone 1** merged: living air (ridge lift, wakes, gusts, cloudbase), wheels and struts, landings on any ground, touch and water | `5c3963c6`. From cruise to parking on one aircraft in free flight. Meadow, beach, snow, ditching and spin are proven in node, not filmed yet |
| 24 Dec | **Screens, milestone 2** merged: the hangar stands in the live world, its doors open on the destination, one shot from the floor into the air | `6c24b9bc`. The launch broke in this merge (the burner in the hall calls Effects' fire the old way; a second of haze after the hand-over): being mended |
| 24 Dec | **Land, milestone 2, first step** merged: new sea with filtered waves, the city's lights broken on the river at night, ferries and freighters with wakes | `161df48c`. World pass 3.2 ms against 4.3 with the old water, 5120x1440 |
| 24 Dec | A walk through the whole game as a player goes, real weather, real traffic: 21 steps without a page error | `scripts/finish/tour.cjs`. Found: "Fly now" over Manhattan started inside rain cloud; the airport lounge stood still for up to 3.2 s; one stop of 4.2 s on the title |
| 24 Dec | **Cockpit, milestone 2, second part** merged: the head sits higher, a head-up display one can read, the F-35A's final cabin, five seconds to load instead of fifteen | `finish/cockpit` 96c280db |
| 24 Dec | **City, milestone 2** merged: the building generator is live: party walls, cornices, water tanks, fire escapes, slate and zinc roofs, brownstone rows, far boxes that match | `24ce3e6f`. 1,200 to 1,450 ms of worker time a tile against 1,900 to 2,150. No flight strip yet |
| 24 Dec | **Aircraft, milestone 3, first part** merged: Stratoliner, C-17, Concorde, Skylark; live traffic in 22 new shapes with invented airlines | `fc0d8138`. Nine of thirteen are new. Judged in the lab only |
| 24 Dec | **Landmarks, milestone 2** merged: New York's great bridges and Liberty, Rio, Sydney; landmarks stand from the first picture and failed files are asked for again | `finish/landmarks` 313ceb9c |
| 24 Dec | **Homes, milestone 1** merged: homes stand where the aerial photo shows roofs, in the roof's colour, with drives, walks and lawns; at night windows, porch lamps and Christmas strings until 6 January | `3562fefa`. North of Powell, Ohio, 97 % of the mapped homes are found, 2.2 m off. 0.05 ms of main thread |
| 24 Dec | **Screens**: the launch from the hangar repaired | `b8bae6dd`. Every frame of the second after the hand-over looked at for a jet, the 747, the Mustang and the glider: no foreign picture, the eye never moves more than 0.8 m a frame |
| 24 Dec | **Image, milestone 2** merged: a sun that burns and whose glare fades behind towers and cloud, speed that streaks near by while the aircraft stays crisp, an eye that adapts, stills that gather samples | `fed2d053`. Low over Manhattan, 5120x1440, parked: 7.0 ms of graphics card |
| 24 Dec | First picture of the merged tree: New York's landmark towers floated 300 m up in the air, their first ground came from a coarse tile | cured, `3dabfcbe` |
| 24 Dec | **Airports, milestone 1** merged: graded fields built from the map, markings, approach lamps with their rabbit, terminals with bridges and parked aircraft | `4222d858`. Kennedy in 6.4 s of worker time. At night the halls are still white boxes |
| 24 Dec | **Pace, loading** merged: a light ground program lifts the curtain (4.5 s of linking instead of 27), a registry opens it only on a finished picture | `f89fb620`. Page to finished picture on a busy PC: first visit 42.8 to 29.9 s, second 43.4 to 16.3 s. The goal of 12 s is not reached |
| 24 Dec | **Game, milestone 2** merged: a start below the real clouds, a stripe one can read, a hand-over that does not swing the wings; lines for Rio, Grand Canyon and Yosemite, not filmed yet | `f3e72591` |
| 24 Dec | **Flight, milestone 3** merged: a heavier chase camera that keeps the whole aircraft in the picture, a film that keeps its hero, key hints, pad and joystick | `d1ffbf1a`. Seen first in the merged build: a hard turn over Manhattan, wings streaming, whole in the frame |
| 24 Dec | **Physics, milestone 2** merged: the thirteen flown against published numbers, danger as one number, lift under the clouds one sees, landings on beach, glacier and meadow | `ddfe2a28`. 0.10 to 0.17 ms a frame. Ditching, spin and wake proven in node, not filmed yet |
| 24 Dec | **Nature, milestone 2** merged: bare woods keep their colour with distance, stands by age and ravine, rock with joints and beds, thirty real waterfalls, street trees | `3a922329`. Low over closed forest 16.2 against 7.4 million triangles: to be cut. The Smokies in December are too spotted, granite too cracked |
| 24 Dec | **Screens, milestone 3, first part** merged: a run with its clock, a medal struck from the run itself, the Earth as the curtain of every long way | `0965f7d2`. Seen in the lab, not in the game yet |
| 24 Dec | **Cockpit, milestone 3** merged: final cabins of Vector and F-35A, a moving map of the ground below, a sewn seat, a hand on the gear lever; all thirteen interiors laid out, eleven still in the oven | `f0dd48bb`. Cost not measured |
| 24 Dec | **Homes, milestone 2, first part** merged: a suburb at night with street lamps, porches and Christmas strings; no home inside an airport's fence | `e03a0776`. Main thread 0.04 to 0.055 ms, five draws at night |
| 24 Dec | First look at the merged tree with these six | pictures better than ever, flight slower: a hard turn over Manhattan 100 ms in the median on the busy PC (parked 17). Being traced by area |
| 24 Dec | **City, milestone 4, first part** merged: every mapped tower out to 45 km in one draw, far boxes in the building's own outline, roofs that no longer flip with the region | `726b9273`. In node 0.16 ms a frame; graphics card not measured |
| 24 Dec | **Effects, milestone 3** merged: wing cloud by load, a landing light that shows the asphalt, mist and foam behind a low pass, desert dust | `253c69d2`. Pull 1.41 ms, cruise 0.43 ms at 5120x1440 before the last cuts |
| 24 Dec | **Light, milestone 1** merged: sun and moon shadows of our own: eight nested maps that stand still, one for the aircraft, one for close traffic | `b9a3cb5f`. Low over Manhattan 3.1 instead of 4.4 million triangles, 218 instead of 306 draws; 0.2 ms of main thread |
| 24 Dec | **Landmarks, milestone 3** merged: Columbus with its towers and river bridges, Tokyo, Dubai, Liberty relit | `fb31b3fe`. Three draws a place |
| 24 Dec | **Land, milestone 3, first part** merged: cars that keep their distance and stop at red, cabs, buses, parked cars, pools of lamp light, suburban streets of true width | `ce7f2d07`. Cost not measured yet |
| 24 Dec | **Game, milestone 3** merged: *Homecoming* down the Scioto, into the Horseshoe, last ring over Powell; two lines through Lauterbrunnen | `357f1445`. Flown in node by all thirteen; not filmed yet |
| 24 Dec | **Sky, milestone 3** merged: midnight-blue nights with real stars and a Milky Way, clouds lit by the moon and by the city, a dusk dome, rain, storms with lightning, high clouds | `01db8123`. Its cloud program needs up to 45 s to compile on a first visit: being cured, no build for the owner before that |
| 24 Dec | **Airports, milestone 2** merged: aprons lit by their masts, floors behind the glass, towers, working vehicles; the lounge looks out on the real airport | `f920a0f7`. The lounge took 48.7 s to open on a PC out of memory: open |
| 24 Dec | **Aircraft, milestone 4** merged: all thirteen fly new models; flaps on tracks, reversers, fans that blur; 29 live types loaded when the first of a kind comes near | `89c63ca2`. Rig 0.01 ms, nine draws |
| 24 Dec | The merged tree looked at in twelve places at the date of today, 2560x720 | `n12`: night over Columbus and Manhattan, Yosemite under the Milky Way, Tokyo at dusk, Rio at golden hour hold beside the best. In flight 86 ms in the median on the busy PC, parked 17 |
| 25 Dec | **Physics, milestone 3** merged: touchdowns with weight, a wing that scrapes and flies on, jet blast, more lift under the clouds, a deck at sea proven in node | `c0520394` |
| 25 Dec | **Pace, waiting** merged: no frame waits for the graphics process any more, large programs compile once, ground heights take the quick way again; a check that no program takes long to compile | `6e3277e8`. A flying frame had been two thirds standstill |
| 25 Dec | **Flight, milestone 4** merged: the whole aircraft stays in the picture in a hard turn, the eye drops at touchdown, a thirty-second film cut to the score | `8c3f5d62` |
| 25 Dec | **Light, milestone 2, first part** merged: the shadow lookup compiles in half the time, no shadows of the old place after a jump, the far skyline casts. Light of places is wired in and off | `add4af8a` |
| 25 Dec | **Image, milestone 3, first part** merged: a moonlit country one can read, lamps that keep their light in motion, cars without ghosts, a visit that starts as sharp as the last one ended | `2d97ead7` |
| 25 Dec | **Sky, compile time** cured: the clouds link in 2.4 instead of 45 seconds with the same picture (0.06 of 255 apart); far storm towers without black dots | `72b22919`, `ced0db10` |
| 25 Dec | **Game, milestone 4** merged: five landings on real wheels, *Now on Earth* on the title, lines through Sydney, Dubai and Tokyo | `218a2282` |
| 25 Dec | A second walk through the whole game (`ced0db10`): 21 steps, no error, 2560x720 on a PC with seventeen builders at work | medians of 17 to 100 ms, single stops of 1 to 4 s, the lounge once 12.6 s |
| 25 Dec | **The same build on a quiet PC at 5120x1440**, 69 other programs asleep, real weather and traffic | level flight over Dubai 16.4 ms in the median, 95th percentile 24.9; a hard turn 16.6 and 25.0, worst 58; from the seat 16.6 and 25.1. The published game: 27 and 55 to 60. Entries into a new place still stutter: 12 to 141 frames over 50 ms, part of them behind the curtain |
| 25 Dec | **Landmarks, milestone 4** merged: Columbus after sources, Tokyo and Dubai seen in the game, shadows from a coarse level (Brooklyn Bridge 5.7k instead of 67k triangles) | `686cb39d` |
| 25 Dec | **Nature, milestone 3** merged: low over closed forest 1.96 instead of 16.2 million triangles (7.35 without the pass), light through summer crowns, calm granite, grass that stands up at wheel height | `665b2d47`. December over the Smokies still too spotted |
| 25 Dec | **Screens, milestone 3** merged: the Earth as map, with yesterday's clouds, city lights, the hour and weather of every place and the way there; the same Earth as curtain of every long way; medals of real metal | `a3e9fda8`. Seen in the game: Manhattan to Sydney by typing its name. Photo bar and journal are still the old panels |
| 25 Dec | **Land, milestone 4** merged: surf that runs up wet sand, rock and marsh shores, quays and harbours, trains, people and parasols in summer | `9ac76826`. Interstate 71 at 60 m seen in the game; shores and harbours in the lab only. The ground program compiles a quarter slower: to be cured |
| 25 Dec | **Effects, milestone 4** merged: every effect is drawn once behind the curtain before its first use; torn mist behind low passes, lamps of glass. Touchdowns, sparks, ice and the shock front on water stay off for players until they are seen in the game | `defc266d`. Cruise .02 ms, worst first frame .9 ms (node) |
| 25 Dec | **Flight, milestone 5, first part** merged: the way ahead is the open side of a hard turn, a short film of the flight with titles, more weight in the jets' sound | `ea150da5`. Sound judged by numbers only |
| 25 Dec | **City, milestone 5** merged: Manhattan's skyline from Kennedy and Newark stands on its ground, near and far city of one light (1 % apart in New York, 4 to 7 % in Paris), dark glass that mirrors | `f62b6f37`. Low over the tip 5.5 million triangles a frame |
| 25 Dec | **A fault of the workshop**: from 23:03 to 01:05 a helper kept the graphics process of every capture at idle priority. All frame times of those two hours were far too bad | mended at 01:08 |
| 25 Dec | The same walk after that (`9ac76826` and `ea150da5`, 2560x720, seventeen builders at work): title, flight, map, places, runway, photo | medians 16.7 ms everywhere, 95th percentile 25 to 42, jumps between places peak at 130 to 230 ms instead of 1 to 4 seconds; the title still stops once for 2 to 3 seconds |
| 25 Dec | **Aircraft, milestone 5** merged: new backs and nozzles for the Vector, the F-35A and the Stratoliner, blues that stay blue in a low sun, one set of programs for all thirteen, 26 paints to be won by flying Lines | `c1a71eab`. All thirteen seen in the game before the new backs (107 frames); a change of aircraft no longer keeps the old one's pictures (14 GB after 80 changes, now level). Light from bright land and propeller discs of live traffic stay off until seen |
| 25 Dec | **Image, milestone 4, first part** merged: no more teeth along the aircraft, open woods against the light, calmer greens, a deeper dusk, the rebuild compiles once | `89b8d399` |
| 25 Dec | **Cockpit, milestone 5** merged: head-up figures one can read over cloud, sewn cuffs, a cabin without ghosts in a turn | `11fdecea`. Players see the new cabins of the Vector and the F-35A; Mustang, Talon and Dart are finished and stay off until they have been seen in the game |
| 25 Dec | **Pace, milestone 5** merged: nothing asks the graphics card for an answer in flight, sixty programs fewer, bakes wait for their program, frames are drawn in the refresh that is due | `b80ee3ca`. 5120x1440 on a quiet PC, real weather: level flight every 16.7 ms, 95th percentile 16.8 (published game 27 and 55 to 60); first ten seconds after a jump 95th percentile 25, worst 83 (before: 1,053) |
| 25 Dec | **Physics, milestone 5** merged: an aircraft carrier in five waters, steaming into the wind of the day, with a crew, wires that catch and a catapult that throws | `6cd19fd8`. Seen in the game: a trap with hands off at 3.9 m/s and a shot at golden hour. Cost near New York not measured yet |
| 25 Dec | **Flight, milestone 5, second part** merged: a beginner no longer hops, a climb ends by itself, the first medal stays, the words of the short film stand beside the aircraft | `ca0be2f7`. Found by filming somebody's first minute with a real mouse; the cures were seen in node first |
| 25 Dec | **Sky, milestone 4** merged: moonlit nights with real stars, clouds without square cuts and terraces, soft cloud shadows, bases above the ridges | `77f9dce6`. Seen in the game: Powell under the full moon, Rio, New York, the Smokies. Over a closed deck a third dearer than before: to be cured |
| 25 Dec | **Game, milestones 6 and 7** merged: a light hand on the first lines, medals of enamel that carry the way flown, 26 paints to wear, a result that owns the picture, the first minute once for everybody | `8dfe58bf`, `25ae6e7c`. Seen in the game from start to finish: Three Bridges in 1:10.96, Ace, paint Nightfall on the next flight |
| 25 Dec | **Cockpit, milestone 6** merged: the cabins of the Mustang, the Talon and the Dart | `44d7bf8f`. Seen in the game: Yosemite from the Mustang, Midtown from the Talon |
| 25 Dec | **Light, milestone 3** merged: no moving body in a shadow map that stands still, so the aircraft has one shadow | `3293ef66`. Mirrored neighbours in glass and the contact line are wired and stay off until seen |
| 25 Dec | **Landmarks, milestone 5** merged: Paris with the Eiffel Tower, seven monuments and 27 bridges; levels change without sending anything (worst .07 ms in node); main cables one can hit | `145ad1aa` |
| 25 Dec | **Pace, milestone 6** merged: the hangar opens only on a whole aircraft, a change keeps the old one until the new one is whole | `5c9d25fb`. In the walk of build n24 the aircraft had stood there without its skin |
| 25 Dec | The walk of `6cd19fd8` (21 steps, 2560x720, seventeen builders at work) | no step failed; a hard turn every 16.6 ms, worst 33; Alps and sea at 120 pictures a second; curtains of 6 to 18 s at a jump |
| 25 Dec | First visit, empty cache, new player (`44d7bf8f`, PC full) | title after 29 s |
| 25 Dec | The whole check suite on the merged tree | 124 of 135 passed; six checks followed the old sources and one off switch was broken (`-FINISH_LIGHT`), cured in `1651603b`; three were red from load and pass alone; the ground's program compiles too slowly (39 s, one step over its limit) until Nature's split is merged |
| 25 Dec | A fault two right merges made together: near landmarks the frame ended half way, because the new index lives on the card only and the draw path read its kind elsewhere | found by Homes in the game, cured on both sides in `149a3b52` |
| 25 Dec | **Image, milestone 4, second part** merged: no flash between towers, moonlight without colour, grey mornings that open up, a render scale that only falls where it helps | `c10113cf`. The scale that holds 16.7 ms at 5120x1440 is still to be measured on a quiet PC |
| 25 Dec | **Airports, milestone 4** merged: aircraft that land, dock, are served, are pushed back and leave; glass bridges; the lounge opens in 6.6 s instead of 38 to 48, its room built in a worker, its programs from 106 s of compiling to 12 | `403a0f50`. Seen in the game: the lounge by day and night, Columbus, LaGuardia, Kennedy. The stronger masts stay off until seen |
| 25 Dec | **Effects, milestone 5, first part** merged: the burner as it is. Since 24 December, 22:33 the hot air behind the engines had wiped the flame out in every build | `f2569124`. Seen in the game: three aircraft at night over Columbus, burner on, going out, off |
| 25 Dec | **City** cure merged: no far house stands before its ground is known finely enough (strips of houses had floated over the horizon in Rio and Paris) | `fcf96412`. Held by node checks; not seen in the game yet |
| 25 Dec | **Homes, third hand-in** merged: schools, shops with their signs, full car parks, churches, golf and pitches on their own plans; streets with paints of their own; two Christmas windows in five | `6ff739fb`. Seen in the game: Powell by day, the mall at night. Main thread .06 to .12 ms a frame |
| 25 Dec | **Nature, milestone 5** merged: the ground compiles in 9 s instead of 31, its light form in 2; the sea draws itself; woods and hills have a lit and a shaded side; grass keeps off the paving | `5c9c2684`. Seen: Lauterbrunnen, crops, stubble in snow. The grass at Columbus is not seen in the game yet |
| 25 Dec | **Screens, milestone 6** merged: photo mode as a camera with lens, aperture, focus and hour; the journal as a book of medals and places; the Earth from the hall | `24e3e13b`. Map, results and launches seen in the game, photo mode and journal in the lab only |
| 25 Dec | **Light, milestone 4** merged: shadow maps drawn in parts of about a millisecond, no aircraft in a map that stands still, a line of shade where things stand | `f3b48c9d`. Mirrored neighbours in the glass stay off: they read as a mosaic and cost up to 2 ms |
| 25 Dec | **Land, milestone 5** merged: a far sea without stripes and a sun road with waves in it, steam over cold roofs, goods trains, ponds under the night sky | `cb55c78d`. Seen in the game: New York, Rio, open sea, Columbus |
| 25 Dec | **Flight, milestone 6**, with **Physics**: four cameras for the carrier, her traps in film and replay, landings in wind are offered as films | `f42bb411`. Held by checks and processor pictures; films wait in the queue |
| 25 Dec | **Landmarks, milestone 6** merged: London and San Francisco by day and night, 30 Hudson Yards and the Bank of America Tower, two stadiums, Sydney Tower, Dublin's footbridge | `daa98601`. Seen in the game but for the stadiums, Sydney and Dublin |
| 25 Dec | **Effects, milestone 5** merged: dust, grass and powder at touchdowns, a line of white water under the shock front, the burner orange in cloud | `b9ac7d6f` on `finish/effects`. Vapour .025 ms, flame .06, trails .39 (over budget) at 5120x1440 |
| 25 Dec | **Aircraft, milestone 6** merged: a won paint runs over the hull in flight, live propellers blur into discs, five skins painted again, a change of type keeps its programs | `b8132b84` on `finish/aircraft`. New skins seen in the lab only |
| 25 Dec | **Physics, milestone 6** merged: the carrier stays: within a kilometre of her place after every jump, lit from 6 km, three keys from the sky to the catapult; .3 ms of main thread beside her | `89dc28bc`. Trap by night and shot seen in the game |
| 25 Dec | **Flight, milestone 6, second part** merged: the whole aircraft stays in the picture at the entry of hard turns; replay and short film after every kind of landing | `1ccb45a6`. Node only |
| 25 Dec | **Image, milestone 5** merged: land under a closed deck gets the light the deck really sends; a city's roofs the light it sends back | `e3fecaa2`. Ohio had lain dark brown under white cloud in the walk of n30 |
| 25 Dec | **Airports, milestone 5** merged: airliners at Kennedy's Terminals 7 and 8, LaGuardia, Heathrow, Columbus; aprons of one surface; pools of light under the masts | `2bd58e65`. Lab only |
| 25 Dec | The walk of build n30 (`f42bb411`, 18 steps, clock at Christmas morning, 2560x720, seventeen builders at work) | no step failed; 120 pictures a second in the hangar, in turns and in the seat, 60 over cities; faults: the lounge threw once (cured in `5baeff7d`), Powell without homes 25 s after the jump, the map's first opening stood still for 5.1 s |
| 25 Dec 04:00 | PACE cure `04ab2dfd` | A vertex array that was deleted is never bound again (`bindVertexArray: attempt to use a deleted object` in n30 and n31). Held by verify-pace: 12 worlds of 24 frames, every draw equal |
| 25 Dec 04:00 | COCKPIT M7 `e7b9d373` | The Stratoliner's, the Meridian's and the C-17's flight decks are on: eight cabins of thirteen, all seen in the game. The Dart's mirror shows seat, horizon and tail; head-up figures step aside for each other |
| 25 Dec 04:00 | GAME M7 `74da69b4` | One voice at a time (warning, sentence, place, traffic); a landing on the carrier is worth a medal (wire, middle, sink); a paint about to be won is made ahead. Seen in the HUD lab only |
| 25 Dec 04:00 | CITY M6 `deb27c87` | No house in the air (Paris 2 of 460 boxes over 20 m off when it opens); glass that never burns out; 270 Park in bronze; buffers a megabyte a frame (no gain measurable); smallest facade sheet first |
| 25 Dec 04:01 | LAND M6 `f46fcf5c` | Container ports are ports, paved and full of boxes out to 6.8 km with cranes on every quay; asphalt without a weave, America's darker. Seen in the lab only |
| 25 Dec 04:01 | SKY M5 `7622c44c` | Real clouds rank behind rank to the horizon instead of painted bars; the cloud march in tonight's rain 4.10 to 1.55 ms, fair 2.48 to 1.73, storm 4.43 to 3.05 (lab, 3422x962); the search after a jump spread over frames (60 to 100 ms before, 6.8 now) |
| 25 Dec 04:02 | CITY families `c111224d` | Twenty-three facade families: Rio, Hong Kong, Japan, the Gulf, London and the South each in its own streets, paints and roofs; lit signs in thirty famous streets. Seen in eleven places (city/film5). Midtown at noon as the first place had no windows after 76 s: cured by the packing order, to be proven in the merged build |
| 25 Dec 04:07 | LANDMARKS cure `faf626a0` | Famous facades keep their own sharpness beside CITY's new families; walls go 6 m below the ground; nothing stands twice; no trees under bridge decks |
| 25 Dec 04:10 | IMAGE M5b `c3fe9778` | Under a reported deck the direct sun fell to a sixth at 28 % of all sun heights until the sun moved again: a comparison in the last bit, mended. Paris honey instead of mustard; midnight under the high full moon is night |
| 25 Dec 04:10 | PHYSICS cures `5054e3b0` | Ten real airports in 18 to 32 kt from the side, a beginner with the helper: 84 of 84 without a crash (brakes give way to a sliding tyre, short runways, a hill before the threshold) |
| 25 Dec 04:10 | EFFECTS cures `ff0b06e4` | No clods of earth on the deck at a catapult shot, a third of the pieces in trails, a calmer Mach 1 hoop at night, landing lamps smaller by day, beacons on the hull |
| 25 Dec 04:12 | LIGHT cure `9a10115e` | Dark stripes over far land and sea, a third of a second about once a second in flight, as old as the first milestone: the lookup took the old map for an aircraft. 25 % of the far ground dark before, 0 after |
| 25 Dec 04:15 | HOMES cure `bd1f3f58` | After a jump the workers drop the last place; where the photograph is late homes stand by rule along the streets (1,122 homes in 7.1 s with no page at all); the curtain gives the first kilometre 16 s |
| 25 Dec 04:15 | SCREENS M7 `1025bf99` | Enter takes the picture after a drag (3840x2160 in 3.5 s), the aircraft holds still for the camera, the first map no longer stops the game for 5 s, moonlight on the night Earth, every key does what its screen says |
| 25 Dec 04:21 | PACE cures `e67a20cb` | Uploads that still waited for a sheet already thrown away went into whatever texture was bound (29 refused, one landed in a foreign texture, in the jump away from the title); shadow maps leave out what has left the world; nobody asks for a deleted program for ever |
| 25 Dec 04:29 | FLIGHT cures `df5e3512` | Hands off after a climb the aircraft settles at no less than -1.2 g (it pushed up to -4.2 g for three seconds); speed and height step aside for a wing in a hard turn; films cut neither a tail nor the carrier. The trap from the seat and the first minute seen in the game: ten rings, median 16.7 ms at 5120x1440 |
| 25 Dec 04:33 | SCREENS cures `4a55a770` | The title's menu is white over sea, wood and rock (over Rio four lines had vanished in the water); a worker draws the medal's die: .6 ms in the dearest frame instead of a stop of 667 ms at the finish |
| 25 Dec 04:33 | LIGHT cure `05124960` | Near the ground the first shadow map is 4.5 cm fine (it was 12 by 61): wings and cones before the lounge without steps. Near maps take the height of what really stands there, so suburbs are twice as sharp |
| 25 Dec 04:34 | NATURE cures `bcc5fa47` | No more pale posts at the edges of Ohio's woods; neighbouring terrain tiles meet on one ground (steps of 2.6 m become .3, vendored patch FL-1); the old vegetation streamer rests. Powell on Christmas forenoon seen in the game: nature/g3v |
| 25 Dec 04:35 | GAME cures `fb7510b9` | An invisible wall up to 430 m tall stood over every cabin below a cliff (HOMES asked for the highest point of a whole terrain tile): seven crashes in films over Merced, Lauterbrunnen and Yosemite. Cured by one line, held by verify-game-clear. Seventy-two Falls is no longer flown through milk |
| 25 Dec 04:37 | AIRCRAFT cures `d4c0faaa` | The old hover bob swung the hull by 47 cm while the pilot's eye stood still, so the Mustang lost its nose from the seat: gone on all thirteen. White airliners have grey bellies, doors and dirt |
| 25 Dec 04:41 | Curtain `64527175`, `6faac994` | At noon the title could hang for ever: every frame of the curtain began the search for clouds again. A search that runs is left to end, and after ninety seconds the curtain opens without what has failed for good |
| 25 Dec 04:41 | GAME `8e41dc9a` | An offer says in plain words what begins: "37 rings against the clock", "Land at Kennedy 13L" |
| 25 Dec 04:41 | GitHub's checks `ab8b1bfb` | Its software-drawn smokes play the game from before this pass (all `FINISH_` switches off); the new areas have checks of their own in `verify:beta` |
| 25 Dec 04:44 | Cache `316c125e` | Only images with a content hash in their name are kept by the browser for good, so that a changed picture is seen at once |
| 25 Dec 04:49 | LAND cures `6e8ec855` | Below 70 m the game asked the card what lies under the wheels and stood still for 15 to 61 ms at a time: looked up in memory now. Harbours of cold and muddy coasts are steel instead of turquoise, streets neutral grey in a low sun, no row of posts where a tile's edge stands in the sea, port cranes with box legs |
| 25 Dec 04:49 | NATURE cures `d20d7b99` | Crowns behind a hill keep the sky on their tops, far woods only; a painted lawn in December is dull, not lime |
| 25 Dec 04:49 | COCKPIT cures `5be4c8a1` | Dry glass costs a sixth of what it did; figures fade towards the edge of the glass by the same angle on every screen; holes in two flight decks closed. The Skylark's cabin is baked and stays off until it has been seen in the game |
| 25 Dec 04:49 | AIRPORTS cures `e8613ee7`, on trial | Houses and parked aircraft go to the card a megabyte a frame, collision shapes forty at a time (frames of 10 to 35 ms when Kennedy arrived); every gate has its name; the lounge opens after five seconds on the field, the room, the land and the sky |
| 25 Dec 04:49 | SCREENS cure `2f09df19` | Once the hall's doors stand open it no longer says that it is opening |
| 25 Dec 04:58 | IMAGE governor `aa1b8801` | The drawing scale had stood at .5 with 8 ms of card at 5120x1440, because loading and pictures in which the page stood still counted as load. Now only the card's own time counts: every place begins at .667, and on tonight's times (in node) it stands at .84 after 20 s instead of .5 to .62. Not yet run on the card |
| 25 Dec 05:22 | Streamer cure `d6852120` | A page error every two seconds near airports: the city's memory count read houses that lie on the card only, its streamer stood still and roofs held the curtain for thirty seconds. Found in the walk of n36, held by verify-airports-field |
| 25 Dec 05:04 | PACE cure `55905b19` | Two programs (the vapour march and the flight display) were drawn before they had linked: the stop of two seconds behind the title and of .7 s at "Fly now" |
| 25 Dec 05:20 | SKY cures `1da02695`, `4d680182` | The clouds stand over the land of the place one arrived at, not over whatever lay under the aircraft before; an arrival's sky is sought once |
| 25 Dec 05:20 | LANDMARKS cures `867d7f58`, `b713aeb3` | A place that is left takes its mesh out of the world before its buffers go (forty card errors at every jump away from a city); two towers of Columbus in their true stone |
| 25 Dec 05:20 | LAND cures `7e28df98`, `bc6e90dc` | Quay walls, painted lines and lamps are compiled once instead of twice: 150 ms of the graphics process less over the first harbour |
| 25 Dec 05:20 | GAME cures `184eeeb7`, `1fd190bf` | On to the catapult is a cut; nobody speaks of full power to a glider |
| 25 Dec 05:20 | COCKPIT `5be4c8a1`, `df4b12a1`, `da21511b` | The Skylark's and the Umbra's cabins are baked and lie ready; off until they have been seen in the game |
| 25 Dec 05:30 | The walk of build n37 (`3a623c04`, 2560x720, fifteen builders at work) | No page error. Heap 440 to 760 MB. Wild country 120 pictures a second, cities 40 to 60 on the full PC, curtains 12 to 15 s. Grand Canyon at dawn, Powell, Columbus, Midtown and Rio looked at: whole |
| 25 Dec 05:32 | PACE, the dive `19c3d627` | After a jump the tree of ground tiles is cut at once and only its last zoom is asked for (in node: the street after .25 s instead of 3.9, 167 tiles instead of 220); photographs come over Esri's three host names with a fallback; the colour veil after the curtain lasts two seconds at most instead of 4.5; a ground tile costs the page .4 ms of shader text instead of 1.7. Columbus, New York and Powell seen whole |
| 25 Dec 05:35 | HOMES `52be1e22` | Work of a new tile is spread over frames (worst 2.3 to .7 ms); a house keeps its ground for three seconds; homes by rule give way to those of the photograph only out of sight; a missing photograph no longer greens the roofs. Powell by day and on Christmas night seen in the game; the woods beside homes (`a30f8f51`) only in a drawing |
| 25 Dec 05:38 | Red rock `657b0a88` | The Grand Canyon glowed orange under the moon, because the display takes a warm hue in the dark for lamplight. Rock is grey at night now. Checks pass, not seen yet |
| 25 Dec 05:39 | AIRCRAFT `2e573cf3` | Desert sand throws its light under the hull (seen over Dubai), the sea and snow do not |
| 25 Dec 05:39 | LAND cures `50a197ba` | Ports keep their lamps and their cranes stand where ships lie; all cars share one picture, so their program is compiled once; the curtain counts a street page only until it has been painted once |
| 25 Dec 05:40 | AIRPORTS cures `67a3608f`, `0d1d7d19` | The lounge opens after five seconds on its field and without the stop of .8 s for its glass. In checks only; the film waits in the queue |
| 25 Dec 05:40 | HOMES cures `9d1b20b7`, `20ba5c63` | Leafless woods the map does not know keep their trees; a lawn whose photograph is late is winter grass, not lime. The woods north of Powell seen in the game on n39 |
| 25 Dec 05:41 | PHYSICS cures `f3bfd33e`, `b2763ff6`, `893d732d` | An arrival is held where the flight begins and never under the ground: the unasked climb after "Fly now" is 1 m instead of 171, Denver no longer opens underground (seen on n39), and out of the hall the flight begins where title and curtain have found the place |
| 25 Dec 05:47 | LANDMARKS cures `3d0b9481`, `e7874b14` | The Rainbow Bridge's road broke off in the air 69 m short; the Golden Gate's northern end hung twenty metres over the slope; Williamsburg's ramp had a step. All three reach the land |
| 25 Dec 05:47 | SKY `07f095fa` | The clouds behind the title are sought once, when the land of the place is known. Behind a slow title they had been sought twice, and one saw them jump |
| 25 Dec 05:49 | The table of truth, build n38, quiet PC, 5120x1440 | 60 pictures a second in all six places: Lower Manhattan, Manhattan high, Powell, Columbus airport, Rio, Yosemite. Every picture 16.7 ms in the middle, 25.0 at the 95th percentile (Yosemite 16.8), worst 33 to 42 ms. The published game in the same turns: 33.2, 50.0 and 58.4 over Lower Manhattan, 25.0, 33.4 and 50.0 over Powell. Graphics card 7.8 to 9.7 ms, main thread 7.4 to 12.6. The goal of 22 ms at the 95th percentile is missed by one step of the screen |
| 25 Dec 05:51 | PACE cures `b82d57cb`, `79e822bb` | The curtain no longer waits for the programs of far airports and of live traffic; after a jump it may wait eleven seconds for the far towers, because New York opened without Midtown |
| 25 Dec 05:55 | GAME, every line and landing flown to its end | Fourteen films, no ring missed, no page error; seventeen checks |
| 25 Dec 06:02 | PACE `26817daa` | Loading ahead in a dive stays on: measured on one build, the ground under the nose is two to six zoom levels finer with it. The coarse pictures that made me doubt came from the measuring tool |
| 25 Dec 06:05 | SKY cures `2bcf310d`, `7865454e` | No weave of dots on cloud and rain in a turn; over a city a closed deck stands at 1,000 m at least, so that the player has three thousand feet of clear air under it. Real weather is kept everywhere else |
| 25 Dec 06:09 | Pictures of build n39 (`26817daa`, 5120x1440) | Twelve places looked at, no page error: Powell whole in a hard turn at golden hour, the woods beside homes, the Grand Canyon by night with grey rock, Central Park, Midtown by night, Denver in snow, Polaris, Don Scott Field, San Francisco, a suburb on Christmas night, Brooklyn at sunset. To do: clouds at sunset are one flat peach, mist in valleys glows blue at night, the Bay Bridge has no towers |
| 25 Dec 06:10 | PACE `b9089952` | The list of what is in the world is no longer made anew when something is born: 2.7 ms becomes .9, and the garbage is gone. Held by verify-pace on twelve random worlds |
| 25 Dec 06:12 | EFFECTS, last films | Catapult and burner clean; trails cost under .2 ms with twelve contrails; the fountain of a crash into water stays off, its column burns to flat white |
| 25 Dec 06:14 | LANDMARKS `df24d297`, `aca91914` | MetLife Stadium's field is a field again (houses stood on it); the Maracana's roof and Dublin's footbridge no longer outshine their towns at night |
| 25 Dec 06:15 | COCKPIT `399a6173`, `79d84556` | The Skylark has a cabin of its own, seen in the game; nine of thirteen aircraft now. Rain and wipers at the seat seen in the game. Umbra and Concorde are baked but wait: pieces of their own hulls cross the windows. The head-up display's horizon bars no longer fade in level flight |
| 25 Dec 06:19 | Town names `882f7cc9` | They stand on the treetops instead of half buried in the woods |
| 25 Dec 06:24 | Candidate n40 (`ebfe428c`) to the owner | Flown on localhost:3600. Answer at 06:50: "CONTINUE TO IMPRESS ME". Round two begins: orders for every area, a review of the newest pictures by fresh eyes (28 faults with place and cure, in `.graphics-review/finish/int/tools/findings.py`) |
| 25 Dec 07:04 | HOMES `5b4bb89f` | A photograph that comes late no longer costs Powell its woods; behind the curtain the true homes take the place of those by rule. Not seen in the game yet |
| 25 Dec 07:08 | The open sea `2198c258` | No straight edge any more: opposite the sun the sky's map met itself, and its blurred levels were cut off there. The map is a ring now. Seen on n42 from 60 and 900 m |
| 25 Dec 07:26 | The title `bbbc095d`, `f01d903b` | What a place is known for stands free between the words and the aircraft; the Burj Khalifa, Christ, Tokyo Tower and the harbour bridge stood behind the aircraft before. Held by a check. The title's photographs must be taken again |
| 25 Dec 07:26 | NATURE `6e7fd51d` | At night all unpainted land is grey, as an eye sees it; Rio's steep hills carried orange streaks |
| 25 Dec 07:33 | SCREENS `96f24b1c` | Speed, height and heading share one ink; the units stay; the title says "Fly now in the Vector" and "Take off and land" and names the clouds that are drawn |
| 25 Dec 07:33 | LIGHT `a13cc035` | Wet ground, still off: the ground says again what is paved, the town's height maps are drawn for it. In a trial windows and brake lights stand in the asphalt |
| 25 Dec 07:40 | LANDMARKS `6b75985a` | The Bay Bridge: two suspension bridges with the anchorage between them, the tunnel's mouths, the single white tower, the skyway, the Bay Lights by night. No new draw calls. Seen in the lab |
| 25 Dec 07:50 | NATURE `11f78714` | Rio's hills are dark at night: the satellite's town light no longer runs down hillsides. New York keeps its light. Seen on n42 |
| 25 Dec 07:52 | AIRPORTS `6780bf1f`, `6cb613dc` | Airports in the wet: paving shines, every lamp stands in it as a broken streak; landing at 28L at dusk in rain seen in the game (n46). The A320s at the stands are back (type number 0 was read as none). Up to three airliners wait in line at the runway one lands on, seen in the lab. Open: the concrete before the lounge at KCMH looks like brown rock in early light |
| 25 Dec 07:58 | SKY `ea80df32`, `3c4f17db` | Clouds at a low sun go from white-gold through apricot and rose to mauve; no drawn outlines when the light changes; bases wander and tear, shreds stream past inside a cloud, rain hangs in shafts with clear air between. The second half only seen in the lab |
| 25 Dec 07:58 | COCKPIT `67d51cf5`, `28c1ac5f` | Concorde and Umbra have cabins of their own (eleven of thirteen). Key 5 in the seat of Vector, F-35 and Umbra opens the aircraft: one looks through it at the world. Rain on glass at half the cost |
| 25 Dec 08:05 | FLIGHT `b6a1aaec`, `bd398cf0`, `1295755b` | Hands off, the aircraft climbs over a ridge or a tower or turns away (before, it flew into a canyon wall 25 times in two minutes). A hard turn is heard and narrows the rim of the picture; slider "Load on the pilot". The short film keeps its last picture |
| 25 Dec 08:05 | IMAGE `2d086482`, `9602756a` | At 7 g the city stays whole; towers leave no lines in the sky; the aircraft's edge is the smoothest of the picture. Measured against the true picture: finest detail .52 before, .97 after |
| 25 Dec 08:22 | LANDMARKS `3ecea653`, `39c6486d` | Alcatraz, the Ferry Building with its clocks, two decks with two roads, the Eiffel Tower's searchlights; the Taj Mahal and the Colosseum whole (lab only); Las Vegas baked, off |
| 25 Dec 08:22 | SCREENS `41fb64cd` | Nearby hangs over the land with the real aircraft in it, the page of an aircraft goes to it; the old blue glass is gone there |
| 25 Dec 08:22 | CITY `f53a6074` | Rooms with depth behind near windows, every outline closed, blue on the shaded sides of glass |
| 25 Dec 08:30 | LIGHT `22950744` | New York in the rain stands upside down in its streets (.3 to .5 ms, nothing when dry); panes mirror the real neighbours; street lamps come on with the windows |
| 25 Dec 08:30 | PACE `aac7bc51` | The city in view is built first: far city after a first jump to New York 11 to 15 s instead of 28, 4.7 s on a second visit |
| 25 Dec 08:33 | LAND `c560cd28` | The carpet of lights: every lamp to the horizon one sharp point, one draw, .03 ms of the thread |
| 25 Dec 08:33 | EFFECTS `f459274b`, `dd3462d9` | A hard pull lays a thin torn sheet of cloud on both wings; the cone at Mach 1 is a skirt of gauze |
| 25 Dec 08:42 | Build n47 (`eab5da33`) to the owner | Asked for at 08:24. Walk on an empty browser, PC busy: title 29.5 s, Midtown 16.8, Powell 15.0, both waiting for homes alone at the end; no page error |
| 25 Dec 08:47 | NATURE `ef7e771b` | Powell's bare woods are real trees: see-through pictures of real branches, no dots. Seen in the game |
| 25 Dec 08:47 | HOMES `99f0eb8e` and after | Christmas in Powell: every other home lit, candles, deer, lanterns, the tall tree on the Village Green. Homes open the curtain sooner (not seen yet) |
| 25 Dec 08:55 | AIRCRAFT `c8f2cdf2` | Santa's sleigh. The owner wanted him to fly round the world, always near enough to be hinted at and jumped to. 24 to 26 December he is 3 to 8 nm away wherever one flies; J jumps to him; map, Nearby and journal know him |
| 25 Dec 09:12 | The walk of build n48 (2560x720, an empty browser, cold graphics driver) | No page error. The curtain was down 20.4 s at the title, 10.8 s for Midtown and 7.3 s for Powell (n47 on a busier PC: 29.5, 16.8, 15.0). In flight 8.3 ms a picture over the Alps, 16.6 over Powell, 16.7 to 25 over Midtown. One stop of 5.7 s behind the title's curtain, while it was down |
| 25 Dec 09:17 | Santa in the game (5120x1440) | The hint, J, a rush of golden snow for 4.7 s, and he flies 200 m ahead and waves. Two stops of .11 and .22 s inside the rush |
| 25 Dec 09:30 | To `main` | One commit with the tree of build n48 and this record. CI on `main` was red before this pass and has not been looked at since |

## 11. Where to pick up

**State on 25 December, 09:30.** `main` holds build n48. The local branch `finish/int` holds the same plus the last hand-in of every area: built by nobody yet, seen by nobody in the game. All seventeen leads have committed and stopped. Their notes are in `.graphics-review/finish/<key>/PROGRESS.md` on the owner's PC, the orders of this round in `.graphics-review/finish/audit/_handover/` (`m8-*.md`, `m9-*.md`), the working rules in [docs/finish-line/working-rules.md](docs/finish-line/working-rules.md).

### First: build `finish/int` and look

`npx next build` takes 40 seconds; then `scripts/finish/tour.cjs --cold --why --steps=title,fly,turn,midtown,powell`. What to look at, and how to get rid of it if it is wrong:

| Area | New on `finish/int` | Look at |
|---|---|---|
| Light | The shadow maps know how high the land lies; they were 4 times too coarse in Ohio, 20 times in Denver | Powell, Midtown and Rio at golden hour, before and after: city colours and deep shadows must stay |
| City | Suburbs along bending streets, no block in the water, San Francisco painted, snow on parapets. Times Square and Shibuya screens are off, `?lights=1` shows them | Sydney's shore, San Francisco at golden hour, both squares by night. Its near program compiles in 6.9 s, the limit is 6 |
| Homes | Columbus Zoo in Christmas lights, garlands over Powell's main street, lit homes as points beyond 2 km, snow on roofs | The zoo first: its lead would hold it back until somebody has seen it. Denver's roofs |
| Nature | Litter only under trees, closed forests on mountains. Hoarfrost is off (`frost`) and has not been compiled | Powell's lawns, Central Park's paths, Napali, Rio, Yosemite's firs |
| Land | Less blue in very blue bays, no yachts at lone piers. Ships at quays and crane shadows are off outside review pages | Rio's bay, Newark |
| Effects | Show smoke on key O, off until pressed | A loop with smoke, from behind and from the ground; its cost on the card is not measured |
| Screens | One ink for a column of words, the photograph as a larger print | The title over a bright sky, the white margin of the print |
| Cockpit | A sound for key 5 | Nobody has heard it |
| Airports, Pace, Flight | Nothing one sees: a cure for the brown apron and `ranges.js`, both off; a longer check for hands off | |

Not merged on purpose, never seen in the game: `finish/screens-nearby` (the new Nearby), `finish/image-next` (clean edges for cars and boats, light that flows), `finish/landmarks` (Las Vegas, off).

### Known faults of what is on `main`

- The Swiss Alps on a cloudy day: the title stands 90 m under the cloud base, so the deck cuts every summit along one level line. The cure is planned in the Sky notes, not written.
- Hands off, the airliner and the C-17 can still hit a mountain (Alps, Yosemite); fighters turn away or climb.
- Shores in cloud shadow turn black; cause not found. The apron before the lounge at KCMH looks like brown rock in early light.
- Cars and boats lost their clean edge with the cure for hard turns.
- A first visit still takes 20 to 30 seconds to open, a first jump 7 to 15.
- Ragged roof shadows inland (cured on `finish/int`).
- Not done on this build: a 20 minute memory run, the table of six places on a quiet PC, the title's photographs again.

### Then, one thing an area

Sky: mountains that stand in the cloud. Pace: buffers that go to the card in one piece in every picture (5 to 55 MB). Aircraft: an airliner a hundred metres off the wing with its real registration. Cockpit: the Whisper's cabin (its bake crashed once), key 5 by night. Homes: Powell by day at 200 ft, suburbs of other countries. Flight: hands off over ten places, the first two seconds after "Fly now". Landmarks: Las Vegas, Chicago. Physics and Game have had no second round yet.

### How to work on it

- **This repository is public.** Publish one commit made of the finished tree (`git commit-tree <branch>^{tree} -p main`), not the working history: it weighs 465 MB and its documents have private notes in them. Look for private details before every push.
- `finish/int` has `main` as an ancestor again, so new work goes on there and in the `finish/<key>` branches.
- Never `git gc`, `repack` or `prune` in this clone (section 9, point 6); call git with `-c gc.auto=0 -c maintenance.auto=false`, fetch included.
- One build for all, made by whoever leads; captures queue through `scripts/finish/slot.cjs`.
- Fifteen leads at full effort use about one percent of the weekly allowance in ten minutes. A long conversation costs most: start fresh leads from their notes.
