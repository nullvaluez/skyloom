# Street Level

The plan and the record of the pass that lets a player type an address and stand in front of the house. Started on 26 December 2026. **Nothing of it is built into the game.** What exists:

- **a test house one can walk round**: [docs/street-level/demo/street-test.html](docs/street-level/demo/street-test.html), one file, a double click in Chrome or Edge;
- **[numbered requirements](docs/street-level/requirements.md)**, speed first, with a roadmap and the decisions that are open;
- this plan and sixteen documents in [docs/street-level](docs/street-level/README.md);
- working scripts for the data, the look and the desktop program, and pictures of the goal.

## 1. What is asked, and when it is done

The owner wants to go anywhere and feel like being there: type any address, one's own home, someone else's, a house in Europe, a landmark, and be dropped in, in the way of Grand Theft Auto, to walk, to look round, to look closer. Every house is its own and carries its number, not only one that was prepared. The owner assumes that the game becomes a desktop program (Electron) before this heavy work begins. For the prototype everything is kept on the player's own disk. **The street has to look incredibly good, and it must not cost the game its speed.** The first eye-level picture of today's game was rejected as nowhere close.

It is done when:

1. Somebody who knows such houses looks at a still for five seconds and cannot say from the kerb what gives it away, and from four metres names one thing at most.
2. They walk, turn, climb the steps, and nothing they see breaks it: nothing pops, flickers or swaps.
3. A typed address opens its street in 8 seconds when it is kept, in 15 when it is new.
4. Roof, height, ground, trees and number are the true ones wherever somebody has measured them, and the game says in plain words what it knows and what it guesses.
5. Two minutes of answers turn a typical house into one's own.
6. It runs at 60 pictures a second at 5120x1440 on the owner's PC, and the flight is as fast as without it.
7. With the switch off the game is the one before, and the owner has walked down their own street and said yes.

## 2. Where the game stands

- **From the air** suburbs are real: homes on their lots, drives, trees, seasons, lit windows. That is what makes the idea good.
- **From eye level** the same homes are boxes with painted windows, lawns are blurred photographs, and nothing has a number. Measured on 41 houses of one square: 39 found, 10 drawn where there is none, 3.0 m beside their place, the ridge off by 1.5 m ([houses.md](docs/street-level/houses.md)).
- **The search** knows places and airports, no addresses. No house has a number; the map tiles carry a few, used only to tell ruins from houses.
- **What helps**: the lounge has a good walk at eye level, photo mode gathers 96 samples when nothing moves, sun shadows can go down to centimetres, the arrival already knows how to wait.
- **What is short**: the main thread. In flight it needs 15.1 ms a picture over Columbus and 18.9 over Midtown (*measured* on 26 December, build n96). On foot everything together may take 9.
- The aerial photograph is Esri's, not Google's. Google's pictures and models may not be used for this, by its own terms.

## 3. Decisions that shape everything

1. **Built, not photographed.** Houses are put together from true measurements and true parts. Photographs of streets are not free, not ours, and freeze one hour of one day.
2. **Truth first, then the typical, then the player.** Laser scans, open maps and open address registers give roof, height, ground, trees and number. What nobody has measured, the front above all, comes from a style book of the region. What the player says beats both.
3. **We stay with three.js, and it is enough.** The same test house was drawn by a path tracer and live in the browser. What makes the difference is true size, traced light and fine sun shadows, not the engine ([renderer.md](docs/street-level/renderer.md)). If the first gate fails, the owner decides about Unreal.
4. **The light is traced beforehand and stored on the house**; only the sun is live. This is what the game has never had at eye level.
5. **One house front before anything else.** No street, no arrival and no editor until the owner has said yes to one front with its lawn, live on their own screen.
6. **The one who builds does not judge.** A fresh art director each round, blind tests, the target beside every picture.
7. **Everything local.** `.street-data/` on the player's disk, behind one small module, so that the desktop program needs no change. No typed address leaves the computer without a yes, none is written down anywhere.
8. **One builder for the whole world.** Nothing is made by hand for an address. A square of 230 m is fetched, measured, built and lit when somebody asks for it: what is known there, a style book of the region, and a seed that belongs to this house alone. So every house is its own, and the same one next year.
9. **Speed is a requirement, not a phase.** Each part has its share of the budget from the first day, and a fixed order says what is given up first when a card is too slow ([requirements](docs/street-level/requirements.md#performance)).
10. **The program first.** A known browser, a disk of its own, WebGPU for certain. Assumed by the owner, to be confirmed.
11. **Behind one switch**, `FINISH_STREET`, off. The game before it stays whole, on phones too.

## 4. The leads

| Lead | What the player gets | Document |
|---|---|---|
| **SURVEY** | the true street: where every house, roof, tree and number is | [data.md](docs/street-level/data.md) |
| **LOOK** | light, shadow, glass and surfaces one believes | [renderer.md](docs/street-level/renderer.md) |
| **HOUSES** | houses as they are built there, each its own | [houses.md](docs/street-level/houses.md), [style-books.md](docs/street-level/style-books.md) |
| **GROUND** | kerb, slabs, lawn, leaves, trees, setts | [ground.md](docs/street-level/ground.md) |
| **ARRIVAL** | an address in the search, seven seconds from the sky to the door, a closer look, honest words | [experience.md](docs/street-level/experience.md) |
| **WALK** | a body, an eye, footsteps, the sound of the place | [walking.md](docs/street-level/walking.md) |
| **OWN HOME** | two minutes, ten answers, my house | [own-home.md](docs/street-level/own-home.md) |
| **DESKTOP** (first) | the game as a program | [desktop.md](docs/street-level/desktop.md) |
| **JUDGE** | nobody gets away with "good enough" | [look.md](docs/street-level/look.md) |
| **integrator** | one game instead of six parts | [architecture.md](docs/street-level/architecture.md), [work-plan.md](docs/street-level/work-plan.md) |

## 5. The way, and the six times the owner looks

| Gate | The owner sees | and decides |
|---|---|---|
| 0 | today's game as a program of its own, as fast as in Chrome | is this my game? |
| 1 | one real house front with lawn and kerb, live, large, at four hours of light | does this look real to you? |
| 2 | two real streets in the game, Ohio and Alsace | may it go into your own build? |
| 3 | an address typed, the way down, walking, leaving | is this the way it should feel? |
| 4 | any address, and their own home made their own | which regions next? |
| 5 | the program as others would get it | contracts, price, release |

What must hold at which gate, what can run side by side, when to stop and think again: [the roadmap](docs/street-level/requirements.md#roadmap). Steps, briefs and rules: [work-plan.md](docs/street-level/work-plan.md).

## 6. What changes for the player

- The field that finds cities finds houses.
- A new key in flight: K, look closer.
- Home is a place on the map, and it can be put right.
- Nothing else. Who never types an address plays the same game.

## 7. Open for the owner

All eleven questions with a proposal, and what happens without an answer: [requirements.md](docs/street-level/requirements.md#open-for-the-owner). The ones that hold something up:

1. **The first number.** Open the demo on the PC with the RTX 5080, whole screen, and read the milliseconds at the bottom. Up to 16 is smooth.
2. **The program before the street?** Assumed.
3. **Numbers where no register is open** (United Kingdom, India, much of Africa and Asia): none, or counted along the street and said to be guessed? Until an answer: none.
4. **Surfaces.** May the team download a named list of CC0 surfaces (Poly Haven, ambientCG)? Quixel's Megascans are free again since 5 November 2026 and better, but need the owner's own sign-in at Epic and may never lie in this public repository.
5. **Cars near the player.** Today's do not hold up within 15 m. Build one well, buy, or none.
6. **Free photographs of ordinary houses** (Wikimedia Commons, Panoramax): may agents look at them, for the style books and the blind test?
7. **Before anything is sold:** contracts with Esri (photograph), Open-Meteo (weather) and the sources of the live traffic. They take longer than the code.

## 8. Record

| When | What | Result |
|---|---|---|
| 26 December 2026 | Question, research, recommendation | today's game from eye level: rejected. The recommended way: accepted |
| 26 December 2026 | Two real streets fetched and measured, address finder, traced target pictures, the same house live in the browser | [evidence.md](docs/street-level/evidence.md) says what was measured and what was not |
| 26 December 2026, late | The test house as one file to walk round | the owner opened it and liked it. Milliseconds on their PC: not known yet |
| 27 December 2026 | Traced and live drawn again from the same scene and compared at 33 places | 2 of 255 apart at the door, 5 from the kerb, in the middle |
| 27 December 2026 | The unchanged game started in Electron, in the cloud, by software | it opened a link, flew over Ohio and kept its data; five traps found and noted ([desktop.md](docs/street-level/desktop.md)) |
| 27 December 2026 | The owner: requirements in full, speed in mind, probably Electron first, a roadmap together with the session that works on `main` | [requirements.md](docs/street-level/requirements.md); this session ends with it |

## 9. Where to pick up

1. **With the owner**: the first number, then the order. The proposal is the [roadmap](docs/street-level/requirements.md#roadmap): the Finish Line goes on as agreed, then the program, then phase 0.
2. **The program**: milestone 1 of [desktop.md](docs/street-level/desktop.md#milestones), from the skeleton in `docs/street-level/reference/desktop`.
3. **The street**: phase 0, step F1 in [work-plan.md](docs/street-level/work-plan.md#phase-0-foundations).

These documents were written on the branch `phresh/funny-cori-4uhjan`. The demo (48 MB) is a commit of its own there, so that it can stay out of `main`.

To start a session for the program, give it this:

> You are the lead DESKTOP of this repository. Read `CLAUDE.md`, `FLY_STREET_LEVEL.md`, `docs/street-level/desktop.md` and in `docs/street-level/requirements.md` the parts "In one minute", "Performance" and "Desktop: the program". Do milestone 1 on my PC, show me the numbers beside Chrome, then milestone 2 up to Gate 0. You may commit on a branch of its own. Ask me before every push.

To start a session with a team for the street, give it this:

> You are the integrator of the pass "Street Level" of this repository. Read `CLAUDE.md`, `FLY_STREET_LEVEL.md`, `docs/street-level/README.md`, `docs/street-level/requirements.md`, `docs/street-level/look.md` and `docs/street-level/work-plan.md`, in this order, and open the pictures in `docs/street-level/pictures/`. Then do phase 0 of the work plan step by step, and after it start phase 1 with one agent for each lead, using the rules and briefs at the end of the work plan. You and the leads may commit on this pass's branches; nobody pushes without my word. Keep the record in `FLY_STREET_LEVEL.md`. Everything stays local. Show me nothing unfinished as finished; call me at Gate 1, or earlier when one of the open questions holds you up. The picture has to be incredibly good and it has to be fast: the targets in the folder are the floor, not the goal, and the budget is part of the picture.
