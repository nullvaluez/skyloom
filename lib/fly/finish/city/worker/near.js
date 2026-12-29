import earcut from 'earcut';
import { FAMILIES, FAMILY, FORMS, KIND, bayOf, crownOf, roofFormOf, roofSetOf } from '../families.js';
import { isShopEdge } from '../shop-edge.js';
import { offsetRings } from '../../../toy-world/worker/sat-buildings/district-roofs.mjs';
import { growVertices } from '../../../toy-world/worker/sat-buildings/emit.js';
import { bareOf, foldCity } from '../blocks/index.js';
import { mosquesOf, tomb } from '../blocks/tomb.js';
import { tileFields } from './fields.js';
import { pitchedRoofs } from './pitched.js';
import { cityHash, furnish, stander } from './furnish.js';
import { hangLightWalls, squaresNear } from './light-walls.js';
import { hangSigns, signHabits } from './signs.js';

/**
 * The buildings of a detailed tile: whole bays, true storeys, no windows on
 * party walls, decks sunk behind a parapet, setbacks, plant rooms, pitched roofs
 * and mansards, and a list of what stands on the roofs (furnish.js).
 *
 * Every wall is one quad whose uv counts bays and storeys; the material
 * (../material.js) dresses it from the facade library. Heights are metres above
 * the building's own ground, plan coordinates tile units (x east, y south).
 */
const BAYS_ON = false; // built, not looked at yet
const BAYED = new Set(['house_us', 'med_render', 'rowhouse_ny', 'tenement'].map((n) => FAMILY[n])); // in San Francisco their fronts have bay windows
const BELOW_M = 6; // walls go this far under the street, for slopes
const HIDE_M = 4; // a neighbour must be this much taller to hide a wall: the ground differs between neighbours
const shoulder = (h) => h - (h > 34 ? 26 : 0); // so high it stands on its outline for certain: further up it may step back (families.js crownOf)
// What climbs a tall wall without windows, by the bays of the sheet `service`: 0 the windows of a stair, 1 a steel stair, 2 ducts and condensers, 3 drains and bathrooms.
const CLIMBS = { asia: [0, 1, 2, 0, 1, 3, 2], old: [0, 3, 3, 0, 2], new: [0, 2, 0, 3, 1] }, CLIMBS_M = 18; // least height
const climbsOf = (region) => (['japan', 'hongkong', 'east-asia', 'tropical'].includes(region) ? CLIMBS.asia : ['paris', 'parisSuburb', 'london', 'europe', 'mediterranean'].includes(region) ? CLIMBS.old : CLIMBS.new);
const area2 = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return a; };
/** Without repeated points, so the last edge closes the ring. */
function clean(ring, tiny) {
  const out = [];
  for (const p of ring) if (!out.length || Math.hypot(p.x - out.at(-1).x, p.y - out.at(-1).y) > tiny) out.push(p);
  while (out.length > 1 && Math.hypot(out[0].x - out.at(-1).x, out[0].y - out.at(-1).y) <= tiny) out.pop();
  return out;
}

/** The ring without corners that stand less than `tol` metres off the line, and without edges shorter than that. */
function plainer(ring, tol, m) {
  const r = ring.slice();
  for (let i = 0; i < r.length && r.length > 4;) {
    const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c.x - a.x, c.y - a.y);
    const off = l > 1e-6 ? Math.abs((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / l : 0;
    if (off * m < tol) { r.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
  return r;
}
/** The rings moved inward by the first of `widths` metres that leaves a sound plan, small jogs smoothed if they must be: { from, to, smoothed } or null. */
function insetRings(rings, widths, m) {
  for (const tol of [0, 0.5, 1.1]) {
    const from = tol ? rings.map((r) => plainer(r, tol, m)) : rings;
    for (const w of widths) { const to = offsetRings(from, w / m); if (to) return { from, to, smoothed: tol > 0 }; }
  }
  return null;
}

/**
 * mesh    the tile's accumulator (emit.js createBuildingAccumulator) with `city`
 * detail  index list past the body: parapets, not drawn into the shadow maps
 * items   all buildings of the tile with `h`; extent, m (metres a tile unit), toLocal(x, y) -> scene units
 * at      { z, x, y } of the tile: some streets are known for their signs; lights: the moving ones are there (request.js)
 */
export function createCityTile({ mesh, detail, items, extent, m, toLocal, transportation, poi = null, region, at = null, lights = false }) {
  return { habit: at && signHabits({ ...at, extent, m, region }), lights, square: at && lights && squaresNear({ ...at, extent, m }), lamps: [], mosques: mosquesOf(poi), mesh, detail, m, toLocal, region, roofs: 32 + roofSetOf(region), kit: [], items, fields: tileFields(items, extent, transportation), number: new Map(items.map((it, i) => [it, i + 1])) };
}

/** b: { style (cityFamily, seed, family = kind), tint, roofCol, anchorX, anchorZ, part (belongs to a mapped structure), use (landuse class) } */
export function cityBuilding(tile, item, { style, tint, roofCol, anchorX, anchorZ, part, landuse }) {
  const { mesh, detail, m, toLocal, fields, items } = tile, me = tile.number.get(item);
  const family = style.cityFamily, seed = style.seed, [bayM, storeyM] = bayOf(family, seed), form = FORMS[FAMILIES[family].name];
  const base = item.elevated ? item.minY : 0, onStreet = !item.elevated;
  // A uv past +-63.9 does not fit the lattice of a quantized tile, and the whole tile is then drawn two thousand times too large.
  const fit = (v) => (v > 63 ? 63 : v < -63 ? -63 : v);
  const yard = item.archTags?.includes('grown-wall'); // the wall round a yard (blocks/grow.js): no windows
  const bareSide = bareOf(style.look, seed), climbs = climbsOf(tile.region), fronts = [], squares = []; // of its streets, for signs; those that look onto a famous square
  const put = (x, y, h, rgb, u, v, layer, last, n, kind, bay, storey) => {
    if (mesh.vtx === mesh.room) growVertices(mesh);
    const [X, Z] = toLocal(x, y), i = mesh.vtx, i2 = 2 * i, i3 = 3 * i, i4 = 4 * i, { pos, col, anchor, uv, style, city } = mesh;
    pos[i3] = X; pos[i3 + 1] = h; pos[i3 + 2] = Z;
    col[i3] = rgb[0]; col[i3 + 1] = rgb[1]; col[i3 + 2] = rgb[2];
    anchor[i2] = anchorX; anchor[i2 + 1] = anchorZ; uv[i2] = fit(u); uv[i2 + 1] = fit(v);
    style[i3] = layer; style[i3 + 1] = seed; style[i3 + 2] = last;
    city[i4] = n; city[i4 + 1] = kind; city[i4 + 2] = bay; city[i4 + 3] = storey;
    return mesh.vtx++;
  };
  // A quad a, b (foot), c, d (top) that faces right of a -> b as seen from above, north up.
  const face = (idx, a, b, c, d) => idx.push(a, b, c, a, c, d);

  // --- walls ---------------------------------------------------------------
  /** One upright piece from (ax, ay) to (bx, by), solid on its left, between two heights; u in bays, storeys counted from `foot`. */
  const wall = (idx, ax, ay, bx, by, z0, z1, u0, u1, w) => {
    const v0 = (z0 - w.foot) / w.storey / 4, v1 = (z1 - w.foot) / w.storey / 4, last = 9 + Math.min(246, Math.round(w.foot / 2));
    const bay = Math.max(1, Math.min(255, Math.round(w.bay * 32))), st = Math.max(1, Math.min(255, Math.round(w.storey * 32))), n = Math.min(255, w.n);
    const f = w.family ?? family, a = put(ax, ay, z0, w.rgb, u0 / 4, v0, f, last, n, w.kind, bay, st), b = put(bx, by, z0, w.rgb, u1 / 4, v0, f, last, n, w.kind, bay, st);
    const c = put(bx, by, z1, w.rgb, u1 / 4, v1, f, last, n, w.kind, bay, st), d = put(ax, ay, z1, w.rgb, u0 / 4, v1, f, last, n, w.kind, bay, st);
    face(idx, a, b, c, d);
  };
  /** A wall without windows. A tall wide one carries a strip or two of the things that need no view. `seen`: from this height on the neighbour leaves it in sight. */
  const bare = (idx, ax, ay, bx, by, z0, z1, u0, u1, w, seen) => {
    const l = Math.hypot(bx - ax, by - ay) * m, side = seed % 3, high = z1 - seen >= CLIMBS_M;
    let n = !high || l < 6.5 ? 0 : l < 21 ? 1 : 2, done = 0, wide = FAMILIES[FAMILY.service].bay;
    if (high && !n && l > 2.2 && w.run > 9 && u0 * w.bay <= w.run / 2 && u1 * w.bay > w.run / 2) { n = 1; wide = Math.min(wide, l - 0.1); } // the middle facet of a curve
    const piece = (to, own, u) => { const p = (s) => [ax + ((bx - ax) * s) / l, ay + ((by - ay) * s) / l], at = (s) => u0 + ((u1 - u0) * s) / l; if (to > done + 0.05) wall(idx, ...p(done), ...p(to), z0, z1, own ? u : at(done), own ? u + 1 : at(to), own ? { ...w, family: FAMILY.service, bay: wide, kind: KIND.wall | KIND.plain } : w); done = to; };
    for (let i = 0; i < n; i++) {
      const from = l < 6.5 ? (l - wide) / 2 : n === 1 ? (side === 0 ? 1.1 : side === 1 ? (l - wide) / 2 : l - wide - 1.1) : l * (i ? 0.72 : 0.28) - wide / 2;
      piece(from);
      piece(from + wide, true, climbs[(seed + i * 3) % climbs.length]);
    }
    piece(l);
  };
  /** Height of the building standing at a point outside, 0 for open ground, -1 for this building itself. */
  const heightAt = (x, y) => { const i = fields.at(x, y); return i === 0 ? 0 : i === me ? -1 : items[i - 1].h; };
  /** Does another body fill this place from this one's foot up to `z`? The map draws parts over parts; of two equal ones the raster keeps one. Answers its number. */
  const swallowed = (x, y, z, from = base) => {
    for (const i of [fields.at(x, y), fields.highest(x, y)]) if (i && i !== me && (items[i - 1].elevated ? items[i - 1].minY : 0) <= from + 0.5 && items[i - 1].h >= z - 0.3) return i;
    return 0;
  };
  /** The raster's cells are a metre wide. Whether a wall of one part or that of the other is drawn has to be known better, or neither is and one looks through the house. */
  const within = (i, x, y) => items[i - 1].polys.some(({ outer, holes }) => inside({ x, y }, outer) && !holes.some((h) => inside({ x, y }, h)));

  /**
   * All walls of a ring. look: neighbours hide or cover them. top: this tier carries the building's cornice.
   * `solid` is +1 when the solid lies right of the ring's direction.
   */
  const walls = (ring, solid, z0, z1, foot, { kind = KIND.wall, rgb = tint, look = false, top = true }) => {
    const r = solid > 0 ? ring.slice().reverse() : ring, count = r.length; // now the solid lies left of every edge, outside is (-dy, dx)
    const n = Math.max(1, Math.round((z1 - foot) / storeyM)), storey = (z1 - foot) / n;
    const at = (i) => r[i % count], len = (i) => Math.hypot(at(i + 1).x - at(i).x, at(i + 1).y - at(i).y) * m;
    const heading = (i) => Math.atan2(at(i + 1).y - at(i).y, at(i + 1).x - at(i).x);
    const turn = (i) => { const d = Math.abs(heading(i + 1) - heading(i)); return Math.min(d, 2 * Math.PI - d); };
    let first = 0; while (first < count && turn(first + count - 1) < 0.42) first++; // begin at a corner, not in the middle of a curve
    for (let i = first % count, end = i + count; i < end;) {
      // Short edges that turn gently are one facade, so bays run evenly round a curve.
      let j = i, run = len(i);
      while (j + 1 < end && Math.max(len(j), len(j + 1)) < bayM * 2.2 && turn(j) < 0.42) run += len(++j);
      const bays = Math.max(1, Math.min(250, Math.round(run / bayM))), narrow = run < bayM * 0.62 ? KIND.blank : 0;
      const w = { n, storey, bay: run / bays, run, foot, rgb, kind: kind | narrow | (top ? 0 : KIND.plain) };
      if (look) Object.assign(w, streetSide(at(i), at(j + 1), run, w.kind, z1));
      const lit = tile.square && look && run > 4 && run < 160 && squareFront(Array.from({ length: j - i + 2 }, (_, q) => at(i + q)), run, z1);
      if (lit) squares.push(lit);
      else if (tile.habit && w.street && onStreet && i === j && run > 4 && run < 120 && heightAt((at(i).x + at(i + 1).x) / 2 - ((at(i + 1).y - at(i).y) / run / m) * 2, (at(i).y + at(i + 1).y) / 2 + ((at(i + 1).x - at(i).x) / run / m) * 2) <= 2.5) fronts.push({ a: at(i), b: at(i + 1), l: run, z0: 0, z1, storey, busy: w.busy });
      let done = 0;
      for (; i <= j; i++) {
        const a = at(i), b = at(i + 1), l = len(i), u0 = (done / run) * bays;
        done += l;
        if (l < 0.05) continue;
        if (look && l > 1) covered(a, b, l, z0, z1, u0, ((done / run) * bays - u0) / l, w);
        else wall(mesh.idx, a.x, a.y, b.x, b.y, z0, z1, u0, (done / run) * bays, w);
        if (w.street && top && form.cornice && l > 4 && z1 - foot > 7) cornice(a, b, l, z1, w);
        if (BAYS_ON && w.street && tile.region === 'sanfrancisco' && BAYED.has(family) && l > 5.5 && l < 60 && z1 - foot > 7 && z1 - foot < 24 && onStreet) bayWindows(a, b, l, z1, w);
      }
    }
  };
  /** A front that looks onto a famous square, over the street or over a lower neighbour's roof: what light-walls.js wants to know, or null. */
  const squareFront = (pts, run, z1) => {
    const found = tile.square(pts, run); if (!found) return null;
    const p = found.pts, i = Math.floor((p.length - 1) / 2), a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) * m, x = (a.x + b.x) / 2 - ((b.y - a.y) / l) * 2, y = (a.y + b.y) / 2 + ((b.x - a.x) / l) * 2, [dx, dy, far] = found.to;
    let up = heightAt(x, y); if (up < 0) return null;
    for (let s = 3; s < far - 3; s += 3) up = Math.max(up, heightAt(x + (dx * s) / m, y + (dy * s) / m)); // what stands between it and the square
    const over = up > 2.5 || !onStreet, z0 = up > 2.5 ? up : base;
    return z1 - z0 < (over ? 12 : 7) ? null : { ...found, z0, z1, over };
  };
  /** Does this facade stand on a street, and has it shops? The rear of a row house and a court have neither cornice nor shops. */
  const streetSide = (a, b, run, kind, z1) => {
    const lx = b.x - a.x, ly = b.y - a.y, l = Math.max(1e-6, Math.hypot(lx, ly)), nx = -ly / l / m, ny = lx / l / m; // one metre outward
    let open = 0, roadClass = '', roadM = 99;
    for (const t of [0.25, 0.5, 0.75]) {
      let far = 0;
      for (let d = 1.5; d <= 26; d += 1.8) {
        const x = a.x + lx * t + nx * d, y = a.y + ly * t + ny * d;
        if (heightAt(x, y) > 2.5) break;
        far = d;
        const s = fields.street(x, y);
        if (s && d < roadM) { roadM = d; roadClass = s; }
      }
      open = Math.max(open, far);
    }
    const front = roadM < 26 || open > 15;
    const shops = ![1, 4].includes(FAMILIES[family].use) || isShopEdge({ hM: item.h, areaM2: item.areaM2, cls: style.family === 0 ? 'house' : style.family === 5 ? 'industrial' : '', landuse }, { lenM: run, roadClass, roadM });
    if (front && onStreet && shops && (roadM < 26 || z1 > 14)) kind |= KIND.street; // a low house in a park has none
    if (!front && z1 < 40 && form.party) kind |= KIND.plain;
    return { kind, street: roadM < 26, busy: roadClass };
  };
  /** Bay windows from the first floor to the cornice, one or two to a house: three faces with a window each, a lid and a floor. */
  const bayWindows = (a, b, l, z1, w) => {
    const lx = (b.x - a.x) / l, ly = (b.y - a.y) / l, last = 9 + Math.min(246, Math.round(w.foot / 2)), houses = Math.max(1, Math.round(l / 8)), each = l / houses, z0 = w.foot + w.storey - 0.35, zt = z1 - 0.5;
    const at = (s, o) => ({ x: a.x + lx * s - ly * o, y: a.y + ly * s + lx * o });
    for (let h = 0; h < houses; h++) {
      const two = each > 7.4 && (seed + h) % 3 === 0, wide = Math.min(2.9, each * 0.4);
      for (const c of two ? [0.27, 0.73] : [(seed + h) % 2 ? 0.3 : 0.7]) {
        const s = (h + c) * each, p = [at(s - wide / 2, 0), at(s - wide / 2 + 0.75, 0.85), at(s + wide / 2 - 0.75, 0.85), at(s + wide / 2, 0)], k = Math.floor((s / l) * (w.run / w.bay));
        for (let i = 0; i < 3; i++) { const long = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) * m; wall(mesh.idx, p[i].x, p[i].y, p[i + 1].x, p[i + 1].y, z0, zt, k + 0.29, k + 0.71, { ...w, bay: long / 0.42, kind: (w.kind & ~KIND.street) | KIND.plain }); }
        for (const [z, turn] of [[zt, 1], [z0, 0]]) { const v = p.map((q, i) => put(q.x, q.y, z, tint, i / 16, 0.25, family, last, 1, KIND.trim, 32, 32)); if (turn) face(detail, ...v); else face(detail, v[3], v[2], v[1], v[0]); }
      }
    }
  };
  /** The cornice over a street front: a moulding that leans out from the wall, and its top. */
  const cornice = (a, b, l, z1, w) => {
    const [d, h] = form.cornice, lx = (b.x - a.x) / l, ly = (b.y - a.y) / l, last = 9 + Math.min(246, Math.round(w.foot / 2)), z = z1 - 0.12; // lx, ly: one metre along the wall
    const at = (p, side, out, y, u, v) => {
      const free = out && heightAt(p.x + side * lx * 1.2 + ly * 0.6, p.y + side * ly * 1.2 - lx * 0.6) <= 2.5 ? side : 0; // round a free corner it meets the next front's on the mitre
      return put(p.x + (-ly * out + lx * free) * d, p.y + (lx * out + ly * free) * d, y, tint, u / 16, v / 4, family, last, 1, KIND.trim, 32, 32);
    };
    const row = (out, y, v) => [at(a, -1, out, y, 0, v), at(b, 1, out, y, l, v)], under = row(0, z - h, 0), lip = row(1, z, 1), over = row(0, z + 0.12, 2);
    face(detail, under[0], under[1], lip[1], lip[0]);
    face(detail, lip[0], lip[1], over[1], over[0]);
  };
  /** The parts of one edge a neighbour hides are left out; above a lower neighbour's roof stands plain brick. */
  const covered = (a, b, l, z0, z1, u0, perM, w) => {
    const lx = (b.x - a.x) / l, ly = (b.y - a.y) / l, steps = Math.max(1, Math.min(24, Math.round(l / 2.4)));
    const ox = -ly, oy = lx; // one metre outward, tile units
    const state = (s) => { // 0 open, the neighbour's height, minus the height it starts from, or Infinity when hidden
      const x = a.x + lx * s, y = a.y + ly * s, over = swallowed(x - ox * 0.9, y - oy * 0.9, z1);
      if (over && within(over, x - ox * 0.35, y - oy * 0.35)) return Infinity; // the other's wall stands in this plane, or this one inside it
      const under = onStreet ? 0 : fields.at(x - ox * 0.9, y - oy * 0.9); // what an upper part stands on may come up in its own plane
      if (under && items[under - 1].h > z0 + 0.5) return -items[under - 1].h;
      let d = 1.1, h = heightAt(x + ox * d, y + oy * d);
      if (h < 0) h = heightAt(x + ox * (d = 2), y + oy * d);
      if (!(h > z0 + BELOW_M + 3) || !within(fields.at(x + ox * d, y + oy * d), x + ox * 0.5, y + oy * 0.5)) return 0; // across an alley it hides nothing
      return shoulder(h) > z1 + HIDE_M ? Infinity : h;
    };
    const same = (now, was) => now === was || (Number.isFinite(now) && was > 0 && now > 0 && Math.abs(now - was) < 3);
    let from = 0, held = state((l * 0.5) / steps), before = 0; // before: what the piece before this one was
    const LAP = 0.5; // a piece goes on a little behind the one that hides the next: no slit between them
    const close = (to, next) => {
      if (held === Infinity || to - from < 0.05) return;
      const p = (s) => [a.x + lx * s, a.y + ly * s], s0 = before === Infinity ? Math.max(0, from - LAP) : from, s1 = next === Infinity ? Math.min(l, to + LAP) : to, [x0, y0] = p(s0), [x1, y1] = p(s1), ua = u0 + s0 * perM, ub = u0 + s1 * perM;
      if (held <= 0) return wall(mesh.idx, x0, y0, x1, y1, Math.max(z0, -held), z1, ua, ub, w);
      const roof = Math.max(z0, Math.min(z1 - 1, shoulder(held) - HIDE_M)), above = z1 - held, clear = form.party && above < (seed & 1 ? 40 : 18) ? z1 : Math.min(z1, w.foot + Math.ceil((held + 1.5 - w.foot) / w.storey) * w.storey);
      const plain = { ...w, kind: (w.kind & ~KIND.street) | KIND.blank, ...bareSide };
      if (clear > roof + 0.1) { if (form.party || clear >= z1) bare(mesh.idx, x0, y0, x1, y1, roof, clear, ua, ub, plain, held - HIDE_M); else wall(mesh.idx, x0, y0, x1, y1, roof, clear, ua, ub, { ...w, kind: w.kind & ~KIND.street }); }
      if (z1 > clear + 0.1) wall(mesh.idx, x0, y0, x1, y1, clear, z1, ua, ub, { ...w, kind: w.kind & ~KIND.street });
    };
    for (let k = 1; k < steps; k++) {
      const now = state((l * (k + 0.5)) / steps);
      if (same(now, held)) { held = Math.min(held, now); continue; }
      let lo = (l * (k - 0.5)) / steps, hi = (l * (k + 0.5)) / steps;
      for (let i = 0; i < 4; i++) { const mid = (lo + hi) / 2; if (same(state(mid), held)) lo = mid; else hi = mid; }
      close(lo, now);
      before = held;
      from = lo;
      held = now;
    }
    close(l, 0);
  };

  // --- roofs ---------------------------------------------------------------
  const kind = style.family, home = kind === 0 || kind === 6;
  /** Metres along the plan's longest edge, so sheets and seams follow the building. */
  const axisOf = (outer) => {
    let ux = 1, uy = 0, best = 0;
    outer.forEach((p, i) => { const q = outer[(i + 1) % outer.length], d = Math.hypot(q.x - p.x, q.y - p.y); if (d > best) { best = d; ux = (q.x - p.x) / d; uy = (q.y - p.y) / d; } });
    return { ux, uy, o: outer[0] };
  };
  /** A point of a deck or slope. uv: metres along and across the plan's axis; the material turns them up a slope. tier: 0 eaves, 1 break or ridge, 2 the flat above a mansard. */
  const top = (p, h, rgb, { ux, uy, o }, surface, tier = 1) => { const x = (p.x - o.x) * m, y = (p.y - o.y) * m; return put(p.x, p.y, h, rgb, (x * ux + y * uy) / 32, (y * ux - x * uy) / 32, kind, 0, tier, surface, 32, tile.roofs); };
  const deck = (rings, h, rgb, axis) => {
    const flat = [], holes = [], from = mesh.vtx;
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) { flat.push(p.x, p.y); top(p, h, rgb, axis, KIND.roof); } });
    const t = earcut(flat, holes.length ? holes : null);
    for (let i = 0; i < t.length; i += 3) mesh.idx.push(from + t[i], from + t[i + 2], from + t[i + 1]);
  };
  // Slopes, parapets and cornices share the corners of their faces: the material takes their normals from the picture.
  /** Slopes from each row of rings up to the next: [{ rings, h }], lowest first, all with the plan's corners. */
  const slopes = (rows, signs, rgb, axis) => rows[0].rings.forEach((ring, r) => {
    const ids = rows.map(({ rings, h }, tier) => rings[r].map((p) => top(p, h, rgb, axis, KIND.slope, tier)));
    for (let k = 1; k < rows.length; k++) ring.forEach((_, i) => { const j = (i + 1) % ring.length, [lo, hi] = [ids[k - 1], ids[k]]; if (signs[r] > 0) face(mesh.idx, lo[j], lo[i], hi[i], hi[j]); else face(mesh.idx, lo[i], lo[j], hi[j], hi[i]); });
  });
  /** The inner side of a parapet, one leaning quad an edge; the material draws its coping. Not where a taller part stands on that edge. */
  const parapet = (rings, inner, signs, lo, hi) => rings.forEach((ring, r) => {
    const last = 9 + Math.min(246, Math.round(base / 2)), n = ring.length, foot = [], head = [];
    let u = 0;
    for (let i = 0; i <= n; i++) {
      const p = inner[r][i % n], e = ring[i % n], v = (q, h, t) => put(q.x, q.y, h, tint, u / 64, t / 4, family, last, 1, KIND.parapet, 128, 32);
      foot.push(v(p, lo, 0));
      head.push(v(e, hi, 1));
      u += Math.hypot(ring[(i + 1) % n].x - e.x, ring[(i + 1) % n].y - e.y) * m;
    }
    for (let i = 0; i < n; i++) {
      const p = inner[r][i], q = inner[r][(i + 1) % n];
      if (part && swallowed((p.x + q.x) / 2, (p.y + q.y) / 2, hi)) continue;
      if (signs[r] > 0) face(detail, foot[i], foot[i + 1], head[i + 1], head[i]); else face(detail, foot[i + 1], foot[i], head[i], head[i + 1]);
    }
  });

  for (const poly of item.polys) {
    const rings = [poly.outer, ...poly.holes].map((r) => clean(r, 0.05 / m)).filter((r) => r.length > 2);
    if (!rings.length || rings[0].length < 3) continue;
    const signs = rings.map((r, i) => (area2(r) > 0 ? 1 : -1) * (i ? -1 : 1)), area = (Math.abs(area2(rings[0])) / 2) * m * m;
    let perimeter = 0;
    rings[0].forEach((p, i) => { const q = rings[0][(i + 1) % rings[0].length]; perimeter += Math.hypot(q.x - p.x, q.y - p.y) * m; });
    const narrow = (2 * area) / Math.max(1, perimeter / 2 + Math.sqrt(Math.max(0, (perimeter * perimeter) / 4 - 4 * area))); // short side of the rectangle with this area and edge
    const axis = axisOf(rings[0]), low = onStreet ? -BELOW_M : base - (part ? 0 : 0.6), H = item.h; // parts of one structure stand on one ground
    const body = (rs, h, foot, o) => rs.forEach((r, k) => walls(r, signs[k], foot === base ? low : foot - 1.5, h, foot, { look: foot === base, ...o, ...(yard && { look: false, kind: KIND.wall | KIND.blank }) }));

    // How much of this roof lies under another part of the building?
    let under = 0;
    if (part) { let hit = 0, all = 0; for (const p of samples(rings[0])) { all++; if (fields.top(p.x, p.y) > H + 3) hit++; } under = all ? hit / all : 0; }
    const crowned = under < 0.35;
    // The map draws parts over parts: a deck that lies inside a taller one is not built.
    const inside = (p, q, l) => [(p.x + q.x) / 2 - (signs[0] * (q.y - p.y)) / l, (p.y + q.y) / 2 + (signs[0] * (q.x - p.x)) / l]; // a metre in from an edge
    const buried = part && samples(rings[0]).every((p) => swallowed(p.x, p.y, H, H)) && rings[0].every((p, i) => { const q = rings[0][(i + 1) % rings[0].length], l = Math.hypot(q.x - p.x, q.y - p.y) * m; return l < 1 || swallowed(...inside(p, q, l), H, H); });

    if (tomb(tile, { rings, axis, H, area, tint, base, kind, raised: !onStreet }, { put, body, deck })) continue;
    if (!part && onStreet && foldCity(tile, style.look, { rings, axis, H, area, narrow, seed, family, kind, base, tint, roofCol, storeyM, bayM }, { put, body, deck, heightAt, cityHash, stand: stander(tile, anchorX, anchorZ) })) continue;
    const shape = part || !onStreet || style.look?.flat ? 'flat' : roofFormOf(tile.region, FAMILIES[family].name, kind, H, area, narrow, seed);
    if (shape === 'gable' || shape === 'hip' || shape === 'low') {
      const roofs = pitchedRoofs(rings, { m, H, shape, seed, party: (x, y) => heightAt(x, y) > 2.5 });
      if (roofs) {
        body(rings, roofs.eave, base, { top: false });
        emitPitched(roofs, axis);
        furnish(tile, { form: 'pitched', rings, axis, H, eave: roofs.eave, roofs, area, narrow, seed, family, kind, tint, anchorX, anchorZ, item });
        continue;
      }
    } else if (shape === 'mansard') {
      const steep = insetRings(rings, [1.25, 0.8, 0.5], m), rise = Math.min(3.1, H * 0.2), flat = steep && insetRings(steep.to, [Math.min(3.4, narrow * 0.26), 1.4], m);
      if (steep) {
        const low = !!flat && !flat.smoothed, eave = H - rise - (low ? 0.9 : 0), mid = eave + rise;
        body(rings, eave, base, {});
        if (steep.smoothed) deck(rings, eave - 0.05, roofCol, axis); // under the jogs the roof leaves out
        slopes([{ rings: steep.from, h: eave }, { rings: steep.to, h: mid }, ...(low ? [{ rings: flat.to, h: H }] : [])], signs, roofCol, axis);
        deck(low ? flat.to : steep.to, low ? H : mid, roofCol, axis);
        furnish(tile, { form: 'mansard', rings, axis, H, eave, area, narrow, seed, family, kind, tint, anchorX, anchorZ, item });
        continue;
      }
    }

    // Flat: a deck behind a parapet; tall single bodies step back or carry a plant room, all inside the mapped height.
    const tiers = [];
    if (crowned && !part && onStreet) for (const c of crownOf(family, seed, H, narrow, style.towers)) { const r = insetRings(rings, [c.inset], m); if (!r || r.smoothed) break; tiers.push({ rings: r.to, from: c.from, kind: c.plant ? KIND.plant : KIND.wall }); }
    const main = tiers.length ? tiers[0].from : H, streetFronts = fronts.length;
    const lip = main - base > 6 && narrow > 5 ? form.lip : Math.min(0.35, form.lip), inner = lip > 0.3 ? offsetRings(rings, 0.4 / m) : null, floor = inner ? main - lip : main;
    body(rings, main, base, { top: crowned });
    if (buried) continue;
    deck(inner ?? rings, floor, roofCol, axis);
    if (inner) parapet(rings, inner, signs, floor, main);
    let last = { rings: inner ?? rings, floor };
    tiers.forEach((t, i) => {
      // The recessed glass box ends flush. Only the traditional stepped roofs need a second parapet.
      const h = tiers[i + 1]?.from ?? H, edge = t.kind === KIND.plant || !form.steps ? 0 : Math.min(0.9, form.lip), in2 = edge ? offsetRings(t.rings, 0.4 / m) : null, y = in2 ? h - edge : h;
      body(t.rings, h, last.floor, { kind: t.kind, top: false, rgb: t.kind === KIND.plant ? tint.map((c) => c * 0.85) : tint });
      deck(in2 ?? t.rings, y, roofCol, axis);
      if (in2) parapet(t.rings, in2, signs, y, h);
      last = { rings: in2 ?? t.rings, floor: y, under: last };
    });
    if (squares.length) hangLightWalls(tile, { put, face, anchorX, anchorZ, salt: seed * 7.31 + anchorX * 0.013 + anchorZ * 0.017 }, squares.splice(0));
    if (fronts.length > streetFronts) hangSigns(tile, { put, face, H: main, floor, seed, family, anchorX, anchorZ, flat: crowned }, fronts.splice(streetFronts));
    if (crowned && item.h - base > 3.5) furnish(tile, { form: 'flat', look: style.look, rings: last.rings, floor: last.floor, below: last.under, axis, H, area, narrow, seed, family, kind, home, tint, anchorX, anchorZ, item, part });
  }

  function emitPitched({ eave, faces, gables }, axis) {
    for (const f of faces) { const v = f.map((p) => top(p, p.h, roofCol, axis, KIND.slope, p.h > eave ? 1 : 0)); for (let i = 1; i + 1 < v.length; i++) mesh.idx.push(v[0], v[i], v[i + 1]); }
    for (const g of gables) {
      const l = Math.hypot(g[1].x - g[0].x, g[1].y - g[0].y) * m, n = Math.max(1, Math.round(g[0].h / storeyM)), st = g[0].h / n, lastByte = 9;
      const v = g.map((p, i) => put(p.x, p.y, p.h, tint, (i === 2 ? 0 : (i ? 0.5 : -0.5) * l / bayM) / 4, p.h / st / 4, family, lastByte, Math.min(255, n + 1), KIND.wall | KIND.blank, Math.round(bayM * 32), Math.max(1, Math.round(st * 32))));
      mesh.idx.push(v[0], v[1], v[2]);
    }
  }
}

/** About nine points well inside a ring, by its bounding box. */
function samples(ring) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const out = [];
  for (const p of ring) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const p = { x: x0 + (x1 - x0) * i / 6, y: y0 + (y1 - y0) * j / 6 }; if (inside(p, ring)) out.push(p); }
  return out;
}
function inside(p, ring) { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[j].y > p.y) !== (ring[i].y > p.y) && p.x < ((ring[i].x - ring[j].x) * (p.y - ring[j].y)) / (ring[i].y - ring[j].y) + ring[j].x) hit = !hit; return hit; }
