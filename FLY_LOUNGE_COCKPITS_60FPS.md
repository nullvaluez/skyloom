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

The November 26 figures above are historical. Add measurements from this branch with their route, revision, renderer, capture settings and duration.
