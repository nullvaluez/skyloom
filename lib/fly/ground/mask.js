/**
 * ONE WORLD GROUND contract (FLY_ONE_WORLD.md 4.2): the per-tile ground mask
 * (worker-safe, pure: no three, no flags, no window).
 *
 * One RGBA8 texture per terrain tile, `size` x `size` texels (256 near, 64 far),
 * built from the OpenFreeMap (OpenMapTiles schema) vector tile that covers it:
 *
 *   R  water coverage 0..255 (4 x 4 supersampled polygons and river lines)
 *   G  water kind * 64 + shore distance: kind 0 land, 1 ocean, 2 lake, 3 river;
 *      the low 6 bits are the distance to the water / land boundary on the
 *      texel's own side, in GROUND.mask.shoreStepM metre steps (0..63)
 *   B  ground class (low nibble, GROUND_CLASS) + polygon seed (high nibble)
 *   A  polygon direction: the angle of the polygon's longest outer side,
 *      0..pi -> 0..255 (field rows, block grain); on paved texels stamped from
 *      a road line, the road class index instead (ROAD_CLASS below)
 *
 * Texel rows are stored SOUTH first (row 0 = the tile's south edge), so the
 * GPU samples it with the tile uv (u east, v north) and no flip.
 *
 *   import { buildTileMask, groundClassAt } from '@/lib/fly/ground/mask';
 *   const m = await buildTileMask({ z, x, y, size }, { fetchBytes });
 *   groundClassAt(m, u, v);      // u east, v SOUTH, 0..1 (the height sampler's convention)
 *
 * Where the vector host has no tile (open ocean), texels whose DEM height is
 * at or below GROUND.mask.seaLevelM are ocean (the `heightAt(u, v)` option).
 *
 * The coast follows the photo (lib/fly/ground/coast.js): where the tile is fine
 * enough (a band of 2 texels or more) and holds both water and land, the
 * water's edge near the polygon line moves to where the tile's own photo shows
 * water (`photo` { rgba, size }, the imagery tile at the same z / x / y, rows
 * north first). Lakes beside the sea are sea (harbours). The pad beyond the tile
 * keeps the polygons; the shore distance is measured after the fit.
 */
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { GROUND, maskSizeFor } from './config.js';
import { GROUND_CLASS } from './index.js';
import { coastBand, COAST, fitCoast, harbours } from './coast.js';

export const WATER_KIND = Object.freeze({ land: 0, ocean: 1, lake: 2, river: 3 });

/** Road class index stored in A on road-stamped paved texels. */
export const ROAD_CLASS = Object.freeze({
  motorway: 1, trunk: 2, primary: 3, secondary: 4, tertiary: 5, minor: 6, service: 7, track: 8, path: 9,
  rail: 10, transit: 11, raceway: 12, busway: 13, bus_guideway: 13, runway: 14, taxiway: 15,
});

const C = GROUND_CLASS;
const LANDUSE_DEVELOPED = new Set([
  'residential', 'suburb', 'neighbourhood', 'quarter', 'commercial', 'retail', 'industrial', 'railway', 'garages',
  'hospital', 'school', 'university', 'college', 'kindergarten', 'library', 'bus_station', 'military', 'theme_park',
]);
const LANDUSE_OPEN = new Set(['pitch', 'playground', 'track', 'stadium']);

/** OMT landcover (class, subclass) -> ground class. */
function landcoverClass(cls, sub) {
  if (sub === 'scrub' || sub === 'heath') return C.scrub;
  switch (cls) {
    case 'wood': return C.wood;
    case 'grass': return C.grass;
    case 'farmland': return C.farm;
    case 'wetland': return C.wet;
    case 'rock': return C.rock;
    case 'sand': return C.bare;
    case 'ice': return C.snow;
    default: return -1;
  }
}

/** Landcover stamp order (later wins): grass, farm, wet, scrub, wood, bare, rock, snow. */
const LANDCOVER_ORDER = [C.grass, C.farm, C.wet, C.scrub, C.wood, C.bare, C.rock, C.snow];

function waterKind(cls) {
  if (cls === 'ocean' || cls === 'dock') return WATER_KIND.ocean;
  if (cls === 'river') return WATER_KIND.river;
  return WATER_KIND.lake;
}

const WATERWAY_WIDTH_M = { river: 14, canal: 10 };

// ── TileJSON (per realm; the template is dataset-versioned) ─────────────────
let tileJsonP = null;
async function vectorTemplate(url, timeoutMs) {
  if (!tileJsonP) {
    tileJsonP = (async () => {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal: ctl?.signal });
        if (!res.ok) throw new Error(`tilejson http-${res.status}`);
        const j = await res.json();
        const tpl = j?.tiles?.[0];
        if (!tpl) throw new Error('tilejson: no tiles');
        return { template: tpl, maxzoom: Number.isFinite(j.maxzoom) ? j.maxzoom : GROUND.mask.vectorMaxZ };
      } finally {
        if (t) clearTimeout(t);
      }
    })();
    tileJsonP.catch(() => {
      tileJsonP = null;
    });
  }
  return tileJsonP;
}

// ── Decoded vector tiles (per realm LRU: the z15+ masks of one z14 tile share it) ──
const decoded = new Map();
function vectorLayers(url, fetchBytes, vcfg) {
  let p = decoded.get(url);
  if (p) {
    decoded.delete(url);
    decoded.set(url, p);
    return p;
  }
  p = Promise.resolve(fetchBytes(url, { cacheName: vcfg.cacheName ?? GROUND.mask.cacheName, timeoutMs: vcfg.timeoutMs ?? 20000 }))
    .then((buf) => (buf && buf.byteLength ? new VectorTile(new PbfReader(new Uint8Array(buf))).layers : null));
  p.catch(() => decoded.delete(url));
  decoded.set(url, p);
  while (decoded.size > GROUND.mask.vectorLru) decoded.delete(decoded.keys().next().value);
  return p;
}

// ── Integer hash (seed nibble) ───────────────────────────────────────────────
function hash2(a, b) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * The rasteriser's window: the terrain tile plus `pad` texels on each side
 * where the vector tile (with its 64-unit buffer) has data.
 */
function makeWindow(z, x, y, size, vz, extent) {
  const s = 2 ** (z - vz);
  const vx = Math.floor(x / s), vy = Math.floor(y / s);
  const span = extent / s;
  const ox = (x - vx * s) * span, oy = (y - vy * s) * span;
  const tu = span / size; // vector units per texel
  const buf = 64;
  return { vx, vy, ox, oy, tu, span, buf, extent };
}

/** Even-odd scanline fill of polygon rings into `out` (W x W at S sub-samples per texel). */
function fillRings(rings, win, W, S, pad, plot) {
  // texel coords of the padded window: X = (vx - (ox - pad*tu)) / tu
  const x0 = win.ox - pad * win.tu, y0 = win.oy - pad * win.tu, k = S / win.tu;
  const rowsN = W * S;
  const rows = new Map();
  for (const ring of rings) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const ay = (a.y - y0) * k, by = (b.y - y0) * k;
      if (ay === by) continue;
      const ax = (a.x - x0) * k, bx = (b.x - x0) * k;
      const lo = Math.min(ay, by), hi = Math.max(ay, by);
      let r0 = Math.ceil(lo - 0.5), r1 = Math.ceil(hi - 0.5) - 1;
      if (r0 < 0) r0 = 0;
      if (r1 > rowsN - 1) r1 = rowsN - 1;
      for (let r = r0; r <= r1; r++) {
        const yc = r + 0.5;
        const xc = ax + ((yc - ay) * (bx - ax)) / (by - ay);
        let list = rows.get(r);
        if (!list) rows.set(r, (list = []));
        list.push(xc);
      }
    }
  }
  const colsN = W * S;
  for (const [r, list] of rows) {
    if (list.length < 2) continue;
    list.sort((p, q) => p - q);
    for (let i = 0; i + 1 < list.length; i += 2) {
      let c0 = Math.ceil(list[i] - 0.5), c1 = Math.ceil(list[i + 1] - 0.5) - 1;
      if (c0 < 0) c0 = 0;
      if (c1 > colsN - 1) c1 = colsN - 1;
      if (c1 >= c0) plot(r, c0, c1);
    }
  }
}

/** Stamp a polyline of half-width `hw` (texel units of the S grid) with plot(r, c). */
function strokeLine(line, win, W, S, pad, hw, plot) {
  const x0 = win.ox - pad * win.tu, y0 = win.oy - pad * win.tu, k = S / win.tu;
  const N = W * S;
  for (let i = 0; i + 1 < line.length; i++) {
    const ax = (line[i].x - x0) * k - 0.5, ay = (line[i].y - y0) * k - 0.5;
    const bx = (line[i + 1].x - x0) * k - 0.5, by = (line[i + 1].y - y0) * k - 0.5;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const c0 = Math.max(0, Math.floor(Math.min(ax, bx) - hw)), c1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx) + hw));
    const r0 = Math.max(0, Math.floor(Math.min(ay, by) - hw)), r1 = Math.min(N - 1, Math.ceil(Math.max(ay, by) + hw));
    const hw2 = hw * hw;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        let t = L2 > 0 ? ((c - ax) * dx + (r - ay) * dy) / L2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + t * dx - c, ey = ay + t * dy - r;
        if (ex * ex + ey * ey <= hw2) plot(r, c);
      }
    }
  }
}

function longestSideAngle(ring) {
  let best = -1, ang = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const dx = ring[i + 1].x - ring[i].x, dy = ring[i + 1].y - ring[i].y;
    const l = dx * dx + dy * dy;
    if (l > best) {
      best = l;
      ang = Math.atan2(-dy, dx); // y down in MVT -> north-positive angle
    }
  }
  if (ang < 0) ang += Math.PI;
  if (ang >= Math.PI) ang -= Math.PI;
  return Math.min(255, Math.round((ang / Math.PI) * 255));
}

/** Two-pass 3-4 chamfer distance (texel thirds) to the nearest `target` texel. */
function chamfer(target, W) {
  const INF = 1e9;
  const d = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) d[i] = target[i] ? 0 : INF;
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const o = j * W + i;
      let v = d[o];
      if (v === 0) continue;
      if (i > 0) v = Math.min(v, d[o - 1] + 3);
      if (j > 0) {
        v = Math.min(v, d[o - W] + 3);
        if (i > 0) v = Math.min(v, d[o - W - 1] + 4);
        if (i < W - 1) v = Math.min(v, d[o - W + 1] + 4);
      }
      d[o] = v;
    }
  }
  for (let j = W - 1; j >= 0; j--) {
    for (let i = W - 1; i >= 0; i--) {
      const o = j * W + i;
      let v = d[o];
      if (v === 0) continue;
      if (i < W - 1) v = Math.min(v, d[o + 1] + 3);
      if (j < W - 1) {
        v = Math.min(v, d[o + W] + 3);
        if (i < W - 1) v = Math.min(v, d[o + W + 1] + 4);
        if (i > 0) v = Math.min(v, d[o + W - 1] + 4);
      }
      d[o] = v;
    }
  }
  return d;
}

/** Tile width in metres at the tile's centre latitude. */
function tileWidthM(z, y) {
  const n = 2 ** z;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  return (40075016.68557849 / n) * Math.cos(lat);
}

/** Texels of pad that hold the whole shore distance range; never more than MASK_PAD_MAX. */
const MASK_PAD_MAX = 72; // the 63 m range down to z17 (0.9 m texels)
function maskPadWant(z, y, size) {
  return Math.min(MASK_PAD_MAX, Math.ceil((63 * GROUND.mask.shoreStepM) / (tileWidthM(z, y) / size)) + 1);
}
/** Texels of vector data (tile plus its buffer) beyond each edge of the terrain tile. */
function maskSideRoom(win) {
  return {
    w: (win.ox + win.buf) / win.tu,
    n: (win.oy + win.buf) / win.tu,
    e: (win.extent + win.buf - (win.ox + win.span)) / win.tu,
    s: (win.extent + win.buf - (win.oy + win.span)) / win.tu,
  };
}

/**
 * Rasterise the mask from decoded vector layers. Pure and synchronous (the
 * gate feeds it fixture tiles). `layers` is a @mapbox/vector-tile layers map or
 * null (no vector tile: ocean below seaLevelM via heightAt).
 */
export function rasterizeMask(opts) {
  return finishMask(rasterizeWater(opts), opts.photo || null);
}

/** Stage 1: polygons and lines into the padded window (coverage, kind, class, seed, direction). */
function rasterizeWater({ z, x, y, size, vz, layers, heightAt = null, around = null }) {
  const extent = (layers && Object.values(layers)[0]?.extent) || 4096;
  const win = makeWindow(z, x, y, size, vz, extent);
  const texelM = tileWidthM(z, y) / size;
  const S = Math.max(1, GROUND.mask.supersample | 0);
  // Pad: enough texels for the shore distance range, limited to what the vector
  // tile covers on each side unless the neighbour vector tile on that side is
  // here (`around`: [{ dx, dy, layers }], water only).
  const want = maskPadWant(z, y, size);
  const has = (dx, dy) => !!around?.some((n) => n.dx === dx && n.dy === dy && n.layers);
  const sideRoom = maskSideRoom(win);
  const room = Math.floor(Math.min(
    has(-1, 0) ? Infinity : sideRoom.w, has(0, -1) ? Infinity : sideRoom.n,
    has(1, 0) ? Infinity : sideRoom.e, has(0, 1) ? Infinity : sideRoom.s,
  ));
  const pad = Math.max(0, Math.min(want, room, MASK_PAD_MAX));
  const W = size + 2 * pad;
  const NS = W * S;
  const sub = new Uint8Array(NS * NS); // water kind per sub-sample (0 = none)
  const cls = new Uint8Array(W * W); // ground class
  const seed = new Uint8Array(W * W);
  const dir = new Uint8Array(W * W);
  const stats = { pad, features: 0, water: 0, roads: 0, texelM };

  const subPlot = (kind) => (r, c0, c1) => {
    const o = r * NS;
    sub.fill(kind, o + c0, o + c1 + 1);
  };
  const subDot = (kind) => (r, c) => {
    sub[r * NS + c] = kind;
  };
  const stampPoly = (feature, rings, klass) => {
    const sd = (hash2(rings[0][0].x, rings[0][0].y) >>> 28) << 4;
    const a = longestSideAngle(rings[0]);
    fillRings(rings, win, W, 1, pad, (r, c0, c1) => {
      const o = r * W;
      cls.fill(klass, o + c0, o + c1 + 1);
      seed.fill(sd, o + c0, o + c1 + 1);
      dir.fill(a, o + c0, o + c1 + 1);
    });
    stats.features++;
  };

  const L = layers || {};
  const each = (name, fn) => {
    const layer = L[name];
    if (!layer) return;
    for (let i = 0; i < layer.length; i++) fn(layer.feature(i));
  };

  // Water polygons (ocean, then lakes, then rivers: later wins).
  if (layers) {
    const water = [[], [], [], []];
    each('water', (f) => {
      if (f.type !== 3) return;
      const k = waterKind(f.properties.class);
      water[k].push(f.loadGeometry());
    });
    // The neighbours' water in the pad (their coordinates shifted by one extent).
    for (const nb of around || []) {
      const lw = nb.layers?.water;
      if (!lw) continue;
      const nwin = { ...win, ox: win.ox - nb.dx * win.extent, oy: win.oy - nb.dy * win.extent };
      for (let i = 0; i < lw.length; i++) {
        const f = lw.feature(i);
        if (f.type !== 3) continue;
        water[waterKind(f.properties.class)].push({ rings: f.loadGeometry(), win: nwin });
      }
      stats.neighbours = (stats.neighbours || 0) + 1;
    }
    for (const k of [WATER_KIND.ocean, WATER_KIND.lake, WATER_KIND.river]) {
      for (const g of water[k]) {
        if (Array.isArray(g)) fillRings(g, win, W, S, pad, subPlot(k));
        else fillRings(g.rings, g.win, W, S, pad, subPlot(k));
      }
      stats.water += water[k].length;
    }
    // River and canal lines.
    const strokeWaterways = (lyr, w) => {
      if (!lyr) return;
      for (let i = 0; i < lyr.length; i++) {
        const f = lyr.feature(i);
        if (f.type !== 2 || f.properties.brunnel === 'tunnel') continue; // a culvert is not open water
        const wm = WATERWAY_WIDTH_M[f.properties.class];
        if (!wm) continue;
        const hw = (wm / 2 / texelM) * S;
        if (hw < 0.5) continue;
        for (const line of f.loadGeometry()) strokeLine(line, w, W, S, pad, hw, subDot(WATER_KIND.river));
      }
    };
    strokeWaterways(L.waterway, win);
    for (const nb of around || []) {
      if (nb.layers?.waterway) strokeWaterways(nb.layers.waterway, { ...win, ox: win.ox - nb.dx * win.extent, oy: win.oy - nb.dy * win.extent });
    }

    // Ground classes: developed land use first, landcover over it, open land use, then aeroways and roads.
    each('landuse', (f) => {
      if (f.type === 3 && LANDUSE_DEVELOPED.has(f.properties.class)) stampPoly(f, f.loadGeometry(), C.developed);
    });
    const covers = new Map(LANDCOVER_ORDER.map((k) => [k, []]));
    each('landcover', (f) => {
      if (f.type !== 3) return;
      const k = landcoverClass(f.properties.class, f.properties.subclass);
      if (k >= 0) covers.get(k).push(f);
    });
    for (const k of LANDCOVER_ORDER) for (const f of covers.get(k)) stampPoly(f, f.loadGeometry(), k);
    each('landuse', (f) => {
      if (f.type !== 3) return;
      const c = f.properties.class;
      if (LANDUSE_OPEN.has(c)) stampPoly(f, f.loadGeometry(), C.pitch);
      else if (c === 'quarry') stampPoly(f, f.loadGeometry(), C.bare);
    });
    each('aeroway', (f) => {
      if (f.type === 3) {
        const c = f.properties.class;
        stampPoly(f, f.loadGeometry(), c === 'aerodrome' || c === 'heliport' ? C.grass : C.paved);
      } else if (f.type === 2) {
        const c = f.properties.class;
        const wm = GROUND.mask.aerowayWidthM[c];
        if (!wm) return;
        const hw = Math.max(wm / 2 / texelM, 0.71);
        const code = ROAD_CLASS[c] ?? 0;
        for (const line of f.loadGeometry()) strokeLine(line, win, W, 1, pad, hw, (r, cc) => {
          const o = r * W + cc;
          cls[o] = C.paved;
          dir[o] = code;
        });
      }
    });
    each('transportation', (f) => {
      if (f.type !== 2) return;
      const c = f.properties.class;
      const wm = GROUND.mask.roadWidthM[c];
      if (!wm) return;
      if (f.properties.brunnel === 'tunnel') return;
      const hwM = wm / 2 + 0.5;
      if (hwM < 0.35 * texelM) return;
      const hw = Math.max(hwM / texelM, 0.71);
      const code = ROAD_CLASS[c] ?? 0;
      stats.roads++;
      for (const line of f.loadGeometry()) strokeLine(line, win, W, 1, pad, hw, (r, cc) => {
        const o = r * W + cc;
        cls[o] = C.paved;
        dir[o] = code;
      });
    });
  }

  // Per-texel water coverage and kind.
  const cov = new Uint8Array(W * W);
  const kind = new Uint8Array(W * W);
  const S2 = S * S;
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      let n = 0, kmax = 0;
      for (let b = 0; b < S; b++) {
        const o = (j * S + b) * NS + i * S;
        for (let a = 0; a < S; a++) {
          const k = sub[o + a];
          if (k) {
            n++;
            if (k > kmax) kmax = k;
          }
        }
      }
      cov[j * W + i] = Math.round((n / S2) * 255);
      kind[j * W + i] = kmax;
    }
  }
  if (!layers && heightAt) {
    // No vector tile (open ocean): water where the DEM is at sea level.
    for (let j = 0; j < W; j++) {
      for (let i = 0; i < W; i++) {
        const u = (i - pad + 0.5) / size, v = (j - pad + 0.5) / size;
        if (heightAt(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))) <= GROUND.mask.seaLevelM) {
          cov[j * W + i] = 255;
          kind[j * W + i] = WATER_KIND.ocean;
        }
      }
    }
  }

  return { z, x, y, size, W, pad, texelM, cov, kind, cls, seed, dir, stats };
}

/**
 * Whether the coast fit could move this mask's line (so the photo is worth
 * fetching): the band is 2 texels or more and the tile holds enough sea and
 * enough land to train on.
 */
export function maskWantsPhoto(st) {
  if (coastBand(st.texelM) < 2) return false;
  const { W, pad, size, cov, kind } = st;
  let sea = 0, land = 0;
  for (let j = pad; j < pad + size; j++) {
    for (let i = pad; i < pad + size; i++) {
      const o = j * W + i;
      if (cov[o] > 127) {
        if (kind[o] !== WATER_KIND.river) sea++;
      } else land++;
    }
  }
  return sea >= COAST.MIN_SAMPLES && land >= COAST.MIN_SAMPLES;
}

/** Stage 2: harbours, the coast fit on the tile's own texels, shore distance, packing. */
function finishMask(st, photo) {
  const { z, x, y, size, W, pad, texelM, cov, kind, cls, seed, dir, stats } = st;
  harbours(kind, W);
  stats.coast = 'off';
  stats.coastMoved = 0;
  if (photo && photo.rgba && photo.size > 0) {
    const ic = new Uint8Array(size * size), ik = new Uint8Array(size * size);
    for (let j = 0; j < size; j++) {
      ic.set(cov.subarray((j + pad) * W + pad, (j + pad) * W + pad + size), j * size);
      ik.set(kind.subarray((j + pad) * W + pad, (j + pad) * W + pad + size), j * size);
    }
    const r = fitCoast(ic, ik, size, photo.rgba, photo.size, texelM);
    stats.coast = r.reason;
    stats.coastMoved = r.moved;
    if (r.reason === 'fit') {
      for (let j = 0; j < size; j++) {
        cov.set(ic.subarray(j * size, (j + 1) * size), (j + pad) * W + pad);
        kind.set(ik.subarray(j * size, (j + 1) * size), (j + pad) * W + pad);
      }
    }
  }

  // Shore distance on both sides of the water / land boundary.
  const wet = new Uint8Array(W * W), dry = new Uint8Array(W * W);
  let anyWet = false, anyDry = false;
  for (let o = 0; o < W * W; o++) {
    if (cov[o] >= 128) {
      wet[o] = 1;
      anyWet = true;
    } else {
      dry[o] = 1;
      anyDry = true;
    }
  }
  const toDry = anyWet && anyDry ? chamfer(dry, W) : null; // for wet texels: distance to land
  const toWet = anyWet && anyDry ? chamfer(wet, W) : null; // for dry texels: distance to water
  const step = GROUND.mask.shoreStepM;

  const rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    const row = size - 1 - j; // south first
    for (let i = 0; i < size; i++) {
      const o = (j + pad) * W + (i + pad);
      const t = (row * size + i) * 4;
      const isWet = cov[o] >= 128;
      let dist = 63;
      const d = isWet ? toDry : toWet;
      if (d) {
        const m = (d[o] / 3 - 0.5) * texelM;
        dist = Math.max(0, Math.min(63, Math.round(m / step)));
      }
      const k = cov[o] > 0 ? kind[o] || WATER_KIND.lake : WATER_KIND.land;
      rgba[t] = cov[o];
      rgba[t + 1] = (k << 6) | dist;
      rgba[t + 2] = (cls[o] & 15) | seed[o];
      rgba[t + 3] = dir[o];
    }
  }
  return { z, x, y, size, rgba, stats };
}

/**
 * Build one tile's mask (worker). payload { z, x, y, size, vector: { tileJson, cacheName, timeoutMs } }.
 * deps { fetchBytes(url, { cacheName, timeoutMs }), heightAt?: async (z,x,y) => (u,v) => metres,
 *        photoAt?: async (z,x,y) => { rgba, size } | null (the coast fit's photo) }.
 */
export async function buildTileMask(p, { fetchBytes, heightAt = null, photoAt = null } = {}) {
  const { z, x, y } = p;
  const size = p.size || maskSizeFor(z);
  const vcfg = p.vector || {};
  const { template, maxzoom } = await vectorTemplate(vcfg.tileJson || GROUND.mask.tileJson, vcfg.timeoutMs ?? 20000);
  const vz = Math.min(z, maxzoom, GROUND.mask.vectorMaxZ);
  const s = 2 ** (z - vz);
  const vx = Math.floor(x / s), vy = Math.floor(y / s);
  const url = template.replace('{z}', vz).replace('{x}', vx).replace('{y}', vy);
  const layers = await vectorLayers(url, fetchBytes, vcfg);
  const h = !layers && heightAt ? await heightAt(z, x, y) : null;
  // Neighbour vector tiles on the sides where this tile's own data (tile plus
  // buffer) does not reach the shore distance range: without them two masks on
  // either side of a vector tile edge disagree on the distance to the shore.
  let around = null;
  if (layers) {
    const extent = Object.values(layers)[0]?.extent || 4096;
    const want = maskPadWant(z, y, size);
    const r = maskSideRoom(makeWindow(z, x, y, size, vz, extent));
    const need = { w: r.w < want, n: r.n < want, e: r.e < want, s: r.s < want };
    const cells = [];
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        if (!dx && !dy) continue;
        const okX = dx === 0 || (dx < 0 ? need.w : need.e);
        const okY = dy === 0 || (dy < 0 ? need.n : need.s);
        if (!okX || !okY) continue;
        const ny = vy + dy, n = 2 ** vz;
        if (ny < 0 || ny >= n) continue;
        const nx = (((vx + dx) % n) + n) % n;
        cells.push({ dx, dy, url: template.replace('{z}', vz).replace('{x}', nx).replace('{y}', ny) });
      }
    }
    if (cells.length) {
      around = await Promise.all(cells.map((c) => vectorLayers(c.url, fetchBytes, vcfg).then((l) => ({ dx: c.dx, dy: c.dy, layers: l }), () => ({ dx: c.dx, dy: c.dy, layers: null }))));
    }
  }
  const st = rasterizeWater({ z, x, y, size, vz, layers, heightAt: h, around });
  const want = !!photoAt && maskWantsPhoto(st);
  let photo = null;
  if (want) {
    try {
      photo = await photoAt(z, x, y);
    } catch {
      photo = null; // no photo: the polygons stand
    }
  }
  const m = finishMask(st, photo);
  if (want && !photo) m.stats.coast = 'no-photo';
  return m;
}

/** The ground class at tile fraction (u east, v SOUTH, 0..1) of a built mask. */
export function groundClassAt(mask, u, v) {
  const n = mask.size;
  const i = Math.max(0, Math.min(n - 1, Math.floor(u * n)));
  const j = Math.max(0, Math.min(n - 1, Math.floor(v * n)));
  return mask.rgba[((n - 1 - j) * n + i) * 4 + 2] & 15;
}

/** Water coverage 0..1 at tile fraction (u east, v south). */
export function waterAt(mask, u, v) {
  const n = mask.size;
  const i = Math.max(0, Math.min(n - 1, Math.floor(u * n)));
  const j = Math.max(0, Math.min(n - 1, Math.floor(v * n)));
  return mask.rgba[((n - 1 - j) * n + i) * 4] / 255;
}
