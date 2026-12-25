# VENDORED: three-tile 0.12.1

> Round 24 "Smooth World", agent **A PACE**, milestone W1a (`FLY_ROUND24_PLAN.md`
> §3 A.1; evidence `scripts/r24-recon.md` A2 / T1–T5 / FL-02 / FL-03).
> **The copy landed BYTE-VERBATIM** (except the ONE import rewrite recorded
> below) in its own commit, `b64457b`, so `git` holds a permanent verbatim
> baseline that every later patch is diffed against. Patches are listed in the
> PATCH LEDGER below; `scripts/verify-vendor-three-tile.mjs` proves the
> upstream baseline and the original marked-patch rules against immutable
> main `0ff2a3f`. The reviewed graphics integration is separately checked
> against [vendor-three-tile-integration.json](../../../../scripts/vendor-three-tile-integration.json).

## What was vendored

| Vendored file | Upstream file | sha256 (upstream, as shipped by npm) | sha256 (vendored, this tree) |
|---|---|---|---|
| `lib/fly/vendor/three-tile/index.js` | `node_modules/three-tile/dist/index.js` | `99a4e751a6412940b5432947904ad8399b30b70b66a5927929bf2da0590293d7` | `99a4e751a6412940b5432947904ad8399b30b70b66a5927929bf2da0590293d7` (identical) |
| `lib/fly/vendor/three-tile/plugin.js` | `node_modules/three-tile/dist/plugin/index.js` | `0eac27756b8e36cdef89e278dadd90cd8900f2febe68972a63f933900f8d94c5` | `a8b8b7afbb5c51f787ad048993e23715eb3f8a3382e94783e703aadb8c1e2e21` (one line differs) |

- Package: `three-tile@0.12.1` (`"module": "./dist/index.js"`, `"./plugin"` →
  `./dist/plugin/index.js`), 1,986 + 6,257 lines of readable Vite ESM.
- Both files are ESM. `index.js` imports ONLY from `"three"`. `plugin.js`
  imports from `"three"` and (after the rewrite) from `"./index.js"`. Nothing
  else — no relative asset loads, no `new URL(..., import.meta.url)`, no
  dynamic `import()`. The DEM/LERC/Martini workers are inline minified source
  strings turned into Blob URLs at runtime (`index.js` ~:1118, :1170, :1221),
  so the module's location on disk does not affect them.

## The ONE change: the plugin's core import

`plugin.js` line 2, and nothing else:

```
- } from "three-tile";
+ } from "./index.js";
```

**Why it is mandatory, not cosmetic.** The plugin registers its loaders into
the `LoaderFactory` singleton it imports (`ArcGisSource`/`ArcGisDemSource`
land in the same registry `TileMap` reads). If the plugin kept importing the
npm package while the app imported the vendored core, there would be TWO
`LoaderFactory` module instances: the app's `TileMap` would look up a DEM
loader in a registry the plugin never wrote to, and every tile would fail to
resolve a loader. (Recon A2 records the same conclusion from the R22 tree.)

## License

MIT. The package's own `package.json` declares `"license": "MIT"` and
`"author": { "name": "GuoJF", "email": "hz_gjf@163.com" }`;
`"repository": "git+https://github.com/sxguojf/three-tile.git"`.
**No LICENSE file ships inside the npm tarball** (`files: ["dist"]` — the
published tarball contains only `README.md`, `package.json` and `dist/`), so
the MIT grant is recorded here from the package manifest's own declaration
rather than copied from a shipped license text. The upstream repository is the
canonical place for the full MIT text.

This is third-party CODE, not an asset: it is credited here and in `README.md`,
NOT in `lib/fly/assets.js`. That manifest is the asset ledger whose entry count
is arithmetic in `verify-fleet` / `verify-hangar`, and `CREDITS.md` is generated
from it (`scripts/gen-credits.mjs`) — adding a code dependency there would move
a frozen count for no licensing benefit.

## Why vendor at all

Every pacing fix this round needs to change module-private functions in the
bundle (`We`/`Re` — the skirt boundary-edge finder; `Timer.reset`;
`Tile._LODEvaluate`; `TileLoader.update`; `TileMap.update`). They are not
exported, so a monkey-patch cannot reach them; `patch-package` would put the
same edits somewhere `git` cannot review. Vendoring puts them in the app tree,
under review, with this ledger.

## Dependency wiring changed in the same commit

- `package.json`: `three-tile` removed from `dependencies`; the
  `overrides: { "three-tile": { "three": "$three" } }` block removed with it
  (it existed only to force the peer three onto 0.185.1; there is no longer a
  package to override). `package-lock.json` updated by `npm uninstall
  three-tile` — 13 deleted lines, CRLF endings preserved.
- `next.config.mjs`: `transpilePackages` drops `'three-tile'` (app source is
  transpiled anyway).
- `lib/fly/terrain-engine.js` and `lib/fly/tile-sources.js` are the only two
  importers in the repo; both now import from `./vendor/three-tile/`.
- `node_modules/three-tile` no longer exists. The `.d.ts` files were NOT
  vendored (the app is JS; nothing type-checks against them).

## PATCH LEDGER

**Zero patches at the vendoring commit `b64457b`.** Every later patch — by ANY
agent — gets a row here.

**Row-number allocation (Fable, R24):** A holds **0–4**, D takes **5–7**, C
takes **8–19**, and A's LATER patches take **20 upward** (A's work outgrew its
first block after the allocation was published; taking a fresh high block
rather than eating into D's 5–7 or C's 8+ is why these are numbered 20–23).
Numbers are permanent and are never renumbered once COMMITTED; a withdrawn
patch keeps its row, marked WITHDRAWN.

| # | Owner | Switch | File · function · lines | Reason (recon id) | Off-state |
|---|---|---|---|---|---|
| 0 | A | `R24_SWITCHBOARD` | `index.js` · module scope, after the version const | infrastructure: the bundle must not import app code, so the app pokes `R24_SWITCHES` (from `lib/fly/terrain-engine.js`) and a node fixture flips the same fields directly | an exported object nobody reads; every field `false` |
| 1 | A | `TERRA_PACE.timerFix` | `index.js` · `Timer.reset()` | T3 — upstream `reset()` zeroes only `_currentTime`, so `TileMap.update`'s `getElapsed() > updateInterval/1e3` guard is permanently true after 50 ms of uptime and the FULL quadtree walk runs every frame instead of at 20 Hz | the two upstream statements, unchanged |
| 2 | A | `TERRA_PACE.mergeHysteresis` · `TERRA_PACE.keepResident` | `index.js` · `Tile._LODEvaluate()` | T1 — one threshold both ways with no hysteresis (refine↔merge flip), and a merge test that is satisfied the instant a tile leaves the frustum, so every yaw collapses the field behind the camera and re-downloads a coarser parent ("tiles swapping for other ones") | the single upstream `return` expression, unchanged, below the branch |
| 3 | A | `TERRA_PACE.keepResident` | `index.js` · `Tile._getDistRatio()` | T1 — PATCH 2's merge test needs the in-frustum distance law in every direction; re-scaling the ×5 result would not be the same float | an early return reachable only when a caller passes `true`; every upstream call site passes nothing |
| 4 | A | `TERRA_PACE.skirtFast` | `index.js` · module scope + `We()` (getBoundaryEdges) | T2 / FL-02 / A2 — the boundary-edge finder allocates 3 two-element arrays per triangle and sorts all 3T with a boxed comparator; R22.1 profiled it + its comparator at 67% of every stalled ms while streaming | an early-out at the top of `We`; the entire upstream body follows, unchanged |
| 5 | D | `LOD_CROSSFADE.enabled` | `index.js` · module scope + the export list | T4(b/c) — infrastructure: the bundle must not import app code, so the app installs a `{ onRefine, onMerge }` object through `setLodFadeHook()` and every policy decision (flag, boot/warp suppression, concurrency bound, clock, parent-texture lifetime) lives in `lib/fly/lod-crossfade.js` | the holder is `null`, nothing in the library reads it, and patches 6 and 7 short-circuit |
| 6 | D | `LOD_CROSSFADE.enabled` | `index.js` · `Tile._loadSubTiles()` | T4(b/c) — a refine is an atomic single-frame swap in which texture sharpness AND Martini relief (91 m error at z13 vs 11 m at z15) change together, which is what the user reported as "terrain tiles swapping for other ones" | the hook is `null` → one short-circuited `&&`; the upstream `return h ? this.unloadSubTiles() : (this.add(...o), …, this.unloadModel()), !h;` expression is byte-verbatim and unconditional |
| 7 | D | `LOD_CROSSFADE.enabled` | `index.js` · `Tile._removeSubTiles()` | T4(b/c) — merges use the same atomic pattern; the leaf children dissolve INTO the freshly loaded parent imagery before the geometry swap | the hook is `null` → nothing is awaited, `_loadState` is never touched, and the upstream return expression is byte-verbatim |
| 8 | C | `TERRAIN_LIGHT.workerNormals` | `index.js` · `r24SpliceWorkerTail()` (the PATCH 20 splice) + `workers/skirt-tail.src.js` · `r24SmoothNormals()` and `r24AddSkirt()`'s normal writes | T6 / L8 / T7 — three-tile's per-vertex normal pass is `t[n] = t[s] = t[o] = g * w`: every vertex is ASSIGNED its triangle's face normal with no accumulation and no normalisation, so a shared vertex keeps whichever triangle was LAST, and since Martini triangulates gentle slopes into long slivers that choice is arbitrary exactly where the eye expects a smooth hillside — the faceted relief. Skirt vertices additionally get a hard-coded world-up normal, so a near-vertical curtain is lit as flat ground (the smeared-cliff half of the LOD seam). | the substituted literal is `false`, so the `if (r24Normals)` branch is dead and `r24AddSkirt` takes its verbatim upstream-shaped `else` — A's skirt output is element-for-element identical |
| 20 | A | `TERRA_PACE.skirtWorker` **or** C's `TERRAIN_LIGHT.workerNormals` | `index.js` · module scope + `qe()` / `nt()` (the two geometry-returning DEM worker factories) | T2 / FL-02 / A2 (F2) — the skirt is built on the MAIN thread in the promise continuation after the worker returns; this moves scan + skirt + attribute concat INTO the worker and returns transferables | the verbatim upstream factory body; the splice returns null and the stock worker is created |
| 21 | A | `TERRA_PACE.skirtWorker` | `index.js` · `TileGeometry.setAttributes()` | T2 — with PATCH 5 the arrays arrive finished, so the main-thread skirt build must not run twice | an inserted early return taken only when the worker set `r24Skirted`; upstream's body follows unchanged |
| 22 | A | `TERRA_PACE.walkWhileSaturated` | `index.js` · `Tile._update()` | T3 (second half) — upstream freezes the ENTIRE quadtree walk while `downloadingThreads + 4 >= maxThreads` (six of ten loads), so a busy queue pins the tree at whatever depth it reached; E CERT measured dl 9/10, maxZ stuck at 6 and every building drape restarting | the verbatim upstream `if (!(…saturated…))` body |
| 23 | A | `TERRA_PACE.walkWhileSaturated` | `index.js` · `Tile.LOD()` | T3 — PATCH 22's companion: compute and return the LOD decision while saturated but withhold the ACTION, so no load is started that upstream would not have | an early return reachable only when a caller passes `true`; every upstream call site passes one argument |
| 24 | A | `TERRA_PACE.bboxCache` | `index.js` · `Tile.BBox` getter | T3 (allocation half) — every tile visit allocates a Box3 + two Vector3s, and the walk touches every tile; PATCH 22 roughly doubles the visits, so the per-visit allocation has to go | the verbatim upstream two-line getter body |
| 25 | A | `R24_SWITCHES.onPhase` (E CERT's FRAME_STATS) | `index.js` · module scope + `We()` + `Tile.update()` | HARN-GAP-4 — the skirt build and the quadtree walk both run on the main thread inside or beside `renderer.render`, so a stall in either is indistinguishable from a draw; tagging them is what turns "it froze for 40 ms" into "during a skirt build" in the user's own ring buffer | `onPhase` is null and both sites are a single null check |
| 26 | A | `TERRA_PACE.parkOffscreen` | `index.js` · module scope (`r24Park`) + `Tile.update()` + `Tile._update()` (both branches) | T1 (the DRAW half of `keepResident`) — a retained tile is still ATTACHED, so three walks it and can draw it. Pass 2b measured ONE fixed Owens pose going 152 → 279 draws between a 45 s and a 600 s sweep with identical flags (62 → 103 resident tiles, tris ×2.4): residency charging rent in draw calls forever, against a frozen ceiling that was never set on it. The patch parks the MODEL (`model.visible = inFrustum`), never the tile — a tile's children hang off the tile, and a parent whose box contains an in-frustum child is itself in frustum, so a visible tile can never be orphaned behind a parked ancestor. Nothing is disposed and nothing re-downloaded; return is one boolean. The same visit stamps `_r24LastVisible`, which is what makes `lib/fly/tile-residency.js`'s LRU a recency order rather than a distance heuristic. | every site is a single `if (R24_SWITCHES.parkOffscreen)` that returns; NO upstream statement is edited (the `_update` pre-pass recomputes `_inFrustum` on its own added line so the upstream comma-expression stays byte-verbatim) |

**PATCH 25: attribution by inversion.** The bundle must never import app code —
that is what keeps it a leaf and its patches switchable from one place — so the
`FRAME_STATS` attribution hook is INSTALLED rather than imported:
`lib/fly/terrain-engine.js` sets `R24_SWITCHES.onPhase = markPhase`, and the two
call sites are a null check on paths that already do real work.

**PATCH 20/21: the worker source rule.** three-tile ships its DEM workers as
MINIFIED SOURCE STRINGS turned into Blob URLs at runtime. Hand-editing one of
those strings is how a vendored patch becomes unreviewable, so it is forbidden.
Worker-side work is authored in a readable file under
`lib/fly/vendor/three-tile/workers/*.src.js`, stringified by
`scripts/build-tile-worker.mjs` into `*.built.js`, and SPLICED into three-tile's
own source in place of its `self.onmessage = …` tail — every upstream byte
survives, and only the new code is in a file a reviewer can read. If the tail
shape is ever absent the splice returns null and the stock worker is created,
so the switch degrades to off rather than half-applying. This is also the seam
another agent extends for worker-side DEM normals (recon T6): add a function to
the readable source, call it from the handler, give it its own switch, and take
the next ledger row. `verify-vendor-three-tile` runs the builder with `--check`,
so a source edit that was never re-stringified goes red instead of shipping
stale. **This is why the bundle is allowed exactly ONE non-`three` import**
(`./workers/skirt-tail.built.js`); it still imports no app code, and the gate
allows that path and nothing else.

**PATCH 4 identity.** Upstream's output is exactly "the directed edges whose
`(min,max)` key occurs once, ordered by `(min,max)`" — its sort groups equal
keys and its dedupe pass drops precisely the adjacent reverse pairs. The fast
path computes that directly with an undirected-edge count in a module-scoped,
generation-stamped open-addressed table (never cleared, only re-stamped) and
sorts only the perimeter. It returns `null` — falling through to the verbatim
body — for every input it does not claim: a length that is not a multiple of 3,
a negative index, a degenerate `a === b` edge (whose min/max collapse makes it
its own reverse), an edge seen three times, or two occurrences with the SAME
winding, which is the one case upstream KEEPS both of.
`scripts/verify-skirt-fast.mjs` drives the public
`TileGeometry.setAttributes()` in both arms and compares position / uv / normal
/ index element by element: identical on six real Martini tiles (up to 116 k
output indices), on regular grids with Uint16 and Uint32 indices, and on a
holed grid with a real interior boundary; and all four bail inputs both BAIL
and stay identical.

**Blast radius notes.** PATCH 1 touches a class (`Timer`) that has exactly one
other instance in bundle + plugin (`plugin.js:381`), and that instance calls
neither `reset()` nor `getElapsed()`. PATCH 2 and 3 are confined to the LOD
decision; the REFINE arm is byte-identical to upstream in both switch states,
which `scripts/verify-terra-residency.mjs` gate 7 proves by running a
fixed-heading approach in both arms and comparing refine counts, request
counts and the loaded-tile census.

### D's patches in detail (LOD_CROSSFADE — rows 5, 6, 7)

All POLICY lives in `lib/fly/lod-crossfade.js`, not here: the flag, the boot
window (`skipBootMs` — boot reveal timing is frozen, and a world that assembles
itself out of blurry parents is a different first impression), the warp
suppression (`WARP.flashMs` 250 already masks a cut), the concurrency bound,
the clock (driven from FlyScene's -50 block on the frame dt) and the parent-
texture lifetime. The library gets two call sites and a holder.

**Why patch 6 must sit exactly where it does.** `unloadModel()` disposes the
parent's texture in the same expression that adds the children. The hook runs
one statement earlier, detaches `material.map` from the parent material (so the
dispose walk cannot reach it), refcounts it, and hands it to the four children
as a second sampler with a clip-UV rectangle. Moving the call after the return
expression would blend against a disposed texture.

**Why patch 7 holds `_loadState` at "loading" across its await.** `_update()`
skips a tile whose `loadState` is `"loading"` and, because children are only
visited inside that same branch, skips its whole subtree. Without the hold, a
parent whose model is loaded but not yet added would be re-evaluated mid-blend
and could call `_loadSubTiles` on itself. The hook's promise is capped
(`fadeSec + 400 ms`) so a tile unloaded mid-blend can never leave the library
awaiting forever.

**Zero extra draws.** The children were already the drawn geometry in both
directions; the blend is one extra `texture2D` in the tile fragment. The
rejected alternative (keep the parent drawn under the children and dither it
out) costs a transient draw per in-flight quad and, per the archived R22.1 B3
finding, an ordered screen-door dither under SMAA-only AA reads as shimmer.

### D note (2026-09-06): gate 6 and the insert-only invariant

SUPERSEDED (A, 2026-09-06): the gate is now git-anchored (it hashes the files AS OF the vendoring commit and proves the working copy differs only inside marked hunks), so this note is history. It read: `verify-vendor-three-tile` gate 6 asserts the vendored `index.js` is
BYTE-IDENTICAL to upstream. That is exactly right at the vendoring commit and
cannot survive any patch, so it goes RED the moment patch 1 lands. The
replacement assertion that keeps A's intent — "byte-verbatim upstream when off"
— without being trivially satisfiable is:

> **every upstream line still appears in the vendored file, in order** (the
> diff is INSERT-ONLY).

That is the machine-checkable form of switch-idiom rule 2: an insert-only diff
cannot have edited or deleted an upstream statement, only added guarded ones
around it. D's three patches satisfy it today (upstream 1,987 lines, vendored
2,028, zero upstream lines missing or reordered). Flagged to A/Fable rather
than edited here, because `scripts/verify-vendor-three-tile.mjs` is A's file.

### The switch idiom every patch must follow

A patch is a **named boolean switch** in its owner's constants block
(A: `TERRA_PACE.*`; C and D use their own blocks). It must satisfy all five:

1. **One switch, one patch.** The switch is read ONCE at the top of the patched
   function (or hoisted into a module const that reads the constant at import
   time only if the value can never change mid-session — prefer the per-call
   read).
2. **Byte-verbatim upstream when off.** The original statements stay in the
   file, unedited, on the `else` branch. Reviewers must be able to read the
   upstream behaviour without `git show`ing the vendoring commit. If a patch
   cannot preserve the upstream body verbatim, it does not ship.
3. **A row in this ledger** naming the switch, the file, the function, the line
   range, the recon pain-point id it closes, and what the off-state is.
4. **A marker comment** at the patch site in the form
   `// R24 <LETTER> PATCH <n> (<SWITCH>) — <one line>` so a grep finds every
   patch site and `scripts/verify-vendor-three-tile.mjs` can check that the
   ledger and the code agree.
5. **Never renumber.** Patch numbers are permanent; a removed patch keeps its
   row marked WITHDRAWN.

Anything that changes the LERC worker must also update the readable source
under `lib/fly/vendor/three-tile/workers/` and be re-stringified by
`scripts/build-tile-worker.mjs` (added with the first worker patch), so the
minified blob in `index.js` is never hand-edited.

## R25 PATCH LEDGER (Round 25, D GROUND — DEM relief)

R25 patches use their OWN marker grammar, `// R25 <LETTER> PATCH <n> (<SWITCH>)`,
and their own row ids (`R25-<n>`): the R24 grammar is pinned by two R24 gates
(`verify-vendor-three-tile` 17/18 map every `R24 <L> PATCH` marker to a numeric
row, and `verify-lod-fade` pins D's R24 marker set to exactly {5, 6, 7}), so
reusing it would have moved a frozen R24 assertion. `scripts/verify-r25-ground.mjs`
is the marker <-> row cross-check for this table. Every R25 hunk is
INSERT-ONLY against r25-w0 (zero lines edited or deleted — A's and C's R24
patch sites included; the relief splice is LAYERED on A's `r24SpliceWorkerTail`
rather than editing it).

| id | Owner | Switch | File · function | Reason | Off-state |
|---|---|---|---|---|---|
| R25-30 | D | `R25_GROUND.relief` | `index.js` · `R24_SWITCHES` (module scope) | infrastructure: `r25Relief` (the FLAG, set at engine creation by `lib/fly/terrain-engine.js` `applyR25GroundSwitches`), `r25ReliefPx` (the live Enhanced REQUEST size, written by `lib/fly/r25-ground.js`) and `r25ReliefFn` (the app's main-thread builder for terrain-rgb) | `false` / `0` / `null` — gate 16b still reads every literal default off |
| R25-31 | D | `R25_GROUND.relief` | `index.js` · new `r25SpliceWorkerTail()` + `r25MakeWorker()` + an inserted branch in `qe()` (the LERC worker factory); `workers/skirt-tail.src.js` · new `r25CaptureMesh()` / `r25ReliefMap()`, the `/*__R25_MESH_WRAP__*/` marker, the `true /*__R24_WORKER_SKIRT__*/` literal and the handler's optional relief + transfer | the follow-up C's PATCH 8 note asked for — the FULL decoded DEM grid. The R25 splice takes A's spliced source and (a) wraps the worker's grid->Martini function (found by shape: `function N(g,..){return new M(g.width).createTile(g.dem)`) so the handler sees the decoded, clipped grid on its way into the mesher, and (b) substitutes `false` into the worker-skirt literal, so a worker spliced for relief ALONE leaves the skirt to the main thread exactly as upstream. A request carrying `r25Relief` gets a mapPx^2 RG8 world-frame normal map by central differences | `r25Relief` false: `qe()` never reaches the branch (verbatim body). A's splice leaves both markers inert (`true`, a comment), so the R24 worker is byte-for-byte the R24 worker. Flag ON with no request field: the posted geometry is byte-identical to the verbatim worker's (`verify-r25-ground` 2c) |
| R25-32 | D | `R25_GROUND.relief` | `index.js` · `TerrainLercLoader.doLoad()` (one spread line in the request literal) + `.geometryFromData()` + new `r25CarryRelief()`; twin in `lib/fly/raster-cache.js` `FlyCachedLercLoader.doLoad()` | ask for the map only while the app requests it (Visuals Enhanced) and carry the returned bytes onto `geometry.userData.r25Relief` (bound into a pooled texture on `tile-loaded` by `lib/fly/r25-ground.js`) | `r25ReliefPx` 0: the spread adds no key, so the message keys are the R22 ones (2g); `geometryFromData` takes its original return |
| R25-33 | D | `R25_GROUND.relief` | `index.js` · `TerrainRGBLoader.doLoad()` | terrain-rgb (E's offline fixture) meshes the decoded grid on the MAIN thread (`setData`), so its relief map is built from that same returned grid by the app's `reliefFromGrid` — byte-identical to the worker's algorithm (2f) | `r25ReliefPx` 0 or no installed function: one short-circuited `&&` before the verbatim upstream `return` |
| R26-1 | TRUE EARTH | `LOAD_GUARD.settleNoop` (`FLY_PATCH.settleNoop`) | `index.js` · `Tile._updateModel()` (one inserted line after the upstream settle) + the `FLY_PATCH` default | an update whose content was already correct for a new epoch (`loader.update` returns false) never advanced `_loadedEpoch`, so `_needVersionUpdate` stayed true and `_update` re-entered the method on every walk forever: a permanent phantom download that kept `downloading` from ever going quiet, so terrain never read "sharp" and the arrival hold could not finish (FLY_ROUND24.md §4.2). The inserted line settles the epoch for an unchanged update; the changed-update path is untouched. Evidence: `scripts/verify-load-guard.mjs` (3) drives the real `Tile.prototype._updateModel` both ways | `settleNoop` false: the inserted line short-circuits on `FLY_PATCH.settleNoop`, so the method is the R24 body verbatim (verify-load-guard (3): upstream unchanged update leaves the epoch at 6 of 7) |
| FL-1 | FINISH LINE (NATURE) | `FINISH_NATURE` (`R24_SWITCHES.demRim`, set in `lib/fly/terrain-engine.js`) | `index.js` · `r25SpliceWorkerTail()` + `exactRim()` | two neighbours that simplify flat land each for itself stood up to 4.5 m apart along their rim (Columbus z14; 2.9 m at z15 beside z16 in Powell). Errors on the rim count eight times: 0.1 to 0.7 m, for about 500 triangles a tile | `demRim` 0: the spliced source is what it was |

**The flag decides the SPLICE, the profile decides the REQUEST.** DEM workers
are created lazily and live for the session, so whether the LERC worker carries
the grid capture is decided from `R25_GROUND.relief` (the flag) before the
first one exists; the live Visuals profile only decides whether a request asks
for a map. Classic with the flag on therefore runs the relief-spliced worker
with no request field — and that path's posted geometry is proven
byte-identical to the verbatim worker's by `scripts/verify-r25-ground.mjs`,
which captures the REAL `qe()` output through a stub Worker and runs it in a vm
against the real clip + Martini with a stubbed LERC decode.

## How this is verified

`node scripts/verify-vendor-three-tile.mjs` (installed project dependencies,
no browser or network, 34 assertions):

1. **The baseline is upstream.** It hashes `index.js` and `plugin.js` *as of
   commit `b64457b`* (`git show`) and compares them to the recorded upstream
   sha256s. That proof does not decay as patches land, and it does not need the
   npm package to still be installed.
2. **The one rewrite.** While `node_modules/three-tile` is still present it
   also does the real line-by-line diff and asserts plugin.js differed on
   exactly line 2; afterwards it asserts line 2 carries the rewritten import.
   It always prints which leg it ran.
3. **Historical patch proof, then integration proof.** `git diff -U0 b64457b
   0ff2a3f` over both files retains the original marked-hunk rule and the
   unchanged allowance of two edited upstream signatures (`LOD` and
   `_getDistRatio`). The current files must separately match the four
   LF-normalized baseline/integration digests and the exact changed-function
   inventory in `scripts/vendor-three-tile-integration.json`. That inventory is recomputed with
   the installed Babel parser against immutable main; it is not a descriptive
   list or a wider line-count allowance.
4. **The import list is still `three` alone** (plus `./index.js` in the
   plugin), so the bundle can never start importing app code.
5. **No second copy**: no source file imports the bare `three-tile` specifier;
   exactly two runtime files import the vendored path (Node fixtures are
   excluded from that runtime count); `package.json`,
   `package-lock.json` and `next.config.mjs` are clean of it.
6. **Markers and ledger agree.** All current markers retain their rows. Three
   historical markers composed into the integration's rewritten methods
   (A23, D6, D7) must exist in immutable main and map to the exact inventoried
   methods. Other missing markers still fail.
7. **The generated worker matches its readable source.** The builder's
   `--check` normalizes physical CRLF and decoded worker-string CRLF to LF in
   memory. Real source changes still fail; checking never rewrites app files.

Behavioural proof of the patches themselves lives in
`scripts/verify-terra-residency.mjs` (node, 18 assertions), which drives these
Tile/TileMap classes with a synthetic camera path and a stub loader and reports
refine / merge / refetch / on-screen-replacement counts per switch.

## Satellite graphics integration (2026-09-09)

The main renderer patch set above is retained. The parallel Motion Hold and graphics lineage is archived in [MOTION_HOLD_PATCHES.md](MOTION_HOLD_PATCHES.md). Both control surfaces remain exported. Main residency hysteresis and budget eviction take precedence; Motion Hold dwell does not defer a budget eviction. One saturated-tree walker serves both switches. Main worker skirts, normals, bounding-box cache, parking, timer and crossfade hooks remain intact.

Additional merged sites: parallel imagery/DEM fetch, optional worker DEM error curve, cached image recovery with bounded material-only retries, failure-safe asynchronous tile lifecycle, and cancelled-merge child-index restoration. Merge completion rechecks the camera after an awaited crossfade and clears any unfinished borrowed texture blend before disposal. The reference skirt comparator bypasses both optimizations. Raster upload orientation remains in raster-cache.js.

Validation belongs to the integrated tree; historical pass records are not certification of this merge. See GRAPHICS_OVERHAUL.md for the integration receipt.

The integration receipt records compiled app source digest
`d1e492cdefc5a70bba558080e6cd0b11acea77ff9d9470817ae8c65f4f242b1e` as
provenance, not as a visual or performance verdict. The 24 changed/new functions
in `index.js` are named and explained in `scripts/vendor-three-tile-integration.json`; `plugin.js`
and both readable/generated skirt-worker files remain identical to main after
physical newline normalization. Whole-file digests also cover module state,
exports, and the inherited inline LERC `errTable` adaptation, which is not a
top-level function in the AST inventory. Future vendor edits require a reviewed
receipt update and focused regression evidence; there is no automatic refresh.

The switch idiom and off-state text above describe the historical main patches.
The integration composes those hooks with the separately documented Motion Hold
lifecycle repairs; its safety claim rests on the named integration contracts and
behavioral gates, not on pretending those repairs are insert-only upstream edits.

## Stylized Earth surface bounds (2026-09-14)

The Hudson GPU fixture at 40.7472, -74.0168 exposed valid tiles entirely below
sea level (max elevation approximately -1.2 m). `Tile.BBox` constructed an empty
`[0, maxZ]` vertical interval; Three's `applyMatrix4` left that empty box in local
coordinates, and frustum parking hid its resident mesh. Layer isolation excluded
water shading, postprocessing, tint, clouds and building geometry; forcing the
resident models visible removed the hole.

`TileGeometry.setAttributes` now records the minimum surface height before skirt
assembly. The readable DEM worker supplies the same scalar before its skirt pass.
`Tile.BBox` includes that minimum and zero in ordered bounds, with minimum-height
cache invalidation. Skirt depth is excluded; positive-only terrain keeps its
previous bounds. Node regression: five failures before, seven checks pass after.
The real production Hudson fixture passes both empty-bound and water-pixel checks
with normal culling and terrain/governor controls unpinned.

The LERC tail matcher also accepts the integration's existing optional `errTable`
argument, and the readable tail forwards it. No worker feature flags are enabled.
Skirt arrays remain identical across main/worker paths (nine checks). The receipt
now lists 26 changed methods against the same immutable baseline and explains
these worker-handler/module changes. The vendor gate passes all 34 checks.
Windows newline normalization in two harnesses removes CRLF-only false failures;
source content, worker-count requirements and geometry assertions remain intact.

See `STYLIZED_EARTH.md` for the served build and the separate visual/hardware
acceptance boundaries. The generated worker was rebuilt with the existing builder.

## Stylized Earth raster coverage (2026-09-14)

Controlled loader failures reproduced three gaps: failed child imagery replaced
a valid parent, failed parent imagery replaced valid children, and a failed
material retry replaced the existing valid image with an error placeholder.
`rasterMark` now keeps valid coverage in each case. LOD replacements back off
1/2/4/8/16/30 seconds; ordinary tree updates continue during the delay. Failed
staging is disposed. Material fallback is committed only after its async owner
guard, preserving source-epoch safety. Successful child batches still replace
the parent normally. No geometry, material shader or quality threshold changes.

`verify-terrain-coverage.mjs`: three old-code failures, four checks green after
the repair; existing merge 14/14 and raster retry 20/20 unchanged. The receipt
updates the same four already-listed functions and the whole-file digest.

## Stylized Earth regional DEM coverage (2026-09-14)

The Namib fixture at -24.732, 15.298 supplies valid measured DEM at z5–13.
Its z14–16 tiles contain 66,049 finite LERC no-data sentinels each
(-3.4027999387901487e38). Treating that value as a height created giant curtains,
invalid normals, unusable ground contact and an effectively infinite AGL.

The inline LERC mesh entry now checks the requested clipped region before
Martini. Invalid samples return a diagnostic marker instead of geometry. The
cached and uncached loaders share `geometryFromData`; `TerrainLercLoader.load`
retries the identical footprint against coarser measured data. A 256-entry,
five-minute negative coverage cache prevents repeated decoding of missing zooms.
Fallback stops before clipping below a 2x2 source grid. If all permitted parent
data is missing, the error propagates to the existing coverage-retention lifecycle,
instead of constructing a fictitious zero-elevation replacement. HTTP failures
are not recorded as missing-data regions. Partial missing coverage is keyed by
clip bounds so a missing quadrant cannot suppress its valid neighbours. Raw raster
cache keys are unchanged; only fully invalid raw DEM entries are evicted.

The optional skirt/normal worker returns the no-data diagnostic before accessing
geometry attributes; its flags remain unchanged. Valid geometry/skirt algorithms
are unchanged. `verify-dem-fallback.mjs` passes ten focused worker, partial
coverage, geographic clip, fallback, expiry and failure checks; merge 14/14,
coverage 4/4 and skirt identity 9/9 also pass. The explicit integration receipt
now covers 29 methods against the same immutable baseline. Browser/measurement
evidence is recorded separately in `STYLIZED_EARTH.md`.

Final failure-path review also found that transport/decoder failures still became
flat replacement geometry, and Promise.all could release staging before a late
material or sibling load finished. Geometry errors now propagate, both parallel
branches and all refinement siblings settle before cleanup, and rejected DEM
refinements/merges use the existing bounded raster retry schedule. The dedicated
`verify-dem-lifecycle.mjs` reproduces four old-code failures and passes 4/4 after
repair, including disposal and successful retry. The four edited methods were
already in the explicit integration inventory; healthy geometry is unchanged.

### Living Earth arrival ground request — September 16, 2026

An unpinned stationary boot at 40.9781 N, 74.6465 W remained on camera DEM z3
with one local building tile unable to finish draping. The camera's view never
requested that ground. A local-request probe raised it to z15 and released the
unchanged readiness gate. `Tile._arrivalGroundRequired` now accepts a per-map
local Mercator focus supplied by TerrainEngine only during a low-altitude
Satellite arrival. `_update` visits those ancestors and `_LODEvaluate` refines
them to z15; normal distance/frustum behavior resumes when the focus is cleared.
The request is bounded to the 1 km evidence circle, wraps longitude, and never
changes the measured elevation or pretends missing data succeeded. The local
ring, zoom ceiling, longitude seam and cleared-focus cases are covered by
`verify-living-earth.mjs`. The integration receipt explicitly adds this method
and explains the two existing method edits. No historical allowance is changed.

### Startup arrival scheduling — October 31, 2026

`Tile._updateChildren` visits the nearest child first while `flyArrivalGround`
is active. The fixed NW→SE depth-first walk otherwise spends limited loader
slots on far branches before the required local terrain. Distances use the same
wrapped absolute Mercator coordinates as the existing arrival request; no world
matrix, source resolution, load budget or LOD threshold changes. Scene children
stay in their original order, and normal traversal resumes when the focus clears.
`verify-startup.mjs` exercises the real Tile traversal with one available slot;
`verify-living-earth.mjs` retains the local-ring, zoom and longitude-seam checks.
The integration receipt records this method and the two traversal call sites.

### Ground query preparation

| ID | Switch | Location | Purpose | Off |
| --- | --- | --- | --- | --- |
| 33 | TERRAIN_INDEX | workers/skirt-tail.src.js, terrainIndex and onmessage, lines 335–463 | GP-c64ee777e. Avoid the first synchronous XY index build when a canopy or building requests terrain height. | The request omits terrainIndex. The same skirted mesh is returned without extra arrays. |

The cached LERC loader requests the two transferable arrays only when the
worker owns the skirt. The app checks array identity, versions and bounds and
otherwise builds the original index on demand. No edits to the upstream blob.

### Tile canvas compatibility, December 20, 2026

The WebKit 26.5 Windows port provided WebGL2 without OffscreenCanvas. The
GeoJSON loader created its blank texture during import, so opening Settings
could fail before loading any map. The plugin now creates that texture on the
first empty tile. Both modules share `createTileCanvas` from the vendored
core. It selects native OffscreenCanvas when available and otherwise creates
a detached, explicitly sized HTML canvas. The imagery cache shares this
path. The elevation readers request a CPU-readable canvas before passing
pixel arrays to the existing workers. No canvas is posted to a worker.

The integration receipt records these edits and the existing nine-attempt
resident retry bound from 7334f99. The runtime import census includes the
showcase elevation adapter and the multiline import in the raster cache.
`verify-raster-retry.mjs` checks import, native canvas selection, cropping,
and retry behavior. `verify-vendor-three-tile.mjs` retains the immutable
historical source comparisons and exact current function inventory.
