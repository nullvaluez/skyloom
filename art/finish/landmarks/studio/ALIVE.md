# Making the World Feel Alive

This worktree adds 24 original architectural landmarks across 18 places. The three lift cars at Seattle share one additional Blender design. The seven earlier place packs are described in README.md. Houses, facades and village towers of a region are not part of it (lib/fly/finish/homes, lib/fly/finish/city, lib/fly/finish/atlas).

## Construction

The editable sources live alongside this file. Blender generates three independent collections per scene using metres, Z up, positive Y north. Every object shares the survey origin. Material extras identify the existing Skyloom sheet, tint, metal response and light groups. Exported GLBs use Y up, X east, Z south. The bake applies the site bearing once.

The game streams the same LMK1 format as the earlier landmarks. Geometry goes through the existing occlusion and light bake, meshopt packing, city material, fades, shadows, night clock and contact code. The GLBs are offline intermediates. Taipei’s sloping curtain walls use vertical storey coordinates so the illuminated windows stay aligned with each floor.

Seattle’s three outdoor lift cars run along the existing ride path. A vertical ride has no horizontal offset. Each car stops at either end and is a third of a cycle out of phase with the next. The cars' travel and the tower lighting are artistic approximations. No new per-frame materials, renderer or scene loops are needed.

## Rebuild

From the checkout root, after installing the locked dependencies, use the project’s Blender queue. The Python sources are authoritative. Preserve manual edits outside the two generated directories before regenerating. This produces editable files in `.graphics-review/atlas/edit/` and intermediate GLBs in `.graphics-review/atlas/export/`. Blender accepts one or several site IDs in place of `all`. Use `needle-lift` for the shared car.

```powershell
node scripts/finish/slot.cjs blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background -t 6 --factory-startup --python-exit-code 1 -P art/finish/landmarks/studio/build.py -- all
$places = 'seattle','toronto','auckland','berlin','cairo','seoul','shanghai','taipei','dc','buenosaires','athens','istanbul','capetown','kyoto','miyajima','mumbai','delhi','teotihuacan'
foreach ($place in $places) {
  node art/finish/landmarks/bake.mjs $place --out=public/finish/landmarks
  if ($LASTEXITCODE -ne 0) { throw "Bake failed for $place" }
}
node scripts/finish/verify-alive.mjs
node scripts/finish/verify-landmarks.mjs
```

Run the place bakes sequentially. They update a shared manifest. The check reads the public files, bounds, surface and slot bytes, indices, collision parts, glow and replacement data directly. It also runs an entire elevator cycle and a nonvertical cable-car case. It needs no Blender installation.

## References and rights

These are first-party Skyloom mesh interpretations, redistributable under the project MIT license. No downloaded models, textures or photos are included. Site surveys use the project's existing OpenStreetMap / OpenFreeMap outlines and Esri Terrain3D. See the provider credits in CREDITS.md. The placement discs are measured against that map. Small details, window rhythms and colours are interpretations for a flight view. At the Pyramid of the Sun the terrain already rises through much of the stonework, so the vertical datum is the surrounding plain.

| Source file | Architectural references |
| --- | --- |
| metalwork.py | [Space Needle](https://www.spaceneedle.com/about/), [CN Tower](https://www.cntower.ca/media/2226/download#page=1), [Auckland Sky Tower](https://skycityauckland.co.nz/sky-tower/), [Berliner Fernsehturm](https://tv-turm.de/en/festival-of-lights-2024-in-berlin/), [Cairo Tower](https://www.cairo.gov.eg/en/culture/cairo-history/modern-landmarks/cairo-tower/) |
| east.py | [Taipei 101](https://www.taipei-101.com.tw/en/corporate/story/content/b5eb46ce-8f1b-4f65-a0f4-11c3a54bb1ae), [Oriental Pearl](https://english.shanghai.gov.cn/en-ShanghaiMust-Visit/20261211/a0abe30a9c7c497ba12a7323ea8836f1.html), [N Seoul Tower](https://www.seoultower.co.kr/intro/brand) |
| mall.py | [US Capitol](https://www.aoc.gov/what-we-do/projects/dome-restoration-project/by-the-numbers), [Lincoln Memorial](https://www.nps.gov/linc/learn/historyculture/exterior-features.htm), [Washington Monument](https://www.nps.gov/wamo/faqs.htm), [Jefferson Memorial](https://www.nps.gov/thje/learn/historyculture/memorialfeatures.htm), [Obelisco](https://turismo.buenosaires.gob.ar/es/otros-establecimientos/obelisco) |
| classical.py | [Parthenon](https://parthenonalive.culture.gov.gr/exhibit/parthenon), [Brandenburg Gate](https://www.visitberlin.de/en/brandenburg-gate) |
| arches.py | [Hagia Sophia](https://ayasofyacamii.gov.tr/Pdf/Ayasofya_Camii_EN.pdf#page=7), [India Gate](https://www.delhitourism.gov.in/tourist_place/india_gate.html), [Gateway of India](https://maharashtratourism.gov.in/districts/mumbai-city/) |
| gardens.py | [Tō-ji](https://kyoto.travel/en/destinations/toji-temple/), [Great Torii](https://miyajima.or.jp/english/spot/spot_ootorii.html), [Lotus Temple](https://bahaihouseofworship.in/wp-content/uploads/2026/10/Bahai-Temple-Brochure-English.pdf#page=1) |
| bowl.py | [Cape Town Stadium](https://www.gmp.de/en/projects/501/cape-town-stadium) |
| america.py | [Casa Rosada](https://turismo.buenosaires.gob.ar/es/otros-establecimientos/casa-de-gobierno-casa-rosada), [Pyramid of the Sun](https://lugares.inah.gob.mx/es/pagina-de-elemento/2741) |
