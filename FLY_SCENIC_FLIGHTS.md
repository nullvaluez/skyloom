# Scenic flights and distant cities

December 16, 2026. Both switches are off by default. No change to the graphics
governor, traffic providers, camera preferences, or saved flight format.

| Try on the local build | Effect |
| --- | --- |
| `/?flags=SCENIC_FLIGHTS` | Short flights in the Free Flight hangar, chase turn anticipation, and airframe sound feedback |
| `/?flags=DISTANT_CITY` | Visibility and shading on eligible Enhanced Satellite desktop High and Ultra flights |
| `/?flags=SCENIC_FLIGHTS,DISTANT_CITY` | Both previews |
| `/?flags=SCENIC_FLIGHTS,DISTANT_CITY,ULTRA_TERRAIN,ULTRA_CITY` | Desktop test including the existing terrain uniform reuse and empty city draw checks |
| `/` | Original player settings |

## Flying

Open Free Flight, pick Skylark and choose Manhattan. Start with Liberty Island
for a right-hand arc or use the Hudson for a longer line along the river.
The same menu offers ordinary Free Flight and the existing full journey.
The six places with authored routes each have two short courses. The other
featured places and the Atlas search retain their free-flight starts.

- The preview uses the [existing credited game captures](public/adventures/README.md).
  These are representative images. Live weather and local time still apply.
- Starting positions depend on aircraft speed and turning room. The first
  gate is about 22 seconds ahead at cruise. Follow the gold markers. A wide
  jet turn uses a shorter arc around Liberty. The river gates stay over the
  Hudson. Approximate durations assume cruise and a direct flight.
- Each gate checks the flight path between simulation steps. Better centering
  and altitude control improve the score. Retry restarts on the aligned
  approach, including after missing gate one. The normal scenery hold may
  appear during relocation. Free flight dismisses the route in place.
- The running course is temporary. The personal best is local to each course
  and aircraft in `fly-scenic-bests-v1`. Guest backups include these scores.
  Older versions might not recognize that new key. A practice flight leaves
  Continue and any interrupted journey intact. Replacing a full journey
  requires a separate confirmation.
- The flight model, stall speeds, yaw limits and cockpit attitude are unchanged.
  The outside camera leads a bank slightly in world framing. Reduced motion
  suppresses that lead. Wind uses the existing audio bed and respects mute.

## City rendering

The mapped pipeline still owns every full-detail building. The opt-in path
tracks the actual anchor bounds of 16 subregions while preparing each
instanced group. A subregion can be omitted from distance calculations only
if its whole anchor box is inside a single fully faded-in detailed tile.
The group spends part of the saved budget on more distant roofs. The hard
triangle limit covers both the main and reflected passes. The preview uses an available mapped high-rise in place of an overlapping generic marker, keeping the marker while its replacement loads. A fading tile
can reveal its stand-ins immediately. The per-instance projected size test
is continuous across group boundaries.

The second source is the existing GHS-BUILT-H survey. Its original census
still counts every footprint. The separate preview mask can mark a candidate
when there are multiple footprints, enough built neighbours in the map and
survey, no overlapping admitted proxy, and a usable mapped roof. The worker
checks protected features and road corridors before passing a quantized
roof location and direction. The survey generator can emit one low-rise
representative, up to 16 m high, at the individual and block levels. It
does not create an address, collision body, shadow pass, or new tile source.
Data coverage and map accuracy still limit what appears.

The survey also uses a padded camera frustum before sharing its existing
triangle budget. The camera guard refreshes on large position or orientation
changes and zoom. Stable terrain can reuse a completed ground sweep when
the change log proves that the area was untouched. A missing signal falls
back to the normal ground query. Existing geometry and upload caps stay in
effect. The shader skips photo sampling for survey instances, keeps
photographic roof colour on the mapped ring, and uses distinct wall and
street-level shading. Large concave mapped silhouettes may use a small
number of fitted rectangles within the original tile cap.

The flight and scenery work uses Skyloom's own geometry, imagery pipeline,
assets and code. No external game assets or code were imported.

## Reproducing the review

Use an isolated production build with `FLY_BUILD_DIR` set consistently
for build and start. The examples below assume an available local server
on port 4097. Supply a fresh evidence label for each run.

```powershell
node scripts/verify-scenic-flights.mjs
node scripts/verify-distant-city.mjs
$env:REVIEW_COMPLETE='1'
node scripts/review-scenic-flights.cjs http://127.0.0.1:4097 local-desktop desktop
node scripts/review-scenic-flights.cjs http://127.0.0.1:4097 local-phone portrait
node scripts/review-scenic-flights.cjs http://127.0.0.1:4097 local-wide landscape
$env:REVIEW_SEC='22'
node scripts/review-distant-city.cjs 4097 local-a bay:high:off bay:high:world ohio:high:world ohio:high:off
node scripts/review-distant-city.cjs 4097 local-b bay:high:world bay:high:off ohio:high:off ohio:high:world
```

The `world` arm isolates the distant renderer. The `fast` arm adds the two existing CPU optimizations explicitly. The `off` arm uses the original flags.

The timing script uses real imagery in headless Chrome. It fixes the camera
path, speed, time, weather, traffic and graphics tier, then waits ten seconds
after scene readiness plus a further 1.5 seconds after the first screenshot.
It holds the endpoint for the final capture. Timings cover new composer
draws during movement. GPU timer queries are sampled asynchronously. The
renderer's resource counts exclude driver memory. Eligibility estimates
count projected building centres before occlusion and haze. Multiple proxies can describe
one building. Provider timing, tile arrivals and system load vary.
A phone viewport on desktop does not measure mobile Safari or thermal limits.
