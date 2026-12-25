import { circle, rect } from '../kit.mjs';
import { range } from '../span.mjs';
import { letters } from '../letters.mjs';
import { column } from '../classical.mjs';
import { grid, pierced } from '../walls.mjs';

/**
 * Ferry Building, San Francisco, A. Page Brown, 1898: grey Colusa sandstone, an arcade 660 ft long with a skylit nave behind it, and a
 * clock tower of 245 ft after the Giralda in Seville; four dials 22 ft across (Wikipedia, American Planning Association).
 * The outline, the five stages of the tower and their heights: the map's building parts. x along the Embarcadero to the south-east,
 * z towards Market Street, y above the ground; the point is the tower's middle.
 */
const STONE = { sheet: 'ashlar', tint: '#c3beb0' }, TRIM = { sheet: 'limestone', tint: '#cfcabd' }, SASH = { sheet: 'panes', tint: '#7f888b', glow: 0 }, ROOF = { sheet: 'metal', tint: '#9aa39d' }, INK = { sheet: 'plain', tint: '#17181a' };
const A = -100.5, B = 101.5, BACK = -42.3, FRONT = 5, WING = 21.7, PORCH = 13.7, EAVES = 13.4, DIAL = 36.6, FACE = 6.2, R = 3.35;
const sides = (k, fn) => { for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => fn(s)); };

/** A dial of white glass, lit from behind; bars for its hours. */
function dial(k) {
  const near = k.lod === 0, n = near ? 36 : 16, z = FACE + 0.12, p = (r, t, d = 0) => [r * Math.sin(t), DIAL + r * Math.cos(t), z + d];
  k.use({ sheet: 'plain', tint: '#f1eee2', glow: 1.3, group: 1 }).face(Array.from({ length: n }, (_, i) => p(R, (-i / n) * 2 * Math.PI))); if (k.lod > 1) return;
  const band = (surface, r0, r1, d) => { k.use(surface); for (let i = 0; i < n; i++) { const a = (-i / n) * 2 * Math.PI, b = (-(i + 1) / n) * 2 * Math.PI; k.face([p(r0, a, d), p(r1, a, d), p(r1, b, d), p(r0, b, d)]); } };
  band(TRIM, R, R + 0.5, 0.16); band(INK, R - 0.16, R - 0.07, 0.03); if (!near) return;
  band(INK, 2.2, 2.27, 0.03); k.use(INK);
  for (let i = 0; i < 12; i++) { const t = (i / 12) * 2 * Math.PI, at = (r, o) => [r * Math.sin(t) + o * Math.cos(t), DIAL + r * Math.cos(t) - o * Math.sin(t), z + 0.04]; for (const o of i % 3 ? [-0.12, 0.12] : [-0.22, 0, 0.22]) k.face([at(2.34, o - 0.05), at(2.34, o + 0.05), at(3.1, o + 0.05), at(3.1, o - 0.05)]); }
}
function hands(k, site) {
  const long = site.hand === 'minute', z = FACE + (long ? 0.42 : 0.3); k.use(INK);
  sides(k, () => k.box(long ? 0.24 : 0.4, (long ? 2.95 : 2) + 0.6, 0.07, [0, -0.6, z], { bottom: true }));
}
function tower(k) {
  const near = k.lod === 0, far = k.lod > 1, lit = [0.16, 15, 60], S = { ...STONE, lit }, T = { ...TRIM, lit };
  const course = (w, y, h, out) => { const o = rect(w + out * 2, w + out * 2); k.use(T).walls(o, y, y + h); if (!far) k.cap(o, y + h).cap(o, y, { down: true }); };
  k.solid('tower', () => {
    if (far) k.use(S).walls(rect(12, 12), 8, 44); else sides(k, (s) => { // the plain shaft, a slit in the middle of each side, strips at its corners
      pierced(k, [-6, 6], [6, 6], 8, 44, near ? [[5.4, 6.6, 9.5, 12], [5.4, 6.6, 14.5, 17], [5.4, 6.6, 19, 21.5]] : [], { wall: S, glass: INK, t: 0.6 });
      if (near) for (const x of [-5.2, 5.2]) k.use(T).box(1.2, 28, 0.4, [x, 14, 6.1]); void s;
    });
    course(12, 15.6, 0.8, 0.5); course(12, 31, 0.6, 0.35); course(12, 42.2, 1.1, 0.9); course(12, 43.3, 0.7, 1.4); k.use(T).cap(rect(14.6, 14.6), 44);
    // the belfry: three arches on every side, a balustrade before it
    const stage = (w, y0, y1, n, arch, crown) => { k.use({ ...INK, tint: '#26272a' }).box(w - 1.8, y1 - y0 - 0.4, w - 1.8, [0, y0, 0]); sides(k, () => pierced(k, [-w / 2, w / 2], [w / 2, w / 2], y0, y1, far ? [] : grid(0.5, w - 0.5, (w - 1) / n, arch, [[0.7, y1 - y0 - 1.1]]), { wall: { ...S, crown }, t: 0.5, arch: true })); course(w, y1 - 0.7, 0.7, 0.55); k.use(T).cap(rect(w + 1, w + 1), y1); };
    stage(10.8, 44, 51, 3, 2.3, 0.25); if (near) sides(k, () => { for (let i = -7; i <= 7; i++) k.use(T).box(0.28, 0.8, 0.28, [i * 0.9, 44, 6.6]); k.box(14, 0.2, 0.42, [0, 44.8, 6.6], { bottom: true }); });
    stage(8.4, 51, 55.2, 3, 1.5, 0.25);
    // the little temple: columns about a core, then the lantern and its cap
    if (far) k.use(S).walls(rect(6, 6), 55.2, 61); else { k.use({ ...S, crown: 0.35 }).walls(rect(3.6, 3.6), 55.2, 61); sides(k, () => { for (const x of [-2.6, -0.87, 0.87]) column(k, { ...T, crown: 0.3 }, x, 2.6, 55.2, 60.4, 0.62); }); }
    course(5.8, 60.3, 0.8, 0.4); k.use(T).cap(rect(6.6, 6.6), 61.1);
    const n = [20, 12, 8][k.lod]; k.use({ ...S, crown: 0.4 }).lathe([[2.5, 61.1], [2.5, 64.4], [2.85, 64.5], [2.85, 65]], { sides: n }); k.use(ROOF).lathe([[2.7, 65], [2.35, 66.6], [1.5, 68], [0.5, 68.8], [0.12, 69.3]], { sides: n, hard: false }); k.use(TRIM).box(0.16, 5.6, 0.16, [0, 69.2, 0]);
    if (near) { for (let i = 0; i < 8; i++) { const t = (i / 8) * 2 * Math.PI; k.use(INK).box(0.7, 2.1, 0.2, [2.5 * Math.cos(t), 61.7, 2.5 * Math.sin(t)], { yaw: (t * 180) / Math.PI + 90 }); } }
  });
  k.solid('dials', () => sides(k, () => dial(k)));
}
/** One arcade: arches below, a pair of smaller ones over each, cornice and balustrade. */
function front(k, a, b, bay, ground, upper, eaves = EAVES) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), wall = { ...STONE, lit: 0.04 };
  pierced(k, a, b, -1, eaves, [...grid(0.6, L - 0.6, bay, ground, [[1.2, 7.4]]), ...(upper ? grid(0.6, L - 0.6, bay / 2, upper, [[9.4, 12.7]]) : [])], { wall, glass: { sheet: 'panes', tint: '#8a8f8d', crown: 0.22 }, t: 0.7, arch: true });
  if (k.lod > 1) return; const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]], mid = (o) => [(a[0] + b[0]) / 2 + n[0] * o, (a[1] + b[1]) / 2 + n[1] * o], yaw = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  for (const [y, h, o] of [[7.3, 0.6, 0.45], [eaves - 0.9, 0.9, 0.8]]) k.use({ ...TRIM, lit: 0.05 }).box(L + o, h, o, [mid(o / 2)[0], y, mid(o / 2)[1]], { yaw, bottom: true });
  if (k.lod === 0) for (let i = 1, c = Math.round((L - 1.2) / bay); i < c; i++) { const u = 0.6 + ((L - 1.2) * i) / c; k.use({ ...TRIM, lit: 0.05 }).box(0.7, 12.2, 0.35, [a[0] + d[0] * u + n[0] * 0.17, 0, a[1] + d[1] * u + n[1] * 0.17], { yaw }); }
}
function halls(k) {
  k.solid('halls', () => {
    front(k, [A, FRONT], [-WING, FRONT], 4.9, 3.3, 1.35); front(k, [WING, FRONT], [B, FRONT], 4.9, 3.3, 1.35);
    front(k, [B, FRONT], [B, BACK], 5.2, 3.3, 1.35); front(k, [A, BACK], [A, FRONT], 5.2, 3.3, 1.35); front(k, [B, BACK], [A, BACK], 5.05, 3.3, 1.35);
    // the centre stands forward: three great arches between paired columns
    for (const s of [1, -1]) { const p = [s * WING, FRONT], q = [s * WING, PORCH]; front(k, s > 0 ? q : p, s > 0 ? p : q, 4.2, 2.6, 0, 15.4); front(k, s > 0 ? [10.8, PORCH] : [-WING, PORCH], s > 0 ? [WING, PORCH] : [-10.8, PORCH], 5.2, 2.8, 1.35, 15.4); }
    pierced(k, [-10.8, PORCH], [10.8, PORCH], -1, 15.4, grid(0.4, 21.2, 6.9, 5, [[1.2, 12.6]]), { wall: { ...STONE, lit: 0.05 }, glass: { sheet: 'panes', tint: '#8a8f8d', crown: 0.35 }, t: 1.1, arch: true });
    if (k.lod === 0) for (const x of [-10.3, -3.9, -2.9, 2.9, 3.9, 10.3]) column(k, { ...TRIM, lit: 0.06 }, x, PORCH + 0.75, 1.4, 12.9, 0.95);
    k.use(TRIM).box(2 * WING + 1.4, 1.5, 1.4, [0, 13.9, PORCH + 0.4], { bottom: true }).box(24, 1.6, 1, [0, 15.4, PORCH - 0.2]);
    k.use(ROOF).cap([[-WING, PORCH], [WING, PORCH], [WING, FRONT], [-WING, FRONT]], 15.2);
    // roofs: long slopes up to the skylight over the nave
    const Z = -18, w = 5.2, y0 = EAVES, y1 = 16.4; k.use(ROOF);
    k.face([[A, y0, FRONT], [B, y0, FRONT], [B - 6, y1, Z + w], [A + 6, y1, Z + w]]).face([[B, y0, BACK], [A, y0, BACK], [A + 6, y1, Z - w], [B - 6, y1, Z - w]]); k.face([[B, y0, FRONT], [B, y0, BACK], [B - 6, y1, Z - w], [B - 6, y1, Z + w]]).face([[A, y0, BACK], [A, y0, FRONT], [A + 6, y1, Z + w], [A + 6, y1, Z - w]]);
    const G = { sheet: 'panes', tint: '#a9b2b2', crown: 0.5 }; k.use(G).walls([[A + 6, Z + w], [B - 6, Z + w], [B - 6, Z - w], [A + 6, Z - w]], y1, 18.2); k.face([[A + 6, 18.2, Z + w], [B - 6, 18.2, Z + w], [B - 6, 20.6, Z], [A + 6, 20.6, Z]]).face([[B - 6, 18.2, Z - w], [A + 6, 18.2, Z - w], [A + 6, 20.6, Z], [B - 6, 20.6, Z]]); for (const [x, s] of [[B - 6, 1], [A + 6, -1]]) k.face(s > 0 ? [[x, 18.2, Z + w], [x, 18.2, Z - w], [x, 20.6, Z]] : [[x, 18.2, Z - w], [x, 18.2, Z + w], [x, 20.6, Z]]);
  });
  if (k.lod > 1) return;
  // what the ferries read as they come in: letters 2.4 m high on the bay side of the roof, red at night
  k.use({ sheet: 'plain', tint: '#8f2a22', glow: 0.02, crown: 0.9 });
  for (const [text, x] of [['PORT OF', 30], ['SAN FRANCISCO', -36]]) letters(text, 2.4, (x0, y0, x1, y1) => { const f = [[x - x0, 14.2 + y0, BACK + 1], [x - x1, 14.2 + y0, BACK + 1], [x - x1, 14.2 + y1, BACK + 1], [x - x0, 14.2 + y1, BACK + 1]]; k.face(f, null, [0, 0, -1]); if (k.lod === 0) k.face(f.slice().reverse(), null, [0, 0, 1]); }, 1.15);
}
export default (k, site) => {
  if (site.hand) return hands(k, site);
  tower(k); halls(k); if (k.lod) return;
  for (const s of [1, -1]) { for (const z of [PORCH + 5, -14]) k.lamp([s * 13, z > 0 ? 1 : 16, z], [s * 3, 34, 0], { angle: 28, power: z > 0 ? 15 : 7, size: 1.2 }); k.lamp([s * 5.8, 44.6, 5.8], [0, 54, 0], { group: 1, angle: 50, power: 0.9 }); k.lamp([s * 5.8, 44.6, -5.8], [0, 54, 0], { group: 1, angle: 50, power: 0.9 }); k.lamp([s * 3.6, 55.6, 0], [0, 62, 0], { group: 1, angle: 50, power: 0.5 }); k.lamp([0, 55.6, s * 3.6], [0, 62, 0], { group: 1, angle: 50, power: 0.5 }); }
  for (const x of range(A + 8, B - 8, 14)) if (Math.abs(x) > 24) k.lamp([x, 0.5, FRONT + 7], [x, 9, FRONT], { angle: 48, power: 1.6 }); for (const x of [-16, -5, 5, 16]) k.lamp([x, 0.5, PORCH + 7], [x, 10, PORCH], { angle: 46, power: 1.9 });
  for (const x of range(A + 6, B - 6, 11)) k.point([x, 5.2, Math.abs(x) < WING ? PORCH + 0.8 : FRONT + 0.8], '#ffd6a0', { power: 0.7, size: 0.22 }); k.point([0, 75, 0], '#ff2a12', { power: 1, kind: 1 });
};
