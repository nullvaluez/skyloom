# Reproduce the photographic review

The game produces the native image. There is no screenshot color correction, sky replacement or image synthesis. Full local evidence lives under `.graphics-review/photo-fidelity`. Selected results are included with the [December 9 checkpoint](CHECKPOINT.md). The commands below describe the full procedure, including work deferred at this checkpoint. `FLY_PHOTO_REVIEW_DIR` can select an independent evidence directory.

## Controls

The historic original is the served build `fp-XvZZ9uZxdIvBppGVha` from `6a049e20`. The previous opt-in Biscayne pass is `LMwJdGnTbDFN6nRowtxoO` with its three BAY flags. Those builds are separate from the integrated photographic build. The current pass uses all three BAY and all three PHOTO flags. The ordinary product defaults remain unchanged.

```powershell
node docs/reviews/photo-fidelity/prepare.cjs
```

This copies the seven historic stills per arm, four native flights per arm, the original repeat captures and the archived bytes of each supplied reference. It checks a fingerprint for every file. The receipts identify the original clipboard dimensions and report which clipboard PNGs remain available. The full visual content survives in the embedded board. A board copy can have fewer pixels than the original PNG.

Nine additional native controls cover a 65 m waterfront chase, the 8.2 km Colorado Front Range, explicit clear weather, two cloud-base views, a bank over the Miami River, a banked waterfront Stratoliner, overcast and civil twilight. The table of settings lives in `capture.cjs`. Heights in recipes are geometric metres above sea level. A captured DEM sample establishes actual height above ground when available. The public deep link has a 500-foot minimum, so the near-water take enters at 509 ft and uses the same in-game warp in both arms to reach its 65 m shutter.

The last V2 compatibility build from the starting checkout is `Px59bz2efgUDNs7Grzniw` on 3667. Its three BAY-on control shutters live in `checkout-control`. The four released V2 films stay under `previous` and have a different runtime fingerprint. `checks/checkout-control.json` measures both with the original camera and weather. Native RGB may vary across boots even with the same stock pose.

## Capture

```powershell
# Original and preceding pass. Use the serving ports for the immutable builds.
node docs/reviews/photo-fidelity/capture.cjs http://127.0.0.1:3661 original base low-bay,high-ridge,clear-port,cloud-portrait,cloud-bank,city-sun,banked-stratoliner,overcast-city,twilight stills
$env:FLY_PHOTO_CAMERA_ARM='original'
node docs/reviews/photo-fidelity/capture.cjs http://127.0.0.1:3666 previous on low-bay,high-ridge,clear-port,cloud-portrait,cloud-bank,city-sun,banked-stratoliner,overcast-city,twilight stills

# Open one actual Enhanced world for fast still comparisons across warps.
$env:FLY_PHOTO_FLAGS='BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS,PHOTO_LIGHT,PHOTO_SURFACES,PHOTO_CLOUDS'
node docs/reviews/photo-fidelity/fast-preview.cjs $origin trial-a on broken,sunset,airliner,high-ridge,low-bay,cloud-bank
node docs/reviews/photo-fidelity/gallery.cjs trial-a trial-a

# Four native 12-second films and corresponding first-shutter PNGs.
node docs/reviews/photo-fidelity/capture.cjs $origin candidate on daylight,broken,sunset,sunline

# The additional one-shutter studies can share a warm world. Preserve actual
# shutter telemetry and the shader uniform clocks alongside their native PNGs.
$env:PHOTO_FAST_CANONICAL='1'
node docs/reviews/photo-fidelity/fast-preview.cjs $origin candidate on airliner,overhead,edge,high-ridge,low-bay,cloud-bank,city-sun,banked-stratoliner,clear-port,overcast-city,cloud-portrait,twilight
Remove-Item Env:PHOTO_FAST_CANONICAL
```

When an arm is complete the capture script will not replace its existing build. Give each major iteration a separate arm name. The camera replay uses the original `track.json`. It applies the real stock camera pose at its ordinary update point, ahead of rebasing, shadow cascades, cloud compositing and the normal postprocessor. The aircraft path comes from the stock flight model. Each film contains 360 unique shutters 1/30 second apart. The actual terrain streams, native model, weather, wind, time, 1,600 × 900 drawing buffer and each frame's clock state are recorded. The nearby buildings, completed satellite imagery and cloud attachment must be ready. The wind/cloud offset comes from the original track. There are no changing live traffic contacts in these media arms.

The PNGs are lossless. The matching MP4s use high-quality JPEG staging for frames after the first and H.264 compression. The shorter browser preview can change the weather via the stock review overrides, warp inside one game boot and settle the Photo lens before the shutter. The JSON distinguishes these one-shutter previews from the moving runs. An exact repeat of the screenshot may still change slightly because it uses genuine streaming and independently scheduled rendering. The historic A/A images preserve that evidence.

## HDR display comparison

```powershell
$env:FLY_PHOTO_TONE_STUDY='1'
$env:FLY_PHOTO_CAMERA_ARM='original'
node docs/reviews/photo-fidelity/capture.cjs $origin tone-a on sunset,airliner stills
node docs/reviews/photo-fidelity/tone-gallery.cjs tone-a
Remove-Item Env:FLY_PHOTO_TONE_STUDY
```

This diagnostic makes an immutable copy of the real half-float HDR buffer immediately before the combined bloom and tone pass. It runs the game's AgX, ACES and Neutral implementations with its real AA and unchanged camera exposure. It hashes the HDR bytes for each curve and checks that the unmodified selected curve reproduces the native screenshot. `PHOTO_REVIEW_TONE=AgX|ACES|Neutral` independently pins the normal game boot's curve for a controlled study. The manifest reads the actual `ToneMappingEffect` mode, defines, runtime irradiance, exposure, target format and pass order. The shipping default can be tested with the environment variable absent.

## Alignment, motion and timing

```powershell
$rows='daylight,broken,sunset,sunline,airliner,overhead,edge,high-ridge,low-bay,cloud-bank,city-sun,banked-stratoliner,clear-port,overcast-city,cloud-portrait,twilight'
node docs/reviews/photo-fidelity/pair.cjs original candidate $rows
node docs/reviews/photo-fidelity/pair.cjs previous candidate $rows
python docs/reviews/photo-fidelity/tracked-motion.py original candidate
node docs/reviews/photo-fidelity/motion-evidence.cjs candidate
node docs/reviews/photo-fidelity/geometry.cjs original,previous,candidate
node docs/reviews/photo-fidelity/cloud-crops.cjs comparison candidate trial-b
node docs/reviews/photo-fidelity/motion-cloud-crops.cjs candidate broken,sunset
node docs/reviews/photo-fidelity/facade-crops.cjs trial-b candidate
node docs/reviews/photo-fidelity/gallery.cjs candidate index
node docs/reviews/photo-fidelity/gallery-check.cjs index
node docs/reviews/photo-fidelity/time-routes.cjs $origin $build 'biscayne-broken,paris' 2
node docs/reviews/photo-fidelity/gpu-timer.cjs $origin $build
```

The editor verifies the native tracks and decoded presentation timestamps before encoding each playable comparison. A region search distinguishes parent/child LOD substitutions from missing geographical coverage. Quantitative checks reflect uncertainty from a live tile service. The error and provider logs are retained. The tracking study follows real static features on the causeway and shoreline and publishes the number of usable samples. Visual inspection remains essential for the sky, highlights and moving shadows.

The last two commands require a free graphics slot. The clean run uses fresh High 1440p browser sessions in mirrored arm order without capture, encoding, GPU queries or a CPU profiler. It measures completed game draws. The separate GPU pass run uses timer queries on distinct frames for total compositor, individual pass scopes and internal draws. A disjoint interval, invalid sample or empty series invalidates a result. There is no physical display-scanout measurement in either test. Browser phone emulation is recorded separately from physical iPhone certification.

The experimental shader studies live in separate `march-*` and `diagnostic-*` arms. They retain the linked shader source hash, real GPU target size, camera and source build. The diagnostic packed half-float data uses little-endian WebGL pixels, bottom row first. The channel PNGs display those values in top-row-first order. None of these shader replacements are used for the accepted candidate. The final frames come from the unmodified compiled application with the URL flags present.
