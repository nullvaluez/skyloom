# Requirements: what the street has to fulfil

Kept by the integrator. The other documents say *how*, this one says *what*: numbered, with a limit and a proof, so that somebody who has built none of it can test it. Written on 27 December 2026 for the owner, for the session that works on the Finish Line, and for the team that will build this. **Nothing of it is built into the game yet.**

**See it first.** Open [demo/street-test.html](demo/street-test.html) by a double click in Chrome or Edge, on the computer with the graphics card. Click, then mouse and W A S D. One invented house, drawn live, no game around it. The line at the bottom says how many milliseconds a picture takes: that is the first number this pass needs (PERF-26). Is the file missing here? [README.md](README.md) says where it is.

## In one minute

1. **Speed first.** The street may cost the flight nothing, and on foot it has a budget in milliseconds and megabytes from the first day. A part that is over its share is not finished, however beautiful.
2. **The order.** The owner assumes that the game becomes a desktop program before this heavy pass begins. The [roadmap](#roadmap) below is written for that order; without the program every requirement except the group DESK still holds.
3. **Nothing is made by hand for one address.** Every house comes from the same builder: what has been measured there, a style book of the region, and a seed that belongs to this house alone. That is how it works for the whole world.
4. **Every house is its own, and a number is true or absent.**
5. **One house front first**, judged by the owner on their own screen, then a street, then the way down, then the world.
6. **Not known yet**: the frame time on a real graphics card, calm in motion, the look inside the game's own pipeline, a whole street, light traced on a card. What was tried, on few examples: [evidence.md](evidence.md).

## How to read this

- A number (PERF-7) never changes its meaning and is never given to something else.
- *Must*, unless the line says **should** (left out only with a reason in the record) or **could**.
- **Gate**: the first moment at which it has to hold; from then on it always holds. `F` is the end of phase 0, 0 to 5 are the owner's gates ([work-plan.md](work-plan.md)).
- What has to hold newly at one gate, here Gate 1: `grep -E '^\| [A-Z]+-[0-9]+ \|.*\| 1[^|]*\| [^|]*\|$' docs/street-level/requirements.md`
- All limits are **targets**. Where something has been *measured*, *tried* or *read*, the line says so.
- Each lead needs: this page, [Performance](#performance), the own group, and [Privacy and licences](#privacy-and-licences).
- Limits of speed, look, privacy and the group OFF are changed only by the owner; all others by the integrator, with one line of reason beside the number.

| Group | About | Lead | Design |
|---|---|---|---|
| PERF | speed, memory, what is cut first | all | [renderer.md](renderer.md), [architecture.md](architecture.md) |
| DESK | the program | DESKTOP | [desktop.md](desktop.md) |
| SCALE, FIND | any address, finding it | SURVEY, ARRIVAL | [data.md](data.md), [experience.md](experience.md) |
| NUM | its number | SURVEY, HOUSES, GROUND | [data.md](data.md), [houses.md](houses.md), [ground.md](ground.md) |
| HOUSE, STYLE | each house its own, as they are built there | HOUSES | [houses.md](houses.md), [style-books.md](style-books.md) |
| LOOK | light, glass, surfaces, calm | LOOK | [renderer.md](renderer.md), [look.md](look.md) |
| GROUND | street, lawn, trees, things | GROUND | [ground.md](ground.md) |
| WAY, WALK, EAR | down from the sky, on foot, what one hears | ARRIVAL, WALK | [experience.md](experience.md), [walking.md](walking.md) |
| HOME | a typical house becomes mine | OWN HOME | [own-home.md](own-home.md) |
| SAFE, ACC, OFF | privacy and licences, access, the old game | all | [data.md](data.md), [checks.md](checks.md) |

## Performance

*Known today.* In flight the game needs 15.1 ms of the main thread over Columbus and 18.9 over Midtown (*measured* by the Finish Line on 26 December, build n96, 5120x1440, quiet PC): 58.7 and 47 pictures a second. The street's proof has run on no graphics card at all.

**At which size.** At 5120x1440 the game draws 3,413x960 and rebuilds the full picture from it and the pictures before (`lib/fly/finish/image/scale.js:30`; *read*). Every limit for the card below is meant at this size, on the bench too, and the number at full size is written beside it: that is 2.25 times the pixels. Full detail comes from standing still (LOOK-9), and by itself while the card has room, as today.

### The flight stays as fast as it is

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-1 | Switch off: no byte, no file, no shader and no millisecond more than before | F | `verify-street-off`; for the milliseconds `pace.cjs cost`, this build and the one before |
| PERF-2 | Switch on, nobody has asked for a street: no file, worker, shader program or texture of the street is loaded, the first load grows by 0 bytes, and the same flight differs by at most 0.2 ms on card and main thread | 2 | `verify-street-off`; main thread `pace.cjs cost --arms=now,-FINISH_STREET --size=wide`; card `gpu-passes.cjs` at one held pose. `tour.cjs` times whole pictures and cannot see 0.2 ms |
| PERF-3 | While a square is fetched and built during a flight: at most 0.5 ms of the main thread a picture on average, no task of the street above 4 ms, uploads of at most 1 MB a picture. The same limit on foot; on the way down 4 MB a picture, because it hardly moves there | 3 | `cpu-profile.cjs` |
| PERF-4 | Five seconds after leaving, the flight is as fast as before one came, within 0.3 ms | 3 | `pace-street.cjs` |

### On foot

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-5 | Owner's PC (RTX 5080), 5120x1440, Ultra, production build: half of the pictures within 16.7 ms, 95 of 100 within 20 ms, none above 50 ms. A minute each of standing, walking at 1.4 m/s, turning at 90° a second | 2 | `pace-street.cjs walk` (step F7; `shoot.cjs --perf` times only 90 pictures of a held pose) |
| PERF-6 | One house front on the bench: at most 8 ms on the card | 1 | `__streetBench.frameTimes()` |
| PERF-7 | The whole picture: at most 12.7 ms on the card, 2 more while light is traced, and at most 9 ms on the main thread, by the shares below | 2 | `gpu-passes.cjs`, `cpu-profile.cjs` |
| PERF-8 | **What nobody sees rests.** Everything that only serves the flight takes at most 1.5 ms of the main thread together while one is on foot: what the shares below leave for it, *nobody has measured it*. Step F8 of the [work plan](work-plan.md#phase-0-foundations) finds out what may rest | 2 | profile, part by part |
| PERF-9 | At most 400 draw calls a picture for the whole street, sun maps and mirror included. At most 6 million triangles in the picture, 10 with sun maps and mirror (*calculated*; the proof draws 19.6, with nothing left out) | 2 | triangles by `verify-street-budget` in Node, draw calls in the page by `shoot.cjs` |
| PERF-10 | The lawn: at most 1.5 ms on the card. It is measured before anything is built on it | 1 | bench, lawn on and off |
| PERF-11 | At most 12 new shader programs. All are linked on the way down, by a prewarm of the street's own: none at the game's start (PERF-2), none while somebody walks | 2 | program list at the start, on arrival and after ten minutes |
| PERF-12 | At most 900 MB on the card and 400 MB beside it on top of the game, workers included. After ten visits there and back both fall again, and the tenth holds no more than the second | 2 with the two test squares, 3 with ten different ones | `soak.cjs`, taught the squares, for the page's memory; `tour.cjs --card` for the card's |
| PERF-13 | **Should.** The street's own code leaves no rubbish: standing and walking allocate nothing in a picture | 2 | heap profile over a minute |

**Shares.** Whoever needs more finds somebody who gives it, or the integrator writes the exception into the record.

| Part | Lead | Card, ms | Main thread, ms | On the card, MB |
|---|---|---|---|---|
| Houses, parts, glass, rooms | HOUSES | 2.8 | 0.8 | 200 |
| Ground, lawn, leaves, trees, things | GROUND | 2.6 | 0.6 | 200 |
| Two fine sun maps | LOOK | 1.4 | 0.6 | 0, the layers exist |
| Mirror | LOOK | 0.8 | 0.4 | 25 |
| Stored light | LOOK | in the parts | 0.2 | 90 |
| Surfaces, eight to twelve at a time, twenty at most | LOOK | in the parts | 0 | 320 |
| Walking, sound, words | WALK, ARRIVAL | 0.1 | 0.8 | 0 |
| Town, land, sky and image: the game behind the street | integrator | 4.95 | 2.3 | 0 |
| The renderer itself: sorting, matrices, handing over the draw calls | integrator | in the parts | 1.5 | 0 |
| What still runs of the flight: streaming, weather, traffic overhead (PERF-8) | integrator | 0 | 1.5 | 0 |
| Kept free | | | | 65 |
| **Together** | | **12.65** | **8.7** | **900** |

### Building it

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-14 | A near house in at most 60 ms in one worker, a square of 41 houses in at most 1.5 s with four | 2 | `verify-street-houses` |
| PERF-15 | At most four workers for the street, begun when a street is asked for, ended 30 s after one has left. **Before the second one starts, somebody has measured what one holds in memory**: on 26 December a page with ten city workers was gone on a PC short of memory | 1 | the number in the record |
| PERF-16 | **Light.** One lot needs at most 10 s of the card's own time (*estimate; 507 s measured on four processor threads*). At 2 ms a picture that would be 83 s of waiting, so it comes in two steps. **First light**: an eighth of the rays, smoothed, at most 1.3 s of the card, in slices of up to 8 ms a picture during the breaths of the way down: there after some 3 s. **The rest** in slices of at most 2 ms a picture while one walks: there after some 75 s, faded in over two to four seconds each time the rays have doubled. It pauses whenever the picture is over budget. *The two steps are calculated, not tried* | 1 by script, 4 in the game | bench |

### From the address to the door

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-17 | Standing in front of the house 8 s after "Go to the door" when the square is kept (10 where the roofs are higher than 12 m), 15 s when it is new, on a line of 100 Mbit, in nine of ten cases over 20 places. At most 300 MB have to be on the card by then; the rest follows while one walks | 3, new squares without their light; 4 with it | `pace-street.cjs` |
| PERF-18 | No picture above 50 ms after the last breath, none above 100 on the whole way down | 3 | the same |
| PERF-19 | A square takes 5 to 25 MB of disk without its light, raw scan included. Its light takes at most 60 MB: sky and lamps once, and the last three positions of the sun somebody has seen there, packed (*calculated*). The store holds 5 GB at most unless the player says otherwise, some sixty places with everything. What can be made again goes first: light, then raw scans, then the rest, each time what was used longest ago; **never** home, favourites or what the player has said (`mine.json`) | 3 | `verify-street-data` |

### When the card is not enough

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-20 | Quality is given up in this order and comes back in the reverse one: **1** tracing pauses · **2** the mirror every second picture, then a quarter of its size · **3** the second ring of the lawn thinner · **4** the finest sun map less often · **5** the picture drawn smaller, down to 0.58 each way, under which it is soft in motion (`scale.js:22`) · **6** the bands of distance closer · **7** the first ring of the lawn thinner | 2 | bench with a slowed card |
| PERF-21 | Never given up: true sizes, the stored light, the near sun shadow, the number at the door | 2 | the same |
| PERF-22 | Each step fades for at least 0.4 s, at most one step in two seconds. The card's own time decides, not a stalled page or a download (IMAGE's governor learned that on 25 December) | 2 | film while the card is slowed |
| PERF-23 | Whoever stands still gets the full picture within two seconds, whatever was cut | 2 | `door` at rest, cut and uncut |

### Which computers

A proposal for the owner. Only the first line can be tested today.

| Computer | Picture | What it gets |
|---|---|---|
| RTX 5080 and better | 5120x1440 | everything, 60 pictures a second |
| like an RTX 4070 | 2560x1440 | everything, steps 1 to 4 when needed |
| like an RTX 2060 or GTX 1660 | 1920x1080 | first light only (PERF-16): a first visit waits longer above the roofs, later ones take it from the disk; one fine sun map, the lawn's first ring, no live mirror |
| weaker, phones, players on Medium or Low | as today | the street from the air, nobody goes down |

### How it is measured

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| PERF-24 | A number counts with date, build, size, both arms, production build, on the owner's PC; once freshly loaded and once after ten minutes of flying, because players live in the second. A cloud computer has no graphics card and says nothing about speed | always | the record |
| PERF-25 | Every milestone hands in its milliseconds, megabytes and triangles with its pictures, against its share | 1 | the hand-over of each lead |
| PERF-26 | **The first number**: the line at the bottom of the demo on the owner's PC, whole screen. It opens with every pixel; R draws two thirds, the size at which the game draws. Up to 16 ms as it opens: go on as planned. Otherwise the number after R counts: up to 16, as planned; 16 to 30, lawn and mirror are the first work of LOOK and GROUND; above 30, the owner hears of it before phase 1 begins. The demo draws everything all the time, without levels of distance: a bad number there is work, not a verdict | before F | the owner, one double click |

## Desktop: the program

Milestones 1 and 2 of [desktop.md](desktop.md) make Gate 0. *The skeleton was tried on 27 December in a cloud container: the whole game opened, flew and kept its data. No graphics card, no Windows.*

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| DESK-1 | `npm run desktop` opens the production build as a program on Windows 11 | 0 | by hand |
| DESK-2 | The same picture as in Chrome: ten fixed captures differ by at most 1 of 255 on average. The attribution bar is always there | 0 | `shoot.cjs` on both |
| DESK-3 | Never slower than Chrome by more than 3 in 100, median and 95 %, the same places, both arms | 0 | `shoot.cjs --perf` at ten held poses on both; `tour.cjs --calm` on both for evenness ([how to compare fairly](desktop.md#how-we-will-know)) |
| DESK-4 | The title's photograph stands within 2 s of the double click at the second start, and the first live picture not later than in Chrome | 0 | film of the start |
| DESK-5 | One fixed address, `skyloom://game/`. Settings, saves and kept tiles survive a restart and an update | 0 | `verify-street-desktop` |
| DESK-6 | Progress from the browser comes over by Export and Import, offered once at the first start | 0 | a backup of a real save |
| DESK-7 | Next's server runs inside, on 127.0.0.1 and any free port, answers only who knows the word of this start, and is gone when the program is closed | 0 | `verify-street-desktop` |
| DESK-8 | Live traffic, weather, building heights and ground cover come as on the web | 0 | the routes, one by one |
| DESK-9 | What is kept lies in the user's data folder, not in the temporary one. The settings show its size and empty it; saves stay | 0 | by hand, and the check |
| DESK-10 | No Node in the page, sandbox on, no foreign page, no new window; the page reaches only the hosts on the list; `https` links open in the player's browser | 0 | `verify-street-desktop` |
| DESK-11 | The whole 32:9 screen by F11, and at start if wanted; the program remembers size, place and screen; switching to another program and back loses neither world nor mouse | 0 | by hand |
| DESK-12 | The fast graphics card is taken. Card, driver path, WebGPU adapter and its limits stand in the diagnostics | 0 | the diagnostics panel |
| DESK-13 | If the page dies, the window says so in words and offers to go on at the last place. Nothing saved is lost | 0 | kill the page on purpose |
| DESK-14 | A second start brings the running program to the front | 0 | by hand |
| DESK-15 | Without a network it starts, opens places seen before, and says what is missing | 0 | network off |
| DESK-16 | The web version comes from the same tree. Its build is the same with and without `desktop/`, to the byte but for the build's own name | 0 | two builds compared |
| DESK-17 | Captures, tour and soak of the Finish Line run against the program | 0 | `--app=desktop` in the tools |
| DESK-18 | An installer for the owner, unsigned, at most 1.2 GB | 0 | the file |
| DESK-19 | Measuring streets and tracing light need neither Python nor Blender | 4 | a computer that has neither |
| DESK-20 | For others: signature, updates that ask first and can be taken back, a privacy page, the list of licences, the contracts ([desktop.md](desktop.md#before-it-is-given-to-anybody)) | 5 | the owner |

## Any address in the world

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| SCALE-1 | One builder for all houses. No town, street or house has code or art of its own; the two test squares are named in one file only | 2 | a search in the code |
| SCALE-2 | Nothing is prepared for the world beforehand. A square of some 230 m is fetched, measured, built and lit when it is asked for, on the player's own computer, and kept | 3, measured with Python and lit by script; 4, all of it in the program | the store after ten visits |
| SCALE-3 | Every point on land answers with one of four levels: **1 measured** (scan, outline, number), **2 mapped** (outline, number, height), **3 outlined**, **4 seen** (the photograph, today's homes). Silence or an error is not an answer | 3 for the twenty places of SCALE-5, 4 for the world | `verify-street-data` |
| SCALE-4 | The game says in plain words which level it is, and every field of a house knows whether it was measured, mapped, typical or said by the player | 3 | the list under Tab |
| SCALE-5 | Gate 2: two squares, Ohio and Alsace. Gate 3: 20 places in 6 countries open whole and in time; how they look is judged in the two prepared regions only, because no other has its book yet. Gate 4: forty addresses drawn by lot over all levels: **nobody meets a broken street, and 32 of 40 are taken for the right region** | 2, 3, 4 | JUDGE |
| SCALE-6 | When something is missing the next simpler thing stands there: no closed roof, then a gable or hip with the measured ridge; no book for the region, then the nearest one in its plainest form; no scan, then the heights of the map. Never a strange house, a hole or a box | 2 | each case forced once |
| SCALE-7 | Houses that touch (terraces, old towns) share their walls: no gap, no wall inside another | 2 | Colmar |
| SCALE-8 | **Should.** Where there is no pavement, no kerb and no neighbour, a farm or a house in the woods looks right too | 4 | five of the forty |
| SCALE-9 | An address in a block of flats, a tower or over a shop opens as well: true size, an entrance with its number at eye level, the rest as CITY draws it. *Nobody has designed this yet* ([below](#what-nobody-has-designed-yet)) | 4 | five of the forty |

*Known today* (*measured*): laser scans cover 93.2 % of the people in the United States, nearly all of France and the whole of the Netherlands; Overture holds 475 million addresses in 41 countries and territories, none in the United Kingdom, India or Kenya ([data.md](data.md)).

### Finding it

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| FIND-1 | One field for cities, airports and addresses, on the map and in the hangar | 3 | `verify-street-arrival` |
| FIND-2 | It understands an address as people write it there, and two coordinates. The 16 public buildings of the test are all found (*they are today, by script*) | 3 | `verify-street-data` |
| FIND-3 | A row stands there after at most 2.5 s in nine of ten cases (*tried: 0.4 to 2.5 s*). One request at a time, none for each letter, the first after a pause of 0.6 s | 3 | 30 inputs, timed |
| FIND-4 | In the United States the typed text never leaves the computer. What does leave it are requests for map tiles round the post code, as with any map: the privacy page says so | 2, with the first field | network log of 12 searches |
| FIND-5 | Where a state service must be asked (France, the Netherlands), nothing is sent before the player presses the row that names it | 2, with the first field | the same, red without the row |
| FIND-6 | Not found: one sentence says why and what helps. The pin on the roof always works | 3 | 30 inputs |
| FIND-7 | **Should.** An index for a region, taken along by choice: 3.0 bytes an address (*measured*), some 380 MB for the United States | 4 | size and time |

### Numbers

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| NUM-1 | **A number is a real one or there is none.** It comes from an address register or the open map, never from counting. (Counting along the street, said openly, is the owner's option: [decision 3](#open-for-the-owner)). Test data, the bench and all pictures carry invented numbers (SAFE-5) | 2 | `verify-street-houses` |
| NUM-2 | Shown when it is certain: the address point lies in the house, or one clear point beside it. *Measured: 94 % of 7,209 houses in four American towns, 95 % of 55,310 places abroad.* Two houses that want the same number: neither gets it | 2 | the counter of the check |
| NUM-3 | **Readable from where one arrives**: a free line of sight and digits at least 10 pixels high at 1440 rows and the walking lens, on the house or on the letter box | 1 | a ray, and the view `kerb` |
| NUM-4 | As the register writes it: `12 bis`, `47-15`, `221B`, a range, a Japanese block number as text. Several numbers: all of them, or the range | 3 | a list of 40 spellings |
| NUM-5 | In the custom of the country: make, size, colour and place from the style book (Ohio: digits of 100 mm by the door and 25 mm on the letter box; Alsace: enamel plate, white on blue) | 2 | JUDGE |
| NUM-6 | Door, letter box and bin say the same. No text anywhere is unreadable or nonsense | 2 | the check, crops at one to one |
| NUM-7 | Digits are solid within 12 m, 3 to 12 mm deep, and catch the light of the porch lamp | 1 | the view `door` at dusk |
| NUM-8 | Street signs at the corners, with the name of the map in the script of the country | 2 | the view `street` |
| NUM-9 | Where the registers have nothing, the open map's own numbers are taken: few, but true | 3 | Warwick, Pune, Nairobi |
| NUM-10 | The game's homes as seen from the air get no number: nobody can read one from there | F | nothing is built |

## Houses, each one its own

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| HOUSE-1 | Place, outline, ridge, pitch and height are the measured ones wherever there is a scan. Roofs are closed; within 15 cm of them lie at most two scan points of a hundred fewer than the found faces allow (83 % in Ohio, 69 % in Alsace; *the trial reaches 80 and 66*); no corner more than 0.3 m above the scan | 2 | `verify-street-houses` |
| HOUSE-2 | Ten traits make a house (table below). What is not measured is drawn from the shares of the style book by the seed of this very house | 2 | the same |
| HOUSE-3 | **Neighbours differ.** A house and those left, right and opposite differ in at least four of the traits 2 to 10. In terraces that were built alike: at least in door, curtains, planting and things. No two houses of a square are alike in all ten | 2 | the same, over both squares |
| HOUSE-4 | The same house is the same house next year, on every computer, after every new release of the map and after every answer of the player | 2 | the same input twice, an older release |
| HOUSE-5 | True sizes: every part within 5 mm of the style book, in its own custom. Doors 2.03 m, laps 102 mm, bricks 57 mm in Ohio | 1 | the check measures the parts |
| HOUSE-6 | Nothing floats, no face looks inward, no opening closer than 0.4 m to a corner, no window in a chimney | 1 | the check, red first |
| HOUSE-7 | Four sides. The sides and the back are built too, with their meter, vents, tap and small windows | 1 | the views `rear`, `drone` |
| HOUSE-8 | The house one sees from the air is the house one lands at: same roof, size, colours, lit windows | 3 | film of ten arrivals |
| HOUSE-9 | At most 90,000 triangles within 12 m, 18,000 to 40 m, 1,500 beyond | 2 | `verify-street-budget` |
| HOUSE-10 | Doors stay closed. Behind the glass is a room, never a person | 2 | the view `window` |

| | Trait | Where it comes from |
|---|---|---|
| 1 | outline and roof | measured |
| 2 | wall material below and above | style book, by share |
| 3 | wall colour | style book, by share |
| 4 | trim and shutters | style book |
| 5 | front door: kind, colour, side light | style book |
| 6 | garage door: one or two, panes, colour | scan for the width, style book for the rest |
| 7 | porch: none, roof, posts, full width | scan where it shows, else style book |
| 8 | windows, bars, curtains and blinds by room | style book |
| 9 | planting: beds, shrubs, trees | scan for the trees, style book for the rest |
| 10 | things and wear | season, weather, hour, seed |

**Is that enough for a world?** In the Ohio book as written, 7 wall colours, 3 bricks, 3 surrounds of a door in 6 colours, 4 garage doors, 4 porches and 5 choices of shutters make some 30,000 fronts, before a single window, curtain, plant or thing is counted, and the outline and the roof are true anyway. *Calculated.* What limits variety is not the number of combinations but taste: each has to be one that somebody there would have built.

### Regions

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| STYLE-1 | A book is data, not code: sizes, grammar of the front, colours with shares, ground, mistakes that give a fake away | 1 | `styles/<key>.js` has no function |
| STYLE-2 | Every line says whether it was measured, comes from a source, or is building practice. Practice is checked before the gate that needs it, if the owner allows looking at free photographs ([decision 7](#open-for-the-owner)) | 1 | the document |
| STYLE-3 | Two books by Gate 2: the Ohio suburb, the Alsatian old town. The next eight in the order at the end of [style-books.md](style-books.md) | 2, 4 | each has its own small gate: ten houses by lot, JUDGE |
| STYLE-4 | Each entry of `HOUSES` in `lib/fly/finish/atlas/houses.js` (189 today, climates included) points to a book: its own or the nearest | 4 | a table without gaps |
| STYLE-5 | A new book needs no change of the builder. If it does, that is a fault of the builder | 4 | the third book |

## Light, glass, surfaces, calm

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| LOOK-1 | **The mark**: ten questions, 0 to 3 points, by a fresh JUDGE who does not know how it was made. No 0 and no 1 in any view, 25 of 30 on average | 1, then every gate | [look.md](look.md#how-it-is-judged) |
| LOOK-2 | **The blind test**: at least two of our six crops are taken for photographs, none is recognised at once. Needs [decision 7](#open-for-the-owner); without it LOOK-1 counts alone | 1, then every gate | [checks.md](checks.md#2-beautiful-views-marks-blind-test) |
| LOOK-3 | Live stands beside traced: over ten named places the middle difference is at most 5 of 255 at `kerb` and 3 at `door` (*the proof: 5.2 and 2.1*) | 1 | the same script for both |
| LOOK-4 | Light of the sky and all bounces is traced for the house where it stands and kept on its points; the sun is live | 1 | `verify-street-light` |
| LOOK-5 | Sun shadows of 8 mm to 16 m away and 30 mm to 60 m, soft by the sun's true size and the distance of what casts them | 1 | the view `door` |
| LOOK-6 | Four hours: winter sun at 7°, midday, covered sky, blue hour. The hour and the weather are the real ones there and then. A clear report stays a clear sky, and no fog hides anything | 1 | all views, all hours |
| LOOK-7 | Light changes without a jump: a new position of the sun comes in over two to four seconds, a lamp fades | 2 | film |
| LOOK-8 | The game's own last step (`image/display.js`). White paint in the sun near 190 of 255, own colours, deep shadows, never grey, washed out, brown or one cream | 1 | ten named places |
| LOOK-9 | Standing still gathers up to 96 samples, complete within two seconds; what moves by itself stays out of the sum | 1 | `door` at rest |
| LOOK-10 | Panes mirror the street that is really opposite, each a little crooked, and show a room behind. In the evening the room wins, at noon the street | 1 | the view `window` |
| LOOK-11 | Surfaces hold at 0.7 m from the wall: 1.0 to 1.5 mm a texel, no repeat one can find | 2 | the view `touch` |
| LOOK-12 | **Calm.** Nothing pops, flickers or swaps. New detail comes below two pixels or fades for at least 0.4 s. Siding, blinds, shingles and railings are quiet at every distance, at 1.4 m/s and at 90° a second | 1 on the bench, 2 in the game | film, strips of differences |
| LOOK-13 | No vignette, grain, colour fringes, dirt on the lens or blur to hide something | 1 | the code |

## Street, lawn, trees, things

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| GROUND-1 | Heights from the scan. Cross section of a street within 10 mm of the design; kerb 150 mm; no slab stands out more than 8 mm | 2 | `verify-street-ground` |
| GROUND-2 | What one walks on is what one sees: `ground.at` within 5 mm of the drawn surface at 2,000 places | 2 | the same |
| GROUND-3 | The rim meets the land within 20 mm. From 1,000 ft down to the kerb no seam and no step | 2 | the same, and film |
| GROUND-4 | Scan and game differ in height from place to place: one constant a square, written down. More than 3 m: the square stays closed and says why | 2 | the same, red with 4 m |
| GROUND-5 | When a square goes, the land under it is the old one again, to the bit | 2 | the same |
| GROUND-6 | Blades of grass to 25 m, beyond that a surface whose mean colour differs by at most 2 % and which never shines like a mirror | 1 | measured in the picture |
| GROUND-7 | Not a carpet: worn places, clover, a cut edge, the path to the letter box. Wear has places, not percentages | 1 | the view `feet`, no 0 and no 1 |
| GROUND-8 | Trees stand where the scan saw them, as high and wide. None in a road, a house or a drive. Within 40 m they have twigs, and holes one sees the sky through | 2 | the check, JUDGE |
| GROUND-9 | Eight to fifteen things on a lot, where a hand would put them, by season, weather and hour; the same thing never twice in one view | 2; eight kinds at 1 | JUDGE, "life" |
| GROUND-10 | The season and the weather of today: wet asphalt, frost only in the shade, snow not under trees | 3 | four kinds of weather |
| GROUND-11 | No moving car within 40 m, no parked one within 15 m unless it is under a cover, no person within 30 m, until the owner has accepted one ([decision 6](#open-for-the-owner)) | 1 | the views |

## Down from the sky, on foot, what one hears

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| WAY-1 | One unbroken move of seven to eight seconds, up to ten where the roofs are high, with three breaths, no loading bar, no curtain. A breath grows longer when something is missing; after 6 s one true sentence says what is being done; after 25 s it goes on with what there is | 3 | `verify-street-arrival`, ten filmed arrivals |
| WAY-2 | Never through a roof or below ground, no jump in speed or direction, at most 40° a second, at most 16 m/s after the last breath and 3 in the last two metres | 3 | 1,000 random houses |
| WAY-3 | One stands on the pavement or at the kerb, never on the carriageway, up to 15 m from the front wall (10 to 12 m in the Ohio square, at least 4 m in a narrow lane), a little to the sunny side, with a free view of door and number | 3 | the same |
| WAY-4 | The first second shows nothing but the place. Then street, number, time and sky for four seconds. No words that explain the game | 3 | film |
| WAY-5 | Leaving gives back height, speed, course and autopilot as they were; who came from the map can fly from here | 3 | `verify-street-camera` |
| WAY-6 | From a flight below 3,000 ft: hold K and the eye leans down to the nearest house; let go and it is back | 3 | by hand, film |
| WAY-7 | A shared picture carries the attribution, never the address | 3 | the saved file |
| WALK-1 | Eye at 1.65 m, 1.4 and 2.4 m/s, steps up to 0.21 m, slopes up to 38°, no jump. The numbers of the lounge | 1 on the bench | `verify-street-walk` |
| WALK-2 | 2,000 random walks of a minute end in no wall, under no ground and nowhere stuck; the same path at 30 and at 144 pictures a second within 20 mm | 2 | the same |
| WALK-3 | What the mouse says is what the eye does, in the same picture. At rest the camera is the same to the bit | 1 | the same |
| WALK-4 | At most 0.25 ms of the main thread a picture, sound included | 2 | `cpu-profile.cjs` |
| WALK-5 | The world does not end at a wall: the next squares are asked for while one walks towards them; if they are not there, steps slow down softly 40 m before the rim | 2 | walks to all four sides |
| WALK-6 | The aircraft is held 600 m above the house, unseen, because the bent world has its centre there; afterwards everything is as it was, the near plane included | 2 | `verify-street-camera` |
| EAR-1 | The engine falls silent, the place begins: steps by what one walks on, the beds and voices the game has for this land, hour and wind | 3 | somebody has listened |
| EAR-2 | At most three things at once; a winter night is nearly silent. Off until the owner has heard it | 3 | the switch `sound` |
| EAR-3 | The real aircraft overhead is heard, late by its distance | 3 | live traffic |

## One's own home

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| HOME-1 | Ten questions in two minutes, each skippable, the likeliest answer given. After three the house is already better | 4 | the owner, with a watch |
| HOME-2 | One points at a part, chooses, and it stands there within half a second; its light follows within a few seconds by a fade (first light for this one house, PERF-16) | 4 | film |
| HOME-3 | Kept are facts, not geometry. A new measurement, a new release of the map and a better builder keep every answer | 4 | `verify-street-mine` |
| HOME-4 | Said by the player beats measured, measured beats mapped, mapped beats typical, field by field. "Back to what was measured" is one press | 4 | the same |
| HOME-5 | Everything stays on this computer. No request leaves it while one edits. A photo is measured and never glued on, its place and time are thrown away at once | 4 | network log |
| HOME-6 | A broken file is set aside, never overwritten; one press writes all answers to a file one can keep | 4 | `verify-street-mine` |

## Privacy and licences

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| SAFE-1 | A typed address is written into no log, file name, address line, journal of visits, statistic or error report. Squares are named by tile | F in the tree, 2 in the running game | `verify-street-private`, red with a planted address; `verify-street-arrival` reads log, address line and journal after a search |
| SAFE-2 | No names of residents, no owners, no prices, no photographs of houses from sale pages, from no source, ever | F | the same, and the fields of `street.json` |
| SAFE-3 | Nothing from Google's maps, pictures or models, not even to look at. Its terms forbid it | F | sources in the manifest |
| SAFE-4 | "Hide this house" makes a plain closed house without number. Before the game is given to others there is an address where anybody can ask for it without playing | 4, 5 | by hand |
| SAFE-5 | This repository is public: no private address, name, mail address, home folder path, photo or picture with the number of a real private house. Tests use public buildings and the middle of streets. The forty places of Gate 4 are drawn on the owner's PC and appear in reports by a number only | F | `verify-street-private` before every commit |
| SAFE-6 | Every file of art or sound is our own, or has a licence read for that very file, in [CREDITS.md](../../CREDITS.md). Megascans never lie in this repository | F | the list |
| SAFE-7 | The bar names every source in view, on photos too: OpenStreetMap contributors and Overture, the scan, the register | 3 | `attributionsFor`, one source for bar and photos |
| SAFE-8 | Before a square made from ODbL data is given to others, its derived tables are offered under ODbL as well | 5 | the page with the licences |
| SAFE-9 | No key, no token and no account are needed to play | F | a fresh computer |
| SAFE-10 | Downloads are untrusted: size, checksum and kind are checked, a broken file is fetched again, nothing downloaded is ever run | F | a scan with one byte missing |

## For everybody

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| ACC-1 | Reduced motion: the way down becomes three still pictures that fade, no head bob, no forced turn | 3 | the setting |
| ACC-2 | Everything works with keys alone: walking, turning, looking closer, search, leaving. **Should:** the same with a gamepad | 3 | without a mouse |
| ACC-3 | Escape always leads out, from everywhere, to where one was | 3 | 20 moments |
| ACC-4 | Text over the picture is readable on a sunlit wall and on a dark porch, and its size follows the setting | 3 | captures |

## The old game

| No. | Requirement | Gate | Proof |
|---|---|---|---|
| OFF-1 | Everything stands behind `FINISH_STREET`, off. `?flags=FINISH_STREET` turns it on for one page load | F | `verify-street-off` |
| OFF-2 | Switch off: the same picture to the bit, the same shader text to the letter | F | `verify-street-off` for the text; for the picture `shoot.cjs`, this build and the one before, clock and weather pinned |
| OFF-3 | Phones and players on Medium or Low never meet it | F | `verify-street-off` |
| OFF-4 | A failure of the street never reaches the flight: the square stays closed, one line goes to the console, one sentence to the player | 2 | each step made to fail |
| OFF-5 | It is on for the owner's own build after Gate 2, for players only with the owner's word | 2, 5 | the record |

## Where it meets the running pass

For the session that works on the Finish Line. Nothing here asks for work now; the last column says what is cheap to keep in mind.

| Area | What the street needs from it | Good to know today |
|---|---|---|
| B, houses at speed (`FINISH_CITY.hands`) | what one worker holds in memory (PERF-15) | write the number down when it is measured |
| A, looks of cities (`atlas/city-look.js`, `atlas/houses.js`) | the style books use the same regions and should not contradict the colours seen from the air | keep one key a region |
| HOMES | homes make room for a square, and take better rows from it (HOUSE-8) | `hmVertex` in `homes/house-shader.js:215` is where they fold away |
| CITY | its near buildings make room in Colmar; entrances for towers and flats (SCALE-9) | |
| LIGHT, IMAGE | finer cells for the first sun maps, gathering at rest, a shorter reach of the occlusion | three numbers that should not be frozen into shaders: `light/sun.js:22`, `image/pipeline.js:260`, `image/occlusion.js:18, 36` |
| AIRPORTS | several ground providers instead of one, original heights kept | `terrain-engine.js:630`: the first change of phase 0, a commit of its own |
| SCREENS | addresses in both search fields; a place that is not written into the journal | `EarthMap.jsx:117`, `use-hangar.js:83` |
| ARRIVAL (the fall to Earth) | its `jump` for long ways to an address | its name is also that of one of our leads: say which |
| FLIGHT | sound on foot without the engine | `front-door.js:70`, `flight/service.js:220` |
| D airliners, C cabins | nothing | no contact |
| All | the program: two small places that would trip over it ([desktop.md](desktop.md#what-must-change-in-the-game)) | whoever is in `own-still.js` or `server-disk.mjs` anyway may take them along |

## Roadmap

A proposal, to be settled with the owner. Steps and gates, no dates. What stands behind each word: [work-plan.md](work-plan.md).

```
 owner's first number (PERF-26)     and what has a date: the New Year's Eve shows, walked through once more before the 31st
        │
 Finish Line goes on in the owner's order: A looks of cities, B houses at speed, D airliners, C cabins
        │                                   ╲
        ▼                                    ╲  may run beside it, touches no file of the game:
 the program, milestones 1 and 2              ╲  SURVEY's data · the pure builder of houses · more style books
        │  GATE 0: is this my game, as a program?        (Node only, no graphics card, a cloud session is enough)
        ▼
 phase 0: switch, store, bench, test squares, what may rest on foot
        ▼
 phase 1: one house front, live           GATE 1: does this look real to you?
        ▼
 phase 2: two real streets in the game    GATE 2: may it go into your own build?
        ▼
 phase 3: from the address to the door    GATE 3: is this the way it should feel?
        ▼
 phase 4: any address, one's own home     GATE 4: which regions next?
        ▼
 phase 5: the program for others          GATE 5: contracts, price, release
```

| Step | Begins when | Ends when | Where |
|---|---|---|---|
| First number | now | the owner has read one line off the demo | owner's PC |
| New Year's Eve ([FLY_FINISH_LINE.md](../../FLY_FINISH_LINE.md), section 11) | now; it cannot wait | the shows have been walked through before the 31st | owner's PC |
| The program | B (houses at speed) is through, because it changes the very numbers the program is compared by. A, D and C are pictures and models and may go on beside it. It touches six small places of the game | DESK-1 to DESK-18 hold, Gate 0 | owner's PC |
| Phase 0 | Gate 0, or the owner says that the program can wait | F1 to F8 of the work plan are done, everything marked F holds | PC; F2 to F4 in the cloud too |
| Phase 1 | phase 0 merged | everything marked 1, PERF-6 and PERF-10 before all others | **PC**, LOOK needs the card from its first step |
| Phase 2 | the owner's yes to one front | everything marked 2; the first moment the whole budget is held inside the game | PC, data and houses in the cloud too |
| Phase 3 | Gate 2 | everything marked 3 | PC |
| Phase 4 | Gate 3; the contracts are being asked for | everything marked 4, forty addresses | PC and cloud |
| Phase 5 | Gate 4, contracts signed | everything marked 5 | owner |

**What can run side by side.** The program and the street's data do not touch each other. LOOK, HOUSES, GROUND and WALK work side by side from phase 1 on, each in its own folders. The Finish Line and phase 1 meet only in the files of the seams ([architecture.md](architecture.md#seams-outside-our-folders)): one of the two asks the other before it touches one.

**When to stop and think again.** The demo needs more than 30 ms on the owner's card and LOOK's first milestone does not bring one front below 8 · the owner says no at Gate 1 twice · on foot the main thread cannot be brought below 12 ms, because too much of the flight cannot rest · the program is slower than Chrome and nobody finds out why. Each of these is a question for the owner, not for the team.

## Open for the owner

| | Question | Proposal | Without an answer |
|---|---|---|---|
| 1 | The program before the street? | yes: one known browser, a disk of its own, WebGPU for certain. The street's data can begin beside it | the order above |
| 2 | Does the page on the web get the street too? | at first only the program. The page stays the game it is | only the program |
| 3 | Numbers where no register is open: none, or counted along the street and said to be guessed? Some would be wrong | none | none |
| 4 | May the team download a named list of free surfaces (CC0: Poly Haven, ambientCG)? | yes, once the light is right | formulas only |
| 5 | Megascans? Better, needs the owner's own sign-in at Epic, never in this repository | later, if 4 is not enough | no |
| 6 | Cars near the player: build one well, buy one, none | none until Gate 2, then one | none within 15 m |
| 7 | May agents look at free photographs of ordinary houses (Wikimedia Commons, Panoramax), for the style books and the blind test? | yes | no: JUDGE's marks alone |
| 8 | The smallest computer that gets the street? | like an RTX 2060, reduced | only what can be tested: the owner's |
| 9 | The first number of the demo on the owner's PC | a double click, whole screen, one line to read | phase 1 begins blind |
| 10 | Contracts: Esri, Open-Meteo, the sources of the live traffic | ask during phase 3, they take longer than code | nothing is sold |
| 11 | Another engine | only if Gate 1 fails twice | not touched |

## What nobody has designed yet

Said here so that nobody believes it is solved.

- **Addresses that are not houses**: flats, towers, shops, farms, schools (SCALE-8, SCALE-9). Drawn by lot, many of the world's addresses are such. It needs a short design before phase 4: which entrance, which ground floor, what CITY gives.
- **People and moving cars near the player**: left out on purpose.
- **Letters and digits of other scripts** on signs and doors: Arabic, Devanagari, Chinese, Thai. Fonts and customs are not looked at.
- **Steep and stepped towns** (Lisbon, Positano, San Francisco): streets steeper than 14 %, houses with their entrance on the upper floor.
- **A square that two sources disagree about**: a house built after the scan, one torn down since. The rule stands in [data.md](data.md#traps), its look does not.
- **What a street needs of the game by night**, street lamps above all, beyond the lamps HOMES places today.

## Changing a requirement

One line under the table: number, old limit, new limit, who said so, why, date. A limit that is only missed is not changed: it is reported as missed, with the measured number.
