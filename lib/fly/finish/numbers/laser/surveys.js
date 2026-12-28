/**
 * Which laser surveys may know a place. The open index of all 2,300 (their outlines) weighs 2.5 MB; ours is cut into regions of 470 km, a few KB each, and says of
 * every survey only which squares of 2 km it touches: public/finish/numbers/surveys/<region>.json, made by scripts/finish/roof-surveys.mjs.
 *
 * A region: { surveys: [[name, year, x, y, rows, feet]] }, the newest first. x, y: the first square, as map tiles of zoom 14 are counted. rows: from there to the south one
 * after the other, each "gap length gap length", for a survey may have holes. feet: 1 where its heights are
 * told in feet (the index of the shelf calls all of them metres).
 */
const N = 2 ** 14, SQUARE = (2 * Math.PI * 6378137) / N, square = (v) => Math.floor(v / SQUARE + N / 2);
/** All regions there are, as the script has found them: elsewhere nobody needs to ask. */
const REGIONS = new Set('1-17 2-15 2-16 2-17 2-18 3-13 3-14 3-16 3-17 3-18 3-19 3-28 4-13 4-14 4-16 4-17 4-18 4-19 4-28 5-14 5-15 5-16 5-17 5-18 6-14 6-15 6-16 6-17 6-18 7-18 7-19 8-19 8-20 9-22 9-23 9-24 10-21 10-22 10-23 10-24 10-25 11-21 11-22 11-23 11-24 11-25 11-26 12-21 12-22 12-23 12-24 12-25 12-26 13-21 13-22 13-23 13-24 13-25 13-26 14-21 14-22 14-23 14-24 14-25 14-26 14-27 15-21 15-22 15-23 15-24 15-25 15-26 16-22 16-23 16-24 16-25 16-26 17-22 17-23 17-24 17-25 17-26 17-27 18-23 18-24 18-25 19-22 19-23 19-24 19-28 20-23 20-28 57-28 57-29'.split(' '));

/** The region of a place of the scene, or null where nobody has flown. */
export function regionOf(x, z) { const id = `${square(x) >> 8}-${square(z) >> 8}`; return REGIONS.has(id) ? id : null; }

/** The surveys over a place, { name, year, metre: true metres of one of its metres of height }. Whoever is named has not promised to have a point there: outlines are coarse, and a scan has gaps. */
export function surveysAt({ surveys }, x, z) {
  const X = square(x), Y = square(z);
  return surveys.filter(([, , x0, y0, rows]) => {
    let at = x0, inside = false; for (const n of (Y >= y0 && rows.split(',')[Y - y0]?.split(' ')) || []) { at += +n; if (X < at) return inside; inside = !inside; }
    return false;
  }).map(([name, year, , , , feet]) => ({ name, year, metre: feet ? 0.3048006 : 1 }));
}
