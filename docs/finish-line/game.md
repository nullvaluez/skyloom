# GAME: what there is to do, and why one comes back

Switch `FINISH_GAME`. Code `lib/fly/finish/game/`, `components/fly/finish/game/`, course sources and builder `art/finish/game/`. Written 24 December, 18:00. Numbers marked *measured* come from a script; the rest are targets.

**Verdict.** The game has eight things to do and not one that begins, gets harder and ends. No clock, no rival, no reason for a second try. The flight is new since today and pays every mistake in speed, which is all a race needs. So I build one thing, properly: **a Line**. Everything else either feeds it or goes quiet.

## 1. What the player sees today
- After "Fly here" one hangs at 350 kt in front of a skyline and nothing asks anything. The lesson says "Bank 20 degrees", "Climb 500 feet".
- Scenic flights: gold ellipses 306 m in radius painted on the display. One cannot miss them; the reward is a percentage.
- Contracts, dailies, combo, near-miss points, session score, badges, journeys, nearby invitations: eight cards, eight stores, none in the first minute, none with a time to beat.
- After ten minutes one has seen the place. Nothing says what a good flight would be.

## 2. The idea in one paragraph
**A place is a race track, and the track is a song.** One amber line runs through real water, streets and rock. Rings stand on it where a good pilot would be on the beat; every ring plays the next note of the place's own tune, so a clean run at gold speed *sounds* right and one hears a mistake before one sees it. The centre of a ring gives a breath of speed. Beside you flies a white glider: the medal you have not got yet, or yourself on your best day. At the end a time, a medal, and Enter: again, before the thought is finished.

## 3. A Line, exactly
- **Rings.** Circles of 45 to 60 m radius for jets, x 0.8 light, x 1.5 heavy; under bridges a flat ellipse of light between water and deck. 20 to 28 a course, 2.2 to 3 s apart at gold speed. Next ring bright, the two after it dim. A hoop is at least 1.6 pixels wide at any distance, so it reads at 2.5 km and never crawls.
- **The line** fades in 60 m ahead of the aircraft and out at 2.5 km. **Solid: full power. Broken into dashes: ease off for the bend.** It is the only driving hint, and nobody has to be told.
- **Hit.** At 250 m/s the ring is behind the eye 0.1 s after the wing, so the joy must be elsewhere: the note; a pulse of light that runs *ahead* along the line and lights the next ring (it pulls the eye where it must go); a warm sheen over the hull; +4 % of speed from the centre, +1.5 % from the rim, over 0.35 s; the split in the middle of the picture for 1.2 s.
- **Miss.** The hoop turns grey, the note is missing, +2 s. The run goes on. More than three misses: no medal. Fly away for 4 s and the line lets you go without a word.
- **Hitting something** in a run puts you back at the last ring at its speed; the clock keeps running (FLIGHT's rewind takes this over when it is there).
- **Clock** in simulated time, crossings solved inside the step: the same flight gives the same time at 30 and 144 frames a second.
- **Medals** per aircraft, not per class: a bot flies every course in each of the thirteen. Its time is **ace**; gold 1.06, silver 1.16, bronze 1.35. Slow aircraft fly a marked part of the same line, heavies their own.
- **Ghost.** Before the first medal: the pace of the next medal. After that: your best run, recorded at 10 Hz (about 8 kB).
- **Again**: Backspace at any time, Enter on the result, View or A on a pad. A cut in one frame, 2 s of rolling start, the clock starts at the first ring.
- **Starting**: fly through the start ring, which hangs quietly in the world, or press Enter on the one prompt.

## 4. The first Line: *Three Bridges*, Manhattan (22 km, about 75 s in the Vector)
| Leg | Where | What one feels |
|---|---|---|
| Harbour | from the south past Liberty, 140 m off her torch at her own height | hello |
| Hudson | low over the water, 45 m, past the World Trade Center and the piers, burner lit | breathe, and grow faster |
| The needle | hard right over 47th Street, climbing to 330 m, between One Vanderbilt and 270 Park, the Chrysler's crown at eye level 200 m to the right | the surprise |
| The drop | right and down, 300 m in 8 s, onto the East River | stomach |
| Three bridges | Williamsburg, a bend, then Manhattan and Brooklyn two seconds apart, all under the deck at 20 m | the shout |
| Finish | pull up into the last ring over the harbour, Liberty and the low sun ahead | the picture one keeps |

Start and finish are 4 km apart, so "again" needs no loading.
Heavies fly the **Hudson line** instead: under the Verrazzano, past Liberty, straight up the river, under the George Washington Bridge.

**The other ten**, each with its beginning, surprise and finish: Grand Canyon *Granite Gorge* (off the rim, 1,400 m down, out over the edge). Lauterbrunnen *Seventy-two* (waterfalls left and right, then the wall of the Jungfrau). Rio *Round the Sugarloaf* (under the cable car, past Christ's face, along Copacabana). Tokyo *Rainbow to Skytree*. Yosemite *Merced line* (built as a prototype). Sydney *Heads to the Bridge* (from the open sea, round the Opera House, under the arch). Dubai *Creek to the Palm* (a full turn round the Burj). Nāpali *Folded cliffs*. Geiranger *Seven Sisters*. Columbus *Circuit*.

## 5. The first minute
Condition: a pilot without a save, "Fly now" on the title, any place.
| s | |
|---|---|
| 0 | The aircraft is already flying. The words leave, it is yours. |
| 1.5 | An amber line grows out of the nose and bends to the place's **heart**: Liberty, Christ, El Capitan. It is laid at this moment from where you are. Prompt: "Follow the line". No other word is on the screen. |
| 4 | First ring, dead ahead: it cannot be missed. First note. |
| 8 to 30 | Five rings, a soft turn, a dip, a rise. A quiet hand helps the stick towards the line, less with every ring. The fourth ring lights the burner by itself: the world stretches. |
| 34 | The last ring, 60 m beside the heart. |
| 34 to 42 | The aircraft flies on alone and the camera swings round its nose, the place behind it. Time, medal. |
| 42 | "Again" or simply take the stick. The prompt then names the real Line of the place, once. |

Somebody who does nothing at all still arrives: the line is laid through where the aircraft goes anyway, and the hand flies it.

## 6. Minute ten, hour ten
- **Low run** (M2): the same corridor without rings. Points for the metres flown low, close and fast, growing the longer one holds it, lost on a climb. The number stands beside the height, where the eye already is.
- **Your own river** (M3): the builder that lays the first minute can lay a Line anywhere on Earth from the ground that is loaded. "Lay a line here" over one's home town, with a time to beat, the same for everybody at that place.
- **Now on Earth** (M3): `nowOnEarth()` reads the real sun and weather of the eleven places: golden hour in Rio with 14 minutes left, snow in Lauterbrunnen. Three rows on the title and globe, different every evening.
- **Landing, photo, alongside** (M3): the same session, the same result, the same four medals: a landing in the real wind (PHYSICS), a photograph by what is in it, a minute held beside a real airliner.
- **Rewards**: medals light a place on the globe, their sum opens liveries and trail colours. No aircraft is ever locked.

## 7. Quiet by default
Contracts, dailies, combo, near-miss points, session score and boost meter no longer mount. In free flight there is one faint start ring in the world and one sentence, once per place and visit, eight seconds long. Esc or flying on dismisses it. A setting "Lines: off" removes both.

## 8. Files
- `line.js` a course as a curve: position, direction, bend and ring frames by distance. `lay.js` rough points to a flyable line over real ground (builder, first minute, own river).
- `run.js` the rules: crossing, misses, splits, medals; pure, no three, no window. `pilot.js` the hand that flies a line: bot, helper, closing shot. `ghost.js`, `records.js` (`fly-flight-runs-v1`, validator, in `save-backup.mjs`).
- `catalog.js`, `courses/*.json` (4 to 6 kB each, loaded with the place). `service.js` = `runtime.finishGame { input, frame }` and `runtime.run`. `cues.js` the notes.
- `components/fly/finish/game/`: `LineMarks.jsx` (rings, line, ghost, trail: four draws through `toNative`), `RunWords.jsx` (clock, ticks, split, through `runtime.hud` when SCREENS is there, plain text until then), `ResultCard.jsx` (until `runtime.showResult` exists).
- `art/finish/game/`: `courses/*.mjs` (rough points and the story), `survey.js` (ground and roofs out of the running game), `build-courses.mjs`. Gate `scripts/finish/verify-game.mjs`.
- `replaces.js`: `Contracts`, `JuiceHud`, `JuiceSystems`.

## 9. Seams and wishes
- `FlyScene.jsx`, after `runtime.finishFlight?.input(...)`: `runtime.finishGame?.input(cmd, { dt, paused, controlsBlocked, flyState });`. A contact goes through `runtime.finishFlight.impact`, which I wrap.
- LANDMARKS: free height under the deck as in life: Brooklyn, Manhattan, Williamsburg 41 m, Verrazzano 69 m, George Washington 65 m, Sydney 49 m, Rainbow 52 m; nothing solid between deck and water but the towers.
- FLIGHT: `runtime.director.beat('finish')` for the closing shot, and rewind that leaves a run running. PHYSICS: `flight.push(dv, sec)` for the breath, and calm air while `runtime.run.state === 'running'`. SCREENS: `showResult`, and the sentence of the old lesson not beside mine. AIRCRAFT: one uniform for a warm sheen along the hull.

## 10. Cost
In a run: 0.06 ms main thread (one sweep test, one ghost sample, uniforms), four draws, about 9,000 triangles, under 0.1 ms of the graphics card. Nothing otherwise but one ring near a start.

## 11. Milestones
1. **Three Bridges and the first minute, end to end.** Rings, line, notes, split, ghost, medal, again; saves; the hand; the first minute in any place, with a heart for each of the eleven.
2. **The other ten**, proven in all thirteen aircraft; low runs; results on SCREENS's screen; heavies' own lines.
3. **Depth**: landing, photo and alongside joined, Now on Earth, your own river, rewards.

## 12. How I will know it worked
- Node gate: every course flown by the bot in every aircraft it is offered to, no ring missed, never lower than 12 m over water and 25 m over ground or roof; medals ordered; the same script at 30, 60 and 144 Hz gives the same time within 5 ms; ghost and save survive a round trip and a damaged save.
- In the running game: the bot's film of the whole line without a touch; start to first ring under 3 s, Backspace to flying under 0.2 s; first minute from the title to the medal under 60 s with a hands-off player.
- By eye: next ring found within a quarter of a second in every frame of the film, against white cloud, night city and low sun; the picture is never fuller than one line, one ring, one number.
- And the real test: after watching the film, do I want to try it?
