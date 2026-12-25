import { hash, railChains } from '../land/streets.js';
import { HALLS_ON, takenHalls } from './halls-taken.js';
import { buildHalls } from './halls.js';
import { readFields } from './fields.js';
import { readGolf } from './golf.js';
import { layOut } from './lots.js';
import { paintHomes } from './paint.js';
import { GLOW, HOMES_A_LINE, WORDS, writeRow } from './row.js';
import { SIDE, each, findRoofs, findBlocks, readGround } from './roofs.js';
import { readSite, turningCircles } from './site.js';
import { byRule, usualRoof } from './rule.js';
import { measureStreets } from './street.js';
import { FORM, encodeTrees } from '../nature/guests.js';
import { LAMP_KIND, candlesOf, lampsOf } from './lamps.js';
import { findPools, thingsOf } from './props.js';
import { garlandsInto } from './garland-kinds.js';
import { clearSquare, dressStreets, findSquares } from './square.js';
import { dress, festive } from './styles.js';
import { readUses, seedOf } from './uses.js';
import { findPaving, packPaving } from './paving.js';
import { OPEN, lawnOf, yardOf } from './yard.js';
import { lightZoo } from './zoo.js';
import { landmarkTakes } from '../landmarks/outlines.js';
import { amongTowers } from './taken.js';

/** Pixels the square reaches past the tile, so that a roof on the edge is seen whole by both tiles; the one its middle lies in keeps it. */
export const PAD = 32;

/** A vector tile with what its neighbours hold near it: vts[(dy + 1) * 3 + dx + 1], the tile itself in the middle, moved into the padded square. */
export function joinTiles(vts) {
  const layers = {}, by = (PAD / SIDE) * 4096, far = 160;
  vts.forEach((vt, k) => {
    const dx = ((k % 3) - 1) * 4096 + by, dy = (Math.floor(k / 3) - 1) * 4096 + by, own = k === 4;
    for (const name of ['transportation', 'building', 'landuse', 'landcover', 'water', 'aeroway', 'poi']) {
      const l = vt?.layers[name], out = (layers[name] ??= []);
      for (let i = 0; i < (l?.length ?? 0); i++) {
        const f = l.feature(i);
        if (!own) { const [x0, y0, x1, y1] = f.bbox(); if (x1 + dx < -far || y1 + dy < -far || x0 + dx > 4096 + far || y0 + dy > 4096 + far) continue; }
        out.push({ type: f.type, properties: f.properties, loadGeometry: () => f.loadGeometry().map((r) => r.map((p) => ({ x: p.x + dx, y: p.y + dy }))) });
      }
    }
  });
  return { layers: Object.fromEntries(Object.entries(layers).map(([name, list]) => [name, { length: list.length, feature: (i) => list[i] }])) };
}

/** Pages of the z17 photograph a street with homes runs past or a hall lies on, 0..7 in the tile, -1 and 8 beside it. */
export function pagesNeeded(site, halls = []) {
  const need = [], { reach, solid, n, m, cell } = site, pad = (n - SIDE) / 2, u = m / cell / 256, roofs = halls.map(({ b }) => b.map((v) => Math.floor(v * u)));
  for (let j = pad ? -1 : 0; j < (pad ? 9 : 8); j++) for (let i = pad ? -1 : 0; i < (pad ? 9 : 8); i++) {
    const inside = i >= 0 && j >= 0 && i < 8 && j < 8, step = inside ? 16 : 6; let hit = 0;
    for (let y = Math.max(0, j * 256 + pad) + 3; hit < 6 && y < Math.min(n, (j + 1) * 256 + pad); y += step) for (let x = Math.max(0, i * 256 + pad) + 3; x < Math.min(n, (i + 1) * 256 + pad); x += step) { const q = y * n + x; if (reach[q] < 60 && !solid[q]) hit++; }
    if (hit > 5 || (inside && roofs.some((b) => i >= b[0] && i <= b[2] && j >= b[1] && j <= b[3]))) need.push([i, j]);
  }
  return need;
}

/** Homes the map knows as roofs: their own plan, their colour from the picture. known: takenHomes of this tile (taken.js). */
function mappedRoofs(site, { rgb, stride, luma, seen }, known) {
  const { m, n, cell } = site, edge = ((n - SIDE) / 2) * cell;
  return [...known.values()].filter((q) => q.x >= 0 && q.y >= 0 && q.x < 4096 && q.y < 4096).map((q) => {
    const h = { x: q.x * m + edge, y: q.y * m + edge, w: q.w * m, d: q.d * m, turn: q.turn, sure: 1, firm: 1, rough: 0, high: q.high, pair: q.pair, known: true }, sum = [0, 0, 0]; let k = 0;
    each(h, n, cell, -1, (i) => { if (luma[i] > 40 && seen(i)) { const o = i * stride; for (let c = 0; c < 3; c++) sum[c] += rgb[o + c]; k++; } });
    h.rgb = k > 5 ? sum.map((v) => v / k) : usualRoof(hash(Math.round(q.x), Math.round(q.y))); h.warm = (h.rgb[0] - h.rgb[2]) / (h.rgb[0] + h.rgb[1] + h.rgb[2]);
    return h;
  });
}

/** The halls of a tile: the map's other buildings, what each is for, and a number of its own. homes: takenHomes of the same tile. */
export function hallsOf(vt, x, y, homes, m) {
  const takes = landmarkTakes(14, x, y), halls = [...takenHalls(vt, x, y, homes).values()].filter((h) => !takes?.(h.R.x, h.R.y)); // the seats of a stadium that stands there as a landmark are no halls
  for (const h of readUses(vt, halls, homes, m)) h.seed = seedOf(h, x, y);
  return halls;
}

/** The homes and halls of a tile from its map and its picture (RGBA, SIDE x SIDE). place: { lat, lon, x, y } of the tile; known: takenHomes, halls: hallsOf, vt: the joined tile, for its playing fields; lacks: where the picture is missing (rule.js); round: the nine tiles as they came, for the towns they name. */
export function buildHomes(site, rgba, place, known = new Map(), halls = [], vt = null, lacks = null, round = null) {
  const ground = readGround(site, rgba, 4);
  turningCircles(site, ground.made);
  measureStreets(site, ground);
  const city = amongTowers(vt), roofs = city ? [] : findRoofs(site, ground).concat(mappedRoofs(site, ground, known), lacks ? byRule(site, place, lacks) : []); let plan = layOut(site, ground, roofs); const blocks = city ? [] : findBlocks(site, ground, plan.homes); if (blocks.length) plan = layOut(site, ground, clearOf(roofs, blocks));
  const { homes, sheds } = plan, yard = yardOf(site, ground, homes);
  site.lawn = yard.mean;
  const edge = ((site.n - SIDE) / 2) * site.cell, side = SIDE * site.cell, squares = round && festive(place)[0] > 0.1 ? findSquares(round, site, homes, edge) : [];
  const mine = homes.filter((h) => h.x >= edge && h.y >= edge && h.x < edge + side && h.y < edge + side && (h.known || !squares.some((s) => Math.hypot(h.x - s.x, h.y - s.y) < s.r + 45))); // what the picture shows beside a green is a pavilion or a splash pad
  const world = [place.x * side - edge, place.y * side - edge], lamps = lampsOf(site, homes, [(place.x ?? 0) * 4096 - edge / site.m, (place.y ?? 0) * 4096 - edge / site.m]), candles = place.lat > 24 && place.lon < -50 ? candlesOf(site, homes, world) : [], pools = findPools(mine, site, ground);
  for (const s of squares) for (let i = 0; i < 6; i++) { const a = i * 1.047 + s.seed, dx = Math.cos(a), dy = Math.sin(a); lamps.push({ x: s.x + dx * (s.r + 0.5), y: s.y + dy * (s.r + 0.5), dx: -dx, dy: -dy, kind: LAMP_KIND.lantern, high: 4.2, seed: (s.seed + i * 37) & 127 }); }
  for (const h of mine) { h.lawn = lawnOf(site, ground, h); h.x -= edge; h.y -= edge; dress(h, place); } // from here on metres from the tile's own corner
  const garlands = [], hang = garlandsInto(garlands, side); for (const s of squares) dressStreets(s, site, lamps, edge, hang);
  const { trees, wraps, folk, ...things } = thingsOf(mine, site, { lamps, pools, place, T: side, shift: edge, FORM, squares, garlands, more: vt && festive(place)[0] > 0.1 ? (kit) => lightZoo(vt, site, edge, world, kit) : null }), open = openGround(site, ground, yard.open);
  for (const s of squares) clearSquare(open, s, edge, side);
  const takes = landmarkTakes(14, place.x, place.y), fields = vt && HALLS_ON ? readFields(vt, site.m, ground, site).filter((f) => !takes?.((f.x - edge) / site.m, (f.y - edge) / site.m)) : [];
  const golf = vt && HALLS_ON ? readGolf(vt, site, ground) : null; if (golf) yard.golf = golf.map;
  const built = halls.length || fields.length || golf ? buildHalls(halls, { m: site.m, T: side, shift: edge, site, ground, world, fields, golf, hang: festive(place)[0] > 0.1 ? hang : null }) : null;
  return { homes: mine, ground, halls: built, fields, world, sheds, lamps, candles, things, trees: trees.length ? encodeTrees(trees, place.blocks ?? 8) : null, wraps, garlands: Float32Array.from(garlands), folk, squares, yard, open };
}

/** The car parks and yards of a tile for the canvas (paving.js), or null. built: buildHomes' answer for the same site and joined tile. */
export function paveTile(site, vt, { homes, ground }) {
  const edge = ((site.n - SIDE) / 2) * site.cell, there = homes.map((h) => ({ x: h.cx + edge, y: h.cy + edge, W: h.W, D: h.D, fx: h.fx, fy: h.fy, reach: h.reach, drive: h.drive })), found = findPaving(site, ground, there, railChains(vt, site.m).map((c) => c.pts));
  return found && packPaving(found, SIDE * site.cell);
}

/** Roofs without the pieces that belong to a block, and the blocks. */
const clearOf = (roofs, blocks) => roofs.filter((h) => h.known || !blocks.some((o) => { const dx = h.x - o.x, dy = h.y - o.y, c = Math.cos(o.turn), s = Math.sin(o.turn); return Math.abs(dx * c + dy * s) < o.w / 2 + 5 && Math.abs(dy * c - dx * s) < o.d / 2 + 5; })).concat(blocks);

/** 256 x 256: 255 where the picture shows lawn, paving or roof beside a street with homes, so that no tree of the forest stands there. lawn: yard.open. A wood without leaves looks like bare ground: what is no lawn in a wood of the map stays wood, and so does what leafless() finds. Where there is no picture NATURE decides alone. */
function openGround(site, ground, lawn) {
  const { rough, luma, seen } = ground, winter = leafless(site, ground);
  const out = new Uint8Array(256 * 256), { reach, solid, wood, n } = site, pad = (n - SIDE) / 2, up = OPEN / 256;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    if (reach[(j * 8 + 4 + pad) * n + i * 8 + 4 + pad] > 66) continue;
    const bare = lawn[(j * up + up / 2) * OPEN + i * up + up / 2] < 128 && (wood[((j * 8 + pad) >> 3) * (n >> 3) + ((i * 8 + pad) >> 3)] === 1 || winter[j * 256 + i] === 1);
    let trees = 0, kept = 0; // parks, fields, courses and airports keep the trees they have
    for (let y = j * 8; y < j * 8 + 8; y += 2) for (let x = i * 8; x < i * 8 + 8; x += 2) { const q = (y + pad) * n + x + pad; if (solid[q] === 2 || solid[q] === 4 || solid[q] === 5 || solid[q] === 7) kept++; else if (!solid[q] && (bare || !seen(q) || rough[q] > 34 || luma[q] < 48)) trees++; }
    if (trees < 8 && kept < 8) out[j * 256 + i] = 255;
  }
  return out;
}

/** 256 x 256: 1 where the picture shows a wood without leaves that the map may not know: brown, restless and nowhere green, over most of 50 m around. Paving is grey, a field even, a roof too small. */
function leafless({ solid, n }, { rgb, stride, rough, luma, made }) {
  const N = 256, one = new Uint8Array(N * N), out = new Uint8Array(N * N), pad = (n - SIDE) / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let k = 0, brown = 0, restless = 0, bare = 0;
    for (let y = j * 8; y < j * 8 + 8; y += 2) for (let x = i * 8; x < i * 8 + 8; x += 2) { const q = (y + pad) * n + x + pad, o = q * stride; if (solid[q]) continue; k++; brown += (rgb[o] - rgb[o + 2]) / (rgb[o] + rgb[o + 1] + rgb[o + 2] + 1); restless += rough[q]; if (made[q] > 60 || luma[q] < 48) bare++; }
    if (k > 9 && brown > 0.046 * k && restless > 20 * k && bare > 0.7 * k) one[j * N + i] = 1;
  }
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { let sum = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) sum += one[(j + y) * N + i + x]; if (sum > 31) out[j * N + i] = 1; }
  return out;
}

/** Rows for the texture, whole lines of it, and what the main thread keeps of each home: middle x y (0..1 of the tile), half width and depth of the roof (m), its height, where it looks, its Christmas lights (+ 256: there is a fire). */
export const KEEP = 8, HOME_CELLS = 16;
export function packHomes(homes, T) {
  // In the order of a 16 x 16 grid: whoever looks for homes near a place skips the rest of the tile. cells: where each square starts.
  const cell = (h) => { const at = (v) => Math.min(HOME_CELLS - 1, Math.max(0, Math.floor((v / T) * HOME_CELLS))); return at(h.cy) * HOME_CELLS + at(h.cx); }, cells = new Uint32Array(HOME_CELLS * HOME_CELLS + 1);
  homes.sort((a, b) => cell(a) - cell(b)); for (const h of homes) cells[cell(h) + 1]++; for (let i = 1; i < cells.length; i++) cells[i] += cells[i - 1];
  const lines = Math.ceil(homes.length / HOMES_A_LINE), rows = new Uint32Array(lines * HOMES_A_LINE * WORDS), kept = new Float32Array(homes.length * KEEP);
  homes.forEach((h, i) => {
    writeRow(rows, i * WORDS, h, h.x / T, h.y / T);
    const half = (h.form & 1 ? h.w : h.d) / 2;
    kept.set([h.cx / T, h.cy / T, h.W / 2, h.D / 2, h.floor + h.H + half * h.pitch, h.fx, h.fy, h.christmas + (h.glow & GLOW.fire ? 256 : 0)], i * KEEP);
  });
  return { rows, kept, cells, lines, n: homes.length };
}
export { SIDE, paintHomes, readSite };
