import { hash, place } from '../land/streets.js';
import { each } from './roofs.js';

/**
 * From roofs to homes: which street a roof faces, where its drive runs, how
 * far its lot goes, and which gaps between two homes hide a third under trees.
 * Pure. Plan coordinates as in site.js. A home looks along (fx, fy); its own
 * x axis is the right hand of somebody who stands on the street and looks at it.
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const median = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

/** Homes by 40 m squares: around(h, m) lists those within m metres either way, itself left out. */
function near(list) {
  const cells = new Map(), key = (x, y) => (x + 64) * 8192 + y + 64, at = (v) => Math.floor(v / 40), add = (h) => { const k = key(at(h.x), at(h.y)); (cells.get(k) ?? cells.set(k, []).get(k)).push(h); };
  for (const h of list) add(h);
  const around = (h, m) => { const out = []; for (let x = at(h.x - m); x <= at(h.x + m); x++) for (let y = at(h.y - m); y <= at(h.y + m); y++) for (const o of cells.get(key(x, y)) ?? []) if (o !== h && Math.abs(o.x - h.x) < m && Math.abs(o.y - h.y) < m) out.push(o); return out; };
  return { add, around };
}

/** Plan position of a point u to the right of a home's middle and v in front of it. */
export const spot = (h, u, v) => [h.x + h.fy * u + h.fx * v, h.y - h.fx * u + h.fy * v];

/** The street of a mapped home that has none near. */
const NOWHERE = { id: -1, cls: 'minor', widthM: 6, lenM: 1, s: [0, 1], pts: [[0, 0], [1, 0]], mitre: [[0, 1], [0, 1]], cross: [] };

const face = (h, dx, dy) => { const l = Math.hypot(dx, dy) || 1; h.fx = dx / l; h.fy = dy / l; };

/** The kerb straight ahead: metres from the front wall to the nearest street ground, up to `most`, or null. */
export function kerbAhead(site, h, u, most) {
  const { solid, cell, n } = site;
  const [x0, y0] = spot(h, u, h.D / 2);
  for (let v = 0, x = x0 / cell, y = y0 / cell; v < most; v += cell, x += h.fx, y += h.fy) {
    if (x < 0 || y < 0 || x >= n || y >= n) return null;
    if (solid[(y | 0) * n + (x | 0)] === 1) return v;
  }
  return null;
}

/** The drive: { u, wide, bright } where the picture shows built ground running from the house to the kerb, or null. */
function findDrive(site, ground, h) {
  const { cell, n } = site, { made, luma } = ground, half = h.W / 2 + 4.5, lines = [];
  for (let u = -half; u <= half; u += 1) {
    const reach = kerbAhead(site, h, u, 55);
    if (reach == null || reach < 3) { lines.push(null); continue; }
    let sum = 0, light = 0, m = 0;
    const [x0, y0] = spot(h, u, h.D / 2 + 0.8);
    for (let v = 0.8, x = x0 / cell, y = y0 / cell; v < reach - 0.8; v += cell, x += h.fx, y += h.fy, m++) { const i = (y | 0) * n + (x | 0); sum += made[i] > 10 ? 1 : 0; light += luma[i]; }
    lines.push({ u, share: sum / Math.max(1, m), light: light / Math.max(1, m), reach });
  }
  let best = null;
  for (let i = 0; i < lines.length; i++) for (const wide of [3, 4, 5, 6, 7]) {
    const part = lines.slice(i, i + wide);
    if (part.length < wide || part.some((l) => !l)) continue;
    const share = part.reduce((a, l) => a + l.share, 0) / wide, edge = [lines[i - 1], lines[i + wide]].map((l) => (l ? l.share : 0.5)), score = share - 0.35 * (edge[0] + edge[1]) / 2 + wide * 0.012;
    if (share > 0.62 && (!best || score > best.score)) best = { score, share, u: part[0].u + (wide - 1) / 2, wide, bright: part.reduce((a, l) => a + l.light, 0) / wide, reach: part[wide >> 1].reach };
  }
  return best;
}

/** What hides a roof from above: the share of tree crowns and shade over a rectangle. */
function hidden(site, ground, h) {
  let trees = 0, all = 0;
  each({ x: h.x, y: h.y, w: h.W, d: h.D, turn: Math.atan2(-h.fx, h.fy) }, site.n, site.cell, 1, (i) => { all++; if (ground.luma[i] < 62 || ground.rough[i] > 24) trees++; });
  return all ? trees / all : 0;
}
const blocked = (site, h, pad) => { let hit = 0, all = 0; each({ x: h.x, y: h.y, w: h.W, d: h.D, turn: Math.atan2(-h.fx, h.fy) }, site.n, site.cell, pad, (i) => { all++; hit += site.solid[i] ? 1 : 0; }); return all ? hit / all : 1; };

/** Does something else than yard lie between a home and its street: a railway, a pond, another building? */
function cutOff(site, h, st) {
  const l = Math.hypot(st.x - h.x, st.y - h.y), steps = Math.floor(l / 1.5); let hit = 0;
  for (let i = Math.ceil(h.D / 3); i < steps; i++) { const x = h.x + ((st.x - h.x) * i) / steps, y = h.y + ((st.y - h.y) * i) / steps, q = site.solid[Math.floor(y / site.cell) * site.n + Math.floor(x / site.cell)]; if (q === 1) break; if (q > 1) hit++; }
  return hit > 2;
}

/**
 * roofs: findRoofs. Returns { homes, sheds }: homes with
 * x y fx fy W (along the street) D, found, sure, rgb, drive, reach (house to kerb), street, s, side, left, right, back (lot, metres from the walls), seed.
 */
export function layOut(site, ground, roofs) {
  const homes = [], sheds = [];
  for (const r of roofs) {
    const named = r.open?.nr && site.named?.(r.open.nr.street), st = site.street(r.x, r.y, named) ?? (r.known ? { x: r.x + 40, y: r.y, d: 40, s: 0, side: 1, chain: NOWHERE } : null);
    if (!st) continue;
    const c = Math.cos(r.turn), s = Math.sin(r.turn), tx = st.x - r.x, ty = st.y - r.y;
    // Four walls: the one that looks at the street is the front.
    const known = r.open?.fact?.front, walls = [[c, s, r.d, r.w], [-c, -s, r.d, r.w], [-s, c, r.w, r.d], [s, -c, r.w, r.d]].map(([fx, fy, W, D]) => ({ fx, fy, W, D, look: known ? fx * known[0] + fy * known[1] : (fx * tx + fy * ty) / (Math.hypot(tx, ty) || 1) })).sort((a, b) => b.look - a.look); // known: somebody has seen it (../numbers/facts.js)
    const make = (w) => ({ x: r.x, y: r.y, fx: w.fx, fy: w.fy, W: w.W, D: w.D, found: true, sure: r.sure, rgb: r.rgb, rough: r.rough, warm: r.warm, firm: r.firm, known: r.known, block: r.block, open: r.open, high: r.high, pair: r.pair, street: st.chain, s: st.s, side: st.side, dist: st.d });
    let h = make(walls[0]);
    if (!r.known && !r.block && cutOff(site, h, st)) continue;
    h.reach = kerbAhead(site, h, 0, 60) ?? st.d - st.chain.widthM / 2 - h.D / 2;
    h.drive = findDrive(site, ground, h);
    // On a corner the drive tells the front, unless the house's number does.
    if (!h.drive && walls[1].look > 0.35 && !named?.has(st.chain) && !known) { const o = make(walls[1]); o.reach = kerbAhead(site, o, 0, 45); if (o.reach != null) { o.drive = findDrive(site, ground, o); if (o.drive) h = o; } }
    h.seed = Math.floor(hash(r.x * 4, r.y * 4, 3) * 65536);
    h.area = h.W * h.D;
    if (!h.known && !h.block && (h.area < 84 || h.reach < 2.6)) { sheds.push(h); continue; }
    h.reach = Math.max(1.5, h.reach);
    homes.push(h);
  }

  // Beside a service road stand car parks as well as condominiums: there a home needs company of its own size.
  const any = near(homes), given = homes.filter((h) => h.known).length;
  const plain = site.believe?.(homes) ?? homes.filter((h) => { // believe: every house is known, and what the picture shows besides needs a number to be one (../numbers/truth.js)
    if (h.known || h.block) return true;
    // Where the map knows the homes of a place, what else looks like a roof is a yard of gravel, unless a whole block is missing.
    if (given > 0.5 * homes.length && any.around(h, 75).filter((o) => o.known).length > 1) return false;
    if (h.firm < 0.13 && h.warm > 0.045 && !(h.drive?.share > 0.9)) return false; // bare trees on brown ground have no edges
    const kin = any.around(h, 46).filter((o) => o.area > h.area * 0.6 && o.area < h.area * 1.7).length;
    return h.street.cls === 'service' ? kin >= 2 && h.sure > 0.4 && site.condos(h.x, h.y) : kin >= 2 || (kin && h.sure > 0.5) || (h.sure > 0.62 && h.drive);
  });

  // A patio, a pool's paving or a barn close behind or before a home is not a second home.
  const beside = near(plain);
  for (let i = plain.length - 1; i >= 0; i--) {
    const h = plain[i];
    if (h.known || h.block || site.believe) continue;
    if (beside.around(h, 34).some((o) => o.known && Math.hypot(o.x - h.x, o.y - h.y) < (Math.max(o.W, o.D) + Math.max(h.W, h.D)) / 2 + 2)) { sheds.push(h); h.gone = true; plain.splice(i, 1); continue; }
    if (h.street.cls === 'service') continue;
    if (beside.around(h, 34).some((o) => !o.gone && o.area >= h.area && o.street === h.street && o.side === h.side && Math.abs(o.s - h.s) < (o.W + h.W) * 0.36 && Math.hypot(o.x - h.x, o.y - h.y) < (Math.max(o.W, o.D) + Math.max(h.W, h.D)) / 2 + 3)) { h.gone = true; sheds.push(h); plain.splice(i, 1); }
  }

  // One street face at a time: neighbours, spacing, gaps.
  const faces = new Map();
  for (const h of plain) { const k = `${h.street.id}/${h.side}`; (faces.get(k) ?? faces.set(k, []).get(k)).push(h); }
  const gaps = [], stand = near(plain);
  if (!site.believe) for (const list of faces.values()) { // where every house is known no gap hides one
    list.sort((a, b) => a.s - b.s);
    // Homes behind the front row do not count for the row.
    const row = list.filter((h, i) => !list.some((o, j) => j !== i && Math.abs(o.s - h.s) < (o.W + h.W) * 0.3 && o.dist < h.dist - 14));
    const steps = []; for (let i = 1; i < row.length; i++) { const g = row[i].s - row[i - 1].s; if (g < 48) steps.push(g); }
    const step = clamp(median(steps) || 26, 13, 44), W = median(row.map((h) => h.W)), D = median(row.map((h) => h.D)), dist = median(row.map((h) => h.dist));
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i], gap = b.s - a.s, many = Math.round(gap / step) - 1;
      if (many < 1 || gap > step * 6.5 || a.street.cls === 'service' || (a.known && b.known)) continue;
      for (let k = 1; k <= many; k++) {
        const s = a.s + (gap * k) / (many + 1), [x, y, dx, dy] = place(a.street, s, a.side * dist), h = { x, y, W: W * 0.96, D: D * 0.96, found: false, sure: 0.4, street: a.street, s, side: a.side, dist, seed: Math.floor(hash(x * 4, y * 4, 5) * 65536) };
        face(h, dy * a.side, -dx * a.side);
        h.area = h.W * h.D; h.reach = dist - a.street.widthM / 2 - h.D / 2;
        if (blocked(site, h, 1) > 0.02 || stand.around(h, 60).some((o) => Math.hypot(o.x - x, o.y - y) < (Math.max(o.W, o.D) + Math.max(h.W, h.D)) / 2 + 1)) continue;
        h.hidden = hidden(site, ground, h);
        if (h.hidden < 0.55) continue; // the picture shows an open lawn: nobody lives there
        h.rgb = [a, b][k & 1].rgb.map((v) => v * (0.92 + 0.16 * hash(h.seed, 1)));
        h.drive = findDrive(site, ground, h) ?? { u: (hash(h.seed, 2) < 0.5 ? -1 : 1) * h.W * 0.27, wide: 5, bright: a.drive?.bright ?? 150, reach: h.reach, made: true };
        gaps.push(h); stand.add(h);
      }
    }
  }
  const all = plain.concat(gaps), every = near(all);
  // The lot: half way to whoever stands on that side, and to the fence behind.
  for (const h of all) {
    h.right = h.left = 9; h.back = 22;
    const kin = every.around(h, 130); h.kin = kin.length > 4 ? median(kin.map((o) => o.area)) : 0; // the size of homes round here
    for (const o of every.around(h, 70)) {
      const dx = o.x - h.x, dy = o.y - h.y;
      const u = dx * h.fy - dy * h.fx, v = dx * h.fx + dy * h.fy, ru = Math.abs(o.fy * h.fy + o.fx * h.fx) * o.W / 2 + Math.abs(o.fx * h.fy - o.fy * h.fx) * o.D / 2, rv = Math.abs(o.fy * h.fy + o.fx * h.fx) * o.D / 2 + Math.abs(o.fx * h.fy - o.fy * h.fx) * o.W / 2;
      if (Math.abs(v) < (h.D + 2 * rv) / 2) { const free = Math.max(0.6, (Math.abs(u) - h.W / 2 - ru) / 2); if (u > 0) h.right = Math.min(h.right, free); else h.left = Math.min(h.left, free); } else if (v < 0 && Math.abs(u) < (h.W + 2 * ru) / 2) h.back = Math.min(h.back, Math.max(2, (-v - h.D / 2 - rv) / 2));
    }
  }
  return { homes: all, sheds: sheds.filter((s) => s.area > 9 && every.around(s, 34).length) };
}
