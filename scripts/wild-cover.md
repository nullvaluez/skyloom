# Wild Earth, second round: land cover, and what the player waits for (`WILD_COVER`)

Plan and rules: FLY_WILD_EARTH.md, "Second round". Delivery only: with the same land cover data the settled picture is the same with the flag on or off. `?flags=-WILD_COVER` is the way back for one page load.

## What it does

| File | Job |
|---|---|
| `app/api/land-cover/route.js`, `lib/fly/land-cover-source.mjs` | Our own route. ESA WorldCover 2021 v200 (CC BY 4.0) read by HTTP range from the public copy on AWS Open Data, resampled to the Web Mercator tiles the game uses. One answer is a block of 4 x 4 tiles, 1024 x 1024 class codes, 5 to 150 KB |
| `lib/fly/land-cover-tiles.js` | The block grid, the one accepted form of the query, the framing. Shared by the route and the workers |
| `lib/fly/land-cover-files.mjs` | Which of the 48 x 120 squares of 3 degrees have a file, one bit each (1 KB). Made by `scripts/build-land-cover-index.mjs` |
| `lib/fly/world-cover.js` | The worker half: memory, then a store on disk (512 blocks, the place visited longest ago goes first), then the route, then the map service as before |
| `lib/fly/wild/cover.js` | The page half: the word to the workers, and the blocks fetched ahead |
| `lib/fly/wild/shader-keeper.js` | Keeps slow shader programs for the next visit |

Order of help when the route is ill: it fails, the map service is asked at once and the route is left alone for 20 s; it is slow, the map service is asked as well after 2 s and the first answer wins; both are down, no cover, as before.

Fetched ahead: the ground under the next 45 s of flight (z14, z12 and z11), all of a place the moment a warp or a menu stages it, the place under the Atlas cursor after 250 ms, and the title tour's next stop. The page hands the request to the browser's store, so no byte passes through the main thread. Vector tiles are not fetched further ahead: they took 25 to 40 ms each and were never what the forest waited for.

A forest tile now starts its map, its cover and its ground photo while the terrain is still settling the height that decides its trees, either worker takes the next tile, and the builder does the same work in half the CPU.

## Does it match the map service?

`node scripts/wild/cover-agreement.mjs` compares real tiles pixel by pixel. 76 tiles at z14, z13, z12 and z11: coast, forest edge, city, the 45 and 48 degree file seams, both sides of the antimeridian, the equator, 56 S, the 60 S and 83 N limits, open ocean. **76 of 76 identical, 100 % of pixels.** The rule that gives this is GDAL's overview pick (`landCoverLevel`). Not compared: Svalbard and north Greenland, where the service did not answer.

One difference in meaning: far out at sea, where there is no file, the service answers with a single pixel, which the game reads as "no cover". The route says "nothing here".

## Measured

RTX 5080, production build, 1600 x 900, Ultra, installed Chrome 159, while two other agents used the same machine. Compare arms, not absolute times.

@@NUMBERS@@

## What the player waited for, and what was done

1. **The ground program links for about 24 s, and many returning visits paid for it again.** Chrome writes a program to disk only when its link is resolved inside an ordinary GL command. A program watched through `KHR_parallel_shader_compile` is usually resolved outside one (`gpu/ipc/service/command_buffer_stub.cc`: the queries run in `MakeCurrent`, before the disk scope opens), so whether it survives the tab is luck. `shader-keeper.js` links any program that takes over 2.5 s once more in a worker that does not use the extension, and asks for the result long after it is done. On a bench page the ground program went from 18.3 s to 0.17 s on the second visit, with no change to the first.
2. **Programs that nothing draws.** An opaque twin of the ground program (the curtain waited for it), a third without the cascades, a fourth for the Classic look, and a second set of the cloud programs with the wrong attributes: three times 18 to 25 s and 8 + 4 s of linking a session. Dropped. The remaining small programs now link beside the ground program instead of after it.
3. **City photos behind the curtain.** Distant groups fetched their photo one at a time, and a group still being built sorted ahead of the finished one under the aircraft. The curtain waited 7 to 10 s for that one. Nearest first, four at a time: about 0.3 s.
4. Fades played out behind the curtain, which waited for them. They land at once there.

The new cloud march links in 8 to 11 s cold (the old one took 39 s) beside the ground program, so nothing waits for it.

## Left alone, because it belongs to others or would change the picture

- **The first visit ever is still about 30 s**, and it is one program. Stubbing pieces of the ground program on a bench: the sea (`coastalWater`) is 9 of 26 s; direct light 8 s; each of the three ground class bands about 4 s. Rewriting the sea's repeated noise and sky reads as loops gained nothing, nor did explicit mip reads. The change with the most in it is a ground program without the sea for tiles that have no water.
- The forest waits up to 4 s for a terrain tile fine enough to say how high it is.
- `next.config.mjs` gave every `/api` route 3 s of caching, over the year that `city-height` asked for. Both map routes are now excluded from that rule, with the flag on or off.

## Tunables

`LAND_COVER_ROUTE` in `world-cover.js`: `slowMs` 2000 (1000 to 4000) before the map service is asked too, `cacheBlocks` 512, `memoryBlocks` 8 (1 MB each, per worker), `parallel` 6, `restMs`. `REACH`, `AHEAD`, `AT_ONCE` in `wild/cover.js`. `KEEPER` in `wild/shader-keeper.js`: `slowMs` 2500, `most` 10, `cores` 6. `REVEAL_AT_ONCE` in `one-reveal-born.js`. On the server `MAX_PENDING`, `KEPT_BLOCKS`, `OPEN_FILES`, and 240 requests a minute for one client.

## Tools

- `node scripts/verify-wild-cover.mjs`: the gate, 7 s, no network.
- `node scripts/wild/cover-time.cjs`: time to a full forest after a warp, interleaved arms, with `--fault` and `--fly`.
- `node scripts/wild/cold-start.cjs`: a first visit and returns, every program timed and marked drawn or not.
- `node scripts/wild/cover-faults.mjs`: the route on the production server with its source blocked, slow, limited or talking rubbish.
- `node scripts/wild/cover-identity.cjs`: the trees and the picture, flag off against on.

## Still wrong

@@WRONG@@
