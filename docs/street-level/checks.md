# Checks: how we know that something is good, right and fast

Three different questions, three different tools. A green check says that nothing is broken. It says nothing about beauty.

| Question | Answered by |
|---|---|
| Is it **right**? | scripts in Node, seconds, run by everybody after every change |
| Is it **beautiful**? | JUDGE, pictures and film at fixed views, blind test; the owner at the gates |
| Is it **fast**? | frame times on the owner's graphics card, nowhere else |

**Red first.** A check counts only when it has failed on the fault it is for. Write it, break the thing on purpose, see red, repair, see green, and put into the file's head what it was red on.

## 1. Right: the scripts

`scripts/beta-checks.mjs` picks up every `scripts/finish/verify-*.mjs` by its name, nobody edits a list. All of these are to be written; each belongs to the lead whose work it checks. They use kept test data (`scripts/finish/fixtures/street/`: the two squares, cut down, with invented numbers in the place of the real ones) and need neither network nor browser, and stay under ten seconds each.

| File | Owner | Proves | Must be red on |
|---|---|---|---|
| `verify-street-contract` | integrator | every object that crosses from one lead to another has its fields, units and `from` ([architecture.md](architecture.md)) | a field without `from`; metres that are Mercator units |
| `verify-street-off` | integrator | with the switch off nothing of the street is imported, no file is asked for, the shader text of the game is the same to the letter; with the switch on the first load does not grow by a byte | a stray import in `mounts.jsx` |
| `verify-street-budget` | integrator | triangles, points, bytes, meshes and programs of the kept squares stay under the limits of [requirements.md](requirements.md#performance), counted in Node without a card | a house of 200,000 triangles |
| `verify-street-private` | integrator | nothing in the tree or in the staged change holds a photo, a private address, a home folder path; `.street-data/` is ignored; the statistics' schema has no text and no place | a planted address |
| `verify-street-data` | SURVEY | the kept squares measure to the numbers kept with them, within 2 %; the finder answers its 16 buildings from kept replies; a broken download is refused | a scan with one byte missing |
| `verify-street-houses` | HOUSES | roofs closed, within 15 cm at most two scan points of a hundred fewer than the found faces allow (83 % in Ohio, 69 % in Alsace; the trial reaches 80 and 66), no corner more than 0.3 m above the scan; faces outward; nothing floats; openings 0.4 m from corners; number visible; no two houses of a square alike, neighbours different in at least four traits ([requirements.md](requirements.md)); same seed, same house; triangles and time in budget | one face turned; a step moved 5 cm up; a post before the number |
| `verify-street-ground` | GROUND | no hole, no fold; cross sections within 10 mm; `ground.at` equals the drawn surface within 5 mm; rim meets terrain within 20 mm; no tree in a road, a house or a drive | a slab 30 mm too high |
| `verify-street-light` | LOOK | stored light of a white box in an open field equals the formula within 3 %; no point inside a body; light does not change when a house is placed twice; `sky + bounce` never negative, never brighter than the sky allows | a face turned inward; a shared light array |
| `verify-street-arrival` | ARRIVAL | the way down has no jump, stays above ground and out of houses for 1,000 random houses; the stand point sees the number; 30 inputs give the right rows; no request before consent; after a search neither log, address line nor journal holds a word of it | a curve with a corner |
| `verify-street-walk`, `verify-street-camera` | WALK | 2,000 walks end in no wall and under no ground; same path at 30 and 144 frames a second; at rest the camera is the same to the bit; after leaving all is as before | a wall without its collision |
| `verify-street-mine` | OWN HOME | [own-home.md](own-home.md) | an answer lost when the square is measured again |
| `verify-street-desktop` | DESKTOP | [desktop.md](desktop.md) | a changed address of the page |

Besides these, as for every change in this project: `npm run verify:source`, then `test:gameplay`, `test:world` or `test:shaders` for what was touched, `scripts/verify-import-integrity.mjs` after moving a helper, `npm run verify:beta` before a milestone is handed in.

`scripts/_boot.js` pins its pages to the old game with every `FINISH_*` off. A browser check of the street must lift that with `unpinPins`, or its green proves nothing.

## 2. Beautiful: views, marks, blind test

What is judged and how it is marked stands in [look.md](look.md#how-it-is-judged). Here is how the pictures come about.

**One tool.** `scripts/finish/shoot.cjs` learns one more view, integrator's job in phase 0:

```
node scripts/finish/shoot.cjs --port=3491 --size=wide --flags=FINISH_STREET ^
     --shots="powell17@golden/street:kerb,powell17@noon/street:door,powell17@dusk/street:window" --out=<dir>
```

`golden` is a sun of 7°, `noon`, `dusk` minus 3°; covered sky by `--wx`. `street:<view>[:<house>]` puts the eye where the view says, waits until `runtime.street.state` is `standing`, holds the world as photo mode does until its 96 samples are gathered, and takes the picture. The script starts Chrome with Direct3D 11 (line 55), so it runs on the PC only; for stills in the cloud it gets a second way to start the browser, by software. The names of houses in the test squares are plain numbers of our own, not addresses. On the bench the same names work in the address line: `/dev/street?square=powell&house=7&view=door&sun=7`.

**Fixed for every picture**: day, hour, weather, seed, lens, eye, size. A comparison in which two things differ is no comparison.

**Kept** under `.graphics-review/street/<round>/` (ignored by git), with `report.json`. Beside each picture stand its three forerunners: today's game from the same spot, the last round, the target.

**Film**: eight seconds walking at 1.4 m/s, a turn at 90° a second, up the porch steps, along the pavement for 60 m, and the whole way down from the sky. Saved as eight frames and as a strip of differences between neighbouring frames: shimmer shows there before anybody sees it.

**A round**: capture (minutes), JUDGE (a fresh agent, pictures only, no story), the three worst things, one lead for each. Before the next round the lead says what they changed, in one sentence, and which picture shows it.

**The blind test**, step by step:

1. Take six ordinary houses of the same kind from Wikimedia Commons or Panoramax, free licence, no famous building, no person, similar light. Keep the links. The owner's word for it is asked once ([section 7 of the plan](../../FLY_STREET_LEVEL.md#7-open-for-the-owner)); without it JUDGE's marks count alone.
2. Cut six of our pictures and those six to the same size and shape, bring them to the same mean brightness, save them with names drawn by lot. Leave out what betrays them without looking (a watermark, a date, a letter box with an invented number).
3. A fresh agent gets the twelve, one after the other, with one question: photograph or not, how sure, and why.
4. Pass: at least two of ours taken for photographs, and none recognised "at once".
5. Write down the reasons given. They are worth more than the mark.

**Numbers beside the eye**: ten named points (sunlit wall, shaded wall, porch ceiling, white trim, lawn in sun and shade, drive, roof, sky, pane), their pixel values beside the target's. The mean colour of a photograph of such a street in the same light for the whole picture.

## 3. Fast: only on the owner's card

A cloud computer has no graphics card. What it draws takes seconds a frame and says nothing.

| What | How | Good |
|---|---|---|
| Bench, one house front | `__streetBench.frameTimes()`, production build, vsync off, 5120x1440, 600 frames | graphics card under 8 ms at the first gate |
| Street, standing and walking | milliseconds with vsync off (`pace-street.cjs walk`, `gpu-passes.cjs` for each stage), evenness with vsync on; at 5120x1440 as the game draws it, and once at full size | median 16.7 ms, 95 % within 20 ms, nothing above 50 ms |
| Main thread | `cpu-profile.cjs` | under 9 ms on foot |
| Arrival | `pace-street.cjs`, 20 places, first and second visit | [experience.md](experience.md) |
| Memory | ten visits, there and back: `soak.cjs`, taught the squares, for the page; `tour.cjs --card` for the card | at most 900 MB on the card, and it falls again |
| The flight before and after | `pace.cjs cost --arms=now,-FINISH_STREET`, `gpu-passes.cjs` at one held pose; `tour.cjs` for the whole | within 0.2 ms |

Each number goes into the report with the date, the build, the size and both arms of the comparison. The budget by parts is in [renderer.md](renderer.md), all limits with their numbers in [requirements.md](requirements.md). `gpu-passes.cjs` and `cpu-profile.cjs` know only poses in flight today: they learn `street:<view>` with `shoot.cjs` in phase 0.

## When to run what

| Moment | |
|---|---|
| after each change | the own check, seconds |
| before each commit | own checks, `verify:source`, `verify-street-private` |
| end of a round | captures of the changed views, JUDGE |
| handing in a milestone | `verify:beta`, all street checks, frame times if the card is there, film |
| before a gate | everything above, the blind test, and somebody who has not worked on it starts from a fresh checkout and gets to the picture with the README alone |
