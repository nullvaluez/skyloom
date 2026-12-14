# Skyloom Touchdown

Run `node scripts/touchdown-preview/build.cjs` from the repository root. Open
[Skyloom-Touchdown.html](../../.graphics-review/touchdown/Skyloom-Touchdown.html)
directly in a WebGL 2 browser. The file embeds the Stratoliner, dusk sky,
engine recording and credits. It works offline.

Select **Fly the landing**. Press and hold **Space** or the on-screen flare
button as the pointer reaches green. Release in gold, before contact. **R**
restarts the approach and **Escape** returns to the previous replay.
Use the timeline, the event labels or the arrow keys to review the landing.
Switch between **Runway**, **Chase** and **Wheels** at any point.

| Result | Distance from threshold | Maximum sink rate |
| --- | --- | --- |
| Smooth | 290–310 m | 1.25 m/s |
| Perfect | 297–303 m | 1.10 m/s |

Both require a release before touchdown and no bounce. An early release can
lead to a firm landing. Holding too long can carry the plane past the paint.
The small white notch on later attempts marks your best pull and release
this session. Closing the file clears the session.

## Scope and verification

This prototype uses the game's fixed-step FlightOperations, presentation
and runway contact for KCMH 28L. It starts on a trimmed approach, keeps
the plane aligned and brakes automatically. The surroundings are a local
Three.js set. The preview's runway override is confined to its own page.
The game does not load this code or receive any new save data.

Run `node scripts/touchdown-preview/verify.mjs` after building. It needs
desktop Chrome. It checks the timing windows, replay, audio loading,
offline operation, keyboard and emulated touch. The test also compares the
embedded revision with the current checkout. Phone emulation leaves physical
iPhone timing and Safari compatibility unverified.
