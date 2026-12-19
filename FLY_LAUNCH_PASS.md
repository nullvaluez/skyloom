# Skyloom Launch Pass

## Current defaults · December 18, 2026

All seven features from the preview now default on at the owner's request. A plain visit enables `FAST_START`, `CLOUD_ARRIVAL`, `FIRST_FLIGHT`, `AVIATION_MOTION`, `LOW_SUN_BALANCE`, `SCENIC_FLIGHTS` and `DISTANT_CITY`. Device and reduced-motion rules still apply. Distant City requires Enhanced desktop graphics with World Pass and Horizon Fill.

For one page load, use `?flags=-FAST_START,-CLOUD_ARRIVAL,-FIRST_FLIGHT,-AVIATION_MOTION,-LOW_SUN_BALANCE,-SCENIC_FLIGHTS,-DISTANT_CITY` to disable the full set, or just the names needed. The opt-in descriptions and measurements below reflect the earlier preview builds. This rollout does not resolve the open timing, device, dependency or provider checks.

## Wave 0 · December 18, 2026

Local branch `launch-pass/int`, starting at `292bd96c`. Commit `a1400f33` adds the [plan](FLY_LAUNCH_PASS_PLAN.md) and [kickoff](FLY_LAUNCH_PASS_KICKOFF.md). The owner selected the current workspace, lead-owned implementation and commits, and four read-only Orca reviews after the Wave 0 commit. No deployment, dependency change or merge to main.

The beta targets Vercel. The owner wants Scenic Flights and Distant City after GPU review. They remain opt-in. First flight may start outside for a new player. Returning pilots keep their saved seat. No new runtime dependencies.

### Shared interfaces

All four Launch Pass switches ship off. `lib/fly/launch-pass.js` resolves the URL pins. Both paths in `scripts/_boot.js` keep them off for legacy tests. The device report includes the four switches. The owner approved the diagnostic registrations and the analytics allowlist test as additions to the file table.

| Switch | Ready for integration | Still to implement |
|---|---|---|
| `FAST_START` | `useTitleShellStore` accepts one confirmation. `takeIntent()` consumes it once the engine is ready. `stillFor` returns null for a missing destination. | Move menu confirmation to the shell, stream the desktop view, defer phone streaming and replace the seed posters. |
| `CLOUD_ARRIVAL` | Each Fly runtime exposes `arrival.phase` and `arrival.veil`. Cover follows `worldLoading`. A zero veil preserves the existing release. | Classify readers, split readiness, then add cloud, camera and crash protection. |
| `AVIATION_MOTION` | Seven silent audio methods and sound, haptics and timing switches. | Hangar handoff, motion, menu sound, controls and reduced motion. |
| `FIRST_FLIGHT` | Outside-view and skip-hangar switches. The schema accepts bounded step times and five step names. | First-run actions, Atlas fallback, skip and returning-player flow. |

The title tour still uses the six credited 1280 px WebPs in [public/adventures](public/adventures/README.md). The three width keys deliberately resolve to one file each until the capture pass. The inline previews are 12 × 7. The pose is the **target** orbit from each featured destination. The old shutter did not record the orbit, build ID or sun angle. The latter two fields are null. No new capture is presented as approved art.

The schema accepts `boot_timing`, `warp_timing` and `first_flight_step`. No new event is emitted. The release test checks accepted values, bounds, unknown fields, coordinates, URLs and aircraft identifiers. Consent still precedes transport.

## Baseline on the original game

Measured before any Wave 0 runtime change. Production build `Es9xk0PLw7xN6ZbQnm1hm` from `a1400f33` ran on loopback port 3196. The script verified the served build manifest. Chrome 159.0.8154.110 stayed visible on an RTX 5080, ANGLE D3D11, 1440 × 900 CSS pixels, device scale 1.5. The saved quality request was Ultra. Both flights reported High scene tier. The governor remained active. One fresh context and a second page in the same context used live providers, the fighter, a saved Grand Canyon flight, and `SCENIC_FLIGHTS,DISTANT_CITY`. No physical phone was measured.

| Measurement | Handoff reference | Fresh | Repeat |
|---|---:|---:|---:|
| First contentful paint | — | 3.70 s | 0.23 s |
| First Free Flight hit test | — | 6.62 s | 2.03 s |
| Free Flight hit test at ≥90% opacity | ~11 s usable | 6.62 s | 2.23 s |
| Engine reports 100% | — | 40.14 s | 21.17 s, shader timeout |
| Completed HTTP response sizes by readable hit test | 25 MB before title | 2.99 MB | 6.71 MB |
| Scanned colour and detail by engine release | 19 MB | 19.49 MB | 19.49 MB |
| Dark hangar interval | 2–5 s | 2.59 s | 1.52 s |
| Manhattan warp to first live frame | 17.5 s | 17.61 s | 13.07 s |
| Terrain / buildings / roads held | 4.8 / 2.5 / 3.0 s | 6.02 / 3.77 / 3.06 s | 4.29 / 3.05 / 3.31 s |
| Roofs / far photos held | 11.0 / 16.5 s | 5.57 / 16.53 s | 5.77 / 12.00 s |
| Grand Canyon fps / p95 frame | 78 / — | 67.4 / 22.8 ms | 81.1 / 19.9 ms |
| Manhattan fps / p95 frame | 45 / — | 41.5 / 34.8 ms | 42.5 / 36.4 ms |
| Last Manhattan DPR / heap | 1 / 634 MB | 0.875 / 626 MB | 0.875 / 562 MB |

The title already accepts hit testing while the world is loading. The script checks a visible, enabled Free Flight button at its centre and verifies that the title root survives to engine readiness. It clicks through after readiness. A hit test cannot prove early handler execution. Completed response sizes include headers and encoded bodies. They exclude in-flight bytes and can differ from network transfers because of caching. The reference used different screen dimensions and a different definition of usable. These differences do not measure a speedup.

The hangar interval estimates continuous darkness from small composited frames above the preparation caption, between the two side panels. Both Manhattan holds released on final readiness. Far photos were the last term in both. Veil clear coincides with release on this build. No late roof fades were counted during either Manhattan sample. Each flight sample ran for at least 12 seconds. The repeat startup reached the safety cap with shaders outstanding, so its engine time cannot certify a fully ready launch.

### Reproduction and checks

Use Node 24 and npm. Choose an unused build directory and run `node node_modules/next/dist/bin/next build --webpack` with `FLY_BUILD_DIR` set. Keep that value for the server and the measurement script. Run the server in a separate terminal.

```powershell
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3196
node scripts/measure-launch.cjs --port 3196 --flags SCENIC_FLIGHTS,DISTANT_CITY --warm
```

Local evidence is ignored by Git under `.graphics-review/beta/`. The table uses `launch-1797628684476/{fresh,warm}.json`, measured after the QA corrections below. The earlier `launch-1797627054553/` estimates of 1.90 s and 0.78 s in the hangar included the loading caption in the sample and are superseded. A hidden tab invalidates its run. Logs use `launch-base-a1400f33`, `launch-wave0` and `launch-review`.

| Check | Original | Wave 0 |
|---|---:|---:|
| Source | 3/5 | 3/5 |
| Gameplay | 17/17 | 17/17 |
| World | 28/30 | 28/30 |
| Shaders | 18/18 | 18/18 |
| Ship release | 83/83 | 83/83 |

The same failures reproduced in both trees. Twelve older Ultra switches are missing from the literal pin and device-report checks. The propeller audio test sees no tremolo and then reads gain on null. The true-scale check cannot find the expected setup order. Six façade cases read 0.0252 against 0.14. The flag census grew from 159 to 163 with no additional missing switch. No existing threshold changed.

The title cinema check passed 22/22, startup 8/8 and One Reveal 98/98. A separate Node probe checked both flag arms, the two harness pin paths, queue consumption, cover and veil transitions, six poster paths and previews, and silent audio. The December 14 Ultra CPU summary named by the kickoff is absent from this checkout.

## Wave 0 review · December 18

Orca started and completed four read-only reviews in this workspace. The four launch and completion receipts confirm `claude-opus-5-5` with `xhigh` effort. The workers changed no files. The lead ran the checks, integrated the fixes and performed the session's only Blender operation, a source-free `inspect_scene` health check. Blender 5.0.1 reported Z up, zero meshes and zero triangles.

- **Gameplay.** A repeat press could queue a new confirmation immediately after consumption. The store now waits for `resetPass()` on a failed launch or a return to the title. A Node probe reproduced the bug, then passed all three intent kinds in all three engine states. In Stream D, replaying the tutorial must preserve saved aircraft, Continue and seat settings. Reset climb progress on a warp or respawn, require a new acquisition during the lock step and allow for the first traffic poll before falling back to the Atlas.
- **Graphics.** The warp effect now allocates fresh arrival state for each enabled warp. A probe reproduced the old veil and verified that delayed writes to it no longer affect the new arrival. In Stream B, keep instant colour updates tied to actual coverage and start the late-colour counters when visibility returns. Cover the entire veil with crash protection. Even 4.5 s plus the 0.8 s fade exceeds the 5 s arm delay, and a phone can wait longer. Apply the veil after colour grading, including on mobile. The Photo Light preview bypasses that effect.
- **Art.** All six 1280 × 797 images have an embedded credit strip. The Nā Pali flight image faced 100°, while the planned title faces 50°. Its target camera angle of 230° is correct for the new orbit. Capture that orbit afresh and preserve the required credits. The cockpit comparisons cannot certify the title fade.
- **QA.** The old bay crop included the aircraft preparation caption. The revised crop sits above it. The meter separates the first hit from 90% effective opacity, collects completed HTTP response sizes across the browser context, prints the boot release reason and cap, uses the veil's 0.02 visibility threshold, and records a full-window p95 and raw stall count. A synthetic loopback check including a worker, another origin and a caption measured 667 ms for a 650 ms dark gap. The title metric still needs an early-press functional test when the new shell is integrated.

### Manhattan colour report

The owner reported beige water, haze and buildings during the baseline. Matched High cockpit views on the original build at 40.7° N, 74.03° W, heading 25°, 950 m MSL reproduced the cast with baseline weather and the December 18 solar clock at 20:52 UTC. At 5.23° elevation the direct light was approximately (1.00, 0.50, 0.12) in linear RGB. At 16:55 UTC, 25.90° elevation, it was (0.87, 0.84, 0.81). The same view cleared. Below 9.8° the daylight correction is zero while the look grade reinforces warm light. The existing Bay Light preview softened cloud colour but left the buildings orange. Both Bay previews hit the loading cap and are diagnostic only. Local captures and readings are in `launch-wave0/light/`.

### Low-sun correction · opt-in after Wave 0

The owner approved a separate lighting correction, its diagnostic entry and tests. The four launch switches remain independent. `LOW_SUN_BALANCE` ships off. The desktop Enhanced look grade reduces the chroma of direct light and cloud ambient at constant luminance. It attenuates the broad water sheen and removes the second warm push from the display grade while retaining the sun path, exposure and physical horizon. One scalar rides the existing HDR effect and its prewarm constructor. The weight rises from 0° to 3.5°, eases out from 11° to 25° and falls with cloud cover. Mobile retains its existing shader path.

Compare the [original](http://127.0.0.1:3198/?fly=manhattan&aircraft=fighter&flags=SCENIC_FLIGHTS,DISTANT_CITY,-LOW_SUN_BALANCE&sunUtc=2026-12-18T20%3A52%3A00Z&weather=baseline) and [correction](http://127.0.0.1:3198/?fly=manhattan&aircraft=fighter&flags=SCENIC_FLIGHTS,DISTANT_CITY,LOW_SUN_BALANCE&sunUtc=2026-12-18T20%3A52%3A00Z&weather=baseline) one at a time. The owner should check a moving turn into and away from the sun before deciding whether to enable it.

Production build `2THDhlfJ340mCKXx6F91g` on port 3198, headless Chrome on the RTX 5080, High, 1348 × 764. With the same camera, the 5.23° light changed to (0.72, 0.55, 0.42). Average 8-bit RGB in a 145 × 43 river sample at (350, 292) changed from (131, 124, 120) to (119, 121, 128). At midday that sample was (107, 136, 157) in both. The original midday key was identical with the switch on. A corrected run released on content and the repeat hit the safety cap. Live traffic and captions varied between captures. These are colour observations only. The Direct3D gradient and precision warnings also occurred on the control. No shader link errors or lost contexts occurred.

`node scripts/verify-low-sun-balance.mjs` failed on the original amber key and passed after the correction. It checks light and cloud luminance, water, exposure, the horizon, the display uniform and unchanged control conditions. All four default HDR shader combinations matched Wave 0 byte for byte. The look grade passed 35/35, architectural daylight 8/8, One Reveal 98/98, gameplay 17/17 and shaders 18/18. Source and world retained only the four baseline failures. Evidence sits under `launch-low-sun/` and `launch-wave0/light/{control,opt-in}*`.

## Stream A · fast title preview

The owner approved the shared destination, sun, camera, airport-layer and startup-test changes and a title-only terrain fix. The four original reviewers continue to inform the work. No new team or dependencies.

With `FAST_START`, the title shares its layout between a small menu and the live controller. The route preloads the saved or daylight stop. The first selection is held until the engine is ready. Touch phones can tour the stills without creating a WebGL canvas. The desktop world fades in after boot. The same DOM title and Free Flight button survived the engine handoff. Direct flight links bypass the idle wait. The renderer still waits for GPU classification. The first Ultra pair uses 512 px textures, and replacement of both textures happens together after release. The automatic nearby runway scan now waits until the title closes. Eight panels load dynamically, with their subscriptions retained once mounted. The service worker caches the default Grand Canyon still.

The fixed camera exposed a mismatch at Manhattan. The terrain queue favoured a 1 km disc around the aircraft. Readiness required zoom 15 beneath an eye 2.6 km behind it, where it repeatedly stalled at 14. The opt-in title now extends priority just far enough to contain both the original ground ring and the camera. The in-flight rule and the required zoom are unchanged.

### Capture and verification

All 16 captures came from the in-game shutter on Ultra, RTX 5080, production build `iXPYDgggIjPfJG01VNs47`. The shutter waits for the target pose, live readiness terms and 1024 px materials. The 11 destinations have day images and five cities have night variants. Each has 640, 1280 and 1920 px AVIF and WebP, for 96 files plus the manifest. The original credit strip stays in the assets. The interface crops its lower edge and shows credit separately. `node scripts/capture-title-stills.cjs --check` passed the pose and 120 KB checks. See `public/stills/manifest.json` for build, sun and credit per capture.

Measured on `HEaLjfbsayWla_4QKpnn8`, port 3206, with Scenic Flights and Distant City on in both arms. The lighting preview is independent and was off for timing. Visible Chrome and the same saved flight as the baseline. Reports under `.graphics-review/beta/launch-1797631893554/`. These are individual runs with live providers.

| Measure | Original fresh | Fast fresh | Original warm | Fast warm |
|---|---:|---:|---:|---:|
| Readable hit test | 6.62 s | 3.11 s | 2.23 s | 0.46 s |
| First contentful paint | 3.70 s | 4.18 s | 0.23 s | 0.22 s |
| Completed response sizes | 2.99 MB | 0.89 MB | 6.71 MB | 0.80 MB |
| Scans before release | 19.49 MB | 4.99 MB | 19.49 MB | 4.99 MB |
| Engine 100% | 40.14 s | 35.30 s | 21.17 s capped | 10.64 s ready |
| Hangar dark interval | 2.59 s | 2.27 s | 1.52 s | 1.26 s |
| Manhattan live | 17.61 s | 22.13 s | 13.07 s | 11.80 s |
| Grand Canyon fps | 67.4 | 63.3 | 81.1 | 81.0 |
| Manhattan fps | 41.5 | 18.4 | 42.5 | 34.7 |

The fresh hit test preceded the first contentful paint. It does not prove visible interaction at 3.11 s. The fresh and repeat Manhattan runs ended at DPR 1.5 and 1.0 versus 0.875 in both controls. No frame-rate improvement is established. The fresh title missed 1.5 s. Mobile emulation at 390 × 844 with 4× CPU and a 10 Mbps link reached the button at 2.53 s and decoded the still by 2.73 s, missing 2.5 s. Phone tap before boot, landscape tour, saved place, hangar entry and return passed. A reload from flight reproduced a browser-side delay. The HTTP response finished in 11 ms, unload ended at 17 ms, the DOM became interactive at 8.84 s and the button was present at 8.94 s. The delay occurs before interactivity. The exact browser or driver cause remains unverified.

The production build, title 22/22, startup 9/9, release 83/83, gameplay 17/17, One Reveal 98/98, fast-start desktop and phone flow and all 12 legacy loading layouts passed. Source and world reproduced the four Wave 0 failures. The older flight-plan gate scored 55/58 on both current and pre-stream library code. Its failures compare the operations service and hangar markup to R25. The offline startup browser timed out on terrain with and without these changes. Do not enable by default until the owner checks motion, phone hardware and outstanding timing targets.

## Stream B · cloud arrival preview

`CLOUD_ARRIVAL` releases an Enhanced far warp or a flight entry once normal content, terrain and births are ready. The veil holds the faster streaming path for late colour, then clears over 800 ms. Desktop begins clearing at 4.5 seconds if colour is still outstanding. Phones wait for at least 60% of the colour samples and keep the existing 30 second absolute ceiling for lost providers. The arrival shot leaves input live. Reduced motion skips that camera move. The cloud tint uses one uniform in the existing display shader, with the same constructor during prewarm. Photo Light bypasses the display grade and therefore keeps the old reveal. Crash arming is reset throughout the veil. The arrival swell hook is silent pending Stream C.

### Ownership of worldLoading

- BootScreen and WarpFlash write the hold bit. FlyScene's simulation, Contrail, ExplorerGuide, InspectModal, the encounter and airport-watch runtimes, the resident-launch decision in operations-runtime and DiagnosticsPanel read the hold. They can resume when the cover lifts.
- The critical terrain helper and its FlyScene and SatSkylineLayer callers, StreamPaceRig, terrain-engine, TerrainShadowRig, ground-arrival, cinema-frame and earth-surface-engine use `arrivalCovered`. AirportAreas retains the simulation hold for its ground safety check. The one-reveal state keeps `landInstantly` covered until the veil is nearly transparent. A new warp discards the old veil. Late counters begin at the 0.02 threshold and use the original release area.
- The hold uses a matching still for a tour destination, otherwise a zoom on the Atlas coastline. Stage labels replace the percentage under the flag.

### Evidence

Build `Js4xsUk29BjyInr_zKgf8`, loopback 3207. Reports in `.graphics-review/beta/launch-1797632586836/` on the same visible RTX 5080 Chrome route. These runs enabled Fast Start and Cloud Arrival alongside Scenic Flights and Distant City. Both reached the veil cap.

| Grand Canyon to Manhattan | Original | Cloud arrival | Cloud clear | Roof / photo fades after clear |
|---|---:|---:|---:|---:|
| Fresh | 17.61 s | 12.40 s | 17.80 s | 0 / 2 |
| Warm | 13.07 s | 4.86 s | 10.19 s | 0 / 3 |

The warm warp met 7 s live and 12 s clear. The warm startup itself hit the independent shader cap at 21.41 s. Two carpet rebuilds followed the warm reveal. Manhattan averaged 39.0 fps fresh and 26.7 fps warm. This does not establish a frame-rate gain or a clean motion transition. The owner still needs to review the cloud break, late colour and cockpit handoff.

The new `verify-warp-arrival.js --cloud-report <warm.json>` check passed the recorded Enhanced run. The separate legacy Classic browser path was not measured here. One Reveal passed 106/106 including the original grid and eight cloud cases. Critical terrain prewarm passed 25/25, gameplay 17/17, shaders 18/18 and release 83/83. Source and world retained the same failing scripts as Wave 0.

## Stream D · first flight

`FIRST_FLIGHT` gives a fresh pilot an outside view and a direct Free Flight from the title. Change aircraft keeps the hangar accessible. The first prompt asks for a bank beyond 20°, the second for a 150 m climb, the third for a new lock on the closest live aircraft within targeting range. Four seconds without a reachable live track changes the last step to choosing a place in the Atlas. The guide can be skipped or replayed. Returning profiles keep the existing aircraft and saved seat. Continue carries a daily goal. Step events are bounded by the existing consent and property checks.

The owner checkpoint is build `3v4cuQmwKVU2NHw1dhHHc` on port 3208. In a fresh Chrome context with an empty traffic fixture one press launched the fighter outside from Sydney. The hangar stayed closed and the seat key remained absent. Actual keyboard controls advanced the bank and climb prompts, then the Atlas search completed the quiet-sky branch. A saved glider profile with cockpit selected and tutorial set to new retained both preferences with no prompt. No page errors. A new real lock is verified with synthetic state only. The 60-second human goal and physical touch controls remain unverified.

`verify-first-flight.mjs` covers repeated locks, altitude discontinuities, preference precedence, skip and both completion paths. Gameplay passed 17/17, title 22/22, startup 9/9, release 83/83 and daily passed. Source retains the two baseline failures. Local evidence is under `launch-d/`.

## Stream C · motion, hangar and sound

`AVIATION_MOTION` stages the desktop hangar at idle after boot. The prepared hidden canvas uses demand rendering. The hangar shows the destination under frost until the first aircraft frame. Changes to exterior imagery no longer re-arm the entire prepare gate. Phone graphics skip the idle bay. An aircraft change eases the model into place, with reduced motion taking the static path. The Atlas now has presence transitions, ice and amber map colours, three geographically close featured places, and a separate search row on narrow screens. The interface adds a boarding cue, flight instrument start, first-spot press, and a shared split-flap result for the score, contracts, Scenic Flights and journal. The run summary waits for input.

The UI gain follows sound, visibility and master/effects preferences while the flight mix can stay paused. Chrome measured paused master gain below 0.001 and UI gain 0.32. After mute the UI gain fell below 0.001. The browser test used muted device output, so these are graph readings. Simulated gamepad calls verified four dual-rumble patterns and the phone confirmation and stamp requests, including absence of the APIs. Actual sound, gamepad force and phone vibration need hardware review.

On production build `G_wWlgpQ9FMGHCNZdEyxq` the warmed hangar measured 0 ms of darkness in 10 sampled frames. The full visible route with all four switches on measured 0 ms in both the fresh (8 frames) and warm (7 frames) entries, down from 2.59 s and 1.52 s. The sample is sparse and cannot exclude a single dark frame. The warm button was interactive at 0.41 s, engine release at 21.35 s on the shader cap, Manhattan live at 4.63 s and clear at 9.92 s. There were zero late roof fades, three photo fades and one carpet rebuild. The fresh run read 3.20 s to the button, 36.35 s to engine readiness, 14.35 s to live Manhattan and 19.60 s to clear. See `.graphics-review/beta/launch-1797634274887/`.

The desktop and reduced-motion touch flows switched Vector to Whisper, entered flight, opened the Atlas, and paused and muted successfully. The final portrait correction widened search to 333 CSS pixels on a 390 px screen. Screenshots in `launch-c/` include the landscape and portrait hangar. Build `3ObrSjdTgYYA4eqasNL7M` on port 3209 includes that correction. The original source failures persist. Gameplay 17/17, title 22/22, release 83/83, startup 9/9, One Reveal 106/106 and first-flight checks passed. The edited files with existing lint diagnostics were compared with `69cb7c72` by rule, count and message. No new lint finding was identified.

## Stream E · beta and paid-launch decision

### Recommendation as of December 18, 2026

Use a small, free desktop web beta on Vercel to test whether people return for another flight. Keep phone controls functional and purchases disabled. Before opening it to the public, clear public display and redistribution for every live and fallback feed and for imagery in the game and the share cards. A zero price does not establish permission. Recheck the terms before commercial launch. This review records the questions to resolve. No new public display or distribution rights have been obtained.

| Option | What a player buys | What needs to be ready | Decision |
|---|---|---|---|
| Web plus optional pass | Extra journeys and aircraft, with the current free flight intact | Account recovery, server-verified entitlements, checkout, refund handling, support, a reason to renew and a provider budget per returning player | First paid experiment once rights and repeat play are proven. Start with one optional pack before promising a subscription. |
| Steam premium | A game purchase with a defined set of destinations and aircraft | A packaged desktop build, controller navigation, save migration, offline behaviour, support for updates and a reserve for live data after purchase. [Steam Direct](https://partner.steamgames.com/steamdirect) lists a US$100 fee per product. | Revisit after a baked region works offline and ongoing server costs are measured. |
| Mobile stores | Store purchases or access to an existing account, subject to each storefront's rules | Sustained thermal and memory tests, restore purchases, receipts, privacy disclosures and billing review for each region. See [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/) and [Google Play payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en). | Last. A desktop touch emulator cannot tell us whether Safari survives a five-minute city flight. |

### Provider review and quote requests

For each quote, give the provider measured monthly flight minutes, cache-miss rate by region, peak concurrent players and required update interval. Ask for permitted territories, attribution placement, monthly minimum, included requests and bytes, overage, throttling and termination rights. Ask separately about free beta, paid game, screenshots, redistribution and offline storage. No quotes were requested and no accounts were created.

| Dependency | Evidence and decision | Fallback to evaluate |
|---|---|---|
| Esri World Imagery and Terrain3D | [Static map terms](https://doc.esri.com/en/arcgis-online/latest/reference/static-maps.html) require credits and permission outside the listed uses. [Basemap service documentation](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/introduction-static-basemap-tiles-service/) describes an account-based product. Obtain written coverage for the actual endpoints, in-game streaming, WebGL reprojection, exported stills, social previews and any roof colour stored in baked chunks. Confirm third-party imagery exclusions. | Self-host permitted [USGS Landsat public-domain data](https://www.usgs.gov/faqs/are-landsat-data-cloud-still-considered-be-within-public-domain?items_per_page=6&page=1) with public-domain elevation for a limited showcase. Expect lower imagery detail. |
| OpenFreeMap, OpenMapTiles, OpenStreetMap | [OpenFreeMap terms](https://openfreemap.org/tos/) dated December 17 restrict automated collection. User-initiated offline downloads have a 3,000-tile, 50 MB limit and concurrency and identification conditions. Ask about interactive game streaming and any server bake. Retain [OpenStreetMap attribution and ODbL obligations](https://www.openstreetmap.org/copyright). | Generate and host tiles from an approved OSM extract. Review derived database obligations before publishing the bake. |
| Land cover, building heights, runway data and night lights | Retain [ESA WorldCover](https://esa-worldcover.org/en/data-access) CC BY 4.0 and Copernicus notices, [GHS-BUILT-H](https://human-settlement.emergency.copernicus.eu/ghs_buH2023.php) source/version and existing NASA Black Marble credits. Confirm service limits separately for Terrascope and GIBS. [OurAirports](https://ourairports.com/data/) releases its data into the public domain without an accuracy guarantee. | Bundle only documented redistributable extracts, preserve provenance and never position this game as a navigation aid. |
| Open-Meteo and AviationWeather | [Open-Meteo pricing](https://open-meteo.com/en/pricing) limits free API use to noncommercial applications and 10,000 calls/day. Request the customer plan and retain attribution. [AviationWeather](https://aviationweather.gov/data/api/) asks for a specific user agent and limits requests to 100/min. Confirm public game redistribution and use its bulk cache for heavy demand. | Use clearly labelled procedural weather when observations are unavailable, or host approved weather inputs. |
| adsb.lol | [API terms](https://www.adsb.lol/docs/open-data/api) identify ODbL 1.0 and 500 unauthenticated requests/day/IP. Get a capacity quote for pooled server use, derivatives and commercial display. Check [ODbL obligations](https://opendatacommons.org/licenses/odbl/). At one upstream request every two seconds without cache hits, 500 requests last 16 min 40 s. | For a small regional test, use an independently operated receiver network with affirmative redistribution rights. Otherwise leave the sky quiet and keep the Atlas route available. |
| adsb.fi and Airplanes.live | [adsb.fi](https://github.com/adsbfi/opendata/blob/main/README.md) limits open data to personal noncommercial use. [Airplanes.live](https://airplanes.live/terms-of-use/) restricts public and commercial use. Seek written public-game and commercial permission from both. Exclude any unapproved provider from public failover. | Retain a single cleared feed with explicit stale and empty states. Do not silently substitute generated traffic. |

### Vercel checklist

1. Confirm approved providers and origin, then set `NEXT_PUBLIC_SITE_URL` to the HTTPS game origin before building. Verify production canonical and preview hosts separately. Check the homepage, all 11 featured links, sitemap, robots policy and image credits with a crawler user agent.
2. Use Node 24 and the pinned npm lock. See [provider configuration](EXPLORER_PROVIDERS.md) for `SKYLOOM_ADSB_LOL_URL`, `SKYLOOM_ADSB_FI_URL`, `SKYLOOM_AIRPLANES_URL`, `SKYLOOM_WEATHER_URL`, `SKYLOOM_WEATHER_KEY` and `SKYLOOM_METAR_URL`. Server secrets must stay out of public variables. Only configure PostHog after checking consent, storage and retention.
3. Confirm [Vercel request headers](https://vercel.com/docs/headers/request-headers) at the actual edge. Do not trust client-supplied identity forwarded through a custom proxy. The process-local traffic and weather limits are 60 and 24 requests per minute per client respectively. Outside Vercel the local fallback is one shared bucket. Duplicate concurrent cells share a fetch. Limits reset on cold start and do not enforce aggregate provider quotas across instances. Add an edge budget and quota monitoring before sending public traffic.
4. Check [CDN headers](https://vercel.com/docs/caching/cache-control-headers) on success, stale, empty, invalid and 429 responses. Honour no-store and Retry-After for client limits. Keep the three-second traffic and ten-minute successful weather caches separate. Check that service worker scope is `/`, `/sw.js` is never HTTP-cached and no API or third-party tile can enter the shell cache. Verify a second load, upgrade, offline fallback and worker retirement.
5. Test workers, WASM, CORS, compressed texture downloads, photo export and attribution on the actual origin. Confirm the owner has accepted each opt-in switch before changing its default. No push or deployment is part of this pass.

### Owner and playtest run list

- On the RTX 5080, compare the same title stop before and after. Test a click before the progress bar reaches 100%, a turn toward and away from sunset, the hangar and a quick aircraft change. Enter Manhattan from the Grand Canyon. Watch the cloud edge and note any roof, skyline or colour change after it clears. Continue moving for five minutes.
- Repeat on iPhone Safari, Android Chrome and an integrated-GPU laptop. Record device, OS, browser, screen, power mode, selected quality, connection, build and flags. Capture cold and repeat menu time, first flight, first live frame and veil clear. At minutes one and five note temperature, throttling, battery, tab reloads and input response. Rotate each phone during the title and flight. Try muted sound, reduced motion and loss of connectivity. Leave a result blank if it cannot be measured.
- Recruit five to eight people with a mix of flight-game and first-time players. Ask permission before recording. Start fresh. Say “Choose a place and take a short flight.” Stay silent for the first minute unless the participant wants to stop. Then ask them to find another aircraft, travel somewhere else, change aircraft and return to the title. Repeat once with a quiet sky.
- Record elapsed time to each action, first hesitation, mistaken presses, skips, requests for help, a successful lock or Atlas choice, and voluntary second flights. Ask “What did you expect there?”, “What would bring you back?” and “What, if anything, would you pay for?” Keep notes anonymous. No human playtest or physical phone result is recorded yet.

### Integrated beta implementation

The owner approved factual provider credits, a quiet-sky message and destination previews across the beta. No Launch Pass default changed. Both credit panels follow the current feed. Before a recognized response the map credits avoid naming a provider that has not supplied any traffic. A fresh empty response is still a live feed. The interface reports a quiet sky only once no tracks remain, separately from delay or outage.

The traffic and weather routes use independent per-instance limits and share in-flight reads for the same normalized query. Tests sent six concurrent calls per cell and got six readable responses from one upstream call. The guard returns HTTP 429 with a retry time and no-store when an allowance is exhausted. A failed load does not poison the next request. The existing consent check gates the title, paint, engine and first-flight milestones, warp-to-live and clear times and lesson steps. Analytics credentials were not added.

The page now resolves destination metadata on the server. That makes the root route request-rendered. It prebuilds 11 JPEG cards at 1280 × 720 from the credited day captures. The client launch logic lives in `components/title/LaunchHome.jsx`. Robots excludes the API and development routes. Sitemap entries use the configured public origin. Set the real production origin and rebuild before any public launch. The local test origin is intentionally not a public domain.

On build `V-4shN9HxYYHjtQnvPCkI` at `http://127.0.0.1:3210`, `verify-launch-links.mjs` confirmed the title, Open Graph and Twitter image URLs, JPEG format and dimensions for each stop using a crawler user agent. The unknown-place fallback, missing image 404, robots rules and all 12 sitemap entries passed. The integrated verification suite passed 66/70 scripts. The four failing scripts had the same failing assertions as before the pass. Production webpack build passed. See `.graphics-review/beta/launch-final/` for local verification evidence.

### Owner review order

Use the same origin and aircraft on each comparison. For a fresh pilot use an isolated profile, keeping the existing saves intact. The first four switches may be combined in `?flags=FAST_START,CLOUD_ARRIVAL,FIRST_FLIGHT,AVIATION_MOTION`. Add `LOW_SUN_BALANCE` separately for the lighting comparison. Turn off one switch by prefixing its name with a minus sign.

| Preview | Check before default approval |
|---|---|
| Fast Start | Test the first visit and a repeat visit. Press Free Flight before engine readiness. Check focus, saved destination, framing during the fade, early phone input, aircraft selection and reload from a busy city. The cold timing targets are open. |
| Cloud Arrival | In the Atlas, cross from Grand Canyon to Manhattan. Steer during the cloud and turn back after it clears. Look for roof, distant colour and skyline changes. Repeat with reduced motion and slow data. |
| First Flight | With a new profile select Fly here. Bank, climb and log a nearby aircraft. Try the empty-sky route and skip. Confirm a returning pilot keeps their seat, aircraft and Continue. |
| Aviation Motion | Enter the hangar quickly and after a pause. Change aircraft, open and close the Atlas, view a score and check the first sighting. Check pause and mute independently, a physical pad, reduced motion, phone portrait and landscape. |
| Low Sun Balance | Compare the same low-sun view with and without this switch. Turn toward and away from the sun. Judge cloud colour and the horizon transition separately from actual midday. |

Finish with five moving minutes in Manhattan and repeat on the physical phone and integrated-GPU laptop. The review is incomplete until the owner records each result. No paid feature, baked world, checkout or hosting change was included.

### Final smoke checks and release conditions

The first beta run uncovered a launch regression in the disabled Cloud Arrival path. The cover passed a boolean instead of a missing still, and the loading screen tried to read a width from it. The cover now supplies null. Build `z0p-NGfuYYuP9ES1DMrvy` replaces the earlier local build at port 3210. It passed all 28 production smoke checks, including airport preparation, actual worker geometry, photo export and journal storage, offline feedback, context recovery and phone navigation. Ultra smoke passed the 3 → 2 → 1 → 0 → 3 shadow cascade sequence on the RTX 5080. All 11 crawler images and links passed again.

The mobile layout harness checks eight zone names published only by the development build. In production those two registry checks failed while the geometry and interaction checks passed. In development all 18 checks passed at 390 × 844 and 844 × 390. Local logs are in `launch-fixed/`. After the cover correction the source suite reproduced only the two existing source failures. Title, startup, first flight, release, low-sun balance, the still manifest and One Reveal passed. The 66/70 integration sweep above predates that one-line fix.

**Before public deployment:** Next.js 16.4.3 emitted an upgrade warning and falls in the affected range in the [Next.js self-hosted image optimization advisory](https://github.com/vercel/next.js/security/advisories/GHSA-7v27-pfr2-q832). The advisory lists 16.5.2 as patched. Review all applicable advisories and approve a patched release with its matching regression run. Dependencies were deliberately left unchanged. Also verify public data and export terms, production edge quotas, the real site origin and the device checks above.

### Final matched runs · December 18

[Play the integrated preview](http://127.0.0.1:3210/?flags=FAST_START,CLOUD_ARRIVAL,FIRST_FLIGHT,AVIATION_MOTION,SCENIC_FLIGHTS,DISTANT_CITY,LOW_SUN_BALANCE). [Compare the launch control](http://127.0.0.1:3210/?flags=SCENIC_FLIGHTS,DISTANT_CITY,LOW_SUN_BALANCE,-FAST_START,-CLOUD_ARRIVAL,-FIRST_FLIGHT,-AVIATION_MOTION). Both owner links include Low Sun Balance. The measurements below use the normal lighting for both arms.

Build `z0p-NGfuYYuP9ES1DMrvy`, visible Chrome on RTX 5080 at 1440 × 900 CSS pixels, DPR request 1.5. Scenic Flights and Distant City were active for both arms. The first arm pinned the four launch flags off and the second turned them on. Each arm used a new browser context and a repeat page with the same saved Grand Canyon fighter setup. Source reports in `.graphics-review/beta/launch-1797636896597/` (off) and `launch-1797637037157/` (on). All four boots reached final readiness and retained the same title root. This comparison measures returning pilots. The fresh-profile flow is recorded under Stream D.

| Metric | Fresh off | Fresh on | Warm off | Warm on |
|---|---:|---:|---:|---:|
| First contentful paint | 3.58 s | 4.05 s | 0.11 s | 0.26 s |
| Enabled button at ≥90% opacity | 6.20 s | 3.06 s | 2.22 s | 0.38 s |
| Completed responses by hit test | 5.19 MB | 0.90 MB | 7.17 MB | 0.79 MB |
| Scans before release | 19.49 MB | 4.99 MB | 19.49 MB | 4.99 MB |
| Engine ready | 33.21 s | 31.69 s | 19.49 s | 19.38 s |
| Central hangar darkness | 2.08 s | 0 sampled | 0.81 s | 0 sampled |
| Manhattan first live frame | 18.55 s | 14.32 s | 11.80 s | 4.87 s |
| Manhattan clear | 18.55 s | 16.33 s | 11.80 s | 10.13 s |
| Grand Canyon fps | 87.5 | 82.7 | 91.3 | 100.6 |
| Manhattan fps | 44.0 | 40.7 | 46.4 | 40.5 |
| Manhattan p95 frame | 36.6 ms | 37.2 ms | 34.7 ms | 36.4 ms |
| Final Manhattan DPR | 0.875 | 1.5 | 1.0 | 1.0 |
| Final Manhattan heap | 510 MB | 595 MB | 529 MB | 600 MB |

The warmed run passed the arrival report test. The fresh cloud cleared without hitting the cap and recorded zero late changes. The warm arm reached the veil cap and recorded three late photo fades and one carpet rebuild, with zero late roof fades. No darkness was observed in 42 fresh and 71 repeat hangar samples. The button's first fresh hit preceded paint. The initial visible result therefore misses the 1.5 s desktop goal. The engine is still loading for most of the interval after the first click. The warm city sample was slower and used more heap at equal ending DPR. These are single runs on live sources, so they do not establish a performance cause. Investigate that difference before approving defaults. No measured arm reached the 60 fps Manhattan target.
