# Wild Earth, second round: the air (`WILD_MOOD`, `WILD_MIST`)

Plan and record: FLY_WILD_EARTH.md, "Second round". Both on:
`?flags=-WILD_MOOD,-WILD_MIST` is the look before. Both need `WILD_AIR`. Desktop only. The hour's light
is on every desktop preset, Low too, like the exposure and horizon it extends
(`lookLightingAllowed`); mist stops at Medium.

## WILD_MOOD: what hour it is, told by the air

`lib/fly/wild/mood.js`. One table by true sun elevation, one column for the
rising sun and one for the setting sun. It drives these together:

- **Haze.** Thicker than `WILD_AIR`'s (0.06 per km at noon, 0.04 with a low sun, against
  0.026) and it begins sooner, so ridges and boroughs step back in blue. Deepest on the ground,
  so towers and ridges stand out of it. Red light carries further through it than
  blue. From 1,800 m up it thins to 45 percent, or cruise would be a white sheet.
- **Horizon.** The last degrees of sky glow toward the sun and take the hour's hue
  away from it, with a rose band opposite a low sun. The haze takes its colour from
  that same sky, so land melts into what is drawn behind it.
- **Clouds.** The sky's light on their bases and tops: rose under them at sunset, blue
  at dusk. Half-lit cloud goes to blue-grey; the neutral grey it was read as brown.
- **Sunlight and shade.** The sun's own hue and gain, how much sky light the shade keeps
  (less when shadows are long), and the exposure, up while most of the frame is in shade.
- **Finish.** After the display curve, which leaves the middle flat and colour shy: a
  little contrast about a grey that sits lower at low sun, and colour given back most to
  what has least. Dark browns take half.

Second pass, after the owner flew it over Manhattan and called it grey and washed out.
The horizon there had 2 percent saturation. The scatter toward the sun was added in white
on top of the haze's colour and bleached the far city, so it now has half the hour's hue
and fades with depth. Against the light, haze is gold sooner than it is blue, and past the
ceiling the land goes over into the sky whole.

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
| Water | Wisps over open water, not on the quays beside it | Cool mornings only |
| Forest | White scraps low on the sides of a forested valley, within 9 km | After rain (the feed's last six hours) |

Wind clears it, damp air feeds it, a lid of cloud keeps it. `/api/weather` now also
gives relative humidity and the rain of the last six hours; both ease in.

- The land data lives in a second half of the grid's texture, so it fades with the
  grid and takes no texture unit. The pass binds 10 of 16.
- The banks are cut from the clouds' own noise. It drifts with the wind, turns over
  in seven minutes and never re-seeds. Nine tenths of that noise lies between .53 and .70,
  so the cut has to fall there: the first thresholds (.44 to .73 at midday) never tore
  anything, and a midday valley was two thirds solid. Now a third of it is bare and a
  quarter thick. The gate measures this on the noise itself.
- A valley's floor used to be the lowest ground within 1,400 m. On a river that falls
  that is far downstream, so mist lay under the ground at Rainier. The floor now
  follows the river, and keeps low under canyon walls.
- Half of the march's steps walk the last 420 m of descent, where a floor's mist is.
- The first forest scraps lay thin over whole hillsides and took the sun's hue: in
  sunlight they read as dry scrub. They now keep within 260 m of the valley floor and are
  whiter than the mist around them. Cut hard, or built up at a flat angle, they read as
  snow, so the cut is gradual and a flat view goes through two depths at most. Height is
  the pixel's own: measured on the grid's smoothed terrain they sat on the spurs at Rainier
  and left the valleys bare.

**Third pass, after the owner's "way too much fog in Manhattan" and "why is there ANY fog
in Manhattan or at this altitude".** No mist at all in or near a city, on its rivers or in
its streets: the grid counts built-up ground within 5 km (`city`, `cityM`), and a village in
a valley does not count as a city. The first version of that missed cities. The painted class
map leaves out cells under roofs and streets, so the denser a city the less of it was seen, and
a grid is often built before any of the map has loaded, then stands for 30 s: Bergen lay under a
sheet, Innsbruck, Zurich, Rio, Pittsburgh and Hong Kong had some. `mappedGround`
(`earth-surface-engine.js`) now counts those cells, and no mist forms where the map is still on its
way. The grid is built again as soon as the map within 12 km of the aircraft (`holdM`) is in, behind
the loading curtain in under a second, and once more when all of it is. Share of built-up ground,
43 places from their own map tiles: cities
from Bolzano up 13 to 78 %, wild country and mountain towns (Chamonix, Banff, Interlaken) 0.3
to 6 %, Aspen and Gatlinburg 9 and 10 %. The cut is 5 to 10 %. Fog that a station reports no longer touches the air
(`wildWeather` in `wild-earth.js`: `wx.fogT` is 0, `wx.fogReportT` keeps the report for the
contracts); it only feeds the mist on wild valley floors. Wild rivers and lakes have wisps,
not a sheet. Haze at a low sun is thinner by a quarter to a third.

**Beyond the map**, 10 to 45 km out by latitude and direction, a valley city seen from cruise lay
under a full sheet until its map began. There only the game's own list of cities speaks
(`poi/cities.js`): mist keeps some 14 km from each (`listedM`, and the grid's 5 km window). Open: of 90
valley and waterside cities tried, 24 are not on that list (Trento, Srinagar, Lanzhou), and from
cruise those can show mist until the map reaches them. The height survey that `WILD_CITY` reads
would know them all.

A lake or river the map marks as seasonal has no class. It used to count as built-up ground, like
a road, which took two thirds of the mist from a valley like the Slims in Kluane;
`earth-surface-mask.js` now marks it apart (254).

## Tuning

With `?graphicsReview=1`: `window.__wildMood.K` (the table) and `window.__wildMist`
change live (after a change to `K`, set `window.__wildMood.state.el = 99`). In the table: `beta` thickness, `clear` where it begins, `air` the hue
of distance, `key` and `shade` the sun and the sky's light in the shade, `lift` exposure,
`rich` the finish and its grey, `sun` / `away` the horizon's hue and gain, `band` its height, weight and
the blue above it. In the mist: `valley`, `water`, `wood` curves by sun elevation,
`extinction`, `walls`, `steps`.

## Gate

`node scripts/verify-wild-mood.mjs`, 3 s: text and uniforms with the flags off and on
touch, no step anywhere in the table, and the grid on made-up land (a falling river, a
canyon, a coast, a plain, a ridge).
