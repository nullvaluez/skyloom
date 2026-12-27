# Reference: what already works

Small scripts that show the way. They are not the game's code and are not imported by it. Everything they make goes to `.street-data/`, which git ignores (phase 0 adds the line; until then use a folder outside the repository).

The test house and its number are invented.

The quickest way to see it: open [demo/street-test.html](../demo/street-test.html) by a double click in Chrome or Edge. It is the live proof below, packed into one file.

## data: a real street in a few seconds

What each step does, the commands and the numbers to expect: [data.md](../data.md#the-steps-with-the-numbers-to-expect). Run a second time from nothing on 26 December 2026, with these scripts only; the numbers there are from that run.

| | |
|---|---|
| `find.mjs` | an address in words → place, label, how sure |
| `street-map.mjs` | place → outlines, numbers, roads of the open map |
| `scan_us.py`, `scan_fr.py` | place → laser points or height pictures |
| `houses.py` | both together → `street.json`: roofs, ridge, front wall, numbers, trees, ground |
| `plan.py` | a drawing of it, to look at before believing it |
| `roofs.py` | a trial: the measured faces closed to roofs with straight edges, and how well they keep to the scan. What is still wrong: [houses.md](../houses.md#step-1-a-closed-roof) |
| `spread.py` | the usual sizes in a square: this is where the lines marked **M** in the style books come from |

Needs Node 22 with `pmtiles`, `pbf`, `@mapbox/vector-tile`; Python 3.11 or later with `numpy scipy laspy lazrs pyproj shapely pillow`; the post code table of the US Census ([2025_Gaz_zcta_national.zip](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip), 0.95 MB). Run the Python files with `-I`: downloads are untrusted.

## look: the reference scene, traced

One lot at true size with six simpler neighbours, lawn, road and trees, made by code. All surfaces are formulas. `pictures/target-*.webp` come from here.

| | |
|---|---|
| `geo.py` | a small mesh kit: boxes with a chamfer, lofts, tubes, faces that look outward |
| `parts.py` | siding, bricks, shingles, window, door, garage door, gutter, at true size |
| `mats.py` | the surfaces with their colours, roughness and relief |
| `scene.py` | puts the house together, copies it as neighbours |
| `lot.py` | ground, slabs, kerb, road, grass, beds, trees, fence, leaves |
| `shot.py` | sky, camera, picture |

```bash
# Blender as a Python module (cloud): uv venv --python 3.13 v && VIRTUAL_ENV=v uv pip install bpy==5.3.1 numpy pillow
v/bin/python scene.py kerb.png view=kerb w=960 h=540 spp=20 grass=.6 threads=4     # half a minute on 4 processor threads
v/bin/python scene.py kerb.png view=kerb w=1920 h=1080 spp=64 threads=4            # 5 minutes
# Blender as a program with a graphics card (not tried yet):
blender --background --python scene.py -- kerb.png view=kerb w=1920 h=1080 spp=128 gpu=1
```

Views: `kerb`, `door`, `wide`, `window`, `drone`, `down`. Made with Blender 5.3.1; the sky needs 5.0 or later. A picture is traced again in parts with `crop=`; but after a change in the scene the grass and the leaves fall differently, so trace the whole.

## live: the same scene in the browser, nothing traced at that moment

```bash
v/bin/python live/export.py .street-data/proof view=kerb grass=1 spp=48 lean=1 threads=4      # the light: 8 1/2 minutes on 4 threads
python3 live/smooth.py .street-data/proof                                                     # few rays leave noise: mean over random small boxes
python3 live/mortar.py .street-data/proof                                                     # joints take the light of their bricks
v/bin/python live/tone.py .street-data/proof                                                  # Blender's own colour curve as a table
node live/shoot.cjs kerb-live.png data=.street-data/proof w=1920 h=1080 n=12 sec=120          # a picture, drawn by software
node live/shoot.cjs kerb-live.png data=.street-data/proof w=5120 h=1440 n=64 gpu=1            # the same on the graphics card, with frame times
node live/shoot.cjs serve data=.street-data/proof                                             # an address: open it in Chrome and walk about
python3 live/pack.py .street-data/proof street-test.html                                      # everything in one file that opens by a double click, 17 s
```

`shoot.cjs` and `pack.py` find three.js in the project's `node_modules`. In the walking page: click, then mouse and W A S D, Shift for faster, Q and E for lower and higher, R draws at two thirds of the size, H hides the line, Escape lets the mouse go. The line at the bottom shows how long a picture takes, the graphics card's work included. While one stands still the picture gathers samples.

| | |
|---|---|
| `export.py` | the scene as plain arrays, the light of the sky and all bounces stored on its points. `spp` is the number of rays for wide smooth faces; bricks, laps and leaves lie close and get a sixth of it. `lean=1` takes trees with fewer, larger leaves |
| `smooth.py`, `mortar.py` | the mean over neighbours that few rays need, and the light of the joints |
| `tone.py` | the last step (AgX, medium high contrast) taken from Blender, checked against known colours: off by 0.16 of 255 in the mean |
| `bench.js`, `page.html` | the whole renderer of the proof in under 200 lines: two sun maps, stored light, glass with a mirror, blades, AgX, and the walk |
| `pack.py`, `unpack.js` | the proof as one file: places to a 65,000th of a mesh, light to 1 %, a blade as six numbers; and the map of where one can stand |
| `noise.py` | measures how wide the page's noise spreads against Blender's. It was 1.45 times too wide, and the brick turned pale from it |

## desktop: the game as a program

Three files of a skeleton and one that drives it. *Tried on 27 December 2026 on Linux without a graphics card*, with Electron 45.8.2 and the game's own production build; what came out and which traps lie there: [desktop.md](../desktop.md#what-was-tried-27-december-2026).

```bash
npm i electron@45.8.2                                                          # in a folder outside the repository, until phase "the program" begins
GAME_DIR=<checkout with node_modules and a production build> npx electron reference/desktop/main.mjs
```

| | |
|---|---|
| `main.mjs` | the window, the fixed address `skyloom://game/`, the way to the server, the rules of safety |
| `server.mjs` | Next's own server in a process of its own, for this computer and this start only |
| `preload.cjs` | the one thing the page learns: that it is a program |
| `drive.cjs` | Playwright opens it, follows a link, reads the words, takes a picture |

## What the proof does not have

**The live proof lacks**: levels of detail, culling, merged draws, relief from pictures, rooms at the garage, moving branches, any weather. It shows that the look is possible. How fast it can be, nobody knows before it has run on a real card: **run it there first** (step F5 of the [work plan](../work-plan.md)).
