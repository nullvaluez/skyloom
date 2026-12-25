# World landmarks

This batch uses the existing Finish Line landmark engine. Every site has three authored levels, a world origin in metres, city materials, baked occlusion and lights. Collision comes from the middle mesh. No GLB loader, new shader, texture pack or Blender runtime is shipped. High and Ultra on desktop use the existing switch. Touch devices, Medium, Low and the one-load `?flags=-FINISH_LANDMARKS` comparison retain the previous fallback.

## Rebuilding

Run from the repository root with the project dependencies and Blender 5.0.1. The Blender script writes three collections per scene to `.graphics-review/atlas/edit` and one GLB per level to `.graphics-review/atlas/export`. Rebuilds replace those generated stages. Save hand edits elsewhere before rebuilding. Commit the scripts and hashed place files, leaving the staging directory local.

```powershell
node scripts/finish/slot.cjs blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background -t 6 --factory-startup --python-exit-code 1 -P art/finish/landmarks/studio/build.py -- all
foreach ($place in 'kl','singapore','beijing','brasilia','pisa','chichen','giza') {
  node art/finish/landmarks/bake.mjs $place --out=public/finish/landmarks
  if ($LASTEXITCODE -ne 0) { throw "Bake failed for $place" }
}
node scripts/finish/verify-landmarks.mjs
node scripts/finish/verify-alive.mjs
```

The bake looks up the terrain under each ground anchor through `measure.mjs`. A cold cache needs network access. Run place bakes sequentially because they update one index. The Blender projects use Z up and local +Y north. glTF exports Y up, +X east and +Z south. Geographic yaw is applied once at bake time. Keep custom material properties and UVs on export. The `surface` property selects a shipped sheet and its night response. The GLBs are static. The grove's colour cycle uses the game's existing clock.

## Model notes and references

All meshwork and lighting arrangements are original Skyloom work, redistributable under the project MIT licence. The architecture is an interpretation for flight. The references below inform proportions and structural features. No external art, plans or images are bundled. Bearings and outline checks use the existing OpenStreetMap / OpenFreeMap measurement tool. Coordinates, terrain sources and attribution are tracked in `sites.js`, `measure.mjs` and `CREDITS.md`.

| Place | Construction and reference |
| --- | --- |
| Kuala Lumpur | [PETRONAS design and structure](https://www.petronastwintowers.com.my/the-towers/design-structure/) informed the eight points, scalloped bays and bridge. The kit builds both towers, round annexes, bracing and spires. The three collision bodies leave the passage below the bridge open. |
| Singapore | [Hotel and SkyPark](https://www.safdiearchitects.com/projects/marina-bay-sands-hotel-and-skypark) and [ArtScience Museum](https://www.safdiearchitects.com/projects/marina-bay-sands-artscience-museum) by Safdie Architects, and [Supertree Grove](https://www.gardensbythebay.com.sg/en/things-to-do/attractions/supertree-grove.html). The hotel and 12 planted towers use kit geometry. The ten unequal museum galleries are lofted in Blender. Pool furniture, gardens and the light sequence are illustrative. |
| Beijing | [Hall of Prayer for Good Harvests](https://english.beijing.gov.cn/specials/parktours/guidevisitors/templeofheaven/mustsee/202301/t20230112_2897330.html). Three swept glazed roofs, bracket courses and marble stairs modelled in Blender. |
| Brasília | [Library of Congress architectural record](https://www.loc.gov/item/2022687255/). Sixteen swept concrete piers, glazing with original colour blocking and a reflecting pool modelled in Blender. |
| Pisa | [Terre di Pisa](https://www.terredipisa.it/en/attrazione/the-leaning-tower-of-pisa/). The Blender mesh has open marble arcades, bells and a leaning axis with a slight correction towards the upper courses. |
| Chichén Itzá | [INAH on El Castillo](https://www.inah.gob.mx/foto-del-dia/el-castillo-de-chichen-itza-arquitectura-astronomia-y-tiempo). Nine platforms, four stairs and a summit sanctuary modelled in Blender. The mesh uses the mapped pyramid centre, offset from the existing area marker. |
| Giza | [Egyptian Ministry of Tourism and Antiquities on Khafre](https://egymonuments.gov.eg/monuments/pyramid-complex-of-khafre-khefren/). Three kit models include the surviving upper casing, missing summit and worn masonry. Terrain3D already includes much of the monuments' height, so their bases use estimates from adjacent ground. Check for local terrain intrusion after elevation changes. |
