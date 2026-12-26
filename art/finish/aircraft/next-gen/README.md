# B-9 BANE and S-48 Shrike

The game reads these assets from the same places as the rest of the fleet. It does not load Blender files, the review cameras, the mountain panoramas or the still instrument art.

| View | BANE | Shrike |
| --- | --- | --- |
| Full exterior | 132,728 triangles | 161,516 triangles |
| Chase | 75,680 | 74,255 |
| Shadow | 26,398 | 28,006 |
| Classic | 14,916 | 14,704 |
| Mobile | 3,889 | 3,556 |

## Inputs

The art sources stay in the local approval directory, outside the web bundle. Set `SKYLOOM_STUDY` to the directory containing `models` and `studio` if it differs from `.graphics-review/design-2060`. Keep the two approved Blender 5.0.1 scenes, their studio paint sheets and the Python crew kit together. The exported game assets in `public` are self-contained.

## Rebuilding the aircraft

Run from the repository root. Use `bane` and `shrike` in turn as the slug.

1. Run `python art/finish/aircraft/next-gen/maps.py <slug>`. The atlas stores paint variation and trim in the color channels and alpha, with roughness, exposed markings and highlights in the data map.
2. Run Blender headless with `-t 4 --python-exit-code 1 --python art/finish/aircraft/next-gen/exterior.py -- <slug>`. Only the exterior collections are opened. The converter fits the fleet gear and flight control drives in the game's metre frame.
3. Run `node art/finish/aircraft/pack.mjs <slug> <study>/game/<slug>`. Use an empty staging directory for `SHELF` and copy the resulting aircraft folder to `public/finish/aircraft` after inspection. The packer also updates `facts.js`.
4. Run `node art/finish/aircraft/next-gen/lightweight.mjs` after both full models are present. This rebuilds the two ordinary GLBs per type and refreshes their entries in the v1 and v5 fleet receipts. Gear comes from the light player renderer.
5. Render the two transparent boarding images with `boarding.py` in background Blender. Then run `node art/finish/screens/trace-silhouettes.mjs` for the hangar outlines.

## Cockpits

Use the normal cockpit builder with the two new layout modules. The approved deck pieces are reduced before baking. The gloves follow the stick and throttle, the sleeves bend towards the cuffs and the flight displays use the game's live pages. To reproduce the CPU bakes run `python art/finish/cockpit/lettering.py`, set `BAKE_CPU=1`, then pass `--python art/finish/cockpit/interior.py -- <slug> 2` to background Blender. Pack with `node art/finish/cockpit/pack.mjs <slug> baked` and take the matching bin and light map from `art/finish/cockpit/work/baked`.

## Sound and checks

The three looping layers reuse the credited Umbra and Talon field recordings. BANE has a 4.8 kHz low-pass and 3 dB bass lift at 85 Hz. Shrike has a 2.6 dB lift at 2.3 kHz and 2.5 dB at 130 Hz. Gains are 0.72 and 0.73 respectively. The original loop boundaries are unchanged.

Use the fleet, cockpit and effects checks in `scripts/finish`, together with `npm run verify:source`, `npm run test:gameplay` and `npm run test:shaders`. After flight changes, regenerate the affected timing and approach entries using the course bot and the runway surveys. Keep all existing route geometry and records.
