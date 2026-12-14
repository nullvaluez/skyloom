# Observation gallery

Open `/?flags=LOUNGE_GALLERY`, choose **Watch an airport**, and try **KCMH**. The two-storey pier has the complete furnished interior. The original room remains available on a plain URL. The flag stays off by default pending owner review on desktop and iPhone.

## At the window

Look down at the table. Click the lamp to dim or restore the lounge, the binoculars to raise them, or the green notebook to open the spotter’s journal. These are picks against the objects in the room, so they work when standing close to the table too. The toolbar and the phone menu also give access to these actions.

| Control | Action |
| --- | --- |
| **B** | Raise or lower binoculars. The existing aim, tracking, magnification and exposure controls still apply. |
| **P** or shutter | Photograph the current view, including through the binoculars. |
| **J** or notebook | Open the journal. Use the arrows to browse, download the original or save a captioned print. |
| Eye button | Hide the controls. Use the eye or Escape to restore them. |
| **V** | Visit another seat. Try the upstairs reading nook and the back runway window after dark. |

Photos stay in IndexedDB for the current browser profile and site origin. Changing ports or browsers opens a different collection. Download favourites before clearing site data. The journal keeps 24 originals. If it fills up or storage fails, the next photo downloads directly. Removing a photo requires a second action. The print keeps the original image and attribution intact.

Each entry records the airport, local date and time, viewing position, bearing and magnification. A callsign and aircraft type require a fresh, centred track with a verified sightline at capture. A board selection by itself cannot identify a photograph.

## What changed

- Folded glider pendants, brass ring lights, a shaded reading lamp, teal upholstery, patterned wool, a stone compass inlay and a mountain mural under the stair. The lighting uses the existing room materials and fixtures, with warmer bounce, cooler window fill and less reflected glare after dark.
- A lower opening look angle frames more of the apron and table. Floating town names disappear in the lounge. High-altitude trails are fainter. The airport pavement picks up wear and soft shadows from occupied scenery stands. Original paint schemes apply only to the parked fleet. Live traffic keeps its identity and takes precedence at a stand.
- The height solver checks terrain edges where they intersect grid lines and diagonals, including ridges shorter than half a grid cell. The field still streams. The first few seconds can show temporary patches as new terrain arrives and the next field rebuild completes.
- The lower and upper rooms use the same walking boundaries and material groups as the fidelity pier. The separate baked occlusion file matches geometry signature `7fc95ed4`. Rebuild after a geometry change with `node scripts/build-lounge-ao.mjs --gallery`.

## Verification

Run in a terminal from the project root. The browser script uses an isolated Chrome profile and writes captures to `.graphics-review`. Pass the address of the running server.

```sh
node scripts/verify-lounge-gallery.mjs
node scripts/gate-lounge-fidelity.cjs
node scripts/verify-lounge-gallery.cjs http://127.0.0.1:3000 desktop day KCMH
node scripts/verify-lounge-gallery.cjs http://127.0.0.1:3000 desktop night KCMH
node scripts/verify-lounge-gallery.cjs http://127.0.0.1:3000 phone day KCMH
node scripts/verify-lounge-gallery.cjs http://127.0.0.1:3000 baseline day KCMH
```

The furnished room and instruments measured 14 draws, 157,192 of 160,000 triangles, 32 of 32 practical lights and 47 of 48 shadow boxes. These are geometry counts. The browser runs use a pinned clock and quality settings. Phone emulation does not establish Safari performance, audio quality or hardware clearance.

| Check on 2026-12-13 | Result |
| --- | --- |
| Room renderer, five poses at noon and night | AO loaded, zero invalid pixels, no page or shader errors |
| Chrome desktop, KCMH | Day and night passed. Verified lamp, notebook, binoculars, clear view, journal controls and both PNG exports. The default room also passed with the preview absent. |
| Chrome touch emulation, KCMH by day and KSFO at night | Portrait and landscape passed, including rotating with an open journal and returning to the binoculars. |
| Audio graph | 20 checks passed, including mute and shutdown for both shutter sounds. |
| Production build and targeted lint | Passed. Next.js also printed a security upgrade advisory for the installed version. No dependencies changed. |

One separate check, `verify-measured-world-prewarm.mjs`, still expects the recorded `cinematic-architecture-v11-cinema-art-near` key. The existing building material uses `cinematic-architecture-v12-filtered-near`. The reference keys and the building material were left intact.

For owner review, check a busy approach, a quiet field, rain and a night arrival. Compare the normal and dimmed reflections through the front and back windows. On the iPhone, rotate with binoculars raised, save a print, reopen the journal and confirm the controls remain clear of the safe areas.
