# Skyloom

A flight game over the real Earth, in the browser: satellite terrain, live air traffic, free flight, takeoff and landing, an airport lounge. Next.js 16 (App Router), React 19, three.js r185 with React Three Fiber, zustand. `app/page.js` boots into `components/fly/FlyMode.jsx`.

**This file is read at every start: it holds only what applies now, and stays under 6 KB.** Look things up where they stand, never read a record whole:

| You want | Read |
|---|---|
| what bites in the part you touch | its row in [docs/traps.md](docs/traps.md) |
| a switch, who reads it, its record | [docs/switches.md](docs/switches.md) |
| where the code of a concern starts | the table in [AGENTS.md](AGENTS.md) |
| visual direction | [PRODUCT.md](PRODUCT.md) |
| the current pass, its record, how to publish | [FLY_FINISH_LINE.md](FLY_FINISH_LINE.md), sections 10 and 11; designs and contracts in [docs/finish-line](docs/finish-line) |
| the next pass: any address, on foot in front of the house (planned, nothing built) | [FLY_STREET_LEVEL.md](FLY_STREET_LEVEL.md), then [docs/street-level](docs/street-level/README.md) |
| what older rounds did | search [FLY_HISTORY.md](FLY_HISTORY.md) (55,000 tokens) and the `FLY_*.md` named after the subject |

## The current work: the Finish Line

Areas rebuilt for desktop High and Ultra, judged at 5120x1440. One switch an area, `FINISH_<KEY>`; code in `lib/fly/finish/<key>/` and `components/fly/finish/<key>/`, art in `art/finish/<key>/`, assets in `public/finish/<key>/`, checks in `scripts/finish/verify-<key>*.mjs`. Touch devices and players who saved Medium or Low play the game before it: do not delete the older systems. Judge on the production build with `scripts/finish/` `tour.cjs`, `shoot.cjs`, `judge.cjs`; `next start` reads `public/` live, so never merge under a server that is filmed or played.

## Rules that always hold

1. **Git.** Commit, push and deploy only when the owner asks, and ask again before every push to `main`. The repository is public: no names, mail addresses, home folder paths or private notes. Never `git gc`, `repack` or `prune` (one packed object is damaged); call git with `-c gc.auto=0 -c maintenance.auto=false`. Leave uncommitted work of others alone.
2. **Switches.** Every change of look or behaviour sits behind a block in `lib/fly/fly-constants.js`, read only through the module of its pass. `?flags=NAME` and `?flags=-NAME` for one page load. Off means the game before the change. A new look ships on only after the owner has seen it, still and in motion.
3. **No keys, no tokens**: Esri imagery, AWS Terrarium, OpenFreeMap, open ADS-B feeds, Open-Meteo. The attribution bar is always visible, on photos too.
4. **Assets**: our own, or a licence checked for that very file, entered in [CREDITS.md](CREDITS.md). Ask before downloading from third parties.
5. **Numbers**: frame rate and look count only on the owner's PC (RTX 5080). Say plainly what was not measured, seen or heard.
6. **Next.js 16 differs from what you know**: read `node_modules/next/dist/docs/` before using an API.

**The owner's taste.** Cities keep the buildings' own colours and deep shadows, with distance that glows. Never grey, washed out, brown or one cream. No fog in or near a city or at cruise height; a clear report stays a clear sky. Nothing pops, flickers or swaps. They fly at 1,000 to 3,000 ft at the real hour, often into a low winter sun: judge there first.

## Checks

`npm run verify:source`, then `test:gameplay`, `test:world` or `test:shaders` for what you touched; `npm run verify:beta` runs all of them and the Finish Line's. A release adds `build:beta`, `smoke:beta`, `smoke:ultra`.

- A check proves something only if it was red on the fault first; frozen numbers move only with a measured reason beside them.
- Pin both arms of a comparison and hide what moves by itself. A freshly loaded place and one reached after minutes of flying differ: players live in the second.
- `scripts/_boot.js` pins a harness to the old game, `FINISH_*` off: lift it with `unpinPins`, or its green proves nothing.
- After moving a helper run `scripts/verify-import-integrity.mjs`: neither the build nor ESLint notices a missing import.
