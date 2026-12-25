import { features, hash } from '../land/streets.js';
import { SURF } from './hall-kit.js';
import { holds } from './taken.js';

/**
 * Playing fields: which sport the map names on them, which way they lie, what
 * is painted there (paint.js) and what stands beside them. Worker side, pure.
 * Metres in the site's square, x east, y south.
 */
export const SPORT = { track: 'track', football: 'football', soccer: 'soccer', diamond: 'diamond', tennis: 'tennis', hoops: 'hoops', sand: 'sand' };
const NAMES = { american_football: SPORT.football, canadian_football: SPORT.football, soccer: SPORT.soccer, rugby: SPORT.soccer, rugby_union: SPORT.soccer, field_hockey: SPORT.soccer, lacrosse: SPORT.soccer, hockey: SPORT.soccer, multi: SPORT.soccer, australian_football: SPORT.soccer, cricket: null, baseball: SPORT.diamond, softball: SPORT.diamond, tennis: SPORT.tennis, pickleball: SPORT.tennis, basketball: SPORT.hoops, volleyball: SPORT.sand, beachvolleyball: SPORT.sand };
/** Metres long and wide, as marked out. */
const SIZE = { football: [109.7, 48.8], soccer: [100, 64], tennis: [36.6, 18.3], hoops: [28.65, 15.24], sand: [18, 9], track: [176.9, 92.5] };
const TEAMS = [[36, 64, 142], [122, 31, 40], [31, 90, 58], [200, 112, 28], [59, 42, 107], [24, 28, 34]];
/** The colours of the school round here: the same for its halls, its field and its stands. x, y: map metres anywhere on the grounds. */
export const teamOf = (x, y) => TEAMS[Math.floor(hash(Math.round(x / 700), Math.round(y / 700), 31) * TEAMS.length)];

/** The smallest rectangle round points, along one of the given directions. */
function round(points, turns) {
  let best = null;
  for (const t of turns) {
    const c = Math.cos(t), s = Math.sin(t); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const [x, y] of points) { const u = x * c + y * s, v = y * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0, d = v1 - v0, u = (u0 + u1) / 2, v = (v0 + v1) / 2; if (!best || w * d < best.w * best.d) best = { x: u * c - v * s, y: u * s + v * c, w, d, turn: t };
  }
  return best && best.d > best.w ? { ...best, w: best.d, d: best.w, turn: best.turn + Math.PI / 2 } : best;
}

/** vt: the joined tile. Returns [{ sport, x, y, w, d, turn, ring }], each field once, also one a tile's edge cuts in two. */
export function readFields(vt, m, ground, site) {
  const marks = features(vt, 'poi', m).filter((f) => f.type === 1 && (f.props.class === 'pitch' || f.props.class === 'running')).map((f) => ({ p: f.rings[0][0], what: f.props.class === 'running' ? SPORT.track : NAMES[String(f.props.subclass).split(';')[0]] })), found = [];
  for (const f of features(vt, 'landuse', m)) if (f.type === 3 && (f.props.class === 'pitch' || f.props.class === 'track')) for (const r of f.rings) {
    const box = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of r) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    const track = f.props.class === 'track', twin = found.find((q) => q.track === track && box[0] < q.box[2] - 4 && box[2] > q.box[0] + 4 && box[1] < q.box[3] - 4 && box[3] > q.box[1] + 4 && (r.some(([x, y]) => holds(q.pts, x, y)) || q.rings[0].some(([x, y]) => holds(r.map(([a, b]) => ({ x: a, y: b })), x, y))));
    if (twin) { twin.rings.push(r); for (let i = 0; i < 4; i++) twin.box[i] = i < 2 ? Math.min(twin.box[i], box[i]) : Math.max(twin.box[i], box[i]); } else found.push({ track, rings: [r], box, pts: r.map(([x, y]) => ({ x, y })) });
  }
  return found.map((q) => {
    const turns = q.rings.flatMap((r) => r.slice(1).map((p, i) => [Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), Math.atan2(p[1] - r[i][1], p[0] - r[i][0])])).filter(([l, t]) => l > 3 && (q.rings.length < 2 || Math.abs(Math.sin(2 * t)) > 0.004)).map(([, t]) => t), points = q.rings.flat(), R = round(points, turns.length ? turns : [0]);
    if (!R) return null; const inside = marks.filter((k) => k.what && Math.abs(k.p[0] - R.x) < R.w && Math.abs(k.p[1] - R.y) < R.w && q.rings.some((r) => holds(r.map(([x, y]) => ({ x, y })), k.p[0], k.p[1]))), named = q.track ? SPORT.track : (inside.find((k) => k.what === SPORT.football) ?? inside.find((k) => k.what !== SPORT.track) ?? {}).what;
    const sport = named ?? (R.w > 85 && R.w < 130 && R.d > 45 && R.d < 82 ? SPORT.soccer : null); if (!sport || (sport === SPORT.track && (R.w < 120 || R.d < 60)) || (sport === SPORT.soccer && isCourt(R, ground, site))) return null;
    const out = { sport, ...R, points }; if (sport === SPORT.diamond) Object.assign(out, plate(points, R, ground, site)); return out;
  }).filter(Boolean);
}
/** Blue courts were laid out where the map still has a pitch: they stay as the photograph shows them. */
function isCourt(R, { rgb, stride }, { cell, n }) {
  let blue = 0, all = 0; const c = Math.cos(R.turn), s = Math.sin(R.turn);
  for (let v = -R.d * 0.45; v < R.d * 0.45; v += 2) for (let u = -R.w * 0.45; u < R.w * 0.45; u += 2) { const i = Math.floor((R.x + u * c - v * s) / cell), j = Math.floor((R.y + u * s + v * c) / cell); if (i < 0 || j < 0 || i >= n || j >= n) continue; const o = (j * n + i) * stride; all++; if (rgb[o + 2] > rgb[o] + 8 && rgb[o + 2] > rgb[o + 1]) blue++; }
  return blue > 0.25 * all;
}
/** Where home plate lies and which way the batter looks: the bare infield of the photograph is the near end. */
function plate(points, R, { rgb, stride }, { cell, n }) {
  let k = 0, sx = 0, sy = 0; const ring = points.map(([x, y]) => ({ x, y })), r = Math.max(R.w, R.d) / 2;
  for (let y = R.y - r; y < R.y + r; y += 1.5) for (let x = R.x - r; x < R.x + r; x += 1.5) { if (!holds(ring, x, y)) continue; const i = Math.floor(x / cell), j = Math.floor(y / cell); if (i < 0 || j < 0 || i >= n || j >= n) continue; const o = (j * n + i) * stride; if (rgb[o] > rgb[o + 1] + 9 && rgb[o + 1] > rgb[o + 2] && rgb[o] - rgb[o + 2] > 26) { k++; sx += x; sy += y; } }
  let dx, dy; if (k > 40 && Math.hypot(R.x - sx / k, R.y - sy / k) > 0.06 * R.w) { dx = R.x - sx / k; dy = R.y - sy / k; } else { // without a picture: the corner that is nearest to a right angle between two long sides
    let best = null; for (let i = 0; i < points.length; i++) { const a = points[(i + points.length - 1) % points.length], b = points[i], c = points[(i + 1) % points.length], p = Math.hypot(a[0] - b[0], a[1] - b[1]), q = Math.hypot(c[0] - b[0], c[1] - b[1]); if (p < 8 || q < 8) continue; const cos = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (p * q), score = Math.min(p, q) * (1 - Math.abs(cos) * 1.6); if (!best || score > best.score) best = { score, b }; }
    dx = R.x - (best?.b[0] ?? R.x - 1); dy = R.y - (best?.b[1] ?? R.y); }
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const near = Math.min(...points.map(([x, y]) => (x - R.x) * dx + (y - R.y) * dy + Math.abs((y - R.y) * dx - (x - R.x) * dy) * 0.35)), far = Math.max(...points.map(([x, y]) => (x - R.x) * dx + (y - R.y) * dy)), side = points.filter(([x, y]) => (x - R.x) * dx + (y - R.y) * dy < near + 9).map(([x, y]) => (y - R.y) * dx - (x - R.x) * dy), mid = side.length ? (Math.min(...side) + Math.max(...side)) / 2 : 0;
  const home = near + (far - near) * 0.09, reach = far - home; return { dx, dy, hx: R.x + dx * home - dy * mid, hy: R.y + dy * home + dx * mid, reach, base: reach > 88 ? 27.43 : 18.29 };
}

/** Items for the canvas: strip(kind, a, b, width, seed, aux). five packs a colour. */
export function paintFields(fields, strip, PLOT, five, world) {
  for (const f of fields) {
    const c = Math.cos(f.turn), s = Math.sin(f.turn), end = (l) => [[f.x - (c * l) / 2, f.y - (s * l) / 2], [f.x + (c * l) / 2, f.y + (s * l) / 2]], seed = Math.floor(hash(Math.round(f.x + world[0]), Math.round(f.y + world[1]), 3) * 32767), team = five(teamOf(f.x + world[0], f.y + world[1]));
    if (f.sport === SPORT.diamond) { const back = 9; strip(PLOT.diamond, [f.hx - f.dx * back, f.hy - f.dy * back], [f.hx + f.dx * f.reach, f.hy + f.dy * f.reach], 2 * (f.reach * 0.72 + 9), Math.round(f.base * 100), seed & 1023); continue; }
    const [L, W] = SIZE[f.sport];
    if (f.sport === SPORT.tennis || f.sport === SPORT.hoops) { // several courts side by side may be one polygon
      const small = f.sport === SPORT.tennis && f.d < 14 && f.w < 30, long = f.sport === SPORT.tennis ? (small ? [Math.max(f.w, 14) + 6, 14.6] : [36.6, 17.6]) : [L + 3, W + 2.4], flip = !small && f.sport === SPORT.tennis && f.w > 42 && f.d < 44, n = flip ? Math.max(1, Math.round(f.w / long[1])) : f.d > 1.7 * long[1] ? Math.round(f.d / long[1]) : 1;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * (flip ? f.w / n : f.d / n), ux = flip ? -s : c, uy = flip ? c : s, x = f.x + (flip ? c : -s) * o, y = f.y + (flip ? s : c) * o; strip(PLOT[f.sport], [x - (ux * long[0]) / 2, y - (uy * long[0]) / 2], [x + (ux * long[0]) / 2, y + (uy * long[0]) / 2], long[1], seed, team); }
      continue;
    }
    const k = f.sport === SPORT.soccer ? Math.min(1.06, f.w / L, f.d / W) : f.sport === SPORT.track ? Math.min(1.05, Math.max(0.6, f.w / L)) : Math.min(1, f.w / L), [a, b] = end(L * k); strip(PLOT[f.sport], a, b, W * k, seed, team);
  }
}

/** What stands beside the fields whose middle lies in this tile: goals, stands, masts, dugouts, fences. b: hall-kit.js Bricks. */
export function buildFields(b, fields, { T, shift, world, golf }) {
  const lamps = [], ALU = [186, 189, 190], POST = [120, 122, 122], YELLOW = [238, 190, 40], WHITE = [226, 226, 220];
  for (const f of fields) {
    const X = f.x - shift, Y = f.y - shift; if (X < 0 || Y < 0 || X >= T || Y >= T) continue;
    const c = Math.cos(f.turn), s = Math.sin(f.turn), dir = [c, s], at = (u, v) => [u * c - v * s, u * s + v * c], r = (n) => hash(Math.round(f.x + world[0]), Math.round(f.y + world[1]), n), team = teamOf(f.x + world[0], f.y + world[1]);
    b.site(X / T, Y / T, Math.floor(r(1) * 255)); b.pen.size = 30;
    /** Rows of benches rising away from the field. */
    const stand = (u, v, long, rows, way) => { for (let i = 0; i < rows; i++) { const [x, z] = at(u, v + way * i * 0.86); b.box(x, z, dir, long, 0.8, 0, 0.55 + i * 0.44, { surf: SURF.paint, rgb: i & 1 ? ALU : ALU.map((q) => q * 0.9) }, { surf: SURF.paint, rgb: ALU }); } };
    const mast = (u, v, high, way) => { const [x, z] = at(u, v); b.cone(x, z, 5, 0.32, 0.16, 0, high, { surf: SURF.paint, rgb: POST }); const [x1, z1] = at(u, v + way * 0.3); for (let i = 0; i < 3; i++) b.box(x1, z1, dir, 4.6, 0.3, high - 0.6 - i * 1.15, high + 0.1 - i * 1.15, { surf: SURF.lit, a: 0, rgb: [236, 236, 226], glow: 255 }, { surf: SURF.paint, rgb: POST }); };
    if (f.sport === SPORT.football) {
      for (const e of [-1, 1]) { const [x, z] = at(e * 57, 0), pen = { surf: SURF.paint, rgb: YELLOW }; b.box(x, z, dir, 0.22, 0.22, 0, 3.05, pen, null); const [p, q] = at(e * 55.4, 0); b.box(p, q, dir, 3, 0.16, 2.95, 3.1, pen); for (const w of [-2.82, 2.82]) { const [x1, z1] = at(e * 54.9, w); b.box(x1, z1, dir, 0.14, 0.14, 3, 9.2, pen, null); } const [x2, z2] = at(e * 54.9, 0); b.box(x2, z2, dir, 0.16, 5.7, 2.97, 3.13, pen); }
      stand(0, 44, 58, 11, 1); stand(0, -44, 34, 6, -1); const [x, z] = at(0, 55); b.box(x, z, dir, 17, 3.2, 3.4, 7.6, { surf: SURF.glass, a: 1, rgb: [70, 92, 104], rgb2: team, glow: 60 }, { surf: SURF.paint, rgb: WHITE });
      const lit = r(5) < 0.5; for (const u of [-38, 38]) for (const v of [-54, 58]) { mast(u, v, 25, v < 0 ? 1 : -1); if (lit) lamps.push([...at(u * 0.62, v * 0.24).map((q, i) => q + [X, Y][i]), 44, 2.2]); }
      const [p, q] = at(74, 0); b.box(p, q, dir, 0.5, 9.5, 3.4, 8.4, { surf: SURF.paint, rgb: team }); b.text('HOME 21  GUEST 14', [p - c * 0.3, 5.3, q - s * 0.3], [-c, -s], 0.9, [255, 190, 90], 8.6, { glow: lit ? 255 : 20 }); for (const w of [-3.4, 3.4]) { const [x1, z1] = at(74, w); b.box(x1, z1, dir, 0.3, 0.3, 0, 3.4, { surf: SURF.paint, rgb: POST }, null); }
    } else if (f.sport === SPORT.soccer) {
      const L = 100 * Math.min(1.06, f.w / 100, f.d / 64), big = L > 70; for (const e of [-1, 1]) { const w = big ? 3.66 : 2.4, h = big ? 2.44 : 1.9, pen = { surf: SURF.paint, rgb: WHITE }; for (const v of [-w, w]) { const [x, z] = at(e * (L / 2), v); b.box(x, z, dir, 0.14, 0.14, 0, h, pen, null); const [p, q] = at(e * (L / 2 + 1), v); b.box(p, q, dir, 1.9, 0.08, 0, 0.1, pen, pen); } const [x, z] = at(e * (L / 2), 0); b.box(x, z, dir, 0.14, 2 * w, h - 0.1, h + 0.05, pen); const p = at(e * (L / 2 + 1.9), -w), q = at(e * (L / 2 + 1.9), w), t0 = at(e * (L / 2), -w), t1 = at(e * (L / 2), w); b.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [t1[0], h, t1[1]], [t0[0], h, t0[1]], [c * e * 0.8, 0.6, s * e * 0.8], [0, 0, 2 * w, h], 2 * w, h, { surf: SURF.mesh, rgb: WHITE, near: 1 }); }
    } else if (f.sport === SPORT.diamond) {
      const d = [f.dx, f.dy], hx = f.hx - f.x, hy = f.hy - f.y, on = (u, v) => [hx + u * d[0] - v * d[1], hy + u * d[1] + v * d[0]], mesh = (p, q, h) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], [0, 0, l, h], l, h, { surf: SURF.mesh, rgb: POST }); };
      const back = f.base > 20 ? 14 : 8, P = [on(-back * 0.2, -back), on(-back * 0.85, -back * 0.45), on(-back * 0.85, back * 0.45), on(-back * 0.2, back)]; for (let i = 0; i < 3; i++) mesh(P[i], P[i + 1], 5.2);
      const line = f.reach * 0.7071; for (const w of [-1, 1]) { mesh(on(-back * 0.2, w * back), on(line - 4, w * (line + 3)), 1.7); const [x, z] = on(f.base * 0.42, w * (f.base * 0.42 + 7.5)), t = Math.atan2(d[1], d[0]) + (w * Math.PI) / 4, D = [Math.cos(t), Math.sin(t)]; b.box(x, z, D, f.base > 20 ? 13 : 8, 2.6, 0, 2.5, { surf: SURF.barn, a: 1, rgb: team }, { surf: SURF.seam, rgb: ALU }); }
      const arc = 9; for (let i = 0; i < arc; i++) { const a = (i / arc - 0.5) * (Math.PI / 2), q = ((i + 1) / arc - 0.5) * (Math.PI / 2), R = (t) => f.reach * (1 - 0.14 * Math.abs(Math.sin(2 * t))); mesh(on(Math.cos(a) * R(a), Math.sin(a) * R(a)), on(Math.cos(q) * R(q), Math.sin(q) * R(q)), 1.7); }
      const [x, z] = on(-back * 0.85 - 5, 0), D = [-d[1], d[0]]; for (let i = 0; i < 4; i++) b.box(x - d[0] * i * 0.86, z - d[1] * i * 0.86, D, 9, 0.8, 0, 0.5 + i * 0.44, { surf: SURF.paint, rgb: ALU }, { surf: SURF.paint, rgb: ALU }); if (f.base > 20 && r(6) < 0.5) for (const [u, v] of [[-10, -34], [-10, 34], [60, -78], [60, 78]]) { const [p, q] = on(u, v); b.cone(p, q, 5, 0.3, 0.15, 0, 22, { surf: SURF.paint, rgb: POST }); b.box(p, q, D, 4, 0.3, 20, 22, { surf: SURF.lit, a: 0, rgb: [236, 236, 226], glow: 30 }, null); }
    } else if (f.sport === SPORT.tennis) {
      const w = f.w / 2 + 2.5, d = Math.max(f.d / 2 + 2, 8), Q = [at(-w, -d), at(w, -d), at(w, d), at(-w, d)]; Q.forEach((p, i) => { const q = Q[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 3, q[1]], [p[0], 3, p[1]], [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], [0, 0, l, 3], l, 3, { surf: SURF.mesh, rgb: [44, 58, 48] }); });
      const flip = f.w > 42 && f.d < 44, n = flip ? Math.max(1, Math.round(f.w / 17.6)) : f.d > 30 ? Math.round(f.d / 17.6) : 1; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * (flip ? f.w / n : f.d / n), [x, z] = flip ? at(o, 0) : at(0, o); b.box(x, z, flip ? dir : [-s, c], 11.5, 0.05, 0.05, 1.05, { surf: SURF.paint, rgb: [38, 42, 44], near: 1 }, { surf: SURF.paint, rgb: WHITE, near: 1 }); }
    } else if (f.sport === SPORT.hoops) for (const e of [-1, 1]) { const [x, z] = at(e * 15.2, 0); b.box(x, z, dir, 0.2, 0.2, 0, 3.1, { surf: SURF.paint, rgb: POST }, null); const [p, q] = at(e * 13.6, 0); b.box(p, q, dir, 0.06, 1.8, 2.75, 3.85, { surf: SURF.paint, rgb: WHITE }); const [u, v] = at(e * 13.25, 0); b.box(u, v, dir, 0.46, 0.46, 3.0, 3.06, { surf: SURF.paint, rgb: [210, 80, 30], near: 1 }); }
  }
  for (const [gx, gy] of golf?.greens ?? []) {
    const X = gx - shift, Y = gy - shift; if (X < 0 || Y < 0 || X >= T || Y >= T) continue; const r = (n) => hash(Math.round(gx + world[0]), Math.round(gy + world[1]), n), t = r(2) * 6.28, d = [Math.cos(t), Math.sin(t)]; b.site(X / T, Y / T, 7); b.pen.size = 4;
    b.box(r(3) * 6 - 3, r(4) * 6 - 3, d, 0.07, 0.07, 0, 2.5, { surf: SURF.paint, rgb: [240, 236, 200] }, null); b.box(r(3) * 6 - 3 + d[0] * 0.32, r(4) * 6 - 3 + d[1] * 0.32, d, 0.62, 0.03, 2.0, 2.45, { surf: SURF.paint, rgb: r(5) < 0.4 ? [206, 40, 36] : r(5) < 0.7 ? [240, 240, 236] : [30, 70, 170] }, null);
    if (r(6) < 0.55) for (let i = 0; i < 1 + Math.floor(r(7) * 2); i++) { const x = d[0] * (17 + 4 * i) - d[1] * 3, z = d[1] * (17 + 4 * i) + d[0] * 3; b.box(x, z, d, 2.3, 1.2, 0.15, 0.75, { surf: SURF.paint, rgb: [222, 222, 214], near: 1 }, { surf: SURF.paint, rgb: [60, 58, 54], near: 1 }); b.box(x - d[0] * 0.1, z - d[1] * 0.1, d, 1.7, 1.25, 1.8, 1.88, { surf: SURF.paint, rgb: WHITE, near: 1 }, { surf: SURF.paint, rgb: WHITE, near: 1 }); for (const u of [-0.8, 0.7]) b.box(x + d[0] * u, z + d[1] * u, d, 0.06, 1.1, 0.7, 1.8, { surf: SURF.paint, rgb: [60, 60, 60], near: 1 }, null); }
  }
  return lamps;
}

/** A yellow bus of twelve metres, its nose along dir. */
export function schoolBus(b, x, z, dir, tone = 1) {
  const Y = [246 * tone, 176 * tone, 26], at = (u) => [x + u * dir[0], z + u * dir[1]]; let [p, q] = at(-0.8); b.box(p, q, dir, 9.4, 2.44, 0.7, 3.05, { surf: SURF.bus, rgb: Y }, { surf: SURF.paint, rgb: [236, 214, 140] }); [p, q] = at(4.6); b.box(p, q, dir, 1.5, 2.1, 0.6, 1.75, { surf: SURF.paint, rgb: Y }, { surf: SURF.paint, rgb: Y }); for (const u of [-3.6, 3.9]) { [p, q] = at(u); b.box(p, q, dir, 1.05, 2.3, 0, 1.0, { surf: SURF.paint, rgb: [34, 34, 36], near: 1 }, null); }
}
