# Static loading screen and first flight — 2026-12-17

The HTML fallback and full-screen holds reuse the 108,604-byte
[Yosemite Valley capture](public/adventures/yosemite-valley.webp). It is
an existing Skyloom render with [provider credits](public/adventures/README.md).
The visible caption identifies the image separately from the flight destination.
The title uses a matching tour still where available. The menu stays usable
while the world streams. Its progress bar occupies space in the header,
including when the phone turns sideways. There is no second loading headline.

## Startup scheduling

- `app/page.js` gives the fallback a bounded opportunity to paint before
  GPU detection. The flight module may download early. Its evaluation
  still follows URL pins, worker preparation and GPU detection.
- `components/LaunchScreen.jsx`, `components/launch-screen.css` and
  `components/fly/hud/LoadingStatus.jsx` share the still and status UI.
  `FlyMode.jsx` nests the title inside the boot state provider.
  `BootScreen.jsx`, `CinemaTitle.jsx`, `WarpFlash.jsx`, `cinema-title.css`
  and `flight-ui.css` replace animated stars, streaks and blurred text.
- `lib/fly/immersive-cloud-pass.js` starts Enhanced cloud preparation at
  pass installation when parallel compilation is available. The draw
  still checks the live programs. `prewarm.js` moves the phone profile's
  generic material batch into the existing sliced queue after reveal.
  Required terrain and measured world programs remain prerequisites.
- `world-readiness.js` lets roads continue streaming after six seconds
  on an idle title preview. They remain reported as missing until ready.
  Staged destinations and flight arrivals keep the normal scenery policy.
  `fly-constants.js` allows 300 ms to confirm all Enhanced reveal terms
  and 180 ms to fade the cover. The original safety caps still apply.

## Local verification

Run `node scripts/verify-loading-ui.cjs` with `FLY_URL` set to the local
production origin. The check holds game scripts for the initial image,
then tests progress, menu hit targets, and a long airport name at
320 × 568, 390 × 844, 568 × 320 and 844 × 390. Timing comparisons use
separate runs without held scripts. Startup, selected prewarm, title,
cloud and road readiness, and reveal regression checks live in
`scripts/verify-startup.mjs`, `verify-selected-prewarm.mjs`,
`verify-title-cinema.mjs`, `verify-cloud-road-paths.mjs` and
`verify-one-reveal.mjs`.

All 12 viewport and loading-state combinations passed, along with
opening Settings during loading, monotonic progress through 100% and
the transition to a long destination name. Evidence is in
`.graphics-review/loading-pass/layout-final/`.

### Matched loading times

Four sequential launches in one Chrome session, each with a new
390 × 844 touch context at DPR 2 on a desktop RTX 5080. High, Yosemite
Valley, the same sun and weather, live providers. Seconds are measured
from navigation except for the GPU probe and boot columns, which are
durations. The final column measures when the static cover starts giving
way to the world and the boot overlay has gone. The world may still be
streaming detail.

| Run order | First contentful paint | Menu mounted | GPU probe | Boot duration | World visible |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous | 3.08 | 4.22 | 2.85 | 23.40 | 28.44 |
| Updated | 13.93 | 14.78 | 13.41 | 6.30 | 21.26 |
| Updated | 0.14 | 1.27 | 0.02 | 6.46 | 7.85 |
| Previous | 0.06 | 1.29 | 0.02 | 15.61 | 17.76 |

Both updated runs reached the required graphics and terrain checks with
road detail streaming in the background. The first previous run reached
the existing time cap. With a warm GPU the updated world appeared about
9.9 seconds sooner. The small sample and variable driver startup do not
establish a consistent first-paint gain. Physical iPhone and Android
timings remain unverified. Local timing logs are in
`.graphics-review/loading-pass/final-paired/`.

The 17 gameplay and 18 shader scripts passed, along with the focused
startup and loading checks. Source verification still reported Ultra flag
registration and propeller audio failures. The separate historical sky
check reported the same two shader-text mismatches with the original cloud
module. Next.js 16.4.3 generated runnable output and exited with a security
warning. The dependency was left unchanged.

---

# Launch and world-loading fix — 2026-10-31

The owner reported broken initial launch/loading and a world that takes too long
to render. These changes are on the local `main` working tree. They change
scheduling and readiness; no graphics preset, shader appearance, scenery budget,
or loading timeout has been reduced.

## Causes and corrections

1. **The flight bundle's loading fallback was a blank background.** The route
   and dynamic import now share a small, dependency-free launch status. It is
   visible before the flight JavaScript arrives, including during scenery-worker
   preparation. The existing service-worker handshake remains ordered before
   flight imports.
2. **Cloud shaders blocked the main thread on first draw.** The pass initialized
   unused Classic shaders while the default Enhanced programs compiled on first
   use. A local Chrome CPU profile attributed a roughly 4.96-second synchronous
   `getProgramInfoLog`/uniform initialization stall to `ImmersiveCloudPass`.
   The pass now dispatches its exact active march/filter/composite programs
   through the existing cancellable parallel-compile helper. While covered, it
   waits to draw until they are ready. Cloud readiness participates in the
   loading gate; context loss, retry, disposal and unsupported drivers retain
   explicit behavior. Terrain fetches and worker callbacks can progress during
   the driver's compile.
3. **Boot compiled unused lighting profiles.** The required measured-world
   batch was 57 programs on desktop High and 76 on Ultra. It is now the 19
   programs for the actual current cascade profile. Critical terrain follows
   the same rule. Other reachable profiles remain retained background jobs.
   Optional work cannot race the boot drain or begin before reveal, and cannot
   replace the active readiness record's context-loss owner.
4. **Cold terrain requests did not prioritize the destination.** Initial spawn
   now uses the existing bounded arrival burst. Its cold prefetch warms complete
   coarse sibling sets instead of beginning at z8; the existing limit remains
   48 URLs and six concurrent prefetches. During loading, quadtree traversal
   spends loader slots on the nearest branch first. Scene-child order, zoom
   thresholds and steady-flight traversal remain unchanged. Mountain spawns
   no longer lose arrival priority because their ground elevation is initially
   unknown.
5. **Readiness waited on unrelated downloads and could stay bypassed forever.**
   Adequately resolved local terrain can now satisfy terrain readiness while
   the horizon continues streaming. Other world-content gates still apply.
   A loading time cap releases hidden terrain but no longer discards the
   eventual shader completion; a matching subsequent frame can certify it for
   later arrivals. The loading label identifies fleet/shader work when that is
   the remaining blocker.

## Browser evidence

Production build, live providers, local headless Chrome using ANGLE/D3D11 on an
RTX 5080. Fresh browser contexts, saved Grand Canyon destination, Enhanced,
shader diagnostics enabled. Automation normally starts at High; the Ultra row
explicitly saves Ultra and verifies three active cascades. Phone is a Chrome
390×844/DPR-2 layout and mobile budget test on this same desktop GPU, **not an
iPhone performance result**.

| Final run | Boot curtain | Next nearby arrival | Result |
| --- | ---: | ---: | --- |
| Desktop High, two cascades | 18.165 s | 1.018 s | Ready, no deferred terms |
| Phone layout, one cascade | 16.209 s | 1.006 s | Ready, no deferred terms |
| Desktop Ultra, three cascades | 19.358 s | 1.011 s | Ready, no deferred terms |

All three: initial launch feedback visible with flight scripts held; nine of
nine world terms ready; cloud and critical terrain programs ready; 19 active
world variants; reveal reason `content`, never `time-cap`; Continue works;
second arrival completes; curtain disappears; zero uncaught page errors.
Post-curtain screenshots show terrain, clouds and aircraft. An earlier final-code
desktop run completed in 16.359 s and phone-layout run in 13.804 s, illustrating
run-to-run variation; these are observations, not a universal startup target.

The initial development reproduction exhausted the 20-second curtain cap with
terrain/shaders still pending. Its cold development bundle also delayed the
loading UI, so its wall time is not a valid production speed comparison. A
partially fixed production run still hit the cap; that led to the cloud CPU
profile and final correction. Shader compilation remains expensive, especially
on cold Ultra. Provider latency, driver caches and actual phone behavior can
change these timings; the existing explicit reduced-detail/capped fallback is
still necessary.

Reproduce against a production server (default `http://localhost:3095`, or set
`FLY_URL`):

```powershell
node scripts/verify-startup-browser.cjs --live
node scripts/verify-startup-browser.cjs --live --phone
node scripts/verify-startup-browser.cjs --live --ultra
```

Run these serially to avoid GPU contention. Omitting `--live` uses the local
world fixture. JSON and title/flight screenshots are written to
`.graphics-review/startup/` (ignored local evidence).

## Verification and limits

- Production build passed using `.next-startup-prod`.
- New startup regressions: 8/8; critical terrain: 18/18; cinema profiles: 7/7;
  cloud calm: 6/6; living earth: 19/19; load guard: 4/4; front door: 70/70;
  vendor integrity: 34/34; import integrity: 4/4 over 1,331 files.
- New and otherwise clean changed files pass ESLint. `FlyScene.jsx` and
  `PrewarmRig.jsx` already report 26 and 5 React compiler lint errors on HEAD;
  the same diagnostics remain. They were not suppressed to report a clean lint.
- `verify-measured-world-prewarm.mjs` has an existing captured-program-key
  mismatch (Program 200, old building shader key). It fails on unchanged HEAD
  as well. The historical capture was not regenerated. The other 14 checks
  pass when that row is explicitly isolated in the local diagnostic runner;
  the committed full test is still red. New startup tests independently verify
  active-profile counts, readiness and background context-loss ownership.
- Browser coverage is Grand Canyon, Continue and a nearby warp, not a global
  scenery soak or real-iPhone certification. No deployment was performed.
