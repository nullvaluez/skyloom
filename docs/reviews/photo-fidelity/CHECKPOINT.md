# Biscayne Bay cloud checkpoint · December 9, 2026

The cloud correction ran in the compiled production game on the RTX 5080. [Play the previous Biscayne pass beside the cloud fix](checkpoint/broken-comparison.mp4), [open the full native shutter](checkpoint/broken.png), or [inspect the edge at native scale](checkpoint/broken-edge.png). All six switches were off when this checkpoint was recorded. The owner subsequently enabled all six for [production playtesting](https://shadowads.netlify.app/), including lighting and surfaces. Use the [cloud fallback](https://shadowads.netlify.app/?flags=-PHOTO_LIGHT,-PHOTO_SURFACES) if startup fails. Hardware review remains open.

## What changed

The grain was already present in the 1,600 × 900 game framebuffer. At a shallow angle, uniform steps could jump almost a kilometre across the edge of a cloud. A different starting offset at each pixel made the missed edge look stippled. Increasing the step count moved the bands. The new march skips known empty space, integrates the light and water density across the segments that hit a cloud, and stops forcing a long final step when a ray reaches its budget. It keeps the foreground depth check for the wing.

- [Matched native cloud crops](checkpoint/broken-sampling-study.png) show the intermediate grain at bottom left and the corrected sampling at bottom right. [Six frames from the three-second engineering flight](checkpoint/moving-cloud-crop.png) show the edge during the turn. Both used an experimental replacement of the cloud program inside a running Enhanced Satellite build. The nearby bank is still soft.
- In the [measured broken-cloud region](checkpoint/cloud-budget-crops.json), prematurely exhausted, mostly transparent rays fell from 1,863 to 11 of 12,672. In the sunset region they fell from 3,314 to zero of 12,096. These counts explain a specific artifact. They do not measure frame rate.
- The production build also differentiates shallow and deep cumulus. Its [four cloud programs linked](checkpoint/cloud-c-programs.json) on the RTX 5080. At [12,288 field samples](checkpoint/cloud-c-gpu.json) the 99th-percentile CPU/GPU density difference was 0.00451. The independent silhouette test recorded zero cloud leaks onto the protected hull. The current build ID is `p1wRfGbSHGP3dn6e34q6u`. The [source](checkpoint/native-git-format-c.json) and [cloud asset](checkpoint/assets-c.json) fingerprints identify its inputs.

## Production startup

The successful [production flight](checkpoint/broken-manifest.json) used all three BAY flags plus `PHOTO_CLOUDS`. `PHOTO_LIGHT` and `PHOTO_SURFACES` were explicitly disabled. The stock Skylark flew 178 m over Biscayne Bay in three seconds at 30 captured frames per second. Across [90 synchronized shutters](checkpoint/alignment.json), camera position, solar angle, wind and control inputs matched the previous Biscayne arm. Both sides had sharp tiles throughout. Live tile residency differed. The [moving native crops](checkpoint/compiled-moving-cloud.png) show a connected sunlit crown through the turn. The nearer right cloud remains soft with faint bands. The footage is stepped and does not measure real-time performance.

Two fresh full-candidate RTX 5080 sessions lost the WebGL context while the cloud and critical terrain programs were being prepared. Neither reached an accepted native shutter. The [first failure record](checkpoint/cold-context-failure.json) preserves the build and renderer state. The cloud-only verification leaves the cause of that combined startup failure open.

## Fly and resume

The [verified cloud flight](http://127.0.0.1:3672/?at=25.7623,-80.1743,5413&aircraft=prop&sunUtc=2026-09-22T19:20:41.832Z&weather=broken&flags=BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS,PHOTO_CLOUDS,-PHOTO_LIGHT,-PHOTO_SURFACES) sets location, airframe, sun and weather. The matched heading and camera orbit are in `capture.cjs`. Remove the query to restore defaults. To reproduce the combined startup issue, enable `BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS,PHOTO_LIGHT,PHOTO_SURFACES,PHOTO_CLOUDS`. To serve the saved local build from this checkout, run the following in PowerShell.

```powershell
$env:FLY_BUILD_DIR='.next-photo-fidelity-c'
node node_modules/next/dist/bin/next start -p 3672 -H 127.0.0.1
```

Full local evidence and the nine supplied references are in `.graphics-review/photo-fidelity`. The [local gallery](../../../.graphics-review/photo-fidelity/checkpoint.html#broken) labels missing captures. The individual compiled flight is at `diagnostic-compiled-cloud/broken/flight.mp4` within that folder. The engineering study is at `march-c2-motion/broken/flight.mp4`. The longer earlier flights there belong to the original and preceding Biscayne arms.

Next session, start with the cold startup issue. Then finish the final matched daylight, broken and sunset flights, the all-flags-off visual regression, capture-free RTX 5080 timing and physical iPhone review. Previous trial timings and the historical Paris run are controls only. The Next.js dependency advisory still made the build command return nonzero after emitting the production build. The two previously documented `LADDER_GAIN` flag-report failures are separate from this cloud work. Import integrity, scoped lint and all 67 lighting checks against the starting checkout passed.
