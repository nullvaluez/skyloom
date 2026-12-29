# US landmarks and hangar finishes

The artwork is original Skyloom work under the project's MIT licence. Reference photos guided proportions and materials. No source photographs, third-party meshes, airline artwork or unit insignia ship in this set. The game uses its existing surface sheets, light groups, terrain and streaming budgets. Building centres and alignment come from OpenStreetMap via OpenFreeMap. The bake samples Esri Terrain3D at each anchor.

## Photo review

| Landmark | Observations and changes |
| --- | --- |
| Reunion Tower, Dallas | [The operator](https://reuniontower.com/about/) and [the open globe](https://commons.wikimedia.org/wiki/File:Reunion-Tower-0244.jpg) informed the 259 exterior lights, alternating courses, three rectangular elevator shafts and recessed viewing level. The second model narrows the core and varies the dining glass. The third gives the lamps physical lenses and retains a connected lattice on the horizon. The illuminated pattern is static. |
| Sunsphere, Knoxville | [Visit Knoxville](https://www.visitknoxville.com/sunsphere-tickets/) shows the gold globe and blue hexagonal bracing. The draft used a single narrow range of gold. The revised glazing has a dark lower band, a pale horizon and separate transoms. The entrance now includes the projecting glass welcome center, covered walk and exposed diagonals. |
| Cape Hatteras Lighthouse, Buxton | [National Park Service dimensions](https://www.nps.gov/caha/planyourvisit/chls.htm) and [the granite entrance](https://commons.wikimedia.org/wiki/File:Cape_Hatteras_Light_Station.JPG) guided the taper, paired black and white helices, staggered stone corners, pediment and two flights of stairs. The stripes make one and a half turns, as the Park Service states. The lantern glows steadily. It is decorative scenery and does not reproduce a navigational signal. |
| Griffith Observatory, Los Angeles | [Observatory dimensions](https://griffithobservatory.lacity.gov/about/fun-facts/) and [Carol Highsmith's rear view](https://www.loc.gov/resource/highsm.22252/) informed the three domes and retaining wall. Later passes added the grilles, stepped doorway, hand-drawn sign, terrace and radial seams. The origin is at lawn level. Rear walls extend into the slope. The Astronomers Monument stands on the front lawn at OpenStreetMap node 576589857, 11.4 m to the top of the armillary sphere (the observatory gives 37.5 ft). Its lawn lies 0.49 m below the origin. The six figures, their attributes, the steps and the openings in the low wall are interpretations, not copies of the carving. The walls are floodlit warm white and the domes softly from below. |
| Cincinnati Union Terminal | [Historic American Buildings Survey](https://tile.loc.gov/storage-services/master/pnp/habshaer/oh/oh0000/oh0024/data/oh0024data.pdf) and [Cincinnati Art Deco](https://www.cincydeco.com/buildings/union-terminal) informed the curved wings, half dome, window grid, stepped shoulders, clock and entrance lights. The clock is fixed. The cascade follows the sloping approach, in a pale basin with a wider pool at its foot. The drop discs leave the mapped Tower A and the rear part beside it to the city. |
| Nebraska State Capitol, Lincoln | [State Capitol exterior](https://capitol.nebraska.gov/exterior/) shows the tower, four courts and crowned dome. The revised upper gallery has a band of blue and gold mosaic, ribs and an original reduced bronze silhouette. The four wings have simplified exterior bays. The top of the Sower is 121.9 m (400 ft). The dome springs at 103.5 m, and the tower below shares one vertical scale. |
| Tower of the Americas, San Antonio | [Operator history](https://www.toweroftheamericas.com/history/) and the [elevator photographs](https://www.skyscrapercenter.com/building/tower-of-the-americas/9604) informed the shaft, projecting gallery and soffit. A second pass varied the dining glass and separated the roof lights from the steelwork. |
| City Hall, Los Angeles | [Los Angeles Conservancy](https://www.laconservancy.org/learn/historic-places/los-angeles-city-hall/) and the [helicopter view](https://www.flyrogue.com/dtla-tour) informed the courts, red roofs and stepped crown. The Spring Street review corrected the front to five arches, with separate columns and stair rails. Some windows now glow more brightly than others. |

See [the additional modeling notes](us_extra.md) for San Antonio and City Hall measurements. The landmarks are exterior flight models. Small trim, glass response, interior lighting and service equipment are interpretations. Street-level entrance clearance, live terrain changes and physical-device performance need separate acceptance.

## Materials and detail

The final pass added glazing bars at the entrances, roof plant and seams, lamp lenses, lantern rails and a projecting dial clear of the terminal piers. The Spring Street stairs follow the elevation change measured between City Hall and the sidewalk. The cinema renderer still controls reflections, sky light and the night ramp.

The Blender sources use a Principled BSDF for each surface. The GLBs carry color, metalness and roughness for independent daylight review. The game also reads the sheet identifiers, tint, roughness multipliers and light groups in the material extras. The emissive effects use the game's local night clock. They will not appear in a standalone GLB viewer.

## Fighter review

Compare with the house and earned paints from the same camera. Keep the serials, service marks, panel seams, canopy, intakes and heat treatment visible. The chevrons from the first review have been removed from the fighter selection. The art uses coordinates on the undeformed hull so that it moves with each control surface.

| Aircraft | Four free additions | Detail to check |
| --- | --- | --- |
| Vector | Air Group One, Pacific Haze, High Sierra, Kingfisher Run | The landscape crosses the spine once. The setting sun is visible to the left of the fin in chase view. |
| F-35A | Flight Test, Sea Smoke, Totality, Black Pearl | The corona surrounds the port insignia. The test markings end on the wing tips and fin caps. |
| Talon | Sky Raider, Gold Flight, Sidewinder, Storm Petrel | Check the saddle markings along the spine and the two gold fin tips from behind. |
| S-48 Shrike | Alpine Test, Glacier Bay, Black Opal, Timber Hawk | The worn panels and the original white bird on the fin remain visible through the new color treatment. |

## Rebuilding

Run from the main Skyloom checkout, with the project dependencies installed. The Blender command replaces the eight generated local scenes and their GLBs. Keep any hand edits separately. The bake command updates only the listed place packs and their entries in the shared index. Run the place bakes sequentially. Cold measurement caches require network access.

```powershell
node scripts/finish/slot.cjs blender -- "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" --background -t 2 --factory-startup --python-exit-code 1 -P art/finish/landmarks/studio/build.py -- reunion-tower sunsphere cape-hatteras griffith-observatory union-terminal nebraska-capitol tower-americas la-city-hall
foreach ($place in 'dallas','knoxville','hatteras','cincinnati','lincoln','sanantonio','losangeles') {
  node art/finish/landmarks/bake.mjs $place --out=public/finish/landmarks
  if ($LASTEXITCODE -ne 0) { throw "Bake failed for $place" }
}
node scripts/finish/verify-landmarks.mjs
node scripts/finish/verify-alive.mjs
node scripts/finish/verify-city.mjs
node scripts/finish/verify-aircraft-paints.mjs
node scripts/verify-liveries.mjs
```

- Editable sources are in this directory. Blender writes the three named collections in each file under `.graphics-review/atlas/edit`. Units are metres with +Z up. In Blender, +Y points north before the optional site rotation. Exported GLBs in `.graphics-review/atlas/export` have +Y up, +X east, +Z south. Apply yaw once when baking. Keep the material extras and UVs.
- The shared place index is `public/finish/landmarks/places.json`. The game loads packed meshes and contacts. The middle level supplies collision geometry. The two Los Angeles landmarks share one file with separate elevation anchors.
- Hangar additions are in `lib/fly/finish/aircraft/us-paints.js`. All 27 aircraft get two or more free choices. Seven have four. The detailed hull uses body-space markings under the existing paint defines. Smaller models use their regular pattern and the same three principal colors. The twelve newer airliners use their own existing tail and fuselage designs. Saved paint keys and earned rewards remain separate.
- The city worker shares roof choices across near and distant geometry. Changes stay inside the mapped envelope. No device switch or quality default was changed. Compare the normal desktop Enhanced Satellite view with `?flags=-FINISH_LANDMARKS` at the same site, camera, hour, weather and visual tier.
