/**
 * What stands where on a detailed tile, as rasters a wall can ask in a few reads:
 * the building on the ground at a point, whether anything rises above a roof,
 * and the nearest street. Scratch memory is kept between tiles.
 */
const FINE = 2048, COARSE = 1024; // about 0.9 and 1.8 m at 40 degrees north
let ground = null, above = null, streets = null;
const STREET = ['', 'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'pedestrian'];

/** Paints polygons into a square raster of the tile. */
let xs = new Float64Array(256); // where a row crosses the outlines; a list sorted anew for every row was a sixth of all that a tile over Cairo asks of the memory
export function fill(cells, size, extent, polys, value) {
  const s = size / extent, clamp = (v) => (v < 0 ? 0 : v > size ? size : v);
  for (const { outer, holes } of polys) {
    let lo = Infinity, hi = -Infinity;
    for (const p of outer) { if (p.y < lo) lo = p.y; if (p.y > hi) hi = p.y; }
    for (let j = clamp(Math.floor(lo * s)), end = clamp(Math.ceil(hi * s)); j < end; j++) {
      const y = (j + 0.5) / s;
      let n = 0;
      for (let h = -1; h < holes.length; h++) {
        const r = h < 0 ? outer : holes[h];
        for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[k].y > y) !== (r[i].y > y)) {
          const x = r[k].x + ((y - r[k].y) * (r[i].x - r[k].x)) / (r[i].y - r[k].y);
          if (n === xs.length) { const more = new Float64Array(2 * n); more.set(xs); xs = more; }
          let q = n++;
          for (; q > 0 && xs[q - 1] > x; q--) xs[q] = xs[q - 1]; // straight to its place: they are few
          xs[q] = x;
        }
      }
      for (let i = 0; i + 1 < n; i += 2) cells.fill(value, j * size + clamp(Math.ceil(xs[i] * s - 0.5)), j * size + Math.max(clamp(Math.ceil(xs[i] * s - 0.5)), clamp(Math.ceil(xs[i + 1] * s - 0.5))));
    }
  }
}

/** Lines of the map's streets, two cells wide; the busier class wins. */
function paintStreets(layer, extent) {
  streets.fill(0);
  if (!layer) return;
  const s = COARSE / layer.extent;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), code = STREET.indexOf(f.properties.class);
    if (f.type !== 2 || code < 1 || f.properties.brunnel === 'tunnel') continue;
    for (const line of f.loadGeometry()) for (let k = 1; k < line.length; k++) {
      const a = line[k - 1], b = line[k], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * s));
      for (let t = 0; t <= n; t++) {
        const x = Math.floor((a.x + ((b.x - a.x) * t) / n) * s), y = Math.floor((a.y + ((b.y - a.y) * t) / n) * s);
        if (x < 0 || y < 0 || x + 1 >= COARSE || y + 1 >= COARSE) continue;
        for (const c of [y * COARSE + x, y * COARSE + x + 1, (y + 1) * COARSE + x, (y + 1) * COARSE + x + 1]) if (!streets[c] || code < streets[c]) streets[c] = code;
      }
    }
  }
}

/**
 * items   the tile's buildings with `h` and `elevated`
 * Returns { at(x, y): index into items + 1 of the tallest building standing there on the ground, or 0,
 *           highest(x, y): the same with parts that stand on others, top(x, y): its height in metres,
 *           street(x, y): class name of a street there or '' }
 * with x, y in tile units.
 */
export function tileFields(items, extent, transportation) {
  ground ??= new Uint16Array(FINE * FINE); above ??= new Uint16Array(COARSE * COARSE); streets ??= new Uint8Array(COARSE * COARSE);
  ground.fill(0);
  above.fill(0);
  const order = items.map((_, i) => i).sort((a, b) => items[a].h - items[b].h); // the tallest is painted last
  for (const i of order) {
    if (!items[i].elevated) fill(ground, FINE, extent, items[i].polys, i + 1);
    fill(above, COARSE, extent, items[i].polys, i + 1);
  }
  paintStreets(transportation, extent);
  const f = FINE / extent, c = COARSE / extent;
  const cell = (cells, size, s, x, y) => { const i = Math.floor(x * s), j = Math.floor(y * s); return i < 0 || j < 0 || i >= size || j >= size ? 0 : cells[j * size + i]; };
  const highest = (x, y) => cell(above, COARSE, c, x, y);
  return {
    at: (x, y) => cell(ground, FINE, f, x, y),
    highest,
    top: (x, y) => { const i = highest(x, y); return i ? items[i - 1].h : 0; },
    street: (x, y) => STREET[cell(streets, COARSE, c, x, y)],
  };
}
