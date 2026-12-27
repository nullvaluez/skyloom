# Street Level: the documents

Type an address, come down out of the sky, stand in front of the house. The plan and the record are in [FLY_STREET_LEVEL.md](../../FLY_STREET_LEVEL.md) at the root. This folder says what it has to fulfil and how. **State: designed and tried out in parts, nothing built into the game.**

**See it first: [demo/street-test.html](demo/street-test.html).** Get the file onto the computer with the graphics card and open it by a double click in Chrome or Edge (48 MB, no server, nothing to install). Click, then mouse and W A S D. One invented house, drawn live. Is the file missing here, because it was left out of `main`? It is on the branch: `git fetch origin phresh/funny-cori-4uhjan`, then `git archive -o street-demo.zip FETCH_HEAD docs/street-level/demo`, and unpack it (not `git show … >`: PowerShell writes the file in another encoding). Or it is made again, see [reference/README.md](reference/README.md).

| Rejected by the owner: today's game from eye level | The floor: what a front must look like at least, live and while walking |
|---|---|
| ![](pictures/rejected-today-at-eye-level.webp) | ![](pictures/target-kerb.webp) |

## Read in this order

Whoever plans: [requirements.md](requirements.md), then [work-plan.md](work-plan.md). Everybody who builds: this page, [look.md](look.md), [architecture.md](architecture.md), then your own document and your own group in the requirements. The integrator: all of it, before anything is started.

| Document | Answers | Lead |
|---|---|---|
| [requirements.md](requirements.md) | **What has to hold, with numbers: speed first, then everything else. Roadmap, open decisions** | integrator |
| [look.md](look.md) | What does it look and feel like? How good is good enough, and who says so? | JUDGE |
| [renderer.md](renderer.md) | How does light, shadow, glass and surface get that way in three.js, at what cost? | LOOK |
| [data.md](data.md) | What is known about any street, from whom, under which licence, how is it fetched and kept? | SURVEY |
| [houses.md](houses.md) | How does a measured roof become a house with a front door? | HOUSES |
| [style-books.md](style-books.md) | What do houses in Ohio and Alsace consist of, in millimetres? | HOUSES |
| [ground.md](ground.md) | Street, kerb, lawn, leaves, trees | GROUND |
| [experience.md](experience.md) | Search, the way down, keys, words, leaving | ARRIVAL |
| [walking.md](walking.md) | Body, eye, collisions, sound | WALK |
| [own-home.md](own-home.md) | How does a typical house become mine? | OWN HOME |
| [desktop.md](desktop.md) | How does the game become a program? First in the order | DESKTOP |
| [architecture.md](architecture.md) | Where does the code go, who owns which file, what does one lead give another? | integrator |
| [work-plan.md](work-plan.md) | Phases, gates, rounds, briefs to paste | integrator |
| [checks.md](checks.md) | How do we know that it is right, beautiful, fast? | all |
| [evidence.md](evidence.md) | What has been tried and measured, what only read, what nobody knows yet? Sources | all |
| [reference/](reference/README.md) | Scripts that work today: real streets as data, the target scene, the same scene live, the game as a program | SURVEY, LOOK, DESKTOP |
| [demo/street-test.html](demo/street-test.html) | The test house to walk round | everybody |

## Eight sentences to remember

1. Quality comes first: one house front that is taken for a photograph, before a second house is begun.
2. Speed belongs to quality: every part has its milliseconds and megabytes from the first day, and the flight pays nothing.
3. True size, then traced light, then fine sun shadow, then glass, then ground, and only then surfaces.
4. What is measured is right, what is guessed is typical, and the game says which is which.
5. Whoever builds does not judge.
6. All lengths in a shader are k times life size, and all of the street's own numbers are true metres.
7. The main thread is the scarce one: builders are pure and live in workers.
8. An address is private: not in the repository, not in a log, not in a picture, not sent without a yes.

## Words

| Word | Meaning here |
|---|---|
| lead | an agent with one area, its own branch, folders and document |
| gate | a picture the owner judges; without a yes nothing after it starts |
| round | build, capture, JUDGE, the three worst things, build again |
| square | one web-mercator tile of zoom 17, some 200 to 235 m across: the piece in which streets are fetched, built and lit |
| street metres | x east, y north, z up, true metres from the middle of the square |
| k | 1 / cos(latitude): how much the game's horizontal units are larger than metres |
| level 1 to 4 | how much is known: measured, mapped, outlined, seen ([data.md](data.md)) |
| style book | what houses of a region usually consist of: sizes, grammar, colours, mistakes that give a fake away |
| kit | the curved parts made in Blender: door, handle, lantern, garage panel |
| stored light | light of the sky and of all bounces, traced beforehand and kept on the points of a surface |
| band | a range of distance with its own detail |
| breath | a moment on the way down in which the camera hardly moves and the next level loads |
| traced | drawn by a path tracer, minutes a picture |
| live | drawn by the browser, many pictures a second on a real card |
| the target, the floor | the pictures `target-*.webp`: the least that is good enough |
| the program | the game in Electron, a window of its own instead of a page |
| HOMES, CITY, LAND, NATURE, LIGHT, IMAGE, AIRPORTS, SCREENS, LIFE | areas of the Finish Line, the pass before this one: [docs/finish-line](../finish-line/README.md). Leads of this pass are written the same way: SURVEY, LOOK, HOUSES, GROUND, ARRIVAL, WALK |

## Rules for these documents

They are working papers of the leads and may be changed by their owners when reality says otherwise. Where the pictures come from: [pictures/README.md](pictures/README.md). Whoever changes a number says why, in one line beside it. *Measured*, *tried*, *read*, *estimate* are used in their plain meaning; what carries none of these words is design. Line numbers are from commit `af34dfb` (`main`, 26 December 2026).
