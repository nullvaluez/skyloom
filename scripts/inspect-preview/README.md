# Flight UI and aircraft inspection

The inspector and shared flight styling are **on by default**. The title, hangar, journey and airport views, telemetry, touch controls, maps, journal, photo controls and overlays use the inspector's type and palette. Gold marks primary actions, blue marks selection and white carries the flight data. Original safety and caution indicators retain their own meaning.

For one page load, use `?flags=-QUICK_INSPECT` to restore the earlier interface, `?flags=-CITY_MATERIALS` for the previous roads and buildings or `?flags=-CITY_DAYLIGHT,-CITY_MATERIALS` for the original lighting and materials together. The device report lists the three switches. Saves, flight physics, Escort guidance and camera logic are unchanged.

## December 14 release checks

Tested against a clean export of main `74356e05` plus the flight changes. The inspection runs used the production UI before the last roof revision. Each includes one opening input, eight changes among three contacts and one dismissal. Times are in milliseconds. The first control reading includes correct speed. The model can finish later. Switching is the median across the eight changes, including cached views. The original preview data follows for comparison.

| Chrome with an RTX 5080 | Open | First 3D model | Switch | Close | Extra GL contexts |
| --- | ---: | ---: | ---: | ---: | ---: |
| [High desktop](evidence/release-desktop.json) | 45 | 45 | 4.7 | 1.5 | 0 |
| [Medium portrait, touch emulation](evidence/release-portrait.json) | 131 | 131 | 6.0 | 2.1 | 0 |
| [Medium landscape, touch emulation](evidence/release-landscape.json) | 133 | 258 | 4.9 | 3.1 | 0 |

The desktop preview opened in 72 ms on its recorded run. During scenery streaming one earlier desktop run took 452 ms, and an [intermediate landscape run](evidence/streaming-landscape.json) took 580 ms for controls and 873 ms for the model. These are individual browser samples. Sustained frame rate and physical iPhone performance remain unmeasured.

The renderer now skips warmup readback and lets a tap reuse an active request for the same pose. In the scripted overlap test, the preview read three 960 × 480 portraits through the first canvas write. The minimap also redrew 15 times while invisible over the next three seconds. The script checks that the default build does one image transfer and zero hidden dial draws, then resumes on exit. It samples the canvas write directly so the separate next-contact prefetch is counted independently. The live telemetry strip retains its update cadence and skips unchanged text.

The per-frame label pool and the inspection cycle now select a bounded, stable list of contacts. A local Node run with 500 synthetic tracks took 79 µs for sorting the whole list and 10 µs for retaining the nearest 64. The parity test covers equal distances, infinite distances, reversed input and short lists.

### San Francisco daylight and roof materials

The physical sky replaced the architectural white point with the transmitted solar spectrum. Enhanced now adapts to that light while retaining key luminance, low sun and night. The [initial daylight check](evidence/daylight.json) measured the mean red minus blue in two sunlit windows on the south flight. It fell from 24.81 to 8.21 on an 8-bit scale. This missed the tan street grid visible to the west.

The [intermediate correction](evidence/city-west.json) reduced the measured warm area from 16.84% to 7.09%, but it washed out residential blocks. The release removes that ground treatment and the per-pixel desaturation of buildings. The terrain textures, land use, paint masks and scenery exclusions are unchanged. Daytime concrete has a separate road highlight from the orange night lamps.

The final roof pass uses the building's existing family and stable seed to vary muted roofs. Houses have a separate range of finishes including clay and slate. Strongly coloured photographic roofs, walls and glazing keep their original pigment. This runs in the existing building vertex shader, with no extra draws, render passes or texture reads. `materials.mjs` assembles both building rings, both terrain profiles and the road shader to check bindings and texture reads.

The replay server offers free flights with traffic hidden. The first two tests hold the pose. The third approximates the position from the screenshot and flies a fixed distance.

| Path | Coordinates | Heading | Altitude | Speed |
| --- | --- | ---: | ---: | ---: |
| `/west` | 37.7930° N, 122.3927° W | 273° | 3,870 ft | 405 kt |
| `/south` | 37.7956° N, 122.4039° W | 179° | 2,450 ft | 537 kt |
| `/hills` | 37.7315° N, 122.4194° W | 185° | 1,440 ft | 400 kt |

### Moving flight checks

The [flight measurements](evidence/flight.json) use Chrome on the same RTX 5080 at 1749 × 1267. The test counts animation frames in which a large WebGL canvas was cleared. It records eight seconds stationary and eighteen in motion. A repeat returns to the start for eight seconds before flying the same track again. These are browser frame intervals. Live tile arrivals and background load can vary between runs.

Quality changed automatically during the grey preview runs. The fixed tests set `__flyGovPin='hold'` on the test page only. The game still uses its existing governor. The `off` run disables only the materials. The `legacy` run disables all three new switches on the same build. The records include actual tier, DPR, triangle counts, p95, p99 and slowest frame.

| Fixed test, moving | Frames/s | p95 interval | Longest interval |
| --- | ---: | ---: | ---: |
| Medium, materials off | 51.8 | 25.1 ms | 475.1 ms |
| Medium, updated | 47.3 | 33.3 ms | 91.8 ms |
| High, updated | 36.1 | 41.7 ms | 475.1 ms |
| High, materials off | 48.6 | 33.4 ms | 141.6 ms |
| High, legacy switches | 38.0 | 41.7 ms | 100.0 ms |
| High, updated on the same route | 40.4 | 41.7 ms | 466.7 ms |
| High, legacy switches, repeated route | 24.0 | 83.4 ms | 300.0 ms |
| High, updated, repeated route | 41.8 | 41.6 ms | 191.6 ms |

The materials-only comparisons were slower with the revised roofs. The full comparison went the other way. Neither isolates the shader's cost. Streaming changed the rendered geometry on each pass, and the same scene can hitch with materials disabled. A residual performance cost is possible. Use `?flags=-CITY_MATERIALS` for a direct check while retaining the new UI.

The production build, gameplay suite, Escort, flags, source imports, regular and touch controls, and city shader assembly passed. The pre-existing front-door prop audio checks, architecture fragment hash, R25 scenery colour key and vendored tile importer count also failed on the unmodified tree. No expected snapshots or limits were changed.

## December 13 inspection preview

The original review used main `f83396a4` with the then opt-in inspector. Screenshots and timings below are from that preview.

[Play the replay](http://127.0.0.1:3255/) · [Compare the original inspector](http://127.0.0.1:3255/before) · [Use real traffic](http://127.0.0.1:3256/)

The [desktop](evidence/desktop.png), [portrait](evidence/portrait.png) and [landscape](evidence/landscape.png) captures show the working inspector. The [original](evidence/original.png) uses the same contact.

The local comparison starts free flight over San Francisco and opens UAL438 once the world and traffic are ready. It feeds five scripted moving contacts through the game's traffic worker. The flight, map, aircraft, renderer and controls are the game's. The routes, registrations and tracks are examples. This replay uses a separate browser origin. The normal game has no replay script.

- Drag the aircraft to rotate. Double-click or focus the model and press Home to reset.
- Press Q or E, use the arrows, swipe across the callsign on touch, or select another visible contact. The gold marker follows the selected contact.
- F in the inspector starts cinematic Escort. Use Release to resume hand flying. G warps behind the contact. Esc or the close control returns to flight. On touch, drag the callsign down to dismiss.
- Details shows registry and spotting data. With live traffic a credited photo can be opened if available. The replay never substitutes a stock photo.

## What caused the wait

The existing inspector keys the entire panel to the aircraft. Its turntable mounts another React Three Fiber Canvas with its own WebGL context and render loop. Preloading the generic model file does not prepare that context. On the first measured desktop click, the callsign was in the DOM at 421 ms. The subsequent WebGL context creation took 2,161 ms. The panel also replays staggered entrances and the telemetry counter starts from zero over 600 ms. Even after the world had 14 seconds to settle, the original first open took 2,876 ms, including 2,536 ms in context creation.

The preview keeps the controls mounted while each contact retains separate live data, retries and spot state. It reads speed from the current fix on first render. It resolves clicks against projected positions without waiting for hover. A late registry response or photo cannot displace the model. The shared flight renderer draws the matching fleet type and representative airline paint on demand into an isolated target. The portrait cache holds four default views on desktop or three on mobile. It keeps only the most recent pending pose during a drag. Unknown types can fall back to the game's generic model or silhouette.

## Measurements

| Run | Open | Switch | Slowest switch | Close | New WebGL contexts |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Original desktop](evidence/before-desktop.json) | 2,833 | 666 | 1,249 | 7 | 7 |
| [Desktop before touch fixes](evidence/after-desktop.json) | 81 | 12 | 59 | 3 | 0 |
| [Final desktop](evidence/verified-desktop.json) | 72 | 13 | 53 | 8 | 0 |
| [Original portrait](evidence/before-portrait.json) | 1,953 | 623 | 1,265 | 4 | 10 |
| [Final portrait](evidence/after-portrait.json) | 161 | 9 | 18 | 3 | 0 |
| [Landscape before touch fixes](evidence/after-landscape.json) | 162 | 9 | 13 | 4 | 0 |
| [Final landscape](evidence/verified-landscape.json) | 152 | 8 | 13 | 3 | 0 |

One open, eight switches among three contacts, and one Escape per row. Times are milliseconds from browser input to an animation-frame sample. Open and switch require the matching callsign and action controls at 90% opacity and the correct visible ground speed. Switch is the median of the eight per-input maxima of `ready` and `speed`. Close requires both the selection and card to be gone. The final column counts new WebGL contexts from the initial input through dismissal. The first desktop input was a mouse click after hovering. Touch used a tap, then a tap on Next and seven keyboard changes. These samples exclude boot and are not physical display latency or frame-rate measurements.

Chrome headless with hardware acceleration, Windows, RTX 5080, D3D11. Desktop used High at 1440 × 900. Portrait (390 × 844) and landscape (844 × 390) used Medium with a device pixel ratio of 2 and Chrome touch emulation on the same PC. The original desktop and portrait numbers came from a production build of untouched main. The preview used the same scene, traffic, 700 ms simulated lookup delay and 2.6 second wait after the contacts became available. Switching can benefit from the preview's small cache. Network scenery streaming and GPU queues vary between launches.

### Checks and limits

- The model can arrive after the controls. On the final build, the first 3D view appeared at 474 ms on desktop, 161 ms in phone portrait and 523 ms in phone landscape. The earlier landscape run took 1,654 ms for the image even though the controls were ready in 162 ms. A silhouette fills the space until the model is available. The original model marker comes from component mount, so it cannot support a direct comparison of rendered pixels.
- Streaming the world can delay the first image. An [earlier desktop trial](evidence/after-pass2-desktop.json) showed controls at 64 ms and the model at 932 ms. An instrumented run also found a roughly half-second wait copying pixels from the GPU during early scene loading. Sustained play and mobile GPU load still need device testing. The [longer-wait original](evidence/before-settled-desktop.json) and [longer-wait prototype](evidence/after-settled-pass2-desktop.json) help separate this variation from the extra context cost.
- In a separate [keyboard sample](evidence/keyboard.json) during the recording, the browser reported the correct cinematic Escort order, camera and dismissed card after 35 ms. Release cleared the order after 32 ms. Those numbers measure game state. Catching up and the camera move take longer.
- The test checks photo toggling without losing the canvas, rotation, rapid switches, Details and spotting, frozen and lost contacts, cinematic Escort, Release and Warp. The preview reserves space for the credit strip and keeps the tested controls at least 44 CSS pixels in both dimensions. All three layouts passed on the final build. A separate gesture check exercised swipe navigation, downward dismissal, device rotation and selecting a second plane next to the gold tag. Older records have a short-window diagnostic called `gap` that can miss a long stall. It is excluded from all reported measures.
- The touch test uses the on-screen Release control. With an external keyboard on a touch device, the existing menu can regain focus after dismissal and consume F. Desktop keyboard release worked. A physical iPhone still needs a check for gestures, safe areas and cold model rendering.

## Reproduce

With dependencies installed and Chrome available, use a checkout containing the preview changes. Build in a separate output directory. To reproduce the recorded comparison, keep unrelated work out of that checkout.

```powershell
$env:FLY_BUILD_DIR = '.next-inspect-review'
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 -p 3256
```

Start the local replay from the repository root in a second terminal with `node scripts/inspect-preview/serve.cjs`. It listens on loopback port 3255. For the measurements run the following commands in sequence directly against the game on 3256. The measurement script injects its own scenario and records a real mouse click or touch on the projected contact.

```powershell
node scripts/inspect-preview/measure.cjs before desktop
node scripts/inspect-preview/measure.cjs after desktop
node scripts/inspect-preview/measure.cjs before portrait
node scripts/inspect-preview/measure.cjs after portrait
node scripts/inspect-preview/measure.cjs after landscape
node scripts/inspect-preview/gestures.cjs
node scripts/inspect-preview/work.cjs http://127.0.0.1:3256
node scripts/inspect-preview/menus.cjs
node scripts/inspect-preview/city.cjs http://127.0.0.1:3256 west
node scripts/inspect-preview/city.cjs http://127.0.0.1:3256 south
node scripts/inspect-preview/city.cjs http://127.0.0.1:3256 west-high
node scripts/inspect-preview/materials.mjs
node scripts/inspect-preview/flight.cjs http://127.0.0.1:3256 new-locked-high off-locked-high off-locked new-locked
node scripts/inspect-preview/flight.cjs http://127.0.0.1:3256 legacy-repeat-locked-high new-repeat-locked-high
node scripts/inspect-preview/check.mjs
node scripts/verify-architectural-daylight.mjs
node scripts/verify-escort.mjs
```

The gesture check uses the proxy on 3255. Measurement results and raw screen captures are written under `.graphics-review/inspect/<arm>/<view>/`. Set `RUN_LABEL` to keep a separate series and `SETTLE` in milliseconds to change the wait. Only the automated test substitutes a local test image for the second contact to exercise the delayed photo toggle.

## Manhattan visibility

Reported visibility controls haze by default. Cloud cover still controls the deck and lighting. The previous behavior fades back in if readings stop. Use `?flags=-WEATHER_VISIBILITY` to compare with the previous view. The photographic lighting experiment keeps its own visibility model.

With the comparison server running, open `/manhattan` on its local port for a playable, fixed-weather flight. Use `/?weatherReview=previous` for the same flight without the change. The replay starts near Midtown at 2,390 ft on heading 055°, with the December 14, 2026 15:15 UTC report of 100% cloud cover and 23.9 km visibility. The launch position is approximate.

```sh
node scripts/verify-weather-visibility.mjs
node scripts/inspect-preview/weather.cjs http://127.0.0.1:3256
```

The second command takes the production server URL. It holds the aircraft in place and writes the previous, corrected, clear, fog and touch-layout captures to `.graphics-review/weather/`. The desktop comparison measures local contrast in a fixed 480 × 100 pixel patch of distant buildings. The touch run uses Chrome emulation.
