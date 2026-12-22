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

A file that fails a read is closed and opened afresh once: the TIFF reader keeps a failed directory read inside the open file and would refuse that tile for good. Each open file keeps up to 512 blocks of 32 KB, and six files stay open.

Order of help when the route is ill: it fails, the map service is asked at once and the route is left alone for 20 s; it is slow, the map service is asked as well after 2 s and the first answer wins; both are down, no cover, as before.

Fetched ahead: the ground under the next 45 s of flight (z14, z12 and z11), all of a place the moment a warp or a menu stages it, the place under the Atlas cursor after 250 ms, and the title tour's next stop. The page hands the request to the browser's store, so no byte passes through the main thread. Vector tiles are not fetched further ahead: they took 25 to 40 ms each and were never what the forest waited for.

A forest tile now starts its map, its cover and its ground photo while the terrain is still settling the height that decides its trees, either worker takes the next tile, and the builder does the same work in half the CPU.

## Does it match the map service?

`node scripts/wild/cover-agreement.mjs` compares real tiles pixel by pixel. 76 tiles at z14, z13, z12 and z11: coast, forest edge, city, the 45 and 48 degree file seams, both sides of the antimeridian, the equator, 56 S, the 60 S and 83 N limits, open ocean. **76 of 76 identical, 100 % of pixels.** The rule that gives this is GDAL's overview pick (`landCoverLevel`). Not compared: Svalbard and north Greenland, where the service did not answer.

One difference in meaning: far out at sea, where there is no file, the service answers with a single pixel, which the game reads as "no cover". The route says "nothing here".

## Measured

RTX 5080, production build, 1600 x 900, Ultra, installed Chrome 159, while two other agents used the same machine. Compare arms, not absolute times.

**Time from a jump to a full forest**, seconds, each round (60+ = not full after a minute). Cold = first visit in a new browser profile, warm = back after the other four places. "First player" = our route with an empty server, "later" = with the server's answers made.

| | Smokies | Zion | Swiss Alps | Black Forest | Powell |
|---|---|---|---|---|---|
| Cold, before | 54, 60+ | 6.3, 7.8 | 60+, 7.9, 15.5 | 60+, 60+ | 60+, 60+ |
| Cold, first player | 5.3, 5.2, 6.6 | 5.7, 5.7, 5.6 | 5.8, 6.0, 6.4 | 5.0, 5.3, 10.3 | 5.6, 5.7, 5.8 |
| Cold, later | 4.9, 4.6, 4.5 | 5.7, 5.7, 5.6 | 5.8, 5.6, 6.1 | 5.2, 4.9, 5.0 | 5.8, 5.7, 5.6 |
| Warm, before | 7.8, 7.8 | 5.9, 60+ | 28, 5.1 | 7.7, 5.6 | 35, 60+ |
| Warm, first player | 4.0, 3.7, 4.0 | 5.6, 5.6, 5.6 | 4.2, 4.2, 3.9 | 3.8, 4.1, 4.0 | 5.7, 5.5, 5.6 |

The map service refused or timed out on 596 of 1,413 requests in these runs, so the "before" rows are one bad morning. On its better days it took seconds.

**In flight, 40 s**, share of the wanted near trees standing (mean, and the worst tenth): Smokies at 250 m/s 0.81 and 0.60 before, 0.99 and 0.98 now; Black Forest at 700 m/s 0.74 and 0.45 before, 0.98 and 0.93 now. No tile was sketched from the vector map for want of cover (27 and 122 before, over two flights each).

**From opening the page to flying over New York**, seconds, final build:

| | Before | Now |
|---|---|---|
| First visit ever | 29.7, 36.4, 29.2 | 30.5, 28.6, 27.0 |
| Back again | 22.2, 16.5, 17.3, 17.2, 20.2, 17.9 | 11.1, 9.1, 10.7, 9.6, 9.6, 10.0 |

With the keeper saving only while paused: 28.4 the first time, 9.1 and 9.2 back again.

**The page crash.** Once in 144 jumps: the third jump of the first run, flag off, with two other agents on the machine and before the tool recorded codes or dumps. The 141 jumps after it had none. No cause known.

## What the player waited for, and what was done

1. **The ground program links for about 24 s, and many returning visits paid for it again.** Chrome writes a program to disk only when its link is resolved inside an ordinary GL command. A program watched through `KHR_parallel_shader_compile` is usually resolved outside one (`gpu/ipc/service/command_buffer_stub.cc`: the queries run in `MakeCurrent`, before the disk scope opens), so whether it survives the tab is luck. `shader-keeper.js` links any program that takes over 2.5 s once more in a worker that does not use the extension, and asks for the result long after it is done. It does so only while nobody sees it (tab hidden, game paused, behind the curtain of a jump): writing one program down holds up the GPU process for about 0.3 s, and the first version did it in flight, one frozen frame of 250 to 400 ms a program. A player who never pauses, jumps or looks away saves nothing and starts as slowly next time. On a bench page the ground program went from 18.3 s to 0.17 s on the second visit, with no change to the first.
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

- **The first visit ever is still about half a minute.** See "Left alone" above for where it goes.
- **Zion and Powell are no faster warm than cold** (5.6 s): there the wait is for terrain, not for cover.
- The numbers above are from `next start` on one computer. Nobody has seen the route on Vercel, where a function has its own time limit and each instance its own memory. The first player in a place pays for the read from AWS (a median of 0.7 to 2.5 s a block here); the CDN has it for a year after that.
- If ESA publishes a new edition the URL must change with it: answers are cached as immutable.
- Not run on a six-core laptop, where the second link of the ground program (the shader keeper) competes with the first.
