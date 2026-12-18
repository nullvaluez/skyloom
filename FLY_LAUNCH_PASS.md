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
| First contentful paint | — | 4.22 s | 0.29 s |
| Free Flight button accepts hit testing | ~11 s usable | 7.05 s | 2.08 s |
| Engine reports 100% | — | 40.74 s | 21.16 s, shader timeout |
| Completed transfers by menu hit test | 25 MB before title | 2.98 MB | 5.46 MB |
| Scanned colour and detail by engine release | 19 MB | 19.49 MB | 19.49 MB |
| Dark hangar interval | 2–5 s | 1.90 s | 0.78 s |
| Manhattan warp to first live frame | 17.5 s | 21.11 s | 13.31 s |
| Terrain / buildings / roads held | 4.8 / 2.5 / 3.0 s | 10.29 / 5.35 / 3.04 s | 3.29 / 2.53 / 3.03 s |
| Roofs / far photos held | 11.0 / 16.5 s | 7.76 / 20.01 s | 5.04 / 12.28 s |
| Grand Canyon fps / p95 frame | 78 / — | 64.4 / 20.2 ms | 72.6 / 20.2 ms |
| Manhattan fps / p95 frame | 45 / — | 35.0 / 41.0 ms | 36.5 / 38.4 ms |
| Last Manhattan DPR / heap | 1 / 634 MB | 1.25 / 541 MB | 0.875 / 645 MB |

The title already accepts hit testing while the world is loading. The script checks a visible, enabled Free Flight button at its centre and verifies that the title root survives to engine readiness. It clicks through after readiness. A hit test cannot prove early handler execution. Browser transfer sizes count completed requests only, with cache and timing disclosure limits. The reference used different screen dimensions and a different definition of usable. These differences do not measure a speedup.

The hangar interval estimates continuous darkness in the central bay from small composited frames. The sample excludes the two side panels. Both Manhattan holds released on final readiness. Far photos were the last term in both. Veil clear coincides with release on this build. One roof fade was counted during the first flight's Manhattan sample and zero on the repeat. Each flight sample ran for at least 12 seconds. The repeat startup reached the safety cap with shaders outstanding, so its engine time cannot certify a fully ready launch.

### Reproduction and checks

Use Node 24 and npm. Choose an unused build directory and run `node node_modules/next/dist/bin/next build --webpack` with `FLY_BUILD_DIR` set. Keep that value for the server and the measurement script. Run the server in a separate terminal.

```powershell
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3196
node scripts/measure-launch.cjs --port 3196 --flags SCENIC_FLIGHTS,DISTANT_CITY --warm
```

Local evidence is ignored by Git under `.graphics-review/beta/`. The baseline reports are `launch-1797627054553/{fresh,warm}.json`. A hidden tab invalidates its run. The check logs use `launch-base-a1400f33` and `launch-wave0`.

| Check | Original | Wave 0 |
|---|---:|---:|
| Source | 3/5 | 3/5 |
| Gameplay | 17/17 | 17/17 |
| World | 28/30 | 28/30 |
| Shaders | 18/18 | 18/18 |
| Ship release | 83/83 | 83/83 |

The same failures reproduced in both trees. Twelve older Ultra switches are missing from the literal pin and device-report checks. The propeller audio test sees no tremolo and then reads gain on null. The true-scale check cannot find the expected setup order. Six façade cases read 0.0252 against 0.14. The flag census grew from 159 to 163 with no additional missing switch. No existing threshold changed.

The title cinema check passed 22/22, startup 8/8 and One Reveal 98/98. A separate Node probe checked both flag arms, the two harness pin paths, queue consumption, cover and veil transitions, six poster paths and previews, and silent audio. The December 14 Ultra CPU summary named by the kickoff is absent from this checkout.

### Manhattan colour report

The owner reported beige water, haze and buildings during the baseline. Matched High cockpit views on the original build at 40.7° N, 74.03° W, heading 25°, 950 m MSL reproduced the cast with baseline weather and the December 18 solar clock at 20:52 UTC. At 5.23° elevation the direct light was approximately (1.00, 0.50, 0.12) in linear RGB. At 16:55 UTC, 25.90° elevation, it was (0.87, 0.84, 0.81). The same view cleared. Below 9.8° the daylight correction is zero while the look grade reinforces warm light. The existing Bay Light preview softened cloud colour but left the buildings orange. Both Bay previews hit the loading cap and are diagnostic only. Local captures and readings are in `launch-wave0/light/`.
