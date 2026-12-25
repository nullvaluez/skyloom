# LIGHT: sun shadows, bounce, contact, reflections, lamps

Verdict: the new tone is right and it exposes what is missing. The picture has a sun and a sky, but nothing stands in the way of either. I replace four half-systems (three cascades, a terrain-only map, N8AO, CITY's guessed canyon) by two: **one set of sun maps** that everything solid is drawn into and everything lit reads, and **one light pass** that works out per pixel, from the heights of the city, how much sky, wall and lamp a point sees.

## What the player sees today
- nyclow golden: every tower lit from foot to top, streets, roofs and Battery Park in one even light. No shadow crosses anything. Only the first 2 km cast at all, at 5 m a texel, and past the detailed ring the shader guesses ("the sun clears the opposite roofs at this height").
- nycsun golden: shaded walls are right in tone and flat in light: the foot of a street is as bright as its cornice.
- nycown night: windows, and nothing the windows or the lamps light. Walls beside a bright avenue are black.
- Valleys: ridges shade the terrain only. Trees and houses in that shade stay lit.
- Edges: one softness for a kerb and for the tip of a 380 m tower.

## 1. Sun maps (milestone 1)
Eight nested maps round the eye, each 4096 x 2048, 16 bits deep, in one array texture: texels of .125, .25, .5, 1.1, 2.4, 5.5, 13 and 30 m, so that a texel is one to two and a half pixels of the owner's screen at every distance, out to 10 km for towers and 55 km for ridges. A ninth layer is the spare, a tenth the aircraft (2 cm).
- **They stand still.** x runs across the light, y up its plane. Grid fixed in the world, texel sizes fixed for good; turning the head redraws nothing. The y texel follows the sun's height (a low sun squeezes the ground, so it gets three to eight times finer exactly where shadows are long).
- **Drawn rarely.** A map is drawn again when the eye has used up its margin or after .5 to 10 s, at most one a frame, about one frame in six at 200 m/s. Today three cascades are drawn nearly every frame. A map is drawn into the spare layer; the shader passes from old to new over .3 s by dither (far maps) or at once (near ones, whose content is the same to the texel). So no pop, no step when the sun moves on (it moves in steps of .04 degrees).
- **Depth clamp** (EXT_depth_clamp) flattens casters nearer to the sun than the map, so 16 bits are 2 to 30 cm.
- **Casters**: near buildings, roof plant, trees, homes, landmarks, bridges, terrain (back faces only: no acne on open ground), and new: the far city, whose boxes get a depth material that picks its faces by the sun instead of by the eye. Each kind stops at the map where it is under two texels.
- **Lookup** through IMAGE's gate, for every material that asks three for the sun, `receiveShadow` or not: find the finest map that holds the point; compare against the plane of the surface (from derivatives, no normal offset, so no shadow lets go of its wall); four to eight looks for what stands in the way, counting only what lies inside the sun's own cone (.27 degrees), then six filtered compares over the width that distance gives. The foot of a tower is a knife, its tip 2 km away a 20 m veil. Wide penumbrae read a coarser map. Noise from `flyDither`'s family, gathered by the rebuild.
- **Aircraft**: its own layer, for itself and as the shadow that races over the ground, soft with height. Towers and ridges shade it too.
- `flySunLit(viewPos)` in `fly_image` for own shaders (sea, leaves).
- Off: `CinemaShadowRig`, `TerrainShadowRig`, CITY's far guess.

## 2. The light pass (milestone 2)
One pass at stage 400 relights the indirect share of every pixel (the scene's alpha): `c * (1 - share) * contact + c * share * E(n, here) / E(n, open)`. Everything solid gets it, no material compiles again, cost does not grow with overdraw.
- **Heights**: three nested top-down maps of all that is solid (1, 4, 16 m a texel), drawn by the same machine as the sun maps, with a pyramid of maxima.
- **Trace**: two or three rays a pixel over the hemisphere, stepping through the pyramid; each ends in sky, ground, wall. A hit asks the sun maps whether it is sunlit and sends back albedo x light: warm stone over a blue street, a gold wall lighting the shaded one opposite, El Capitan lighting its valley. Where the hit is on the screen its real colour from the last picture is used, so brick glows red and a sign glows in its colour.
- **Night**: a ray that ends in a street picks up LAND's lamps (the canvas's response channel), shop fronts and lit rooms by facade density. That is what climbs a facade from a lit avenue.
- IMAGE's screen occlusion stays as the near term, below the size of the height maps. 4x4 filter, then the rebuild.
- CITY's `LIGHT` guess goes neutral while this runs.

## 3. Contact (milestone 3)
Eight screen steps toward the sun, up to 3 m, on the direct share: kerbs, cars, parapets, gear. Occlusion judged in strips at 200 m/s; N8AO deleted.

## 4. Reflections (milestone 3)
`flyReflect(position, normal, roughness)`: last frame's picture by 16 steps, else a 256 px cube round the eye filled one face in six frames from the far city and the sky, else `skyRadiance`. First glass towers, then wet runways, canopy and paint. LAND's panorama serves the sea.

## 5. Lamps (milestone 4)
At most eight lights in the frame block (cone, colour, range), added in the light pass from depth and normal, albedo by the same division: landing lights on a runway, reheat on hull and sea, lightning through `onLightning`, floodlights.

## Files
`lib/fly/finish/light/`: `sun.js` (maps, schedule, draws), `sun-glsl.js` (lookup), `casters.js` (who casts where, far boxes), later `heights.js`, `light-pass.js`, `reflect.js`, `lamps.js`; `scripts/finish/verify-light.mjs`. Hooks of a few lines: `shader-gate.js` (one rule), `frame-block.js` (fields), `pipeline.js` (order the maps before the world, my stage at 400), `city/material.js` (guess off).

## Cost at 5120x1440, aimed at
| | graphics card, ms | main thread, ms |
|---|---|---|
| Sun maps drawn, mean of a flight | .25 | .15 (a frame that draws: .6) |
| Lookup in the materials | .7 | 0 |
| Occlusion | .5 | .03 |
| Light pass, reflections | 1.2 | .08 |
Video memory: ten layers of 16 MB, against 60 to 80 MB for the cascades and the terrain map.

## Milestones
1. Sun maps in the running game. 2. Light pass by day, then by night. 3. Contact, occlusion in flight, `flyReflect`. 4. Lamps.

## How I shall know
- Node: the lookup's arithmetic against ray casts through a town of boxes (hit rate, no light at the foot of a wall), grid still while the eye moves, every map covers what its distance needs.
- Soft page: the same town at 7 and 25 degrees beside a brute-force sun disc.
- Game: nyclow, nycown, nycsun, dubai, parislow, riolow golden; midtown, street forenoon; elcap, alps golden; strips at 200 m/s with the pop meter; switch on and off at `--size=wide` for the milliseconds.

## Risks
- Sampler limit of 16 in the ground program: today's three to four shadow samplers go, two come.
- Ten thousands of far boxes in the far maps: one instanced draw each, only every few seconds.
- A coarse terrain tile casts another shape than the fine one seen: the bias follows the texel, and the fade hides the change.
- Aerial photographs carry their own shadows: under paved Manhattan LAND paints over them; in suburbs both show. Keep the direct light's strength honest and look.
