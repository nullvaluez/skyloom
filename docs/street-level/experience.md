# Experience: from a typed address to the front door

Owner: ARRIVAL. (`FINISH_ARRIVAL`, the fall to Earth while the game loads, is an area of the Finish Line; its drawing is used here.) Walking itself is in [walking.md](walking.md), the look in [look.md](look.md), the editor in [own-home.md](own-home.md).

## Verdict

1. **One field for everything.** Whoever types "Rio" gets Rio, whoever types a street and a number gets the house. Nobody learns a second search.
2. **The way there is the magic.** One move from the sky to the kerb, seven to eight seconds, up to ten where the roofs are high, no loading bar, three calm moments on the way that become longer when something is missing.
3. **Standing there needs no interface.** The first second shows nothing but the place.
4. **Never pretend.** What is measured, what is mapped and what is guessed is one press away, in plain words.
5. The address belongs to the player. It stays on the device.

## Ways in

| From | How | What follows |
|---|---|---|
| The map (M) and the hangar's search | type an address, or `40.14745, -83.0772` | the globe turns there; **Go to the door** · **Fly over it** · Save as home · Back |
| In flight, below 3,000 ft above ground | hold **K** | the camera leans down from the aircraft to the nearest house in view (*look closer*); let go: back; press again: down to the street |
| The hangar | the doors open on the street instead of the apron, when home is the place that was chosen | one walks out |
| Home | first among the player's own places on the map, after "Save as home" | the same as the map |
| Surprise me | a door drawn by lot among all addresses with level 1 data | the same |
| A link | `?at=lat,lon` as today, plus `&street=1` (new in `lib/fly/deep-link.mjs:33`) | behind the first curtain |

`K` is free: nothing in the game listens to it (nor to I, U and Y). `H`, the first idea, cycles the instruments through a listener of its own (`components/fly/finish/screens/FlightWords.jsx:48`), and Y on the gamepad is the next camera (`flight/stick.js:119`): in flight look closer needs another button there. Check again before using it.

### The field

`components/fly/finish/screens/EarthMap.jsx`: the input is at the top of the component's JSX, results come from `rankAtlasEntries(mapPlaces(), query, 40)`, and the last line says "No place of that name. Try a city or an airport code." The hangar has its own field (`lib/fly/finish/screens/use-hangar.js:83`, `searchDestinations`; its rows are drawn in `components/fly/finish/screens/HallWords.jsx:83`). Both get the same addition:

- Places as today, at once. When the text looks like an address (a number and at least one word, or two coordinates) and the player has stopped typing for 0.6 s, `street.find(text)` runs beside it. No request a letter.
- Its rows stand under a thin line: **47 Hall Street, Powell** and in grey "Street level, measured 2018" or "Street level, from the map" or "From the air only".
- Not found: "No house with that number here. The nearest is 45." or "Add the town or the post code." Never an endless circle.
- **The yes.** In countries where a state service must be asked (France, the Netherlands) nothing is sent while one types. A row says **Ask the French address service**, in grey under it "sends this text to data.geopf.fr". Pressing it sends the text once and shows the answer in its place. Nothing else counts as a yes.
- **Which country?** A country or a state named in the text; else the place the globe shows; else the player's last choice. Five digits fit the United States, France and Germany alike: when in doubt both rows stand there.
- Countries without open addresses (United Kingdom, India, most of Africa): "House numbers are not open here. Point at the house." The map goes down to roofs and a pin follows the pointer.

A new kind of place, `home`, in `lib/fly/finish/screens/map-places.js`, beside `groundPlace`: `{ key: 'home:17/x/y', name, kind: 'home', lat, lon, tz, sure }`. The key holds the square, never the address, and the map must not write its name into the journal: `EarthMap.jsx:117` does that today for every kind but `ground`. `startOf(place)` for it begins 3 km away, at 1,000 ft above ground, with the sun behind and the house straight ahead: that is **Fly over it**.

## The way down

The idea is known from Grand Theft Auto V: the camera rises in steps, crosses the city and comes down in steps, and each step hides loading. Our own way is one unbroken move with three **breaths**, moments in which it hardly moves.

| Second | Height | What one sees | What must be ready |
|---|---|---|---|
| 0 | cockpit or map | the aircraft banks as if into a circle; as soon as it is out of the picture it is held, 600 m above the house | the square is asked for the moment the row is chosen, not when "Go" is pressed |
| 0 to 1.1 | up | the picture lifts off, sound becomes thin | |
| 1.1 to 2.6 | over the Earth | the globe turns (only when it is farther than 20 km; else straight on) | the picture of every long way: `FINISH_ARRIVAL.jump` once it has been judged, until then `screens/passage.js` |
| 2.6 to 3.4 | **breath at 12 km** | the town, its river, its roads | the photograph to zoom 14 |
| to 4.8 | **breath at 900 m** | the quarter, roofs and trees | terrain, homes, `street.json` of nine squares |
| to 6.0 | **breath just above the roofs**, 6 m over the ridge: 15 m in Ohio, 23 m in Alsace | the street, already with its real roofs | geometry of the middle square, ground, trees; the light, or it waits here |
| to 8.0; to 10 in Alsace, where it is 21 m down | kerb | the camera swings round the house, slows down and stands at eye height on the pavement, a little to the sunny side | light, sun maps, near ground, the parts of the house |
| + 0.8 | | the number is seen last: letter box or door | |

- The curve is one curve: no stop and go, no change of direction faster than 40° a second; after the last breath at most 16 m/s, in the last two metres under 3. Heights fall by the logarithm. The lens closes from 60° to 42° on the way, so that the house has weight at the end.
- A breath lasts 0.6 to 0.8 s when all is ready and as long as needed when not, in a slow drift like a held breath, never still. After 6 s one line of words: "Measuring the roofs from the scan of 2018" (true, from `street.progress`). After 25 s: go on with what there is, the rest fades in while one looks from above the roofs, and only then down.
- What comes later must not pop: the kerb is entered only with the middle square whole. The eight squares round it may still show the homes of today and change by a fade.
- **Where one stands**: on the pavement or at the kerb in front of the front wall, up to 15 m from it and never on the carriageway (in the Ohio square the kerb is 11 to 12 m away), 20 to 35° to the side where the sun comes from, nothing in the line to the door within 5 m, the number visible (`houses.md`, step 6). In a narrow lane as far as the lane allows, at least 4 m.
- **Reduced motion** (`readReducedMotion` in `lib/fly/immersive.js`): three still pictures that pass over into each other in 0.6 s each.
- Sound: wind and engine fade in the first second, the place fades in from 60 m, last come one's own steps.
- Same way for "look closer", which ends at the breath above the roofs or lower.

**How it hangs in the game**: the lounge is the pattern. The flight is held (`stores/fly-store.js`: `airportWatch` pauses it, `components/fly/FlyScene.jsx:2201`), the camera gets a new owner in `cameraOwner()` (`lib/fly/camera-mode.js`), and the held aircraft is moved to 600 m above the house so that all streaming follows.

`runtime.warpToGeo` does that, but not yet as we need it. Every warp drops a curtain over the picture, all kinds but `golden` (`components/fly/FlyScene.jsx:1499`, `components/fly/hud/WarpFlash.jsx:70`); it refuses on the ground or under a menu without `stage: true`; it lets go of the autopilot and sets cruise speed (`FlyScene.jsx:1440`). So: a kind without a curtain in both files, and height, speed, course and autopilot kept for the way back. Whether a square stands we ask ourselves, at each breath: `runtime.arrivals` is asked only by that curtain (`lib/fly/world-readiness.js:92`). Details in [architecture.md](architecture.md).

## On the street

**First second**: nothing. Then, low on the left, for four seconds: the street and the number, under it the time and the sky there ("14:20, low sun, 4°"), as places are named today. Hints come one at a time, drawn by our own page part: `runtime.prompts` shows only in the flight view together with its instruments (`components/fly/finish/screens/HudRig.jsx:29`).

| Key | Gamepad | |
|---|---|---|
| W A S D, mouse | left and right stick | walk and look |
| Shift | left stick pressed | faster |
| K | Y | look closer from above, K again: back to one's feet |
| Tab, held | View | what is known about this house |
| E | A | open the editor, when this house is home |
| P | | a picture, with attribution as always. A shutter of our own (`renderStill`, `image/still.js:30`, with `creditLine`, `flight/credit-line.js:5`): photo mode orbits the aircraft |
| Escape | B | leave |

**Look closer** (K): the eye rises in 1.2 s to 9.5 m, 26 m away, and goes round the house or the thing one looked at. Mouse turns, wheel comes closer to 4 m or goes to 60 m. It never flies through trees or walls. This is also the way to look at landmarks.

**What is known** (Tab, held): a quiet list over the darkened edge of the picture, and in the picture the measured lines light up for as long as the key is held: roof edges in one colour, outline in another, guessed parts dotted.

> **Measured** · roof, height, ground, trees: laser scan of 2018 (USGS)
> **From the map** · outline, street, number: Overture Maps, National Address Database
> **Guessed** · windows, doors, colours, garden, everything inside
> *Not right? E makes it yours.* · *Hide this house*

Level 2: "Roof guessed from typical houses here." Level 3: no number shown. Level 4: "Nothing is known about this street yet. What you see is the photograph."

**A person's own street is personal.** Nothing is written about who lives there. No price, no year of sale, no score.

## Leaving

Escape: the eye rises, the street becomes roofs, the roofs a town, and one sits in the cockpit again, on a level course at the height and speed one had, with the house below. If one came from the map without a flight: **Fly from here** (begins 3 km out, toward the house) · **Another place** · **Back**.

**Homecoming**: the first "Fly over it" to a saved home gets one small present, once: the porch light of that house is on, seen from 1,000 ft in the evening, or a flag by day. No text says so.

## Landmarks and other places

The same two views, walking and looking closer, serve monuments, squares and airports' surroundings. Whether today's landmarks stand being looked at from 1.65 m is not known. JUDGE takes ten of them with the view `kerb` before anything is promised. Squares with level 1 data get their real houses, whatever stands on them.

## Files

`lib/fly/finish/street/arrival/`: `find.js` (what to ask when), `way.js` (the curve, pure), `stand.js` (where one stands, pure), `gate.js` (what must be ready). `components/fly/finish/street/`: `Address.jsx` (the rows in both fields), `StreetWords.jsx` (name, hints, known), `mounts.jsx`. The words lie in one file, `words.js`.

## Milestones

1. Search in the map with the prototype squares and the finder; "Go to the door" as a plain cut. As early as possible in phase 2, so that everybody can go there.
2. The way down with breaths, both directions → Gate 3.
3. Look closer from flight; what is known; home; hangar doors → Gate 3.
4. Pin, surprise me, links, gamepad, reduced motion.

## How we will know

- `verify-street-arrival.mjs`: the curve has no jump in speed or direction and never goes below ground or through a roof (1,000 random houses); the stand point sees the number; the text rows for 30 inputs; no request before consent; nothing typed in the store, the log, the address bar or analytics.
- `pace-street.cjs` (as the other `pace-*.cjs`): time from Enter to standing, first and second visit, over 20 places; no picture over 50 ms after the last breath; targets 8 s for a kept square, 15 s for a new one on a 100 Mbit line. *Not measured yet. Known so far: finding 0.8 to 2.5 s, map 1 s, scan 3 to 4 s, measuring 3 to 9 s in Python.*
- Film of ten arrivals, watched by JUDGE.

## Risks

| Risk | Answer |
|---|---|
| Fast descent makes people sick | speed limits above, horizon level, reduced motion |
| The wait kills the magic | ask early, breaths, keep every square ever seen, prefetch home and favourites |
| Somebody finds nothing at their address | say why in one sentence, offer the pin, show the homes of today |
| The camera ends inside a hedge | the check, and three other places to stand |
