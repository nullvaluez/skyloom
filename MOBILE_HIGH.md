# High and touch flight

High targets 60 fps on Enhanced Satellite. A saved Low, Medium or High
choice wins. On a fresh touch device the GPU benchmark can start a slow
device at Medium. Without a score, two or fewer reported CPU threads or
2 GB or less of reported memory also qualify for Medium. An unfamiliar
renderer alone no longer demotes a phone. Ultra stays on desktop. A saved
desktop Ultra choice survives opening the game on touch.

## What changed

- The touch title puts the location and aircraft beside the launch choices.
  A new flight opens the hangar. Continue restores the previous setup.
  Focusing search gives destinations or runways the full panel. Done
  returns to the current selection.
- In free flight, steer with the left thumb. Use the right thumb to choose
  speed, hold boost or switch camera. Pause is at top left. The menu at
  top right keeps flight live and includes Spotting. The runway deck owns
  power, braking and phase guidance during operations.
- The HUD measures the actual provider credit height. The stick measures
  its travel once per gesture and updates its grip without rendering a React
  component on each move. A hidden page releases input and pauses. The
  flight, settings and controls sections scroll separately from Resume.
- The shared postprocessing chain now applies the intended bloom scale to
  the luminance and mip targets. The desktop High pass uses 50% per axis
  and six levels. Normal mobile High uses 30% and five. The experimental
  mobile lighting flag remains off. Desktop High uses 64 cloud samples,
  two shadow cascades and a 640 × 384 reflection budget.
- Phone High retains a single shadow cascade, 32 cloud samples and the
  existing building and skyline limits. Vegetation pools use 80% density.
  High caps device pixel ratio at 1.25, or 1 when that scale would exceed
  a million screen pixels. A benchmark-qualified tablet can still use
  desktop effects. Lower mobile presets cap device pixel ratio at 1.
- Sustained throughput below 93% of the target can trigger a High step.
  The phone first reduces atmospheric sampling, then tries resolution
  before spending more steps on the sky. Existing grace periods, battery
  saver, cadence detection, recovery and the guard against ineffective
  reductions still apply. The preset stays selected while detail adjusts.

## Local moving-flight comparison

Headless Chrome on an RTX 5080 through D3D11, production webpack output.
The mobile viewport was 844 × 390 with touch and a 1.25 render ratio.
Desktop used 1668 × 1260 at 1. Both flew the same 2.395 km Dubai night
route in the F-35 outside view with fixed weather, live traffic suppressed,
10 seconds of settling and 12 seconds of flight. The governor was held
at High to isolate the preset. Frame intervals come from the composer.

| Run | fps | Median ms | p95 ms | p99 ms | Worst ms | Frames over 25 ms | GPU p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Touch before | 44.8 | 22.0 | 31.5 | 53.4 | 108.6 | 133 / 537 | 11.66 |
| Touch after | 51.2 | 17.2 | 26.0 | 49.9 | 125.9 | 64 / 614 | 11.73 |
| Desktop before | 45.4 | 20.6 | 27.9 | 49.5 | 131.6 | 66 / 546 | 14.92 |
| Desktop after | 52.0 | 18.2 | 24.9 | 37.7 | 113.9 | 31 / 629 | 14.41 |

| Run | Active bloom pixels | Median / peak draws | Peak triangles | End texture count |
| --- | ---: | ---: | ---: | ---: |
| Touch before | 857,471 | 210 / 218 | 656,770 | 289 |
| Touch after | 77,386 | 204 / 211 | 657,497 | 288 |
| Desktop before | 3,503,499 | 281 / 432 | 1,853,136 | 283 |
| Desktop after | 876,224 | 276 / 427 | 1,754,218 | 285 |

These short runs missed 60 fps. All reported degraded scenery during
streaming. Live tile arrivals and host load varied. Mobile GPU p95 was
essentially flat and the worst stall increased. Desktop peak draws exceeded
the 375 budget. Texture counts do not establish memory usage. The mobile
comparison with City Night disabled measured 52.5 fps and 25.7 ms p95.

On the updated build, a separate 30-second run with automatic adjustment
flew 5.99 km after 12 seconds of settling. The phone profile reduced cloud
work and then went from 1.25 to 1 render ratio, keeping High scenery. It
averaged 52.0 fps. Median, p95, p99 and worst frame intervals were 17.1,
26.1, 48.8 and 119.4 ms. GPU p95 was 12.61 ms. There were 153 late frames
out of 1,559 (9.8%), 213 peak draws, 673,494 peak triangles and 289 textures
at the end. Scenery was again marked degraded. This misses the phone
frame-time budget despite being inside its draw and triangle limits.

To reproduce, use an isolated production preview and pass its origin to
the existing runner. Use a fresh run name to preserve prior captures.

```powershell
$env:SETTLE_MS='10000'
$env:FLIGHT_MS='12000'
$env:CITY_NIGHT_RUN='high-review'
node scripts/review-city-night.cjs http://127.0.0.1:3676 mobileHigh:default high:default mobileHigh:off
$env:SETTLE_MS='12000'
$env:FLIGHT_MS='30000'
node scripts/review-city-night.cjs http://127.0.0.1:3676 mobileAuto:default
```

For device acceptance, repeat on physical Safari and Android Chrome
with the governor active. Include a dense city turn, a low runway approach,
rotation, background and resume, and a sustained warm flight. Record the
effective tier, missed frames, stalls, GPU memory and recovery after each
change. The phone budget allows 5% of frames over 25 ms at 60 fps.

## Verification and file map

The Chrome touch harness passed 604 checks, including two-finger input,
contextual actions, remount, cancellation, history and 44 px hit targets.
A separate walkthrough on the ordinary URL covered the title, settings,
flight and runway search, camera switch, pause, takeoff power and setup.
The compact title and hangar credits still need an outdoor readability
check. Captures are in `.graphics-review/mobile-high/verified/`. Flight
measurements are in `.graphics-review/city-night/` under `high-before`,
`high-after` and `high-adaptive`.

Gameplay passed 17/17 scripts and shaders passed 18/18 with host Chromium.
Source passed 3/5 and world passed 30/32. Outstanding checks concern
Ultra flag registration, propeller audio, True Scale camera wiring and
the expected window glow. Next.js 16.4.3 produced a runnable webpack build
but returned a security warning and exit code 1. No dependencies changed.

| Area | Files |
| --- | --- |
| Rendering | `components/fly/Effects.jsx` and `lib/fly/` files `cinema-profile.js`, `fly-settings.js`, `immersive-cloud-pass.js`, `perf-governor.js`, `render-resolution.js`, `satellite-visuals.js` |
| Navigation | `components/fly/FlyMode.jsx`, `components/fly/PauseMenu.jsx`, `hooks/use-overlay-back.js` |
| Menus in `components/fly/hud/` | `CinemaTitle.jsx`, `GroundHangar.jsx`, `AirportPicker.jsx`, `SettingsRows.jsx`, `ExplorerGuide.jsx` |
| Flight in the same folder | `TouchControls.jsx`, `TouchActionPanel.jsx`, `FlyHUD.jsx`, `LabelCanvas.jsx`, `Minimap.jsx`, `AttributionBar.jsx`, `OperationsHUD.jsx`, `MobileFlightDeck.jsx`, `RunwayDeck.jsx` |
| Styles in the same folder | `touch-flight.css`, `mobile-flight.css`, `calm-hud.css` |
| Checks in `scripts/` | `verify-device-tiers.mjs`, `verify-mobile-actions-node.mjs`, `verify-mobile-actions.js`, `verify-render-optimization.mjs`, `review-city-night.cjs` |
