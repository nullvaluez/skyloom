# Skyloom Launch Pass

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
