# Work plan: who builds what, in which order, and when the owner looks

Owner: the integrator, the session that reads this first. The leads are agents of their own, each with a fresh conversation, a branch, folders and a brief from the end of this document.

## In one minute

1. **The program comes first.** The owner assumes that the game becomes a desktop program (Electron) before this heavy pass begins (27 December 2026; an assumption, not yet a decision). So: the first two milestones of [desktop.md](desktop.md), then **Gate 0**. If it is decided otherwise, everything below holds without it.
2. **Performance is part of every step, not a phase at the end.** Whoever hands something in hands in its milliseconds and megabytes with it. All limits stand in [requirements.md](requirements.md#performance).
3. **Phase 0** lays the foundations: switch, seams, store, bench, the two test squares, the reference scene. Nobody else starts before it is done.
4. **Phase 1 is one house front**, on the bench, live, on the owner's own screen. Nothing else is built until the owner has said yes to that picture (**Gate 1**). The first eye-level picture failed because the street was built first and looked at last.
5. Then two real streets in the game (Gate 2), the way from the address to the door (Gate 3), any address and one's own home (Gate 4), the program for others (Gate 5).
6. Work goes in **rounds**: build, capture, a fresh JUDGE, the three worst things, build again. Count rounds, promise no dates.
7. Everything stays local. Street data in `.street-data/`, nothing hosted, nothing pushed without the owner's word.

## Where it runs

| | Owner's PC (RTX 5080, Windows) | Cloud container |
|---|---|---|
| Data, builders, checks in Node | yes | yes |
| Reference scene in Blender | program with OptiX, through `scripts/finish/slot.cjs gpu -- blender …` (the line `blender` of that script knows nothing of measurements on the card) | `uv venv --python 3.13` and `uv pip install bpy==5.3.1 numpy pillow` (1.1 GB, tried), 4 to 15 minutes a picture |
| Stills of the live picture | yes | yes, drawn by software: 2 to 8 s a frame, seven to fifteen frames a picture |
| Film | yes | only as single frames, slowly |
| Frame rate, calm in motion, light traced on the card | **yes, only here** | no |
| The program (Electron) | yes | builds and starts perhaps, says nothing about speed |
| Gate 1 and later gates | **only here** | no |

Phase 0, all of SURVEY, most of HOUSES and GROUND can be done in the cloud. LOOK needs the card from its first milestone on. **First step of any session: find out which one it is**, and write it at the top of the record in [FLY_STREET_LEVEL.md](../../FLY_STREET_LEVEL.md). In the cloud the container is thrown away: commit and push to the branch the session was given, as the owner allows. There the notes of the leads are added by force (`git add -f .graphics-review/street/<lead>/PROGRESS.md` and `judge.md`), never pictures, and they are taken out again before anything goes to `main`.

## Branches

- Integration: `finish/street`, from `main` (on the owner's PC from `finish/int`, which has `main` in it). A cloud session uses the one branch it was given instead.
- Each lead: `finish/street-<lead>` in a worktree `.claude/worktrees/street-<lead>`, with its own `npm ci`, its own build folder and its own port (3491 SURVEY, 3492 LOOK, 3493 HOUSES, 3494 GROUND, 3495 ARRIVAL, 3496 WALK, 3490 integrator).
- Folders by owner: [architecture.md](architecture.md#folders). A line outside one's folder is asked for, not written.
- Merge into `finish/street` at each milestone, by the integrator, after the checks and a look at the pictures. LOOK first, then HOUSES and GROUND, then WALK and ARRIVAL.
- Git as in [CLAUDE.md](../../CLAUDE.md): always `-c gc.auto=0 -c maintenance.auto=false`; no `gc`, `repack`, `prune`. The owner's word before every push to `main`, and then one commit of the finished tree ([FLY_FINISH_LINE.md](../../FLY_FINISH_LINE.md), section 11).

## Before phase 0: the program → Gate 0

By DESKTOP, on the owner's PC, after the running pass has reached a good place to stop ([requirements.md](requirements.md#roadmap)). Milestones 1 and 2 of [desktop.md](desktop.md): the game in a window of its own, then with its server inside, one fixed address, and saves that survive a restart.

**Gate 0, the owner's question:** is this my game, as a program? They fly for ten minutes, close it, open it, and everything is as they left it. Beside it on the table: frame times of the same flight in Chrome and in the program, the time to the first picture, and the demo of the test house in both ([demo/street-test.html](demo/street-test.html)).

What this changes for the street: it needs to run in **one** browser of a known version, on a computer whose disk it may use, with WebGPU. The page on the web stays the game it is, until the owner wants it otherwise.

## Phase 0: foundations

By the integrator, with helpers where the work is separate. In this order:

| | What | Done when |
|---|---|---|
| F1 | Look round: PC or cloud, which card (`WEBGL_debug_renderer_info`), Blender there or not, free disk and memory; what has changed in the files of the seams since `af34dfb` | three lines in the record, the documents' line numbers corrected |
| F2 | Switch, empty mounts, seams: the nine places in [architecture.md](architecture.md#switch), `contract.js` with its types | `verify-street-off` and `verify-street-private` were red and are green; `verify:source`, a production build, `verify-finish-line` pass; the game with the switch off is the same |
| F3 | `engine.addGroundProvider(fn, rank)`, a change of its own that moves all four users ([ground.md](ground.md#joining-the-terrain)) | airport checks green, lounge, landing and forest as before |
| F4 | The store: `.street-data/`, `FLY_STREET_DIR` for all worktrees, `app/api/street/[...path]`, `street.square`, `npm run street:get`, `pmtiles` as a dependency. Fetch both test squares with it | with `--round 120` and `100` the numbers of the table in [data.md](data.md#the-steps-with-the-numbers-to-expect) come out within 2 % |
| F5 | The demo opened by a double click, then the reference scene and the live proof made here once ([reference/README.md](reference/README.md)) | the pictures match those in `pictures/`; on the PC: milliseconds a frame at 5120x1440, the first true number this project has |
| F6 | The bench `/dev/street` shows the reference scene in the game's own renderer with its own display step | the view keys work, `frameTimes()` answers |
| F7 | On the PC: `shoot.cjs`, `gpu-passes.cjs` and `cpu-profile.cjs` learn `street:<view>[:<house>]`; `pace-street.cjs walk` times a minute each of standing, walking and turning. Pictures of **today's** game at all ten views, both squares, four hours of light | the "before" of every later comparison is kept |
| F8 | What today's game costs while the flight is held over the Ohio square and the eye stands at 1.65 m, part by part. In flight the main thread needs 15.1 ms over Columbus and 18.9 over Midtown (26 December, n96); on foot everything together may take 9, and what only serves the flight 1.5 of them | a list: what may rest while one walks, what each saves, who switches it off |

F2 and F3 come first and alone. F4, F5 and F6 can run side by side.

If F4 finds other numbers, a source has changed: find out why before anybody builds on it. If F5 shows more than 16 ms a picture after pressing R ([PERF-26](requirements.md#how-it-is-measured)), tell LOOK and GROUND before they start: grass and mirror are then their first problem. The demo draws everything all the time, 19.6 million triangles without levels or culling: a bad number there is work, not a verdict.

## Phase 1: one house front → Gate 1

**What stands at the end:** one real house of the Ohio square, its measured roof, a front from the style book, both sides and the back, with its lawn, drive, walk, bed, letter box and kerb, one simpler neighbour on each side and three across the street, because the panes mirror them and two of the views look there. On the bench, live, at 5120x1440, at four hours of light, and one can walk round it.

**Which house:** SURVEY picks three with the typical outline (6 to 8 corners, garage in front, 4 to 8 roof faces, at least 90 % of the scan's points on a face). The integrator takes one. It is named by a number of our own, never by its address.

| Lead | Builds | May start at once, because |
|---|---|---|
| SURVEY | `street.json` version 2 with `from` in each field; porch, garage, chimney, drive, walk for this house; trees thinned out | the version 1 files are there |
| LOOK | milestone 1: the picture of the reference scene in the game's renderer, sun maps, glass, blades, then relief; light by script on the card; scanned surfaces last | the reference scene stands in for the house |
| HOUSES | milestone 1: the reference house by the JavaScript builder, 2 mm against the Python one except what is drawn by lot; then milestone 2, the real one | parts, sizes and layout of a point are written down |
| GROUND | milestone 1: the front of the reference lot, lawn in rings, the first eight things, with frame times | the same |
| WALK | milestone 1: walking on the bench, plain steps | the lounge's numbers, and the map of where one can stand that `pack.py` makes |
| JUDGE | a fresh one each round | |

ARRIVAL starts in phase 2. Its finder and its curve are pure code; if somebody is free, they may be written now.

**Order inside the phase.** First everything grey and at true size, with light. Then glass. Then ground. Then surfaces. Then life. Do not let anybody paint before the light is right ([look.md](look.md#what-makes-the-difference-in-this-order)).

**Gate 1, the owner's question:** does this look real to you? They get it large on their own screen, live, first standing, then walking, at winter sun, noon, covered sky and blue hour, with the blind test's result and **a list of what is not good yet, said first**.
- Yes, and the budget of the bench is held or the difference is named in milliseconds: phase 2.
- No, with reasons: one more round, twice at most.
- Still no: the comparison with the other engine ([renderer.md](renderer.md#if-it-is-not-enough)), the owner decides with both pictures side by side.

## Phase 2: two real streets in the game → Gate 2

All 41 houses of the Ohio square, each its own; the lane in Colmar with its 72 houses that touch; both in the running game under the real sky.

| Lead | Milestone |
|---|---|
| SURVEY | houses across tile borders joined; what stands in the scan but not on the map, and the other way round; Colmar's trees that are parasols |
| LOOK | 2 and 3: in the frame of the game (tags, sun maps, exposure, prewarm), bands of distance, budgets, no shimmer |
| HOUSES | 3 and 4 |
| GROUND | 2 and 3: terrain joined, streets, 41 lots, setts and steps |
| ARRIVAL | 1: type an address of the two squares, "Go to the door" as a plain cut. **As early as possible**: from then on everybody looks at the street from inside the game |
| WALK | 2: in the game, camera given and given back, collisions, the rim |

**Gate 2:** both streets, a day long, from the kerb, from the door, along the pavement, from 9.5 m, and flown over at 1,000 ft without a seam. Blind test. Budget held, or the difference is on the table in milliseconds. The switch may be turned on for the owner's own build after this gate, not before.

## Phase 3: from the address to the door → Gate 3

The way down with its breaths and the way back, look closer from flight, what is known about a house, the words, home, the doors of the hangar, sound. ARRIVAL 2 to 4, WALK 3 and 4, GROUND 4 (weather), LOOK 2 polished in motion, HOUSES 5 (the hand-over from the air). SURVEY fetches 20 places in 6 countries for the timing, all of them public buildings or the middle of a street.

**Gate 3:** the owner types addresses of the two prepared regions into the running game, comes down, walks, leaves, flies on. If they want their own street already, **they** run `npm run street:get` and the light script for it, themselves, on their own computer. That address is never written into the chat, a file or a test. Nobody watches a log of it.

## Phase 4: anywhere, and one's own home → Gate 4

- HOUSES: more style books in the order at the end of [style-books.md](style-books.md), each with its own small gate: ten houses, JUDGE, somebody who knows the region if there is one.
- SURVEY: measuring in JavaScript and WebAssembly instead of Python; an address index a region; more scan countries.
- LOOK: light traced on the player's card behind the descent.
- DESKTOP: milestone 3, the program that needs neither Python nor Blender.
- OWN HOME: its first two milestones, then photos.
- JUDGE's test of forty: forty addresses drawn by lot over all levels of data. How many look like the place? How many say honestly what is missing? Wanted: nobody meets a broken street, 32 of 40 are taken for the right region. They are drawn on the owner's PC, because most of them will be somebody's home; reports name them by a number only.

**Gate 4:** the owner types any address, their own included, and makes their own home theirs.

## Phase 5: the program for others → Gate 5

Milestone 4 of [desktop.md](desktop.md): signature, updates, contracts, privacy page, one evening of play by somebody who has never seen it. The contracts named there are the owner's and take longer than the code: begin asking during phase 3.

## A round

1. **Build** one thing. Say beforehand which picture will show it.
2. **Capture** the views it touches, fixed clock, weather, seed, lens ([checks.md](checks.md#2-beautiful-views-marks-blind-test)).
3. **Look yourself first**, whole and in crops at one to one, beside the target. Write down three faults before you hand it on.
4. **JUDGE**: a new agent, the pictures and [look.md](look.md), not a word about how they were made or what changed.
5. The integrator takes the **three worst** things over all views, gives each to one lead, and writes them into the record with the marks.
6. Checks, commit, merge.

Two rounds without gain in the marks: stop. The reason is then not in the details: look for it in proportion, light or data, or tell the owner.

## How many, and what it costs

- The program: DESKTOP alone. Phase 0: the integrator and one or two helpers. Phase 1: five leads. Phase 2 and 3: six. Phase 4: five and OWN HOME. JUDGE each round, for a short time.
- From the last pass: fifteen leads at full effort used about one percent of the weekly allowance in ten minutes (FLY_FINISH_LINE.md, section 11). Six leads are then about 0.4 % in ten minutes. *A calculation, not a measurement.* A long conversation costs most: hand over early, start fresh from the notes.
- Not every lead needs to run all the time. HOUSES waiting for a verdict of JUDGE should be finished and started again, not kept open.

## What the owner decides, and what happens without an answer

The same list with proposals: [requirements.md](requirements.md#open-for-the-owner).

| Question | Without an answer | Needed for |
|---|---|---|
| Download a named list of CC0 surfaces (Poly Haven, ambientCG)? LOOK writes the list: name, link, size, licence of that very file | formulas only, no download | phase 1, step "surfaces" |
| Use Megascans? Needs the owner's own sign-in at Epic; the files may stay on this disk and in a packed program, never in the public repository | no | phase 1, later |
| Near cars: build one well, buy one, take a free one, or none within 15 m? | none near | phase 2 |
| Turn the switch on for players? | stays off; proposed: with the program, after gate 4 | gate 5 |
| Does the page on the web get the street too? | no: there the game stays as it is | gate 4 |
| Numbers where a country has no open ones: leave them out, or count along the street and say that they are guessed? | left out | phase 3 |
| May agents look at and count in photographs under a free licence (Wikimedia Commons, Panoramax), for the style books and the blind test? | no: JUDGE's marks alone, lines marked P stay P | phase 1 |
| The other engine | not touched | only if gate 1 fails twice |
| A scan of one's own house by phone as an extra? | no | phase 4 |
| Contracts for the photograph, weather and live traffic before anything is sold | nothing is sold | before gate 5 |
| The smallest computer that gets the street? | only what can be tested: the owner's own | gate 2 |

Already decided: the recommended way is taken; open data (Overture, national laser scans, open address registers) may be fetched and kept **locally**; the end is a program for the desktop; the look at street level must be far better than anything the game has today (26 December 2026); performance is watched from the first step on (27 December). Assumed, to be confirmed: the program comes before the street. Fetching the two test squares needs no further question.

## Rules for every lead

Send this part with every brief.

> You are the lead **<LEAD>** of the street level of Skyloom, a browser flight game over the real Earth. Read in this order: `CLAUDE.md`, `docs/street-level/README.md`, `docs/street-level/look.md`, `docs/street-level/architecture.md`, then your own document, then the rows of `docs/traps.md` for what you touch. Do not read whole histories; search them.
>
> **Place.** Your worktree is `.claude/worktrees/street-<lead>`, your branch `finish/street-<lead>`, your port <port>. Touch only your folders. If you need a line elsewhere, ask the integrator and go on with a fallback.
>
> **Quality first.** The owner rejected the last street picture as "nowhere close". The bar is the target pictures in `docs/street-level/pictures/`, and they are the floor. Look at your own pictures, whole and at one to one, before you say that something is done. Name the faults yourself.
>
> **Truth.** Say plainly what you measured, what you read, what you guess, and what you have not seen. A frame time from a cloud computer is no frame time.
>
> **Privacy.** The repository is public. No names, mail addresses, private addresses, home folder paths. No picture with the number of a real private house. Test only with the two squares and with public buildings. Nothing from Google's maps or from sale pages, not even to look at.
>
> **Assets.** Our own, or a licence checked for that very file and entered in `CREDITS.md`. Ask before downloading art from anybody. Open data for the streets is agreed.
>
> **Speed.** Every part has its share of the budget in `docs/street-level/requirements.md`. Hand in your milliseconds and megabytes with your pictures. Over the share means not done, unless the integrator has said otherwise in the record.
>
> **Git.** `git -c gc.auto=0 -c maintenance.auto=false`. Commit on your own branch whenever something works, small and plain; the owner allows that for this pass's branches with the words that start it. Never push, gc, repack, prune or stash. Leave other people's changes alone. Stop only processes that you started.
>
> **Your memory is a budget.** Keep `.graphics-review/street/<lead>/PROGRESS.md` at 80 lines at most: what works, what is half done and where, decisions with their reasons, numbers, the exact next step. Rewrite it after each commit. Somebody who has only your document, that file and your branch must go on within five minutes. Read files in parts; look at pictures at 1,600 pixels and in crops.
>
> **Code.** Short, plain, one reason a file; a comment says why. Builders are pure and give the same result every time. No second system beside one you replace. A check counts once it was red on the fault.
>
> **Done** means: you looked; it is calm in motion; it costs what you said; the switch off gives the old game; `npm run verify:source`, the groups you touched and your own checks pass. Then merge `finish/street` into your branch, commit, and answer in at most 250 words: what one sees now, three to six pictures to open, numbers, faults you know of, what comes next. Then stop.

## The briefs

Ready to paste behind the rules above. Each names the first milestone only; the next one follows the integrator's critique.

### SURVEY

> Your document: `docs/street-level/data.md`. Scripts that work today: `docs/street-level/reference/data/`. You give everybody the truth about a street.
> **First:** move the scripts into `scripts/street/` and the store into `lib/fly/finish/street/data/` (phase 0 may have begun it), so that `npm run street:get -- 40.14745,-83.0772` fills a square from nothing. Then `street.json` version 2: every field says `measured`, `mapped`, `style` or `player`. Then find porch, garage, chimney, drive and front walk for the Ohio square and check them by eye on `plan.py`'s drawing against the photograph from above. Pick three typical houses for phase 1.
> **Then:** the eave without porches, trees that are none, the church in Colmar, houses cut by a tile border.
> **Done when** `verify-street-data` holds the numbers of your table and refuses a broken file, and HOUSES can read your file without asking you anything.
> **Do not** send a typed address to any service without the player's yes, keep residents' names, or hide what is unknown: an empty field with a reason is a good answer.

### LOOK

> Your documents: `docs/street-level/renderer.md` and the pictures. Working proof: `docs/street-level/reference/`. You decide whether this looks real.
> **First:** the reference scene on `/dev/street` in the game's own renderer, its light traced by script, with frame times on the owner's card. Then lay it over the traced picture at ten named points and remove the differences one by one. Then, in this order: sun maps at 8 mm, glass with mirror and room, blades of the lawn together with GROUND, relief in the surfaces, and last scanned surfaces, if the owner has agreed.
> **You give** the frozen list of surfaces, `look.show/hide/light`, and the shader every solid part of the street uses.
> **Done when** at `kerb` and `door` the live picture stands beside the traced one without shame, at four hours of light, under 8 ms on the card for one house front, and nothing shimmers while one walks at 1.4 m/s.
> **Do not** lift shadows, add grain, blur or dirt to hide something, work on surfaces before the light is right, or start a second renderer.

### HOUSES

> Your documents: `docs/street-level/houses.md` and `style-books.md`. The Python house in `docs/street-level/reference/look/` shows the parts. You build what people recognise as their street.
> **First:** the JavaScript builder makes the reference house, every edge within 2 mm of the Python one except what is drawn by lot, faces outward, nothing floating. Then the real house of phase 1: closed roof from the measured faces, body, front from the Ohio book, both sides and the back, number where one can read it from the kerb.
> **Check the book** as you go: every line marked P against at least five photographs under a free licence, if the owner has agreed to that. Correct it in the document.
> **Done when** `verify-street-houses` is green after having been red, and JUDGE finds nothing in the proportions.
> **Do not** draw a house by hand, copy one house over another, leave a side wall blank, or invent a number.

### GROUND

> Your document: `docs/street-level/ground.md`. The lot of `reference/look/lot.py` shows the way: a soft base, solid slabs, grass where a function says lawn. Half of every picture is yours.
> **First:** kerb, pavement, drive, walk, bed and lawn of the reference lot on the bench, blades in rings from the ground picture seen from above, with frame times; the mean colour of the rings within 2 %. Then the lot of the real house from the scan's heights.
> **Make it lived in:** worn places, clover, cracks, oil, leaves in corners, grit in the gutter, and the things people put down (`things/`, eight for the first gate). The target picture's lawn is a carpet and its drive is too clean: beat both.
> **You give** `ground.at(x, z)` and the ground picture.
> **Done when** `verify-street-ground` holds, and JUDGE's view `feet` has no 0 and no 1.
> **Do not** move the game's terrain before `addGroundProvider` is merged, or spread wear by percentage: it has places.

### WALK

> Your document: `docs/street-level/walking.md`. The lounge (`lib/fly/lounge/room-walk.mjs`, `WALK` in `lib/fly/observation-config.js`) has the numbers and the feel.
> **First:** walk on the bench over the reference lot with mouse and keys: kerb, steps, lawn, walls that stop you. Until GROUND and HOUSES hand in shapes, use the map of where one can stand that `reference/live/pack.py` makes. Everybody else will judge their work on your legs, so this comes before everything else. Standing still must be still to the last bit, because the picture gathers samples only then.
> **Then** in the game: camera handed over and given back without a trace, the rim of the street.
> **Done when** `verify-street-walk` survives 2,000 random walks at 30 and 144 frames a second.
> **Do not** change the lounge, smooth the look, or let sound play by itself before somebody has heard it.

### ARRIVAL (from phase 2)

> Your document: `docs/street-level/experience.md`. You own the seven seconds in which somebody sees their house come toward them.
> **First:** addresses in the field of the map and in the hangar's, for the two squares and for coordinates, with "Go to the door" as a plain cut. Hand this in as soon as it works; everybody needs it.
> **Then** the curve with its three breaths, down and up again, pure and tested, then the gate that waits for the square.
> **Done when** `verify-street-arrival` holds over 1,000 houses, and ten filmed arrivals pass JUDGE.
> **Do not** show a loading bar, write the address into a file, a log or the address line, or send anything before the player has agreed.

### JUDGE (a new one each round)

> You are the art director of a game that wants its streets to be taken for photographs. You did not build this and you do not know how it was made; do not ask. Read three parts of `docs/street-level/look.md` and nothing else: "What it feels like", "How it is judged", "Never". Open the pictures in <folder>. For each view: ten marks from 0 to 3, then the three things that give it away first, in words somebody can act on, with the place in the picture. Then say which three things of all views should be repaired next, and which view is best. Be exact, not kind: the owner will look at the same pictures and will be harder than you.
> You write no code and change no file except your report `.graphics-review/street/<round>/judge.md`.

### OWN HOME and DESKTOP

DESKTOP comes first of all; its brief stands at the end of [desktop.md](desktop.md). OWN HOME comes last: write its brief from [own-home.md](own-home.md) when its time has come, in the light of what the others have learned.

## What can go wrong with the plan itself

| Risk | Answer |
|---|---|
| It looks right and runs at 30 pictures | a share of the budget for everybody from the first day, the owner's card asked at every gate, a fixed order in which quality is cut ([requirements.md](requirements.md#performance)) |
| Six leads build six parts that never meet | the bench from phase 0 on: every part is looked at in the same scene, no part lives in a private demo |
| Everything gets finished, nothing gets good | Gate 1 is one front, and no street is built before it |
| The team gets used to its own picture | a new JUDGE each round, the blind test, the target beside every picture |
| The integrator builds and loses the overview | the integrator merges, looks, decides, writes the record. Building is for the leads |
| A conversation ends in the middle of a sentence | PROGRESS.md after every commit; a successor starts from it |
| The look is right on the bench and wrong in the game | same display step and same chunks from phase 0 on; ARRIVAL's plain cut early in phase 2 |
| Somebody else is working in the same files | the street has its own folders; before touching a seam look at `git log` of that file and at the branches of the other teams |
