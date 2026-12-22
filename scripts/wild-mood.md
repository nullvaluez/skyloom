# Wild Earth, second round: the air (`WILD_MOOD`, `WILD_MIST`)

Plan and record: FLY_WILD_EARTH.md, "Second round". Both off by default:
`?flags=WILD_MOOD,WILD_MIST`. Both need `WILD_AIR`. Desktop only.

## WILD_MOOD: what hour it is, told by the air

`lib/fly/wild/mood.js`. One table by true sun elevation, one column for the
rising sun and one for the setting sun. It drives three things together:

- **Haze.** Thicker than `WILD_AIR`'s (0.05 to 0.06 per km against 0.026) and it
  begins sooner, so ridges and boroughs step back in blue. Deepest on the ground,
  so towers and ridges stand out of it. Red light carries further through it than
  blue. From 1,800 m up it thins to 45 percent, or cruise would be a white sheet.
- **Horizon.** The last degrees of sky glow toward the sun and take the hour's hue
  away from it, with a rose band opposite a low sun. The haze takes its colour from
  that same sky, so land melts into what is drawn behind it.
- **Clouds.** The sky's light on their bases and tops: rose under them at sunset,
  violet at dusk.

**The flat pale strip.** The planet ends below eye level (1 degree at 975 m, 3 at
9,500 m) and the sky's colour was frozen for everything under eye level. So the
strip between was one tone, whatever the sky did. `uMoodDip` measures heights from
where the planet ends instead.

No term depends on the view's height angle, so nothing can draw a level line across
a mountain (the old layer's fault at Rainier).

## WILD_MIST: mist where mist lies

`lib/fly/wild/mist.js`, inside `ground-mist.js`'s height grid and march.

| Kind | Where | When |
|---|---|---|
| Valley | Between two walls: for each of four axes, the lower of the rises on its two sides. A canyon and a fjord have one; a plain, a ridge and a coast do not | A sea at dawn, torn wisps by midday, back in the evening |
| Water | Over mapped water | Cool mornings only |
| Forest | Scraps in the hollows of mapped forest, off the ridges | After rain (the feed's last six hours) |
| Fog sheet | All low ground, hills and towers standing out | When the feed reports real fog in still air |

Wind clears it, damp air feeds it, a lid of cloud keeps it. `/api/weather` now also
gives relative humidity and the rain of the last six hours; both ease in.

- The land data lives in a second half of the grid's texture, so it fades with the
  grid and takes no texture unit. The pass binds 10 of 16.
- The banks are cut from the clouds' own noise. It drifts with the wind, turns over
  in seven minutes and never re-seeds.
- A valley's floor used to be the lowest ground within 1,400 m. On a river that falls
  that is far downstream, so mist lay under the ground at Rainier. The floor now
  follows the river, and keeps low under canyon walls.
- Half of the march's steps walk the last 420 m of descent, where a floor's mist is.

## Tuning

With `?graphicsReview=1`: `window.__wildMood.K` (the table) and `window.__wildMist`
change live (after a change to `K`, set `window.__wildMood.state.el = 99`). In the table: `beta` thickness, `clear` where it begins, `air` the hue
of distance, `sun` / `away` the horizon's hue and gain, `band` its height, weight and
the blue above it. In the mist: `valley`, `water`, `wood` curves by sun elevation,
`extinction`, `walls`, `steps`.

## Gate

`node scripts/verify-wild-mood.mjs`, 3 s: text and uniforms with the flags off and on
touch, no step anywhere in the table, and the grid on made-up land (a falling river, a
canyon, a coast, a plain, a ridge).
