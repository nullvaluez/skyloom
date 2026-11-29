# Skyloom fidelity and 60 FPS execution plan

**The lounge’s strongest feature is the transition from watching an airport to watching one particular aircraft. The cockpit’s biggest weakness is the opposite problem: the instruments tell you what you’re flying, but too much of the surrounding structure looks interchangeable.** This pass should make the lounge worth spending time in, give every cockpit a distinct pilot’s-eye identity, and make 60 FPS something the ordinary player can rely on.

**Plan file:** `FLY_LOUNGE_COCKPITS_60FPS.md` at the repository root. Plan Mode permits inspection and benchmarks but prevents writing the Markdown file. This is the complete draft. The first execution step is to save it before changing the game. The review covered `main` at `bb7ed8ed`. No tracked files were changed.

## 1. What the current game does well, and where it falls short

| Area | What I saw | What the pass should improve |
|---|---|---|
| **Lounge and binoculars** | At Columbus, I selected a live Republic Airways E175 climbing from runway 10R. The camera turned from the room, acquired the aircraft, and kept it centered at 20×. The information panels cleared as the glasses came up. It was the most convincing moment of the review. | Against bright cloud, the reticle crossed the aircraft’s wings and the pale fuselage became hard to distinguish. Improve the image inside the optics while preserving the acquisition, zoom curve, framing and sense of distance. |
| **Lounge architecture** | Window mullions, a coffee cup and binoculars on the table immediately established where I was sitting. Moving upstairs gave me a genuinely different view. The stair, timber and glazing give the building a recognizable identity. | From the upper reading nook, a broad white roof and a straight row of repeated plants occupied much of the foreground. Turning inward brought a dark, angular plant close to the eye. These objects are seen at furniture distance and need to hold up there. |
| **Airport outside the glass** | The Columbus runway and taxiways were easy to read. The live departure gave the view a purpose that a static airport scene could never provide. | The nearest parked aircraft, service equipment and apron looked much simpler than the live observation experience around them. The foreground is where the airport most needs scale, material variation and believable contact with the ground. |
| **Cockpits** | I flew the Stratoliner over Paris. The windscreen framed the horizon well, the instruments were readable, and switching outside made it easy to compare the two views. The fleet captures already show meaningful differences between the F-35A panoramic display, Mustang gauges and Whisper’s open view. | In the Stratoliner, bright instruments and placards stood out against broad, similarly shaded surfaces. The glare shield, display recesses, sidewall and controls conveyed less depth than the city outside. Across the fleet, changes in gauge layout often read more strongly than changes in construction, materials or aircraft character. [Fleet cockpit captures](.graphics-review/fleet-cockpits-final/contact-preview.png) |
| **Open-world flight** | Outside the Stratoliner, the Seine, street network, built-up districts and distant terrain made Paris recognizable at a glance. The scale of the world is already an asset. | In the daylight view I inspected, the cloud bases were soft and similarly shaped, and the pale horizon band flattened the transition from city to sky. Preserve the city coverage while improving the depth visible through the windscreen and from the lounge. |

### What 60 FPS means on this build

The default cadence setting is **already 60**. Current `main` also performed substantially better in my short flight runs than the older record of approximately 30 FPS. The remaining problems are frame consistency, behavior at higher resolution, and sustaining the result as traffic and scenery change.

| Fresh run on November 26 | Result | What it establishes |
|---|---|---|
| **Paris approach, fixed High** · RTX 5080, Chrome, 1440 × 900, DPR 1, 399 kt, empty traffic feed | **77.6 completed world draws/s**, p95 **20.6 ms**, p99 **30.8 ms**. **39 of 1,863 intervals** exceeded 25 ms, or **2.09%**. | This route has enough average throughput for 60. Its slow frames still exceed the project’s 1% desktop allowance. [Fixed-route report](.graphics-review/flight-throughput/fidelity-plan-bb7ed8ed-20261126/high/timing/report.json) |
| **Ordinary Paris player launch** · RTX 5080, Chrome, 1440 × 900, adaptive graphics, live feed reporting 89 aircraft | **63.3 completed world draws/s** during the 24-second moving segment, p95 **23.0 ms**, p99 **29.7 ms**. **42 of 1,519 intervals** exceeded 25 ms, or **2.77%**. The governor moved from DPR 1.5 to 1.0. | A player can already see a 60-plus average while experiencing uneven motion and a resolution change. This single run does not establish sustained 1440p performance. [Player-launch report](.graphics-review/flight-throughput/fidelity-plan-bb7ed8ed-20261126/ultra/player/report.json) |
| **Columbus lounge, wide then 25×** · 1920 × 1080, one-minute diagnostic | Median **16.7 ms**, p95 **24.9 ms**, p99 **33.2 ms**, maximum **771 ms**. Peak **284 draws** and **1.67M triangles**. | The room met its scene-count limits and missed its existing 20 ms p95 gate. The run included diagnostic capture and its renderer query returned no identity, so the long frame needs a capture-free reproduction before assigning a cause. [Lounge report](.graphics-review/fidelity-plan-bb7ed8ed-20261126/lounge-kcmh/report.json) |

Two details change the execution order. First, the flight reports’ initial display probe read **30 Hz**, while the governor later estimated **90 or 120 Hz**. That discrepancy deserves a controlled test before changing the governor. Second, the current lounge geometry check passed at **157,474 triangles, 14 draws, 32 of 32 practical lights and 47 of 48 shadow boxes**. The recorded texture use is **23.96 of 24 MiB**. Improving the room means replacing the pieces that look weakest and spending detail where the player can see it. [Lounge resource record](FLY_LOUNGE_SECOND_LEVEL.md#final-budgets-tree-16a92a8)

## 2. Execution order

### Phase 0 — Establish the visual references and performance baseline

1. Save this plan. Record the commit, served build ID, browser, GPU, viewport, actual drawing-buffer size, refresh mode, preset, effects rung and DPR for each run.
2. Capture three short player journeys on the shipping defaults: **Columbus window seat → live aircraft → binoculars → upper reading nook**, **Stratoliner cockpit → head turn → outside view over Paris**, and **first cockpit entry after a cold launch → hangar aircraft change → return to flight**. Use the same poses for subsequent art reviews.
3. Establish separate timing runs with screenshots and profiling disabled. Repeat each route three times. Keep the existing 1440 × 900 Paris case for historical comparison and add **2560 × 1440** on the RTX 5080. On physical iPhone Safari, record the actual drawing buffer in portrait and landscape.
4. Run both a fixed-quality comparison and an ordinary adaptive launch. Use recorded traffic for repeatable comparisons and live traffic for the player test. Record cold entry, first binocular raise, first head turn and newly streamed scenery as distinct events.
5. Produce a one-page baseline with the three slowest repeatable events, their cost, and the visible features that must survive optimization. A hardware or timing field that could not be measured stays explicitly unmeasured.

### Phase 1 — Recover frame-time headroom

| Work | Execution | Acceptance |
|---|---|---|
| **Resolve the 30 Hz discrepancy** | Compare the initial refresh probe, an unloaded foreground sample, completed world draws and actual presentations on known 60 Hz and high-refresh displays. Reproduce a true 30 Hz OS cap, explicit Battery Saver, and an overloaded 60 Hz launch. Correct sampling or recovery wherever those cases are confused. | A busy launch recovers to the 60 target on capable hardware. Battery Saver, genuine OS caps and the player’s saved preference still work. Diagnostics show the requested rate, effective target and observed presentation cadence separately. |
| **Attribute the expensive frames** | Record main-thread work, worker completion and uploads, shadow passes, clouds, reflections, post-processing, cockpit rendering, instrument uploads and lounge visibility refresh. Cross-reference the expensive intervals with the camera movement or streaming event that triggered them. | Each optimization has a matching before/after trace. GPU queries that are unavailable or invalid are marked as such. The final timings come from an unprofiled run. |
| **Reduce flight cost where the trace points** | Start with city submissions and shadow casters. The fixed-High harness sampled up to **4.85M triangles** during movement, which warrants reconciling its pass accounting with the High budget of **2.2M**. Measure uploads during turns and terrain refinement. Batch or defer confirmed redundant work using the existing streaming and prewarm systems. | The same flight preserves building coverage, roof imagery, landmark visibility, terrain continuity and lighting across quality changes. A gain that depends on an empty skyline or materially softer world fails visual review. |
| **Reduce lounge hitches** | Isolate first binocular use, selected-aircraft detail promotion, visibility queries, seat transitions and world streaming. Recheck the historical JFK finding that visibility work outside the composer was significant. Reuse prepared resources, bound repeated work, and invalidate cached visibility when the seat, contact, terrain or occluders change. | An aircraft behind a building stays occluded. A visible aircraft remains selectable. First zoom, seat change and return to flight meet the frame gates with capture disabled. [Observatory profiling record](FLY_LIVING_OBSERVATORY.md) |

### Phase 2 — Make the lounge a premium plane-spotter’s observatory

- **Compose the view from each seat.** Give the lower front window a clear view of gates and runway movement, the upper runway room a longer approach view, the reading nook a warm foreground framing the field, and the rear seats an intelligible local apron, town or landscape. Review all eight existing seat positions. Start with Columbus, then check Heathrow, JFK, Innsbruck and Sydney before applying a shared change across airports.
- **Replace the weakest close-up assets first.** Rework the reading-nook planting and planter, roof edge, binocular body, cup and saucer, chair upholstery, window seals and handrail junctions. Use geometry for visible silhouettes and contact edges. Bake seams, fasteners and fine surface relief into the existing material budget. Reuse atlas space and remove superseded geometry.
- **Make the apron convincing at window height.** Prioritize wheel-to-ground contact, aircraft and jet-bridge alignment, service-equipment scale, slab joints, markings and restrained weathering. Give near parked aircraft a credible silhouette and material response. Keep parked scenery distinguishable from genuine live traffic.
- **Give glass and lighting a purpose.** Tune reflections from seated eye height at noon, dusk, night and in rain. The player should see a trace of the room while still following a pale aircraft against cloud. Keep Night Watch effective, the stairs readable and the approach sightline clear. Use existing analytical lights and baked shading within the room limits.
- **Protect the zoom as a product feature.** Preserve cursor-anchored wheel zoom, pinch anchoring, the focus wheel, 7×/12×/20× presets, continuous travel to 25×, target-follow easing, portrait framing and the return to the naked-eye view. At high magnification, give the selected aircraft priority for detail and leave a clear central opening in the reticle. Test an aircraft crossing a mullion, disappearing behind a terminal, receding into haze and dropping from the feed.
- **Let the room sound occupied without inventing traffic.** Tune the existing indoor/outdoor mix, surface footsteps and distance cues along the route from the stair to the glass. Let the selected aircraft’s sound follow its real position and available data. Keep the quiet-airport experience credible when there is no arrival to watch.

**Art approval:** Review short sequences at normal speed. The player should be able to tell which seat they occupy, what is happening outside, and where to look next. The Columbus reading nook must earn its place in that review.

### Phase 3 — Rebuild three cockpit benchmarks, then complete the fleet

Give the cockpit overhaul its own art milestone. The three benchmark aircraft exercise different visual problems and prevent one cockpit kit from determining the look of all 13.

| Benchmark | Art direction | Deciding view |
|---|---|---|
| **Stratoliner** | Establish a believable left-seat transport deck. Model the glare-shield profile, windscreen posts and seals, recessed display assemblies, yoke column and pedestal as connected structures. Distinguish painted panel metal, rubber, glass and molded trim through the way they catch light. | Forward view over Paris followed by a glance down and right. The panel should convey depth at normal gameplay resolution, with speed, altitude and attitude readable in one glance. |
| **Mustang** | Build character through the canopy frame, painted metal structure, individually recessed analog instruments, control column and restrained wear at hand-contact points. Give the gauges depth through their bezels, faces, needles and glass. | A bank into side light, then a return to level flight. The cockpit should be identifiable with the aircraft name hidden, and dial markings should stay stable in motion. |
| **F-35A** | Refine the canopy bow, coaming, display surround, side consoles, seat textiles and contact shadows. Preserve the panoramic display and the sightline that gives this cockpit its identity. Use the existing Skyloom flight symbology. | Forward, side-glance and dusk views. Dark materials must remain distinguishable while the display and outside horizon remain readable. |

**Production sequence**

1. For each benchmark, assemble a rights-cleared reference sheet and match the current pilot’s-eye camera before authoring assets. Review the eye point, sill, canopy, glare shield and panel silhouette in a plain material pass. Fix proportions before spending time on textures.
2. Author the surfaces closest to the eye as distinct assemblies. Reserve geometry for edges that affect silhouette, parallax or highlights. Bake small relief into shared maps, use material-specific roughness, and put wear where hands, boots and maintenance access would produce it. Ship first-party or CC0 assets with provenance.
3. Retain the existing cockpit render pass, near-depth camera, world optical axis, flight-state data and animated control pivots. Separate static dial art and lettering from changing needles and display content. Measure atlas upload cost before increasing resolution. Prioritize readable primary instruments on compact screens.
4. Stage only the selected deck through the existing hangar preparation path. Verify cold entry, cancellation, rapid aircraft swaps, WebGL context recovery, saved cockpit/outside preference, photo-mode return and touch controls. Measure what remains resident after leaving the cockpit.
5. After benchmark approval, complete **Vector, Talon, Dart, Skylark, Whisper, Umbra, Meridian, Leviathan, C-17 and Concorde**. Give each an individual silhouette and panel-layout review. In particular, preserve Whisper’s visibility, give the C-17 its transport-deck proportions, and make Concorde recognizable from its glazing and analog panel arrangement.
6. Deliver a 13-aircraft contact sheet plus forward, side and night footage for each family. Review at gameplay size on desktop and phone. Require the three benchmarks to pass art and performance review before replicating their techniques across the remaining ten.

### Phase 4 — Finish the world visible through both windows

Use the lounge glass and cockpit windscreen as the two reference views for exterior work. Revisit the soft daylight cloud bases and horizon transition seen over Paris. At airport height, address abrupt vegetation silhouettes, flat apron lighting and oversized distant light discs where they reproduce. Preserve the recent work on city coverage and the continuity of exposure, cloud extent and night lighting as the governor steps down. Compare the same place, sun, weather and camera at each quality rung. [Current world and lighting record](TRUE_EARTH_PASS.md)

## 3. Release criteria and rollout

| Gate | Required evidence |
|---|---|
| **60 FPS standard** | Proposed release targets are **RTX 5080 High at 2560 × 1440** and **physical A17 Pro-class iPhone Safari at its normal gameplay resolution**. On a 60 Hz presentation path, require at least **59 completed frames/s** over each sustained route, at most **1% desktop / 5% phone** intervals over 25 ms, and at most **one frame over 100 ms per minute**. Report p95, p99 and worst frame for every route. |
| **The default players actually receive** | Test clean-profile ordinary launches. Capable desktops currently start on Ultra. If Ultra misses and High passes, certify High as the fresh-start preset for that class before advertising 60 as standard. Preserve explicit saved choices. Report Ultra separately at its actual render scale. |
| **Lounge** | Run the existing lounge gates, then a 20-minute lower floor → stair → upper floor → seat → binocular → flight loop. Cover daylight, night, busy and quiet traffic, delayed positions and portrait/landscape rotation. Keep the room within **14 draws, 160k triangles, 24 MiB textures and 32 practical lights**. Apply both the existing lounge timing gates and the sustained 60 FPS criteria. |
| **Cockpits and open world** | Exercise all 13 decks, fresh entry and hot swaps. Fly the fixed Paris approach, a busy urban turn, a mountain approach and a night airport arrival. Match before/after motion footage for panel readability, canopy reflections, horizon visibility, skyline fill and first-use hitches. Include the physical phone thermal soak. |
| **Rollout and rollback** | Put lounge art, cockpit art and cadence changes behind independently reversible TRUE EARTH flags, initially off on `main`. Publish per-device and per-route results alongside the visual comparisons. Promote each flag after owner review on the target hardware. An unmeasured device or failed route stays identified in the record. |

**Planning defaults:** The proposed direction is a plane-spotter’s observatory, three benchmark cockpits followed by the full fleet in this pass, and desktop High plus physical iPhone as the 60 FPS release targets. The fresh measurements cover short Windows desktop runs. Sustained 1440p, physical iPhone performance, and the cause of the Columbus 771 ms interval remain open.

## 4. Review protocol and implementation record

Each comparison uses the same seat or pilot eye, camera angle, focal length, time of day and weather. Keep screenshots, browser tracing and frame-timing runs separate. Use completed world draws for throughput. Record presentation refresh and the drawing buffer alongside the interval distribution.

* Raise the glasses, enter a deck and turn the pilot's head as distinct events. Aim for a worst frame of 50 ms warmed or 100 ms on first use. Attach a trace to recurring intervals over 100 ms and document unresolved causes.
* At each lounge seat, check a recognisable near object, a clear apron sightline and the distant subject. At high zoom, measure the clear opening around the aircraft and contrast against nearby cloud. Preserve true occlusion, the apparent aircraft size and the correspondence between sound and live traffic.
* For the three cockpit benchmarks, pair a straight-ahead view with a side glance. Check the daylight and night value differences between glass, coaming, panel and sidewall. Record the mesh, texture and program costs of staging the selected deck.
* For each city optimisation, retain a matched view and the cost of each pass. Count governor changes after the route settles. Track a target of one or fewer changes per five minutes alongside the original frame criteria.
* Keep the requested cadence, the policy limit and measured delivery visible separately. A browser's initial probe alone cannot establish the display's refresh setting.
* Keep the six feature switches independently reversible. Promote the benchmarks before extending their construction to the other ten cockpits. Physical-device certification requires measurements on that device.

| Feature switch | Review area |
|---|---|
| CADENCE_TRUTH | Cadence policy and measurement |
| LOUNGE_SMOOTH | Observatory frame pacing |
| LOUNGE_FIDELITY | Seat composition, optics and close-up objects |
| COCKPIT_CRAFT | Selected cockpit construction and staging |
| CITY_THRIFT | City geometry and shadow submissions |
| SKY_DEPTH | Cloud bases, horizon and distant lights |

### Evidence

The review branch starts at `1ae5ebf3`. Four Opus builders worked on frame pacing, the lounge, the cockpits and the world. Fable integrated and reviewed the changes. The first visual pairs, building-shadow trace and physical display runs used `88208a4f`, served build `kymawFl4qLv5b3ZMb_ufO`. The repeated route matrix uses `28806b52`, served build `jKL6n9x3RdOBuiB1eEIFZ`, with the completed-draw measurement correction. Each source report names its served build. Chrome 158.0.8127.38 reported an NVIDIA GeForce RTX 5080 through ANGLE D3D11. The November 26 figures above come from a separate review.

The local artifact directory is `.graphics-review/fidelity-pass/` in the main checkout. `index.html` opens the gallery, `baseline.html` contains the one-page baseline and `measurements.json` indexes the source reports. The gallery can be regenerated with `node scripts/review-fidelity-report.cjs <capture-root> <flight-throughput-root>`.

The base URL enables all six fidelity features. To reproduce the original comparison for one page load, open `/?flags=-CADENCE_TRUTH,-LOUNGE_SMOOTH,-LOUNGE_FIDELITY,-COCKPIT_CRAFT,-CITY_THRIFT,-SKY_DEPTH`. To switch off one feature, list just its name with the leading minus. For the revised Columbus daylight view, open `/?sunUtc=2026-06-21T17%3A00%3A00Z&weather=baseline`, choose **Watch an Airport**, then search **KCMH**. The gallery's per-route reports retain the original build IDs, URLs, rendering settings and camera data. The fixed screenshots also use the scripted movements in `scripts/review-fidelity-lounge.cjs`, `scripts/verify-fleet-cockpits.cjs` and `scripts/review-flight-throughput.cjs`.

#### Lounge and aircraft

| Check | Measured result |
|---|---|
| Pier room, including fixtures and dressing | 14 draws, 159,338 triangles, 23.96 MiB of textures and 32 practical lights. Original and revised geometry each loaded the matching ambient-occlusion bake in both room variants. |
| Columbus exterior and room together | At noon, the largest revised seat snapshot was the upper reading nook at 288 draws and 1,678,886 triangles. The settled window used 281 draws and 1,638,226 triangles. The room passes its own limits. The upper-nook sample exceeds the historical whole-scene reference of 284 draws and 1.67 million triangles. |
| Binocular acquisition | All 87 recorded tracks remained active through the eight seats. Both versions acquired the same aircraft at 20×. The clear area scales with projected span. Controls retain wheel and pinch anchoring, presets, continuous zoom and follow easing. |
| Bright-cloud contrast | On the first revision, median linear-luminance contrast at the fuselage fell from 0.286 to 0.252. A whole-field midtone correction in the existing display pass raised it from 0.313 with the correction disabled to 0.372 after restoring it in the same session. The report records both cloud probes and the fuselage coordinates. The sample covers one aircraft and daylight condition. |
| Cockpit rollback | SHA-256 hashes of the active optical-camera mesh attributes and indices match the original build for all 13 aircraft with the flags off. With the flags on, the Stratoliner, Mustang and F-35A change. The other ten hashes match the originals. |
| Cockpit construction | The transport gains connected coaming, screen recesses and console edges. The Mustang uses recessed gauge surrounds and hand-contact wear. The F-35A keeps its panoramic display and gains coaming, sidewall and textile detail. Meshes and vertex finishes are first-party. Source and bake provenance are in the asset manifest and credits. |

The lounge's seat, glass and selected-aircraft audio use the existing traffic and visibility state. Parked aircraft and service equipment remain scenery. The revised cockpit assemblies use the existing near-depth camera, staged deck, live instruments and control pivots.

The seat review produced 160 revised images across Columbus, Heathrow, JFK, Innsbruck and Sydney. Every airport has all eight seats at noon, dusk, night and in rain. The same 32 Columbus views were captured with the switches off. All 48 rain images have a recorded rain state and precipitation intensity above 0.1. The gallery includes a four-condition window comparison for each airport and individual views for both floors.

At Sydney, two noon visits and one dusk visit reached the three-minute entry limit with the room still waiting for terrain. In the instrumented dusk run the terrain under the seat was at tile zoom 11, no tiles were downloading and the room required zoom 12. Both the terrain provider and the rendered mesh agreed on the missing detail. With `LOUNGE_SMOOTH` enabled, the terrain engine now requests that detail within 64 m of the selected seat until the room validates. Normal flight arrivals retain priority. On production build `8PIA4CL09dSy0hBbeCeep` (game revision `41d09710`), Sydney opened in 43.6 seconds at noon, 40.1 at dusk, 41.6 at night and 39.9 in rain. All four entries validated at zoom 12 in both terrain readings and reached all eight seats. The original failure screenshots and the per-condition placement reports are in the gallery.

The gallery includes original and revised head-turn footage for all 13 decks at noon and night. The three benchmark decks also have matched dusk views. The value check used 36 sets of fixed 11 × 11 pixel patches across the three benchmark cockpits, three head angles, two lighting conditions and both switch settings. Looking ahead at night, the revised instrument and coaming measured 0.1095 and 0.0012 in the Stratoliner, 0.0383 and 0.0041 in the Mustang, and 0.0649 and 0.0008 in the F-35A on a 0–1 linear luminance scale. These are local measurements. The motion clips show what can be read through a head turn.

The first on-screen optical draw linked zero programs and allocated zero textures for the selected Stratoliner and Mustang. Each uploaded one instrument-atlas update. The isolated optical draw took 4.9 ms and 1.1 ms of CPU time respectively. The whole game also streams the exterior during entry. Its transition time and frame distribution are recorded separately.

#### Phone controls and compact flight decks

Chromium touch emulation reproduced a corrective-tap failure with the six flags off and on. After a near miss, the second tap reached the Motion button. Its click enabled phone aiming and released aircraft follow. The lounge director then ended the manual watch and lowered the glasses on its next tick. With `LOUNGE_FIDELITY` on, the director now leaves them raised when motion look takes over. Production build `73AlUQ657tJySQsD0Lwge` (game revision `262cc038`) passed the timed touch sequence. The two touches landed 29 CSS pixels apart and 180 ms apart. The selection, raised glasses and active motion look survived the handoff. Completed watch sessions retain their previous teardown.

The full production phone suite passed 259 of 272 checks with flags off, 260 on the earlier flagged build, and 261 on the final flagged build, with zero browser errors in all three runs. All eleven remaining failures also occurred with flags off. Four concerned first-visit coach marks and their layout, four a previously expanded spotter sheet and Back behaviour, one focus-wheel DOM writes at steady zoom, and two the seat-menu close button's backdrop blur. Pinch and continuous zoom, the walk-stick interaction, aircraft picking, and portrait/landscape rotation were exercised. The compact flight-deck comparison photographed all 13 selected aircraft in both orientations at noon and night. These measurements used Chromium touch emulation on Windows.

#### World cost and cadence

At fixed High, 2560 × 1440, the 24-second moving Paris profile sampled median building-shadow submissions of 2,366,903 triangles with the switches off and 1,109,084 with them on. Median total submissions fell from 4,227,903 to 3,150,576. Peaks were 5,032,881 and 4,067,801. The revised profile still exceeds the 2.2 million High budget. CPU and GPU profiling ran separately from the timing trials. Shadow culling retains casters outside the camera when their shadows can reach a visible receiver. The geometry test exercised 11,520 such cases at 48 light and camera configurations.

The main scene pass fell from 14.5 to 13.7 ms of median CPU time and from 10.33 to 9.08 ms in the GPU timer queries. The remaining largest geometry submissions were building shadows at 1.11 million, visible buildings at 1.01 million and stand-ins at 640,164 median triangles. The main scene pass was also the most expensive sampled GPU pass on both arms. The raw profiling rollup is `render-costs.json`.

Five matched pilot-eye views cover the Paris approach, an urban turn over Paris, Paris looking into the sunset, Innsbruck and a night arrival at JFK. Across those views, all 905 common terrain tile keys matched on position, index, normal and UV hashes. Position and field of view matched in every pair. The largest camera rotation difference was 0.000002 degrees. The complete revision changed between 3.74% and 6.66% of whole-frame pixels by more than eight channel values out of 255. Traffic and streaming can also change pixels between independent launches.

In fixed patches on either side of the Paris skyline, the absolute difference in linear luminance rose from 0.0817 to 0.0877 at noon and from 0.1459 to 0.1542 looking toward sunset. Each route has original and revised motion footage and stills at four requested quality settings. In this fixed-scale review, High and Ultra selected the same internal tier and DPR. The adaptive route trials record the scale an ordinary launch actually used.

With only `CITY_THRIFT` enabled, all 736 common terrain tiles matched across four poses. In a fixed 417 × 99 exterior window, the share of pixels changing by more than 8/255 was 19.97% on the Paris approach, 30.48% on the urban turn, 10.61% at Paris sunset and 8.05% at Innsbruck. Repeating the original Paris approach against itself produced 24.30%. Independent launches therefore do not establish pixel-identical shadows. The caster geometry check and submission counts provide separate evidence for the culling change.

The cadence display reports the requested target, policy target, reason, initial probe and observed world draws. An early review reproduced a 30 Hz probe alongside a 48 Hz governor estimate. The corrected controller keeps the requested target through that disagreement. A corroborated low cap requires a steady, lightly loaded sample. Explicit Battery Saver and saved preferences retain precedence.

The final sampler advances only when the composer has finished another world image. A held image during shader preparation lengthens the next visible interval. Entering an on-demand menu resets the flight sample. The controlled test produced 15 observed draws/s from a 60 Hz simulation completing one image every four ticks. On the final moving 1440p High route, the first 24-second trial recorded 31.12 draws/s, the last rolling observation read 32.5, and the target stayed at 60 with a 30 Hz initial probe and a 48 Hz governor estimate.

The foreground physical display ran at a Windows-reported 59.951 Hz for three clean-profile Paris approaches, with 16.7 ms unloaded animation-frame intervals. The independent game counter measured 32.07, 31.98 and 30.94 draws/s. Median p95 was 47.7 ms, median p99 was 65.0 ms, the worst interval was 90.2 ms, and 83.93% of intervals exceeded 25 ms. At the original 120 Hz setting, an additional approach reached 54.16 draws/s with p95 33.1 ms. Windows returned to 120 Hz after testing. At the requested resolution the display advertised 59, 60, 120 and 240 Hz. The true 30 Hz case has logic-test coverage only. The PID-scoped PresentMon attempt returned no displayed-swap trace. Physical iPhone Safari and its thermal behaviour remain unmeasured.

#### Capture-free route results

Each row covers three independent production launches in headless Chrome with hardware acceleration. The Paris moving windows lasted 24 seconds each. Fixed High replayed 66 recorded aircraft with refreshed poll timestamps. Adaptive launches used a fresh player profile and the live feed. Columbus replayed 87 recorded aircraft and included the first binocular raise and the move to the reading nook. FPS, p95 and p99 are medians of the three runs. Worst is the largest individual interval. Percentages and per-minute rates use every measured interval in the row.

The November 26 fixed-High baseline recorded 77.6 draws/s with an empty traffic fixture. This matrix measures the same recorded traffic load on both sides. Its flags-off rows are the controls for assessing the cost of this revision.

| Route | Flags | Draws/s | p95 ms | p99 ms | Worst ms | Over 25 ms | Over 100 ms per minute |
|---|---|---:|---:|---:|---:|---:|---:|
| Paris High 2560 × 1440 | Off | 31.4 | 48.4 | 68.3 | 96.7 | 60.7% | 0.0 |
| Paris High 2560 × 1440 | On | 31.1 | 50.2 | 67.9 | 106.2 | 87.1% | 0.8 |
| Paris adaptive 2560 × 1440 | Off | 30.5 | 46.4 | 58.9 | 136.7 | 88.8% | 1.7 |
| Paris adaptive 2560 × 1440 | On | 29.5 | 48.0 | 59.1 | 431.9 | 59.4% | 0.8 |
| Paris High 1440 × 900 | Off | 32.0 | 46.4 | 66.3 | 103.9 | 61.6% | 0.8 |
| Paris High 1440 × 900 | On | 32.0 | 46.5 | 63.3 | 87.5 | 67.5% | 0.0 |
| Paris adaptive 1440 × 900 | Off | 29.6 | 47.0 | 59.9 | 459.8 | 95.4% | 1.7 |
| Paris adaptive 1440 × 900 | On | 29.7 | 47.4 | 58.4 | 432.3 | 92.5% | 1.7 |
| Columbus 1920 × 1080 | Off | 36.0 | 46.5 | 79.5 | 1184.8 | 48.8% | 9.4 |
| Columbus 1920 × 1080 | On | 35.2 | 49.6 | 86.4 | 1598.0 | 48.3% | 12.9 |

The three slowest repeated control windows, ranked by the median of the worst frame from each boot, were first binocular use at Columbus (1,106.7 ms), staging the Mustang in the hangar (675.7 ms) and entering the Stratoliner (471.4 ms). The baseline page lists each range. The capture-free trials establish when these delays occurred. The historical 771 ms interval has no surviving trace. In a separate revised Columbus diagnostics run the classifier tagged 29 long intervals for worker finalization, five for heap collection, two for programs and two for uploads. Four of the 42 remained unattributed.

Two further traces aligned real completed draws with Chrome Long Animation Frames and the app's program, upload and terrain counters. During the move to the reading nook, a 308 ms original interval and a 311 ms revised interval each overlapped the vendored three-tile terrain worker's message handler and its promise continuations for 271 ms and 269 ms respectively. Both recorded zero synchronous program-first-use or upload time in the overlapping app intervals. For the revised first binocular raise, a 363 ms interval overlapped a 322 ms browser long frame with no named JavaScript contribution. A road-finalization marker was present. The 1,598 ms maximum occurred in a capture-free run and remains unattributed.

#### Airfield height sampling

The CPU profile also identified work in the local airfield height grid. With `LOUNGE_SMOOTH` enabled, edge sampling can skip portions of a coarse terrain triangle that fall outside this grid. The remaining samples retain their original coordinates and indices. An automated coarse-edge case reduced calls to the grid from 3,714,326 to 1,653 while preserving the complete height and tile-zoom fields. On production build `rSLl1WOv7chy0rWSMpOfz` (game revision `2d189f89`), all 1,089 geographic height probes at Columbus agreed to the stored precision in separate original-range and clipped-range runs.

A second experiment rebuilt the exact same 60 live Columbus terrain buffers in one browser task using the development airfield hook. At both the window seat and reading nook, clipping reduced sample calls from 318,154 to 275,436. All 96,444 height and tile-zoom pairs matched on each of seven alternating rebuild pairs per seat. After two warm-up pairs, the median complete rebuild at the window took 55.9 ms with the original range and 54.4 ms with clipping. The reading-nook medians were 58.2 and 56.9 ms. Those durations cover a full rebuild. The game spreads that work across frames.

Each row below covers three further clean production launches with the same six review features and 87 recorded aircraft. Only the terrain-edge range changes. The comparison did not establish a route-level frame-rate gain.

| Columbus edge sampling | Draws/s | p95 ms | p99 ms | Worst ms | Over 25 ms | Over 100 ms per minute |
|---|---:|---:|---:|---:|---:|---:|
| Original range | 36.47 | 47.4 | 80.8 | 1,442.8 | 47.25% | 12.15 |
| Clipped to the grid | 36.31 | 49.7 | 82.0 | 1,482.7 | 47.14% | 11.15 |

#### Twenty-minute Columbus walk

The first revised build completed 20 minutes 20 seconds of continuous exercise, travelled 467 m inside the lounge, visited every seat and used binoculars upstairs. It then joined live aircraft `a28786` and verified moving flight. The browser stayed visible throughout. Peak submissions were 223 draws and 1,303,540 triangles as the adaptive governor used rungs 5–7.

Two tier changes occurred in the first 41 seconds of the recorded lounge samples. The governor stayed at rung 7 and both step counters remained fixed for the final 19 minutes 44 seconds of the walk. Those stable quality settings still produced the frame-time distribution below.

The independent composer clock recorded 43,550 intervals across 20 minutes 30 seconds including the opening dwell. It measured **35.4 draws/s, p95 45.9 ms, p99 81.3 ms and worst 1,423.8 ms**. Of those intervals, 54.81% exceeded 25 ms and 160 exceeded 100 ms (7.80 per minute). The legacy frame-stat counter measured a 390.5 ms maximum and missed the 1.42-second completed-image gap. The existing frame-budget gate and the sustained desktop release target both failed. The floor, stair, seat, binocular, visibility, return-to-flight, resource and error checks passed.

The final production build `8PIA4CL09dSy0hBbeCeep` repeated the exercise with screenshots disabled. It covered 467.3 m in 20 minutes 21 seconds, made 33 visits across all eight seats, used binoculars on both floors and returned to moving flight with live aircraft `02013d`. The build identity matched throughout, the browser stayed visible and there were zero page or browser-console errors. The local server logged intermittent upstream traffic and weather timeouts during review and invoked its existing provider fallbacks. Peak submissions were 213 draws and 1,304,015 triangles.

Across 42,639 independently measured intervals, the final walk delivered **34.65 draws/s, p95 45.8 ms, p99 81.1 ms and worst 1,413.2 ms**. There were 24,533 intervals over 25 ms (57.54%) and 165 over 100 ms (8.04 per minute). The frame-budget check again failed. The walk, seat, stair, binocular, resource and live-flight checks passed. The similar distributions across the two walks leave the sustained frame-time issue open.

#### Regression checks

The 31-test lounge suite and all 13 source-suite runners passed. The frame-policy, optics, cockpit-construction, world, shadow-receiver, look-grade, import, TRUE EARTH flag, operations and audio checks passed. The director gate passed 25 checks, including the three motion-look handoff cases and the original automatic end-of-watch behaviour. Production compilation completed. The existing ship-light gate still has two historical terrain shader checks failing identically on the original and review revisions. Changed-file lint has the same eleven React diagnostics on both revisions. The checks keep their original thresholds.

The existing strict 90-second Powell flight recorded p95 33.9 ms, p99 48.5 ms and a 90.2 ms worst interval. It failed its limits of six stalls per minute (measured 18) and 33 ms p99. Program count stayed flat and the measured rate over 100 ms was zero. No resize occurred, so this particular flight could not test resize behaviour.

The terrain regression suite passed all 20 checks, including the Sydney seat refinement and its release after placement. The final gallery verification checked 192 seat views, 156 desktop cockpit images, 52 head-turn clips, 52 compact cockpit views, 18 additional dusk benchmark views, 40 exterior quality comparisons and 10 exterior motion clips. It also checked every local link in the gallery and baseline.

### Rollout decision

The owner requested enabling all six fidelity features by default on `main` after reviewing the results. Both High and fresh-profile adaptive desktop flight missed the sustained standard. Several first-use transitions also exceeded 100 ms. The physical A17 Pro Safari and thermal runs are open. The three benchmark cockpits are available for art review. Extending the new construction to the other ten decks is held at the benchmark acceptance gate in Phase 3. The full fleet remains playable.

For physical phone review, open the build in Safari at its normal gameplay resolution. Record the device, iOS version, Low Power Mode, requested cadence, effective target, drawing buffer and starting preset. Repeat the Columbus seat-to-binocular-to-nook walk and the Paris cockpit approach with the rollback URL and the base URL. Rotate once in each direction while tracking an aircraft. Continue the lounge walk for 20 minutes, then join a moving aircraft. Record completed draws/s, p95, p99, worst interval, the fraction over 25 ms and the number over 100 ms per minute. Keep each capture separate from its timing run.
