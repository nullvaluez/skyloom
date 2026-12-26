import { FAMILIES } from '../families.js';
import { topOf } from '../blocks/looks.js';
import { PIECE, PIECES } from '../kit.js';

/**
 * What stands on a roof: chosen by place, by kind of building and by its size,
 * set square to the building, clear of the parapet, of each other and of the
 * parts that rise above. The same building always gets the same roof.
 */
const chance = (seed, k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
/** material.js cityHash */
export const cityHash = (x, y) => { const f = (v) => v - Math.floor(v), a = f(x * 0.1031), b = f(y * 0.1031), d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33); return f((a + b + 2 * d) * (a + d)); };
const segment = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy))); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
const within = (p, ring) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[j].y > p.y) !== (ring[i].y > p.y) && p.x < ((ring[i].x - ring[j].x) * (p.y - ring[j].y)) / (ring[i].y - ring[j].y) + ring[j].x) hit = !hit; return hit; };
const ASIA = new Set(['japan', 'hongkong', 'east-asia']), SOUTH = new Set(['latam', 'tropical', 'africa']), PADS = new Set(['pacific', 'sanfrancisco', 'southwest', 'latam', 'japan', 'hongkong', 'arid', 'east-asia']);

/** [piece, how many] for a flat roof of `area` m2, biggest first. `r` draws a stable chance. */
function wanted({ region, family, H, area, narrow, home }, r) {
  const name = FAMILIES[family].name, glass = name === 'curtain' || name === 'precast_grid', shed = name === 'shed', york = region === 'manhattan' || region === 'brooklyn', list = [];
  const add = (piece, n) => { if (n >= 1) list.push([PIECE[piece], Math.floor(n)]); };
  const some = (k, share, n = 1) => (r(k) < share ? n : 0);
  if (shed) { add('handler', area / 420 + r(1)); add('skylight', Math.min(30, area / 110)); add('solar', some(2, 0.18, area / 260)); add('vents', area / 300 + 1); return list; }
  if (H > 95 && narrow > 23 && PADS.has(region) && r(3) < 0.55) add('helipad', 1);
  if (H > 110 && glass) add('crane', 1);
  if (H > 30) {
    if (glass) { add('cooler', Math.min(6, area / 330 + r(4))); add('chiller', Math.min(6, area / 420 + r(5))); }
    else add('lift', area > 900 ? 2 : 1);
    if (york && !glass) add('tank', some(6, 0.82, area > 620 && r(7) < 0.5 ? 2 : 1));
    if (!glass && area > 420) add('chiller', some(8, 0.4, 1 + area / 1400));
    if (ASIA.has(region)) add('panels', 1 + area / 700);
  } else if (H > 12 && !home) {
    add('stairs', H > 18 && area > 260 ? some(9, 0.6) : 1);
    if (H > 18 && area > 260) add('lift', 1);
    if (york) add('tank', some(6, H > 20 ? 0.62 : 0.10));
    if (ASIA.has(region)) add('panels', some(10, 0.6));
  }
  add('garden', some(11, H > 12 && area > 260 ? 0.13 : 0, 1 + area / 500));
  add('terrace', some(12, H > 9 && H < 120 ? 0.17 : 0, 1 + r(13) * 2));
  if (area > 260) add('handler', area / 520 + r(14));
  if (SOUTH.has(region)) add('cistern', some(15, 0.75, 1 + area / 260));
  if (region === 'arid') { add('panels', some(16, 0.4)); add('dish', some(17, 0.5, 2)); }
  add('solar', some(18, york ? 0.04 : 0.1, 1 + area / 240));
  add('skylight', some(19, H < 30 ? 0.5 : 0.12, 1 + area / 160));
  add('units', (ASIA.has(region) || SOUTH.has(region) || region === 'arid' ? area / 90 : area / 210) + r(20) * 0.9);
  add('mast', some(21, H > 60 ? 0.35 : 0.08));
  add('dish', some(22, 0.12));
  add('vents', Math.min(9, area / 95 + r(23)));
  return list;
}

/** Puts one piece on a building's roof: kind, plan in tile units, height, turn, size, paint. */
export const stander = (tile, anchorX, anchorZ) => (type, x, y, h, yaw, scale, rgb) => { const [X, Z] = tile.toLocal(x, y); tile.kit.push(type, X, h, Z, yaw, scale, rgb[0], rgb[1], rgb[2], anchorX, anchorZ); };
export function furnish(tile, b) {
  const { m, kit, toLocal, fields, region } = tile, { axis, seed, tint, anchorX, anchorZ, H } = b, r = (k) => chance(seed + b.area * 0.37, k);
  const own = tile.number.get(b.item), yawOf = (ux, uy) => Math.atan2(uy, ux);
  const put = (type, x, y, h, yaw, scale = 1, rgb = tint) => { const [X, Z] = toLocal(x, y); kit.push(type, X, h, Z, yaw, scale, rgb[0], rgb[1], rgb[2], anchorX, anchorZ); };
  if (b.form === 'pitched') return chimneys();
  if (b.form === 'mansard') { dormers(); stacks(); houses(); return; }

  // Candidates on the roof's own axes, tried in a fixed order.
  const taken = [], { ux, uy, o } = axis;
  const settle = (rings, floor, list, open) => {
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity, k = 100;
    for (const p of rings[0]) { const x = (p.x - o.x) * m, y = (p.y - o.y) * m, s = x * ux + y * uy, t = y * ux - x * uy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    for (const [type, n] of list) {
      const R = PIECES[type].r, rows = type === PIECE.skylight || type === PIECE.handler || type === PIECE.solar || type === PIECE.cooler;
      let made = 0;
      for (let tries = 0; made < n && tries < 7 + n * 4; tries++) {
        k++;
        let s = s0 + R + (s1 - s0 - 2 * R) * r(k), t = t0 + R + (t1 - t0 - 2 * R) * r(k + 0.5);
        if (s1 - s0 < 2 * R || t1 - t0 < 2 * R) break;
        if (rows) { const g = R * 2.05; s = s0 + R + Math.floor((s - s0 - R) / g + 0.5) * g; t = t0 + R + Math.floor((t - t0 - R) / g + 0.5) * g; } // set out in rows
        const p = { x: o.x + (s * ux - t * uy) / m, y: o.y + (s * uy + t * ux) / m };
        if (!within(p, rings[0]) || rings.some((ring, i) => i && within(p, ring))) continue;
        if (taken.some((q) => Math.abs(q.s - s) < q.R + R && Math.abs(q.t - t) < q.R + R)) continue;
        if (rings.some((ring) => ring.some((a, i) => segment(p, a, ring[(i + 1) % ring.length]) * m < R * 0.92))) continue;
        if (open && open.some((ring) => within(p, ring) || ring.some((a, i) => segment(p, a, ring[(i + 1) % ring.length]) * m < R))) continue;
        if (fields.top(p.x, p.y) > H + 1.5) continue; // under another part
        taken.push({ s, t, R });
        put(type, p.x, p.y, floor, yawOf(ux, uy) + (r(k + 0.25) < 0.5 ? 0 : Math.PI) + (type === PIECE.dish || type === PIECE.crane ? r(k + 0.7) * 6 : 0), 0.9 + 0.25 * r(k + 0.75));
        made++;
      }
    }
  };
  const list = b.look?.top ? topOf(b.look.top, b, r, PIECE) : wanted({ region, family: b.family, H, area: b.area, narrow: b.narrow, home: b.home }, r);
  if (b.below) { // the small things stay on the terrace round the plant room, the big ones go on top of it
    const big = new Set([PIECE.helipad, PIECE.crane, PIECE.cooler, PIECE.chiller, PIECE.tank, PIECE.lift, PIECE.mast]);
    settle(b.rings, b.floor, list.filter(([t]) => big.has(t)));
    settle(b.below.rings, b.below.floor, list.filter(([t]) => !big.has(t)), b.rings);
  } else settle(b.rings, b.floor, list);
  if (H < 26 && !b.part) stacks();

  /** Chimney stacks along the walls it shares with its neighbours, as in Paris, London and New York. */
  function stacks() {
    const ring = b.rings[0], top = b.form === 'mansard' ? b.eave : b.floor, cx = ring.reduce((q, p) => q + p.x, 0) / ring.length, cy = ring.reduce((q, p) => q + p.y, 0) / ring.length;
    let made = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], l = Math.hypot(q.x - p.x, q.y - p.y) * m; if (l < 5 || made > 5) return;
      const vx = (q.x - p.x) / l * m, vy = (q.y - p.y) / l * m, side = (cx - p.x) * -vy + (cy - p.y) * vx > 0 ? 1 : -1, nx = -vy * side, ny = vx * side, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const id = fields.at(mx - nx * 1.4 / m, my - ny * 1.4 / m); if (!id || id === own) return; // only on party walls
      const n = Math.max(1, Math.floor(l / (b.form === 'mansard' ? 6.5 : 11)));
      for (let k = 0; k < n; k++) if (r(300 + i * 9 + k) < (b.form === 'mansard' ? 0.85 : 0.55)) { const a = (k + 0.5) / n; put(PIECE.chimney, p.x + (q.x - p.x) * a + nx * 0.5 / m, p.y + (q.y - p.y) * a + ny * 0.5 / m, top, Math.atan2(vy, vx), b.form === 'mansard' ? 1.15 : 0.8); made++; }
    });
  }
  /** A long front is several houses: chimney walls stand across the roof on the lines the material draws between them (its `lot`). */
  function houses() {
    const ring = b.rings[0], { ux, uy, o } = axis, wide = 13 + 5 * cityHash(seed, 9), first = 90 * cityHash(seed, 5);
    const sign = ring.reduce((q, p, i) => { const n = ring[(i + 1) % ring.length]; return q + p.x * n.y - n.x * p.y; }, 0) > 0 ? 1 : -1;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], l = Math.hypot(q.x - p.x, q.y - p.y) * m; if (l < 17) return;
      const vx = (q.x - p.x) / l * m, vy = (q.y - p.y) / l * m, s = vx * ux + vy * uy, t = vy * ux - vx * uy, way = s + 0.137 * t < 0 ? -1 : 1;
      const from = way * (((p.x - o.x) * ux + (p.y - o.y) * uy) * m * s + ((p.y - o.y) * ux - (p.x - o.x) * uy) * m * t); // along the eaves, as the material counts
      for (let a = 0; a < 40; a++) {
        const at = (way > 0 ? Math.ceil((from + first) / wide) + a : Math.floor((from + first) / wide) - a) * wide - first, d = (at - from) * way;
        if (d > l - 3.5) break;
        if (d < 3.5) continue;
        for (const deep of b.narrow > 12.5 ? [3.4, 7.6] : [3.6]) {
          const x = p.x + (vx * d - vy * sign * deep) / m, y = p.y + (vy * d + vx * sign * deep) / m;
          if (r(500 + i * 11 + a * 3 + deep) < 0.86 && within({ x, y }, ring) && !b.rings.some((h, k) => k && within({ x, y }, h))) put(PIECE.chimney, x, y, H - 0.9, Math.atan2(vx, -vy), 0.95);
        }
      }
    });
  }
  /** One or two chimneys beside the ridge of a house. */
  function chimneys() {
    if (b.kind === 5 || b.roofs.ridges.length === 0) return;
    const { a, b: c, h } = b.roofs.ridges[0], n = r(1) < 0.72 ? (r(2) < 0.2 ? 2 : 1) : 0;
    for (let k = 0; k < n; k++) { const t = k ? 0.86 : 0.16 + 0.3 * r(3); put(PIECE.chimney, a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, h - 1.5, Math.atan2(c.y - a.y, c.x - a.x), 0.62); }
  }
  /** Dormers over the windows of the street fronts, standing in the steep slope. */
  function dormers() {
    const ring = b.rings[0], sign = ring.reduce((q, p, i) => { const n = ring[(i + 1) % ring.length]; return q + p.x * n.y - n.x * p.y; }, 0) > 0 ? 1 : -1;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], l = Math.hypot(q.x - p.x, q.y - p.y) * m; if (l < 5) return;
      const vx = (q.x - p.x) / l * m, vy = (q.y - p.y) / l * m, ox = vy * sign, oy = -vx * sign, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      if (fields.at(mx + ox * 1.4 / m, my + oy * 1.4 / m)) return; // party walls have none
      const n = Math.min(14, Math.floor((l - 2.2) / 2.7));
      for (let k = 0; k < n; k++) { const a = (1.1 + (l - 2.2) * (k + 0.5) / n) / l; put(PIECE.dormer, p.x + (q.x - p.x) * a - ox * 0.12 / m, p.y + (q.y - p.y) * a - oy * 0.12 / m, b.eave + 0.25, Math.atan2(-ox, oy), 1, [0.6, 0.6, 0.6]); }
    });
  }
}
