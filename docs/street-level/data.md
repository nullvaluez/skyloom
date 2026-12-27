# Data: what a street is made of, and where it comes from

Owner of this document: SURVEY. Everything marked *tried* was run on 26 December 2026 from a cloud container, without any key. The scripts are in [reference/data](reference/data).

## Verdict

1. The true shape of a street is free and keyless in much of the world: outlines and house numbers from Overture Maps, roofs, ground and trees from national laser scans.
2. Two very different real streets came down in under ten seconds each and were measured in under ten more. A drawing of both is [pictures/plans.webp](pictures/plans.webp).
3. A typed address finds its door in 1 to 2.5 seconds, and in the United States nothing that was typed leaves the computer.
4. What nobody has measured for free is **the front of the house**: windows, doors, colours, porch. That comes from the style books ([style-books.md](style-books.md)) or from the player ([own-home.md](own-home.md)). The game always knows which is which.
5. Google's imagery and 3D tiles may not be used: its terms forbid use with or near a map that is not Google's, tracing, building 3D models and offline copies. The game's photograph is Esri's, not Google's.

## The layers of a street

| Layer | Source | Where | Licence | Tried |
|---|---|---|---|---|
| House outlines, some heights | Overture `buildings` (OpenStreetMap, Microsoft and others) | world | ODbL 1.0 | yes |
| House numbers and entrances | Overture `addresses` (national registers) | 41 countries and territories, 475 million | by source, see below | yes |
| Streets, names, surfaces, paths | Overture `transportation` | world | ODbL 1.0 | yes |
| Benches, lamps, fences, hydrants, trees where mapped | Overture `base` (`infrastructure`, `land`) | world, patchy | ODbL 1.0 | layer names only |
| Shops and businesses | Overture `places` | world | CDLA Permissive 2.0 and others, by source | layer names only |
| Roofs, bare ground, trees: United States | USGS 3DEP point clouds, `usgs.entwine.io` | 93.2 % of people | public domain | yes |
| The same: France | IGN LiDAR HD, 0.5 m height pictures | nearly all of the mainland | Licence Ouverte 2.0 | yes |
| The same: Netherlands | AHN, 0.5 m | all | CC0 | yes |
| Finished roof shapes: Netherlands | 3DBAG | all | CC BY 4.0 | yes |
| Finished roof shapes: Switzerland | swissBUILDINGS3D 3.0 | all | open, name the source | answered, not used |
| Finished roof shapes: Germany | LoD2 of the states | 15 of 16 states | mostly CC BY or dl-de/by | read, not tried |
| Finished roof shapes: Japan | PLATEAU | 329 cities | CC BY 4.0 | read, not tried |
| The photograph from above | Esri World Imagery, already in the game | world | as today | yes |
| Pictures from the kerb | Panoramax | parts of Europe | mostly CC BY-SA 4.0 | counted only |

## The square and its metres

- **A street square is one web-mercator tile at zoom 17**: about 234 m across in Ohio, 204 m in Alsace. Key `17/x/y`. Eight by eight of them fill one Overture tile (zoom 14). A house belongs to the square that holds the middle of its outline. The player always has three by three squares: one to stand in, eight round it.
- **Street metres**: x east, y north, z up, true metres from the middle of the square, z from its lowest ground (`sea_level` in the file says how high that lies). All files and all modelling use them. Blender uses the same axes.
- **Into the game**: scene x and z are web-mercator, so one true metre is `k = 1 / cos(latitude)` scene units (`mercatorScale`, `lib/fly/coords.js:15`); scene y is metres, scene z points south. `engine.geoToWorld(lon, lat, alt)` (`terrain-engine.js:611`) gives absolute scene coordinates. A street group stands at the middle of its square with scale `(k, 1, k)`, y and z swapped, north to -z.
- **Heights**: the scan counts from the national sea level, the game's ground from Esri's model. They differ by a few decimetres to a few metres from place to place. Never mix them: a square is set on the game's ground by one constant and blended out over its rim (see [ground.md](ground.md)).

## The local store

Until the owner decides otherwise, everything lies on the player's own disk and is fetched once. `FLY_STREET_DIR` names another folder: with several worktrees on one computer all point to the same one, or the light LOOK has traced reaches nobody.

```
.street-data/                     at the root of the checkout, never committed (phase 0 adds it to .gitignore)
  manifest.json                   every file: source, address asked, date, licence, bytes, sha-256
  tables/                         post codes of the US Census, list of scans
  cache/                          raw downloads as they came; may be deleted at any time
  squares/17/<x>/<y>/
    street.json                   measured truth (this document), engine-neutral
    light-<sun>.bin               baked light, made by LOOK
    mine.json                     what the player changed; never overwritten by a new measurement
  materials/<set>/                scanned materials with their licence text; may not be passed on, see look.md
  mine/                           the owner's photos and phone scans of their own home; stays on this disk
```

Rules: a file goes in under another name and is renamed when whole (`lib/fly/server-disk.mjs` shows how); a wrong checksum means fetch again; `npm run street:get -- <place>` rebuilds any square from nothing; `street:forget -- <place>` removes one, the whole folder can go at any time without harm. Estimated size of one square with its cache: 5 to 25 MB without its light, mostly the scan; its light at most 60 MB more ([PERF-19](requirements.md#from-the-address-to-the-door)).

The game never reads the folder itself. It asks **one module**, `lib/fly/finish/street/data/store.js`:

```js
await street.square(x, y)      // → street.json, or null when nothing is known there
await street.find(text)        // → [{ lat, lon, label, sure, square }]
street.progress(x, y)          // → { step, done, bytes } for the arrival
```

Behind it stands a server route now (`app/api/street/[...path]/route.js`, answers only on this machine: 404 unless `FLY_STREET_LOCAL=1` or in development) and the desktop app's own file access later ([desktop.md](desktop.md)). Nothing else in the game knows the difference.

## The steps, with the numbers to expect

The scripts in `reference/data` need Node 22 with `pmtiles`, `pbf` and `@mapbox/vector-tile` (the last two are in the project, `pmtiles` 4.5, BSD-3-Clause, is new) and Python 3.11 or later with `numpy scipy laspy lazrs pyproj shapely pillow`.

```bash
node   find.mjs "47 Hall St, Powell, OH 43065" 2025_Gaz_zcta_national.txt     # 0 where is it
node   street-map.mjs 40.14745 -83.0772 120 powell-map.json                   # 1 the open map
python scan_us.py     40.14745 -83.0772 120 powell-scan.npz                   # 2 the laser scan
python houses.py  powell-map.json powell-scan.npz powell-street.json          # 3 what stands there
python plan.py    powell-street.json powell-plan.png                          # look at it before believing it
python roofs.py   powell-street.json powell-scan.npz powell-roofs.json        # 4 closed roofs, a trial: see houses.md

node   street-map.mjs 48.0779 7.3585 100 colmar-map.json
python scan_fr.py     48.0779 7.3585 100 colmar-scan.npz
python houses.py  colmar-map.json colmar-scan.npz colmar-street.json
```

| | Ohio suburb, 240 m | Alsace old town, 200 m |
|---|---|---|
| map | 0.7 to 0.9 s, 1.13 MB | 1.1 to 1.2 s, 6.38 MB |
| buildings, addresses, road pieces | 45, 43, 11 | 147, 115, 53 |
| who drew the buildings | Microsoft, from the air | OpenStreetMap |
| scan | `USGS_LPC_OH_Delaware_2018_LAS_2019`, 3.3 to 3.6 s, 3.9 MB, 165,020 points, 2.9 a m² | LiDAR HD, 2.5 to 3.0 s, 1.7 MB, a height every 0.5 m |
| measuring | 2.5 to 3.7 s | 6 to 9 s |
| houses of 60 m² and more; with roof, number, front | 41; 41, 41, 41 | 72; 71, 62, 72 |
| the front is known by | the street name in the address, all 41 | the entrance point 58, the name 3, the nearest street 11 |
| outline moved to fit the scan, middle value | 1.25 m | 0 |
| ridge, main pitch, roof faces, middle values | 8.80 m, 30.0°, 4 | 16.79 m, 38.8°, 4 |
| roof points on a found face; on the closed roof | 85 %; 80 % | 72 %; 66 % |
| house front to the middle of the street | 16.0 m | 4.25 m |
| trees; lowest and highest ground | 339; -0.1 to 8.1 m | 244; -0.4 to 5.3 m |
| `street.json` | 75 kB of houses | 148 kB of houses |

Run the same two commands first. If the numbers differ by more than a few per cent, a source has changed: find out before building on it. They count what lies round one point; a street square is a tile and holds only about half of it. `street:get --round 120` does the same as the scripts and must give this table; then write the numbers of the two tiles beside it.

What these numbers do not say: in Alsace some of the 244 trees stand in the middle of streets and are parasols, vans or market stalls; the church has no roof faces (too many small ones); `eave` is unreliable wherever a porch or a garage is lower than the house (3.70 m in Ohio is the garage). These are the first three jobs of HOUSES and SURVEY.

**A roof is flat in space, not over the ground.** The first version of `houses.py` measured each roof point over the ground right under it. On a slope that bends and tilts the roof, and half of all pitches in the Ohio square lay between 28.3 and 31.2°. Measured over one height for the whole house they lie between 29.1 and 30.2°: one angle, 7 in 12, as it was built. Whoever finds a spread should first look for it in the measuring.

### Finding an address (*tried on 16 public buildings*)

| Country | How | Result |
|---|---|---|
| United States | post code → the Census table of 33,000 post code areas (0.95 MB, public domain) → open address tiles round it, nearest first, searched on this computer | 12 of 12 right (city halls and libraries from Seattle to Miami), 0.8 to 2.5 s, 2.5 to 13 MB, once 65 MB |
| France | `https://data.geopf.fr/geocodage/search?q=` (state service, no key) | exact door, 0.6 s. It always answers something: take only `type: housenumber` |
| Netherlands | `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?fq=type:adres&q=` | exact door, 0.4 to 0.5 s |
| anywhere | `40.14745, -83.0772` | the point itself |
| not usable | US Census geocoder: did not know the city hall of Powell, elsewhere 19 to 176 m off. Nominatim: forbids search while typing | |

New York writes `5 AVE`, Seattle `4TH Avenue`, Chicago `LA SALLE`, Denver leaves the post code out: `find.mjs` knows these cases, and each came from a miss. Wanted next: a town name instead of the post code (Census place table), and an index file a region so that no 65 MB are read. Grouped by post code and street with differences only, one address takes 3.0 bytes (measured over 40,044 addresses): 1.4 GB for all 475 million, some 380 MB for the United States.

### House numbers that belong to a house (*measured*)

- United States, 7,209 house-sized buildings in four towns: 5,724 have an address point inside, 1,088 one clear point beside them, 322 none. **94 % are certain**; in 1 % two houses compete, and then no number is shown.
- 55,310 numbered places abroad: 95 % lie in a building or within 8 m of its wall. In Colmar 97 % sit exactly on the wall: that is the entrance, a gift for placing doors.

### Laser scans in the United States (*measured over the whole list*)

2,287 scans, 82.4 trillion points. 93.2 % of people live inside one, 82.1 % in one flown since 2015, 60.5 % since 2018, 29.4 % since 2020. Four towns: every one of 228 houses gave readable roof faces, 80 to 90 % of roof points lie on them, density 2.9 to 18.5 points a square metre, 4 to 13 MB for 240 m.

The outlines on the list are coarse. In the Ohio square the newest listed scan (`OH_StatewideP3_5_B21`) has no point at all, so `scan_us.py` goes on to the next one until it finds at least one point a square metre.

## `street.json`, version 1

What `houses.py` writes today. Metres of the street, one decimal place more than is known.

| Field | Meaning |
|---|---|
| `made` | release of the map, middle, half side |
| `sea_level` | height of z = 0 |
| `houses[].id` | Overture id, stable between releases as a rule |
| `houses[].ring` | outline, counter-clockwise, already moved onto the scan; `moved` says by how much |
| `houses[].area ground slope points` | m², ground at the house, fall along its walls, scan points used |
| `houses[].height_on_map` | the map's height, for comparison only: 2.6 m too low in three of four towns |
| `houses[].ridge eave` | 98th and 6th percentile of the roof points over the house's ground; `eave` takes the lowest porch for the house, do not build on it |
| `houses[].faces[]` | one flat roof face: `z = a·x + b·y + c` over the house's ground, `pitch` in degrees, `faces` the compass direction it looks, `share` of the points, `hull` their outline |
| `houses[].known` | share of roof points that lie on a face |
| `houses[].numbers[]` | `number street unit at` |
| `houses[].front` | `wall` index in the ring, `turn` compass bearing, `length`, `to_road`, `street`, `by`: entrance, name or nearest |
| `trees[]` | place, height, crown radius |
| `roads[]` | line, name, kind, surface |
| `numbers_without_house[]` | kept, never drawn |
| `ground` | heights in centimetres on a 2 m grid, bare earth |

Version 2 adds, each with `from: measured | mapped | style | player` so that the game can always answer "how do you know?": `storeys`, `porch`, `garage`, `chimney`, `drive`, `walk`, `fence`, `style`, `seed`, and `scan: { name, year }`. A check refuses a file with a field that has no `from`.

## How much of the world

Per zoom 14 tile, what the game's map tiles hold today against Overture (buildings / numbers), measured:

| Place | today | Overture | | Place | today | Overture |
|---|---|---|---|---|---|---|
| Powell, Ohio | 181 / 9 | 1,021 / 1,174 | | Siena | 2,304 / 5,035 | 1,615 / 7,175 |
| Chandler, Arizona | 2,565 / 2,237 | 2,440 / 4,610 | | Krakow | 3,540 / 2,273 | 2,899 / 1,954 |
| Levittown, New York | 3,553 / 3,813 | 3,453 / 3,540 | | Tokyo, Setagaya | 16,603 / 80 | 15,635 / 948 |
| Ames, Iowa | 937 / 111 | 830 / 2,961 | | Melbourne, Melton | 151 / 2,273 | 2,308 / 2,305 |
| Mississauga | 968 / 558 | 1,078 / 22,686 | | Curitiba | 4,450 / 5,594 | 6,833 / 8,470 |
| Colmar | 3,462 / 331 | 3,186 / 2,334 | | Puebla | 3,964 / 172 | 10,523 / 8,835 |
| Freiburg | 3,906 / 2,507 | 3,259 / 2,282 | | Warwick, England | 2,298 / 975 | 2,186 / **0** |
| Utrecht | 9,584 / 15,271 | 8,422 / 13,321 | | Pune | 5,302 / 55 | 14,312 / **0** |
| Seville | 7,185 / 2,877 | 6,679 / 17,613 | | Nairobi | 3,272 / 147 | 3,999 / **0** |

Addresses by country, in millions: United States 126.2, Brazil 89.9, Mexico 30.7, Italy 26.8, France 26.1, Japan 19.6, Germany 19.3 (part of the states), Canada 16.9, Australia 15.8, Spain 15.6, Netherlands 10.0. **None: United Kingdom, India, Kenya** and most of Africa and Asia; there one drops a pin, and OpenStreetMap's own numbers (`housenumber` layer of the game's tiles) are shown where they exist.

**Four levels, and the arrival says which one it is.**

| Level | What is there | What the player gets |
|---|---|---|
| 1 Measured | scan, outline, number | true roof, height, ground, trees, number; front from the style book |
| 2 Mapped | outline, number, height by survey or floors | true place, size and number; roof from the style book |
| 3 Outlined | outline only | true place and size, no number |
| 4 Seen | the photograph only | the homes of today's game, and "Nothing is known about this street yet" |

## Licences, and what the attribution bar says

- Overture `buildings` and `transportation` are ODbL: `street.json` is a derived database. On one's own disk nothing is owed. **Before any square is given to others**, offer the derived tables under ODbL too. Code, art and pictures made from them stay ours.
- Addresses carry the licence of each register; `street-map.mjs` keeps it with every point. Seen so far: National Address Database (public domain), Alsace (Licence Ouverte 2.0). Read the licence list of a country before it is switched on.
- Bar, added by the squares in view only: `© OpenStreetMap contributors, Overture Maps Foundation`, `USGS 3DEP`, `IGN LiDAR HD`, `AHN`, `3DBAG © TU Delft`, each entered in [CREDITS.md](../../CREDITS.md) and in `lib/fly/tile-sources.js:235`.
- The Census post code table is public domain.

## Privacy

1. The typed address is personal. It is searched on this computer where that is possible. Where a state service must be asked (France, Netherlands), nothing is sent while one types: a row offers it by name, and only pressing that row sends the text ([experience.md](experience.md#the-field)). Coordinates work without it.
2. It is not written to analytics, logs, file names, error reports or the journal of visits. Squares are named by tile, not by address.
3. No residents' names, owners, prices or sale photos, from any source, ever.
4. "Hide my house": a small list of outlines that are drawn as a plain, closed house without number. In the prototype a local file, before a release a public address to write to.
5. No picture, file or test in this public repository shows the number of a real private house. Tests use the two squares above by their middle, which is a street, and public buildings.

## Traps

- Overture keeps only the **last two monthly releases**. The release is written in one place, and the store keeps what it has. Tried release: `2026-12-16.0`; hosts `overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/<release>/`. Maximum zoom 14, `base` 13.
- A house on a tile border is cut in both tiles: the larger part is kept today, joining them is better.
- One tile unit is about 0.45 m in Ohio: the outlines are no finer than that. The scan is.
- A scan is years old. A house built since has an outline and no points; a house torn down has points and no outline. Both exist in any growing suburb. Show the first at level 2, never the second. The game says the year.
- IGN's pictures are in Lambert 93, turned against north by up to a few degrees: `scan_fr.py` turns them back. AHN is EPSG:28992.
- England's open scan service answered "too many requests" after a few calls: one at a time, and keep what came.
- `usgs.entwine.io` turns away Python's default client name (403, error 1010); the identical list lies in the project's own GitHub repository, and `scan_us.py` takes it from there. The points themselves come from Amazon's public bucket without trouble.
- Downloads are untrusted: check sizes and magic numbers, run Python with `-I`, never from the folder with the downloads.
- The photograph is not always from the year of the scan, and it leans: roofs in it lie beside their outlines by up to some metres in tall towns. Colours are read in the middle of a roof face only.

## Later

Python is for the prototype and for the owner's own computer. The program for others needs the same steps in JavaScript or WebAssembly: `copc` 0.0.9 (MIT) and `laz-perf` 0.0.7 (Apache 2.0) read the scans, the plane search is 25 lines, both fit in a worker. SURVEY keeps the Python version as the yardstick and compares house by house: same faces, ridge within 5 cm.
