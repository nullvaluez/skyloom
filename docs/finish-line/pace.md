# PACE: steady frames

Design for `finish-pace`. "Measured" is a number from this PC today; "estimate" is mine. Main-thread numbers are per frame, over Manhattan.

## 0. Verdict

The main thread does the same work again every frame: it sets up every draw as if it were the first, walks and re-multiplies a scene in which 40 of 430 objects move, and asks the terrain the same questions. None of that needs a new picture, only memory. So I build four systems that remember, in this order:

1. **The short way to a draw** (M1, running): the first draw of a program in a pass goes through three, every later one sends only what differs.
2. **One membership of the scene** (M1): matrices, culling, preflight, shadow and reflection lists from one record that knows what changed.
3. **Answers instead of questions** (M1, M2): ground heights kept with the tile that gave them; engines wake when something changed, not every frame.
4. **Arrivals that fit into a frame** (M2): uploads, first uses and index builds go through one queue with one budget. A light ground program shows the world while the full one compiles.

Memory goes first in time, because fourteen builders share 68 GB: one page holds 5.3 GB of commit at 1600x900 (measured), and at least 1.5 GB of it is forgotten canvases, idle worker heaps and copies of what the card already has.

## 1. What the player feels today

- 27 ms at 5120x1440. IMAGE takes the card to about 10; then 20 to 35 ms of main thread are left, which is 30 to 45 frames a second, uneven.
- Two freezes of up to a second just after entry; then single frames of 50 to 250 ms whenever tiles, buildings or programs arrive.
- 30 to 60 s of curtain on a first visit.

## 2. Where the milliseconds go (639 frames, sampler on, 20.8 ms)

| ms | What | Answer |
|---|---|---|
| 4.7 | main pass: set-up and calls of 200 draws; the 66 ground tiles are half of it (measured: 3.7 of 7.8 ms with timers) | 1 |
| 1.55 | three shadow cascades, 60 draws, 40 of them buildings | 1, 2 |
| 1.3 | walk and cull .85, matrices .43 | 2 |
| .9 | preflight .61, shadow registration .30 | 2 |
| 1.07 | mirror of the shore, a second scene pass | 1, 2 |
| 3.2 | streaming engines: skyline 1.0, forest .53, buildings .52, bridges .28, canopy, parcels, stand-ins; 1.3 of it ground queries | 3 |
| 1.0 | HUD label canvas | SCREENS |
| 1.4 | post chain, sky, other callbacks | 1 |
| 3.0 | native, outside JavaScript: command buffer, uploads, compositor, garbage | 1, 3, measured apart |

## 3. The design

### 3.1 The short way to a draw (`finish/pace/submit.js`)
Wraps `renderer.renderBufferDirect`. For each program, material and geometry it keeps a record: which uniforms are the material's own (found by comparing holders between materials, so no list to maintain), the vertex array, the index type. A pass is one camera into one target in one render call. Inside a pass the first draw of a program takes three's way and fills everything shared; later ones compare the material's few own values, set three matrices, bind and draw. Empty draws are left out. Anything it does not know (skins, lines, sprites, changed versions, new textures) goes three's way.
- It works for every material of every area without a line from them. No shader text changes, no compile.
- Proof: `scripts/finish/verify-pace.mjs` runs three's real renderer twice over a recording context, through 24 random worlds with every kind of change the game makes, and compares program, all uniforms, textures, buffers, state and arguments at every draw. Equal lists are equal pictures. An audit in the game does the same against the live caches.
- Why not a uniform block for shared values: it needs new shader text and compiles for all programs, and wins only the first draw per program. It stays open as step two for the ground.

### 3.2 One membership (`finish/pace/scene.js`)
A flat list of the scene in drawing order, kept by child events. Per node the last position, rotation and scale: unchanged means its matrix is not composed again. Per drawable a world sphere, renewed when its matrix or geometry changes. From it come the main list, the shadow lists (IMAGE's atlas and today's cascades), the mirror's list and the preflight's "what changed". `castersIn(frustum)` and `drawablesIn(frustum)` are offered to IMAGE and LAND.

### 3.3 Answers instead of questions
- Ground heights: one answer per place and tile version, kept in the record that asked; a tile that lands wakes only the records inside its box (the change log of `terrain-ground-query.js` has the boxes).
- Engines tick when something in their ring changed, when the aircraft has moved a cell, or every eighth frame, in turns.
- Nothing allocates in a settled frame; the target is under 50 KB.

### 3.4 Arrivals
- One arrival queue: buffer uploads, texture uploads, first draws of a program and index builds, each with a measured cost, together at most 3 ms a frame in flight and 12 behind the curtain.
- The ground program: today one text of about 200 KB that links for 24 to 33 s on a cold card. A light twin (same geometry, bend, photo, relief light, haze) links in under a second and draws the world; the full one takes over tile by tile through the existing dithered fade.
- Shader lab without the game: a page that compiles one text and times it, to find which blocks cost the seconds. LAND and NATURE get the list.

### 3.5 Memory
Measured at 1600x900 after 20 s of flight, 2.85 GB in the page and 2.16 GB in the GPU process:

| MB | What | Answer |
|---|---|---|
| 450 | canvases of 8192, kept by the texture-pack workers after their last picture | give them back |
| 860 | heaps of about 28 workers, half of it empty young space | one pool of vector workers instead of eight, idle ones closed |
| 555 + 370 | arrays and picture buffers | drop copies the card has, keep a way to reload after a lost context |
| 2160 | GPU process | list by texture and buffer, then decide with the owners |

Goal: 2.5 GB in all.

## 4. Files and seams
Mine: `lib/fly/finish/pace/*`, `stream-pace.js`, `frame-lean.js`, `frame-loop-lean.js`, `composer-preflight.js`, `terrain-draw-batch.js`, `scripts/finish/pace.cjs`. Hooks of a few lines: `FlyCanvas.jsx` (install), `texture-pack.worker.js` (free the canvas), engines (wake conditions), `terrain-engine.js` (change log). Each on its own commit.

## 5. What it is worth (estimate, ms of 20.8)
Short way 4.5, membership 2.5, answers 2.0, calls saved in native code .8: about 10. LAND's mirror and SCREENS' labels take another 1.8.

## 6. Milestones
- **M1**: memory quick wins; short way; membership for matrices, preflight and shadow registration; ground answers for skyline, forest and buildings. Check: `pace.cjs cost --toggle`, parked and in flight.
- **M2**: arrival queue, light ground program, worker pool. Check: `pace.cjs stalls`, 60 s in flight and turning, no frame over 50 ms; first visit under 10 s.
- **M3**: garbage, budget table of all areas, whatever the newest merge brought.

## 7. How I know it worked
Equality as in 3.1; cost in turns inside one page, in CPU ticks of the thread, so that other builders' load does not count; stalls by name from a sampled flight; memory from Chrome's own report. The table of who costs what comes from `pace.cjs cost --arms=now,-FINISH_X` on `finish/int`, once a day of work.
