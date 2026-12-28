import { MARK } from '../homes/row.js';
import { CASING, HEAD, MASON, SILL, TURN, friezeOf, gableAt, holesOf, r2, slotAt, trimOf } from './walls.js';

/**
 * Doors and windows of a house (facts.js says what H is), each laid into what is free of its wall (walls.js): garage doors, the front door with its porch, its
 * steps, posts and lamps, and window by window storey after storey. Pure.
 */

// ---- where the shader of the homes draws its windows (hWallOf in homes/house-shader.js), so that a house keeps them when one comes near
const f32 = Math.fround, fract = (v) => f32(v - Math.floor(v));
const hash2 = (x, y) => { x = f32(x); y = f32(y); let a = fract(f32(x * f32(0.1031))), b = fract(f32(y * f32(0.1031))), c = a; const d = f32(f32(f32(a * f32(b + f32(33.33))) + f32(b * f32(c + f32(33.33)))) + f32(c * f32(a + f32(33.33)))); a = f32(a + d); b = f32(b + d); c = f32(c + d); return fract(f32(f32(a + b) * c)); };
const hash1 = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const PART = { main: 0, garage: 1, wing: 2, rear: 7 }, SIDE = { f: 1, b: 2, l: 3, r: 4 };
/** [m from the left end of the wall, middle over the floor, half its width, half its height, is it a door to the garden]. L: length of the wall; door: where on it the front door is. */
function drawn(R, id, side, storey, L, door) {
  const body = PART[id], code = SIDE[side], start = code * 11 + body * 47 + storey * 5, front = code === 1;
  if (body === 1 && front && R.garage.doors) return storey ? (L > 5 ? [[L / 2 - 0.62, 1.42, 0.44, 0.7], [L / 2 + 0.62, 1.42, 0.44, 0.7]] : [[L / 2, 1.42, 0.44, 0.7]]) : [];
  if (body === 2 && front) return [[L / 2, 1.4, Math.min(0.92, L * 0.26), 0.76]];
  const slide = code === 2 && !storey && body === 0 ? L * (0.3 + 0.4 * hash1(R.seed * 37)) : null, gap = front ? 2.55 : code === 2 ? 2.9 : 3.8, keep = front ? 0.97 : code === 2 ? 0.84 : 0.56, n = Math.max(1, Math.floor((L - 0.5) / gap)), out = slide === null ? [] : [[slide, 1.05, 1.15, 1.03, true]];
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) * L) / n; if ((slide !== null && Math.abs(u - slide) < 2.3) || (door !== null && Math.abs(u - door) < 1.55) || hash2(i + start, f32(R.seed * 191)) > keep) continue;
    const small = code > 2 && hash2(i, start + 9) < 0.3 ? 0.62 : 1; out.push([u, 1.46 + (1 - small) * 0.3, code === 2 && hash2(i, start + 3) < 0.3 ? 0.85 : 0.45, 0.73 * small]);
  }
  return out;
}

/** Hangs a lamp on a wall where there is room for it, y over the ground. */
function lamp(H, w, u, y) {
  const { walls: W } = H; if (!W.room(w, u - 0.12, u + 0.12, y - 0.25, y + 0.45)) return false; const [x, z] = W.spot(w, u, 0.004), turn = TURN[w.s];
  H.things.push({ part: 'lantern', at: [r2(x), r2(y), r2(z) + (w.s === 'f' ? 0.004 : 0)], ...(turn && { turn }) }); W.lay(w, u, 0.14, y - 0.35, y + 0.55); return true;
}

// ---- the doors of the cars
const SILL_0 = 0.04, TOP = 2.14; // m: a garage door over the ground
const wides = (list) => list.reduce((a, b) => a + b + 0.6, -0.6);
export function garageDoors(H) {
  const { cars, walls: W, F, R, known } = H; if (!cars) return; const { m, doors, side, looks } = cars, kind = (wide) => (wide > 3.6 ? 'garage8' : R.garage.kind || (known && R.own(19) < 0.4) ? 'garagelit' : 'garage');
  const put = (w, u, wide, high = TOP) => { const trim = trimOf(H, slotAt(H, w.m, w.s)); holesOf(H, w).push({ x: r2(u), y: SILL_0, w: r2(wide), h: r2(high - SILL_0), door: kind(wide), deep: 0.11, trim: high + CASING[trim] + friezeOf(H) > W.top(w, u) ? 'none' : trim }); W.lay(w, u, wide / 2 + 0.2, 0, high + 0.3); };
  /** Doors of these widths side by side in the longest free stretch of a wall, as many as go in; in a long front at the side of the drive. -> how many cars stand behind them. */
  const lay = (w, list) => {
    const [field] = W.fields(w, 0.1, TOP + 0.1).filter(([a, b]) => b - a > 2.95).sort((p, q) => q[1] - q[0] - p[1] + p[0]); if (!field) return 0; const L = field[1] - field[0]; while (list.length > 1 && wides(list) + 0.5 > L) list = list.slice(0, -1); if (list[0] > L - 0.5) list = [2.6];
    let u = w.s === 'f' && L > wides(list) + 2.6 ? (side > 0 ? field[1] - wides(list) - 0.55 : field[0] + 0.55) : (field[0] + field[1]) / 2 - wides(list) / 2; const u0 = u; for (const v of list) { put(w, u + v / 2, v); u += v + 0.6; } for (const v of [u0 - 0.42, u - 0.18]) lamp(H, w, v, F + 1.6); return list.reduce((n, v) => n + (v > 3.6 ? 2 : 1), 0);
  };
  const longest = (w) => Math.max(0, ...W.fields(w, 0.1, TOP + 0.1).map(([a, b]) => b - a)), three = R.own(25) < 0.5 ? [4.88, 2.6] : [2.6, 2.6, 2.6];
  if (cars.gate) { // where the drive leads, as the rows have them: a step aside, narrower or one door for two where the wall is not free there
    const { at, own, way } = cars.gate, w = W.of(m, looks === 'front' ? 'f' : side > 0 ? 'r' : 'l'), high = w ? Math.min(TOP, W.top(w, at) - friezeOf(H) - 0.02) : 0, [field] = w ? W.fields(w, 0.2, high - 0.05).filter(([p, q]) => at > p - 1 && at < q + 1 && q - p > 2.5).sort((p, q) => Math.abs(at - (p[0] + p[1]) / 2) - Math.abs(at - (q[0] + q[1]) / 2)) : [];
    if (field) {
      const room = field[1] - field[0] - 0.3, two = Math.min(2.6, own * 0.44), three = [Math.min(4.84, own * 0.5), Math.min(2.56, own * 0.28)]; let list = doors > 2 ? [[-0.165 * own, three[0]], [0.31 * own, three[1]]] : doors > 1 ? [[-0.235 * own, two], [0.235 * own, two]] : [[0, Math.min(4.88, own - 0.9)]];
      const ends = () => [Math.min(...list.map(([u, wide]) => way * u - wide / 2)), Math.max(...list.map(([u, wide]) => way * u + wide / 2))]; if (ends()[1] - ends()[0] > room) list = [[0, Math.min(room, doors > 1 && room > 4.2 ? 4.88 : 2.6)]];
      const [p, q] = ends(), u0 = Math.max(field[0] + 0.15 - p, Math.min(field[1] - 0.15 - q, at)); for (const [u, wide] of list) put(w, u0 + way * u, wide, high); for (const u of own > 4 ? [p - 0.21, q + 0.21] : [q + 0.21]) lamp(H, w, u0 + u, F + 1.75); return;
    }
  }
  if (looks !== 'front') { // the wall that lies farthest out on that side, the longest of those that lie nearly as far
    const out = W.list.filter((w) => w.s === (side > 0 ? 'r' : 'l') && longest(w) > 2.95), far = Math.max(...out.map((w) => side * w.at)), [w] = out.filter((q) => side * q.at > far - 4).sort((p, q) => Math.min(9, longest(q)) - Math.min(9, longest(p)) || side * (q.at - p.at));
    const n = w ? lay(w, looks === 'court' && doors > 2 ? [4.88] : doors > 2 ? three : doors > 1 ? [2.6, 2.6] : [4.88]) : 0; if (n) { if (n < doors && looks === 'court') { const f = W.of(m, 'f'); if (f) lay(f, [2.6]); } return; }
  }
  const w = W.of(m, 'f'), mid = (m.x0 + m.x1) / 2, L = m.x1 - m.x0; if (!w) return;
  if (H.exact) { // under measured roofs: in the foremost part on that side what goes in, the rest in the part beside it
    let left = Math.max(1, doors === 1 && L > 5.4 ? 2 : doors); left -= lay(w, left > 2 && L > 8.6 ? [4.88, 2.6] : left > 1 && L > 5.4 ? [4.88] : [2.6]);
    if (left > 0) { const [f] = W.list.filter((q) => q.s === 'f' && q.m !== m && longest(q) > 2.95 && q.m !== H.at?.m).sort((p, q) => Math.abs((p.a + p.b) / 2 - mid) - Math.abs((q.a + q.b) / 2 - mid)); if (f && Math.abs((f.a + f.b) / 2 - mid) < 9) lay(f, left > 1 && longest(f) > 5.4 ? [4.88] : [2.6]); } return;
  }
  // As the homes of the rows have them.
  const high = Math.min(TOP, W.top(w, mid) - friezeOf(H) - 0.02), one = (u, wide) => { if (W.room(w, u - wide / 2 - 0.12, u + wide / 2 + 0.12, 0.2, high - 0.05)) put(w, u, wide, high); };
  if (doors === 2) { const g = Math.min(2.6, L * 0.44); one(mid - L * 0.235, g); one(mid + L * 0.235, g); } else if (doors > 2 && L > 7.4) { one(m.x0 + L * 0.335, Math.min(4.84, L * 0.5)); one(m.x0 + L * 0.81, Math.min(2.56, L * 0.28)); } else one(mid, Math.min(4.88, L - 0.9));
  for (const k of L > 4 ? [-1, 1] : [1]) lamp(H, w, mid + k * (L / 2 - 0.24), F + 1.75);
}

// ---- the front door
/** Where posts stand between the ends of a porch: even, but nobody walks into one who comes out of the door at x: beside it stand two, and the rest between them and the ends. told: somebody has counted them. */
function postsOf(a, b, x, door, count, told) {
  if (count === 1) return [Math.abs(a - x) > Math.abs(b - x) ? a : b]; const even = Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1)); if (!even.some((u) => Math.abs(u - x) < door)) return even; if (told) return even.map((u, i) => (Math.abs(u - x) < door && i && i < count - 1 ? x + (u < x ? -door : door) : u)).filter((u, i, l) => !i || u - l[i - 1] > 0.6);
  const fill = (p, q) => { const k = Math.max(1, Math.round((q - p) / 2.6)); return Array.from({ length: k }, (_, i) => p + ((q - p) * i) / k); };
  return [...(x - door - a > 1.15 ? [...fill(a, x - door), x - door] : [a]), ...(b - x - door > 1.15 ? [...fill(x + door, b), b] : [b])].filter((u) => Math.abs(u - x) > door - 0.25);
}
export function frontDoor(H) {
  const { R, F, walls: W, known } = H, { own } = R; let w = H.at && W.of(H.at.m, 'f'), x = H.at?.x ?? 0, tall = 2.08;
  const fits = (q, u, wide) => !!q && W.room(q, u - wide / 2 - 0.16, u + wide / 2 + 0.16, F + 0.1, F + tall + 0.07), N = H.niche; if (N && !(w && W.room(w, x - N.w / 2 - 0.3, x + N.w / 2 + 0.3, F + 0.1, F + N.h + 0.25))) H.niche = H.porch = null;
  /** The widest place in the front, and never among the doors of the cars. */
  const place = () => {
    for (const { q, a, b } of W.list.filter((q) => q.s === 'f' && !q.m.foot).flatMap((q) => W.fields(q, F + 0.1, F + tall + 0.07).map(([a, b]) => ({ q, a, b, l: b - a - (q.put.length || (H.cars?.m === q.m && q.m !== H.main) ? 9 : 0) }))).sort((p, q) => q.l - p.l)) {
      const u = r2((a + b) / 2), v = b - a < 1.4 ? null : fits(q, u, 0.96) ? u : W.near(q, u, 0.7, F + 0.1, F + tall + 0.07, 9); if (v !== null) return [q, r2(v)];
    } return null;
  };
  if (!H.niche && !fits(w, x, 0.96)) { // the porch leaves it no room, or its wall is low: rather a low door than none, and rather a house without a garage than one without a door
    let at = null; for (const low of [2.08, 1.96, 1.84]) { tall = low; if ((at = fits(w, x, 0.96) ? [w, x] : place())) break; }
    if (!at) { tall = 2.08; for (const q of W.list) if (q.s === 'f' && q.put.length) { q.put.length = 0; H.holes.delete(q.m); } H.things = H.things.filter((t) => t.part !== 'lantern'); at = place(); } if (!at) return; [w, x] = at; H.at = { x, z: w.at, m: w.m };
    const P = H.porch; if (P && (x < P.x0 + 0.6 || x > P.x1 - 0.6 || P.z < w.at || P.z - w.at > 4)) { H.porch = null; if (!H.exact || H.roof?.id !== 'porch') { H.roof = null; W.masses = W.masses.filter((m) => m.id !== 'porch'); W.list.forEach((q) => { q.known.clear(); q.near = q.near.filter((p) => p.m.id !== 'porch'); }); } }
  }
  const Z = w.at, trim = trimOf(H, slotAt(H, w.m, 'f')), one = own(18) < 0.5 ? 'door' : 'door6'; let wide = 0.96;
  if (H.niche) { // it stands back in the wall, and what one sees round it is the lining of the hole
    const n = H.niche, band = trim === 'band' ? { trim, band: 0.13 } : { trim: 'brick' }, lights = n.w > 2.2; wide = n.w;
    const inside = [{ x: 0, y: r2(F + 0.02), w: lights ? 1.86 : 0.96, h: tall, door: lights ? 'entry' : one, trim: 'brick', deep: 0.05 }, ...(n.high && n.h > 4.2 ? [{ x: 0, y: r2(F + 2.75), w: 1.5, h: r2(Math.min(1.5, n.h - 3.25)), kind: 'fixed', bars: [3, 2], trim: 'brick', deep: 0.05 }] : [])];
    holesOf(H, w).push({ x, y: r2(F), w: n.w, h: r2(n.h), arch: n.arch, niche: n.deep, ...band, holes: inside }); W.lay(w, x, n.w / 2 + 0.3, 0, F + n.h + 0.4);
  } else {
    if (own(17) < 0.4 && fits(w, x, 1.86)) wide = 1.86; W.lay(w, x, wide / 2 + 0.14, 0, F + tall + 0.32); holesOf(H, w).push({ x, y: r2(F + 0.02), w: wide, h: tall, door: wide > 1 ? 'entry' : one, deep: 0.06, trim });
  }
  H.door = { x, z: Z, wide, w }; const beside = H.niche ? wide / 2 + 0.45 : wide / 2 + 0.34; for (const s of own(14) < 0.5 ? [-1, 1] : [1, -1]) if (lamp(H, w, x + s * beside, F + 1.72) && !H.niche) break;

  if (H.porch) for (const [a, b, y] of w.put) if (y <= 0 && (a > x || b < x)) { if (a > x) H.porch.x1 = Math.min(H.porch.x1, a - 0.12); else H.porch.x0 = Math.max(H.porch.x0, b + 0.12); } // no porch goes on before the garage doors
  const P = H.porch, step = (z, y, half) => H.things.push({ slab: [r2(x - half), r2(z), r2(x + half), r2(z + 0.32)], y: r2(y), side: 'foot' });
  if (!P) { H.things.push({ slab: [r2(x - 0.8), r2(Z), r2(x + 0.8), r2(Z + 0.9)], y: r2(F * 0.98), side: 'foot' }); step(Z + 0.9, F * 0.5, 0.6); H.steps = Z + 1.22; return; }
  const [x0, x1, z1] = [r2(P.x0), r2(P.x1), r2(P.z)], n = F > 0.4 ? 2 : 1, back = H.niche ? r2(Z - H.niche.deep + 0.03) : r2(Z - 0.1), side = H.skirt || H.second === 'ledge' ? 'base' : 'foot', deep = H.niche ? [[x0, r2(Z + 0.02)], [r2(x - wide / 2 + 0.02), r2(Z + 0.02)], [r2(x - wide / 2 + 0.02), back], [r2(x + wide / 2 - 0.02), back], [r2(x + wide / 2 - 0.02), r2(Z + 0.02)], [x1, r2(Z + 0.02)]] : [[x0, back], [x1, back]];
  H.things.push({ pad: [...deep, [x1, z1], [x0, z1]], y: r2(F), side }); H.steps = z1 + n * 0.32; for (let i = 1; i <= n; i++) step(z1 + (i - 1) * 0.32, F * (1 - i / (n + 1)), 0.85); if (P.y === null) return;
  const run = x1 - x0, top = r2(P.y - 0.24), z = r2(z1 - 0.2), told = known?.columns > 0 && run / Math.max(1, known.columns - 1) > 1.1, count = told ? known.columns : H.roof?.small || run < 2.4 ? 2 : 1 + Math.min(5, Math.max(1, Math.floor(run / 2.3 + 0.5)));
  const like = own(12) < (H.skirt || H.second === 'ledge' ? 0.75 : known ? 0 : 0.25) ? 'taper' : own(13) < 0.5 ? 'post' : 'round', posts = postsOf(x0 + 0.3, x1 - 0.3, x, Math.max(wide / 2 + 0.3, 0.85), count, told);
  H.things.push({ beam: [[r2(x0 + (P.left ? -0.25 : 0.02)), top, z], [r2(x1 + (P.right ? 0.25 : -0.02)), top, z]], h: 0.24 }, ...posts.map((u) => ({ part: like === 'taper' && top - F < 2.05 ? 'post' : like, at: [r2(u), r2(F), z], H: r2(top - F) }))); H.posts = posts;
}

// ---- windows, storey by storey: where the homes of the rows have them; under roofs that were measured, in even bays of what is free
export function windows(H) {
  const { R, F, hs, tall, walls: W, door, cars } = H, { own } = R, bars = [[3, 2], [3, 1], [2, 1], [1, 1]][R.windows], low = R.windows === 0 && { low: bars }, louver = ['louver', 'shutter', 'batten'][Math.floor(own(16) * 3)], shut = !!(R.marks & MARK.shutters), frieze = friezeOf(H);
  /** u: along the wall, floor: of its storey, y: its middle over that, half: half its width and height, shift: how far beside it may go; slide: a door to the garden. -> does it lie there now? */
  const put = (w, u, floor, y, [hx, hy], { slide = false, shutters = false, shift = 0.9 } = {}) => {
    const slot = slotAt(H, w.m, w.s), trim = trimOf(H, slot), wide = hx * 2, need = hx + (trim === 'band' ? 0.13 : 0.12);
    for (const up of slide ? [0] : [0, 0.25, 0.5, 0.75]) { // over a lower roof its sill lies higher
      const y0 = floor + y - hy + up, ends = Math.min(W.top(w, u - hx), W.top(w, u + hx)) - frieze; let y1 = floor + y + hy, head = CASING[trim]; if (hy * 2 - up < Math.min(0.75, hy * 1.6)) return false;
      if (y1 + head > ends - 0.02) { if (w.m[w.s].t) { y1 = ends; head = 0; } else y1 = ends - head - 0.02; } if (y1 - y0 < Math.min(0.7, hy * 1.6)) return false; // under the board of the eave it goes up to that board, under a gable it stays below the slope
      const top = y1 + head - (head ? 0 : 0.03), v = (shutters ? W.near(w, u, need + 0.42, y0 - 0.1, top, shift) : null) ?? W.near(w, u, need, y0 - 0.1, top, shift); if (v === null) continue; const wings = shutters && W.room(w, v - need - 0.42, v + need + 0.42, y0 - 0.1, top); W.lay(w, v, need + (wings ? 0.42 : 0.04), y0 - 0.15, y1 + 0.2);
      holesOf(H, w).push({ x: r2(v), y: r2(y0), w: r2(wide), h: Math.round((y1 - r2(y0)) * 1e4) / 1e4, bars: slide ? null : bars, trim, deep: MASON.has(H.paints[slot][0]) ? 0.07 : 0.03, ...(!slide && low), ...(trim === 'band' && { band: 0.11 }), ...(!head && { head: false }), ...(slide && { kind: 'fixed' }), ...((slide || wide > 1.4) && { parts: wide > 2.4 ? [1, 1, 1] : [1, 1] }), ...(wings && { shutters: louver, shutterW: 0.36 }) }); return true;
    }
    return false;
  };
  for (const [k, w] of W.list.entries()) {
    const L = w.b - w.a, front = w.s === 'f', at = (u) => (front || w.s === 'l' ? w.a + u : w.b - u), gap = front ? 2.55 : w.s === 'b' ? 2.9 : 3.8, keep = front ? 0.97 : w.s === 'b' ? 0.84 : 0.56; if (L < 1.2) continue;
    for (let i = 0; i < tall; i++) {
      const floor = F + i * hs, id = w.m === H.main ? 'main' : w.m.id; if ((w.m.foot ?? 0) > floor + 1) continue;
      if (!H.exact) for (const [u, y, hx, hy, slide] of drawn(R, id, w.s, i, L, front && !i && door?.w === w ? door.x - w.a : null)) put(w, at(u), floor, y, [hx, hy], { slide, shutters: shut && front && hx < 0.6 && L > 2.1 && !(id === 'garage' && i), shift: hx > 0.8 ? 0.6 : 0.9 });
      const garage = cars?.m === w.m && w.m !== H.main && cars.looks !== 'front' && front && !i, fields = [0, 0.4, 0.75].map((up) => W.fields(w, floor + SILL + up, floor + HEAD - 0.4)).find((f) => f.some(([a, b]) => b - a > 1.2)) ?? [];
      fields.forEach(([a, b], j) => {
        const l = b - a, taken = w.put.some((q) => q[0] < b && q[1] > a && q[2] < floor + HEAD && q[3] > floor + SILL); if (l < 1.2 || (!H.exact && (l < 2.6 || !front || taken))) return;
        const gable = front && !w.m.f.t && l > 2.6 && l < 6.8 && !garage, n = gable ? 1 : garage ? Math.max(1, Math.min(2, Math.floor(l / 2.2))) : Math.max(1, Math.floor((l - 0.3) / gap)), dice = (q) => own(k * 53 + i * 31 + j * 7 + q);
        for (let q = 0; q < n; q++) { if (n > 1 && dice(q) > keep) continue; const wide = gable ? (l > 4.4 && dice(0) < 0.5 ? 2.5 : 1.76) : w.s === 'b' && dice(q + 99) < 0.3 && l / n > 2.6 ? 1.74 : 0.9; put(w, a + ((q + 0.5) * l) / n, floor, (HEAD + SILL) / 2, [Math.min(wide, l - 0.5) / 2, (HEAD - SILL) / 2], { shutters: shut && front && wide < 1, shift: 0.5 }); }
      });
    }
    // A vent high in the gable, where nothing else is.
    if (w.m[w.s].t || L < 3 || hash1(R.seed * 19 + (PART[w.m.id] ?? 3)) > 0.7) continue; const mid = (w.a + w.b) / 2, top = W.top(w, mid), board = front ? gableAt(H, w.m) : null, y = Math.max(Math.min(top - 1.25, top - L * 0.12), board === null ? 0 : board + 0.55); if (top - y < 0.95 || !W.room(w, mid - 0.45, mid + 0.45, y - 0.55, y + 0.55)) continue;
    const [x, z] = W.spot(w, mid, 0), turn = TURN[w.s]; H.things.push({ part: 'gablevent', at: [r2(x), r2(y - 0.375), r2(z)], ...(turn && { turn }) }); W.lay(w, mid, 0.4, y - 0.5, y + 0.5);
  }
}
