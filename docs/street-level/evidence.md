# Evidence: what was measured, what was only tried or read, what nobody knows yet

Kept by the integrator. Everything here is from 26 and 27 December 2026, made in a cloud container with four processor threads and **no graphics card**, against the game at commit `f45cee6` (the line numbers in the other documents are from `af34dfb`). Whoever measures again writes the new number beside the old one, with date and machine.

Four words, used in all documents:

- **measured**: a number came out, and the script that made it is in [reference](reference/README.md). Three were made by throwaway scripts that were not kept: the 41 homes of today's game, the 94 % of certain numbers, the coverage of the scans;
- **tried**: it ran and was looked at, on few examples;
- **read**: in code, documentation or a licence, never run by us;
- **estimate**: worked out, not seen.

## What the plan rests on

| The plan says | How sure | Where |
|---|---|---|
| Roof, height, ground and number of a real house are free and keyless in most of the United States and much of Europe | **measured** on two squares; coverage worked out from the whole list of scans | [data.md](data.md) |
| A typed address is found in 1 to 2.5 s | **measured** on 16 public buildings: 12 in the United States, searched on this computer, 4 in France and the Netherlands through their state services | [data.md](data.md) |
| The number hangs on the right house | **measured**: 94 % certain in four American towns, 95 % of 55,310 numbered places abroad | [data.md](data.md) |
| three.js, on a page of its own, draws a house front that stands beside a traced picture | **tried**: one house, stills and a walk round it, drawn by software | below |
| The same inside the game's own pipeline | **not known** | phase 1, first milestone of LOOK |
| Measured roofs can be closed without gaps | **tried**, simplest version: 80 % of the scan's points within 15 cm in Ohio, 66 % in Alsace | [houses.md](houses.md) |
| Fronts look right for their country | mixed; every line of the style books says whether it was measured, read, or is building practice | [style-books.md](style-books.md) |
| It runs smoothly on the owner's card at 5120x1440 | **not known** | Gate 1 |
| The light of a street is traced in seconds on a card | **estimate** | Gate 1 |
| It becomes a desktop program | **tried** as a skeleton: the whole game opened and flew in it, on Linux, by software. Windows, a card and an installer: not known | [desktop.md](desktop.md) |

The rows without proof are the first work of LOOK and of DESKTOP. Do not build on them before.

## Today's game from eye level (*measured*)

One square of Powell, Ohio, 41 real houses, the game's homes against map and scan:

- 39 found, two of them drawn as two halves; 10 homes stand where there is none, 7 of these in trees;
- the matched ones are 3.0 m beside their place, turned by 2°, off by 1.6 m in width and 2.0 m in depth (middle values);
- hardly any house numbers in the game's data (the map tiles carry a sparse layer of them, used only to tell ruins from houses), none on a house; the search knows places and airports, no addresses.

The picture is [pictures/rejected-today-at-eye-level.webp](pictures/rejected-today-at-eye-level.webp).

## The chain from an address to a street (*measured*)

Run twice, the second time in an empty folder with the scripts of this repository only. Times and results are the table in [data.md](data.md): map 0.7 to 1.2 s, scan 2.5 to 3.6 s, measuring 2.5 to 9 s a square. All steps in Python and Node on a processor.

- The second run failed at first: the list of American scans refused Python's client name. The scripts now read the identical list from the project's own repository.
- One fault was found by a number, not by eye: half of all pitches in the Ohio square lay between 28.3 and 31.2°, too wide for houses of one builder. Roofs were measured over the ground under each point instead of over one height. Corrected: 29.1 to 30.2°.

## One house, traced and live (*tried*)

The same scene, made by our own scripts, from the same camera: once traced by Cycles, once drawn by three.js in a browser with the light stored beforehand. Same trees, same leaves, same last step.

![](pictures/door-traced-and-live.webp)
![](pictures/kerb-traced-and-live.webp)

**Live minus traced, in steps of 255**, mean of a small patch at named places:

| At the door, 4 m | | From the kerb, 15 m | |
|---|---|---|---|
| brick, sun and shade | -1, 0 | sky | 0 |
| door, sun and shade | -8, -8 | siding, sun and shade | +1, +1 |
| porch: ceiling, beam, post, slab | +10, +2, +1, +1 | brick, sun and shade | -10, +1 |
| side wall, trim | -1, +1 | beam, garage door, red door, curtain | -2, -5, -6, -3 |
| pumpkin, flowers, wreath | 0, -5, -6 | **panes of the garage** | **+23** |
| number plate | +10 | roof, neighbour's wall | -10, +7 |
| **pane beside the door** | **+51** | lawn, drive, pavement | -4, -2, +5 |
| | | shrubs, flowers, letter box | -10, -6, -22 |
| **middle of 15 places** | **2** | **middle of 18 places** | **5** |
| every pixel of the picture | 8.6 apart, 0.2 darker | every pixel of the picture | 10.4 apart, 2.2 darker |

**What one sees without numbers.** The pane beside the door mirrors the neighbour and the sky where the traced one is dark. The metal sill draws a bright line, because it mirrors open sky. The neighbour's side wall is a little blotchy: too few points for the light. The letter box lacks its sheen. Roof, sunlit brick and shrubs are a little darker from the kerb.

| | |
|---|---|
| Building the scene | house 69,049 faces in 0.7 s; blades 1,505,381 for the door, 993,689 for the kerb |
| Traced, four processor threads | the pair 240 s (door, 1290x860) and 136 s (kerb, 1440x810); the large targets at 80 samples 476 to 540 s |
| Light for the live one | 507 s, once |
| Live, by software | 2.4 to 3 s a picture, every fourth 4.8 to 6.4; page ready after 9 s; 88 to 135 draw calls for the picture itself; 19,594,741 triangles, nothing left out |

### The same as one file (*tried*)

[demo/street-test.html](demo/street-test.html), 48 MB, opens by a double click without a server. 88 MB of arrays packed to 35, 17 s to make it. One walks at 1.65 m over 88 % of an area of 42 by 25 m, walls and posts stop, steps carry. Ten routes were walked by script in software without an error of the page. It also opens in Electron. On 27 December the owner opened it and liked it; on which computer, and at how many milliseconds a picture, is not written down yet.

## What nobody has tried yet

- **Any frame rate of the street.** Nothing of it has been timed on a graphics card. Software needs seconds for a frame and says nothing about a card.
- **What the flight costs while one is on foot.** Known is only the flight itself, measured by the Finish Line on 26 December, build n96, 5120x1440, quiet PC: 58.7 pictures a second over Columbus and 47 over Midtown, 13 and 46 % of them late, main thread 15.1 and 18.9 ms.
- **The look inside the game's own pipeline**: its tone step, its rebuilt picture at two thirds, its shadow maps, its weather. The bench is a page of its own.
- **Motion.** No film was made. Shimmer of siding, blinds and grass while walking is the largest open question after the frame rate.
- **A whole street.** One house in full, six simpler neighbours.
- **Tracing light on a graphics card**, by Blender or in the browser (WebGPU).
- **Grass made on the card** without a list of blades.
- **Scanned surfaces.** The pictures hold none; which ones are used, and under which licence, is decided at the first milestone.
- **Electron** on Windows, on a graphics card, as an installer. **Sound**: nothing was made or heard. **Own photos and phone scans**: read only.
- **The owner's PC**: the scripts have run on Linux only. Blender's own program was not tried, only its Python module (5.3.1).
- **`roofer`**, the yardstick for roofs: read, not run.

## Where we were wrong

Kept because the same mistakes are easy to make again.

| Said | True |
|---|---|
| The first street picture is "convincing" | its maker had looked at it for hours. The owner rejected it at first sight. Since then a stranger judges ([look.md](look.md)) |
| The live picture is paler than the traced one because glass and paint mirror too much sky | said without measuring. With all reflection off the walls stayed as bright. The reason was the very last step: a short formula for AgX instead of the real curve. Noise, joints, plants and the empty mirror came on top ([renderer.md](renderer.md), fault table) |
| Roof pitches spread by 3° | our way of measuring did |
| 90 % of roof points can be asked for at once | the simplest version reaches 80 % where houses are plain. The check asks for two points fewer than the found faces allow: 83 % in Ohio, 69 % in Alsace |
| The game's probes light the street from below today | that pass is wired in and switched off (`lib/fly/finish/light/gate.js:9`) |
| Whoever stands still gets 96 samples | only photo mode does. Everywhere else the rebuild remembers some 24 |
| A jump to the house can hide behind the fall to Earth | every warp but one kind drops a curtain over the picture |
| The key H is free | it cycles the instruments. K is free |
| Ten seconds of tracing fit into an arrival of fifteen | in slices of 2 ms a picture they take 83. A second reader did the sum. The light now comes in two steps ([PERF-16](requirements.md#building-it)), and nobody has tried those either |
| The flight may keep 4 ms of the main thread while one walks | the street's own shares leave 1.5 (PERF-8). Whether that can be done nobody knows before step F8 |
| The first pair of traced and live pictures shows how close they are | the two had different trees and another door frame. Drawn again alike before any number was taken |
| Electron needs no change in the game | nearly: one short address and one temporary folder ([desktop.md](desktop.md#what-must-change-in-the-game)). Found by starting it |

## Sources

Read on 26 December 2026. A licence or a term can change: read it again on the day a file is taken. The start pages of Overture, IGN, AHN and 3DBAG are given for finding them; what was asked and answered are the addresses in the scripts.

**Data** · [Overture Maps](https://docs.overturemaps.org/) · [USGS 3DEP point clouds, list of scans](https://github.com/hobuinc/usgs-lidar) · [IGN LiDAR HD](https://geoservices.ign.fr/lidarhd) · [AHN](https://www.ahn.nl/) · [3DBAG](https://3dbag.nl/) · [Census gazetteer, post codes](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_zcta_national.zip) · [roofer](https://github.com/3DBAG/roofer), its [data requirements](https://innovation.3dbag.nl/roofer/data_requirements.html), [parameters](https://innovation.3dbag.nl/roofer/reconstruct_params.html) and [Python module](https://innovation.3dbag.nl/roofer/api_py.html)

**House numbers and letter boxes** · [Durham, North Carolina](https://www.durhamnc.gov/5624/Address-Identification-Requirements) · [Clark County, Washington](https://www.codepublishing.com/WA/ClarkCounty/html/ClarkCounty14/ClarkCounty1406/ClarkCounty14063191.html) · [USPS mailboxes](https://www.usps.com/manage/mailboxes.htm) and [Postal Bulletin 22571](https://about.usps.com/postal-bulletin/2021/pb22571/html/cover.htm) · [French numbering guide](https://adresse.data.gouv.fr/data/docs/guide-bonnes-pratiques-v4.1.pdf) · Alsace: the sheets named in [style-books.md](style-books.md)

**Surfaces and art** · [Poly Haven licence](https://polyhaven.com/license) · [ambientCG licence](https://docs.ambientcg.com/license/) · Megascans free again: [Quixel](https://quixel.com/news/update-megascans-are-going-free-again), [CG Channel](https://www.cgchannel.com/?p=179945), [Digital Production](https://digitalproduction.com/2026/11/13/quixel-megascans-free-again); [Fab licence](https://www.fab.com/eula) (not read in full) · [how a suburb was built in Unreal](https://80.lv/articles/the-suburbs-ue4-environment-breakdown)

**Rendering** · [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) · [react-three-lightmap](https://github.com/pmndrs/react-three-lightmap) · [three.js forum on global illumination](https://discourse.threejs.org/t/global-illumination/91243) · Unreal 5.9: [announcement](https://www.unrealengine.com/news/unreal-engine-5-9-is-now-available), [release notes](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes), [MCP server of the editor](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor)

**Own home** · [Brush](https://github.com/ArthurBrussee/brush) · [Spark](https://github.com/sparkjsdev/spark), [Spark 2.0](https://www.worldlabs.ai/blog/spark-2.0)

**Desktop** · [Electron 45](https://www.electronjs.org/blog/electron-45-0), [releases](https://releases.electronjs.org/), [protocol](https://www.electronjs.org/docs/latest/api/protocol), [command line switches](https://www.electronjs.org/docs/latest/api/command-line-switches), [utility process](https://www.electronjs.org/docs/latest/api/utility-process) · [Next.js standalone output, report 88844](https://github.com/vercel/next.js/issues/88844)
