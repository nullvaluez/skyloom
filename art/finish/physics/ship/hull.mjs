import { CARRIER } from '../../../../lib/fly/finish/physics/deck.js';
import { KIND } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { add, clamp, cross, edgeAt, inset, len, mix, rounded, smooth, sub, unit } from './shape.mjs';

/** Levels of the ship, m from the flight deck. */
export const SEA = -CARRIER.height, HANGAR = -10.6, GALLERY = -4.2, LIP = -1.2;
export const GREY = '#70787c', DARK = '#4b5156', BLACK = '#1b1c1e', RED = '#5a2a23', WHITE = '#d3d5d2', HALL = '#a9aca6';
/** Deck-edge lifts: two up, the one behind the island down in the hangar. */
export const LIFTS = [{ z0: -58, z1: -31 }, { z0: -21, z1: 6 }, { z0: 62, z1: 88, down: true }];
const STERN = 158, MID = -95, BEAM = 20.6;

export const EDGE = rounded(CARRIER.outline, 3, 4);
export const WALL = inset(EDGE, 1.5); // of the gallery below the deck, set back under its edge

const level = (y) => clamp((y - SEA) / (GALLERY - SEA), -0.15, 1);
/** Where the stem cuts a level, and how wide the hull is there: fine at the water, full under the deck. */
const stem = (y) => -152.5 - 11 * Math.max(0, level(y)) ** 1.15 + 2.5 * Math.min(0, level(y)) * 6;
export function half(y, z) {
  const t = Math.max(0, level(y)), e = clamp((z - stem(y)) / mix(100, 54, t ** 0.8)), bow = (1 - (1 - e) ** mix(1.9, 2.5, t)) ** mix(1.18, 0.82, t);
  const r = clamp((STERN - z) / 64), aft = mix(mix(0.74, 0.88, t), 1, 1 - (1 - r) ** 2);
  return (BEAM - 0.25 * (1 - t)) * bow * aft;
}
/** Points of an outline from its middle at the bow round one side (-1 port, 1 starboard) to z, by share of the way. */
function along(ring, side, z) {
  const front = Math.min(...ring.map((p) => p[1])), start = [1.5, front], pts = ring.filter((p) => side * (p[0] - 1.5) > 0 && p[1] < z).sort((a, b) => a[1] - b[1] || side * (a[0] - b[0]));
  // The front edge runs across, so near the bow the order is by distance along the outline, not by z.
  const path = [start, ...pts, [edgeAt(ring, z, side), z]], far = [0]; for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return (s) => { const d = s * far.at(-1); let i = 1; while (i < path.length - 1 && far[i] < d) i++; return mix(path[i - 1], path[i], clamp((d - far[i - 1]) / (far[i] - far[i - 1] || 1))); };
}

const BANDS = [[RED, -21.6, -20.1], [BLACK, -20.1, -18.4], [GREY, -18.4, HANGAR]];
const wide = (s) => [28, 12, 5][s.lod];

function bow(s) {
  const n = wide(s), share = Array.from({ length: n + 1 }, (_, i) => (i / n) ** 1.6);
  for (const side of [-1, 1]) {
    // Rows run to the right as seen from outside: on the starboard side from aft to the stem.
    const order = side > 0 ? [...share].reverse() : share, row = (y) => order.map((q) => { const z = mix(stem(y), MID, q), grown = y > HANGAR ? smooth(-114, MID, z) : 0; return [side * (grown ? mix(half(y, z), section(side, z, true).at(y), grown) : half(y, z)), y, z]; }); // the overhang grows out of the bow
    for (const [hex, y0, y1] of BANDS) { const k = Math.max(1, Math.round((y1 - y0) / [1.8, 3.5, 8][s.lod])); s.ink(hex, { wear: hex === GREY ? 0.95 : 1 }).skin(Array.from({ length: k + 1 }, (_, i) => row(mix(y0, y1, i / k)))); }
    const k = [5, 2, 1][s.lod]; s.ink(GREY, { wear: 0.8 }).skin(Array.from({ length: k + 1 }, (_, i) => row(mix(HANGAR, GALLERY, i / k))));
    // The plates flare out to the square front of the deck.
    const reach = along(WALL, side, MID), top = row(GALLERY), m = [4, 2, 1][s.lod];
    s.skin(Array.from({ length: m + 1 }, (_, i) => order.map((q, c) => { const [x, z] = reach(q), t = i / m, out = t ** 1.25; return [mix(top[c][0], x, out), mix(GALLERY, LIP, t), mix(top[c][2], z, out)]; })), { crease: 30 });
  }
}

/** The side of the hull at one place, from below the water up to the edge of the deck: [x, y] with x positive outward. sponson: does the overhang stand here? */
function section(side, z, sponson) {
  const w = side * edgeAt(WALL, z, side), foot = half(HANGAR, z), at = (y) => (sponson ? Math.max(half(y, z), mix(foot, w, smooth(HANGAR - 0.4, GALLERY + 0.6, y) * 0.35 + 0.65 * clamp((y - HANGAR) / (GALLERY - HANGAR)))) : half(y, z));
  return { w, at };
}
function sides(s) {
  for (const side of [-1, 1]) {
    const bays = side > 0 ? LIFTS : [], cuts = [MID, ...bays.flatMap((b) => [b.z0, b.z1]), STERN];
    for (let c = 0; c + 1 < cuts.length; c++) {
      const [z0, z1] = [cuts[c], cuts[c + 1]], bay = c % 2 === 1, n = Math.max(1, Math.round((z1 - z0) / [6, 14, 60][s.lod])), zs = Array.from({ length: n + 1 }, (_, i) => mix(z0, z1, i / n)), order = side > 0 ? [...zs].reverse() : zs;
      const rows = (ys, f) => ys.map((y, r) => order.map((z) => f(z, y, r)));
      for (const [hex, y0, y1] of BANDS) { const k = Math.max(1, Math.round((y1 - y0) / [2.4, 4, 8][s.lod])); s.ink(hex, { wear: hex === GREY ? 1 : 1 }).skin(rows(Array.from({ length: k + 1 }, (_, i) => mix(y0, y1, i / k)), (z, y) => [side * half(y, z), y, z])); }
      if (bay) { liftBay(s, bays[(c - 1) / 2]); continue; }
      const k = [5, 2, 1][s.lod], slope = Array.from({ length: k + 1 }, (_, i) => mix(HANGAR, GALLERY, i / k)), sec = new Map(zs.map((z) => [z, section(side, z, true)]));
      s.ink(GREY, { wear: 0.7 }).skin(rows(slope, (z, y) => [side * sec.get(z).at(y), y, z]), { crease: 25 });
      // Where the hull is wider than the deck above, a ledge.
      const shelf = zs.filter((z) => sec.get(z).at(GALLERY) - sec.get(z).w > 0.3);
      if (shelf.length > 1) { const o = side > 0 ? [...shelf].reverse() : shelf; s.ink(DARK, { wear: 0.5 }).skin([o.map((z) => [side * sec.get(z).at(GALLERY), GALLERY, z]), o.map((z) => [side * sec.get(z).w, GALLERY, z])]); }
      s.ink(GREY, { wear: 0.85 }).skin(rows([GALLERY, (GALLERY + LIP) / 2, LIP], (z, y) => [side * sec.get(z).w, y, z]), { crease: 20 });
      for (const [z, face] of [[z0, -1], [z1, 1]]) if (side > 0 && z !== MID && z !== STERN) cap(s, z, face, section(side, z, true));
    }
  }
}
/** The end of an overhang beside a lift. */
function cap(s, z, face, { w, at }) {
  const ys = [HANGAR, -9, -7.4, -5.8, GALLERY, LIP], pts = ys.map((y) => [y === LIP ? w : at(y), y, z]); pts.push([BEAM - 0.5, LIP, z], [BEAM - 0.5, HANGAR, z]);
  s.ink(GREY, { wear: 0.5 });
  for (let i = 1; i + 1 < pts.length; i++) { const t = [pts[0], pts[i], pts[i + 1]], n = cross(sub(t[1], t[0]), sub(t[2], t[0])); if (len(n) > 1e-6) s.face(n[2] * face > 0 ? t : [t[0], t[2], t[1]]); }
}

/** The opening behind a lift: frame, rails and the platform, up or down. */
function liftBay(s, { z0, z1, down }) {
  const x = half(HANGAR, (z0 + z1) / 2), y1 = -3.3;
  s.ink(GREY, { wear: 0.45 }).box([x - 0.6, y1, z0], [x, LIP + 0.2, z1], { off: 'l' });
  for (const [a, b] of [[z0, z0 + 1.3], [z1 - 1.3, z1]]) s.box([x - 0.6, HANGAR, a], [x, y1, b], { off: 'tb' });
  if (s.lod > 1) { s.ink('#2a2b2b', { kind: KIND.plain }).quad([x - 0.7, HANGAR, z1], [x - 0.7, HANGAR, z0], [x - 0.7, y1, z0], [x - 0.7, y1, z1]); return; }
  s.ink('#a33a1f', { wear: 0.2 }).box([x - 0.05, y1 - 0.25, z0 + 1.3], [x + 0.06, y1, z1 - 1.3]); // the red edge of the door
  const out = edgeAt(EDGE, (z0 + z1) / 2, 1), y = down ? HANGAR : 0;
  if (down) {
    const [a, b] = [edgeAt(EDGE, z0, 1), edgeAt(EDGE, z1, 1)], ring = [[x + 0.15, z1 - 0.35], [x + 0.15, z0 + 0.35], [a - 0.1, z0 + 0.35], [b - 0.1, z1 - 0.35]];
    s.ink('#3c4043', { rough: 0.85, wear: 0.9 }).prism(ring, y - 1.5, y, { cell: 3 });
    s.ink('#c9a21c', { kind: KIND.plain, rough: 0.7 }); for (const [p, q] of [[1, 2], [2, 3], [3, 0]]) { const [u, v] = [ring[p], ring[q]]; s.bar([u[0], y + 0.12, u[1]], [v[0], y + 0.12, v[1]], 0.12, 4); }
    s.rail([ring[1], ring[2], ring[3], ring[0]].map(([px, pz]) => [px, y, pz]), { high: 1.1, hex: '#c2c4c0' });
  }
  s.ink('#2f3336', { metal: 0.4, rough: 0.5 }); // guide rails and cables
  for (const z of [z0 + 0.7, z1 - 0.7]) { s.box([x, HANGAR - 3.2, z - 0.35], [x + 0.45, LIP, z + 0.35]); for (const q of [-0.2, 0.2]) s.line([x + 0.6, LIP, z + q], [x + 0.6, down ? HANGAR : LIP - 0.4, z + q], 0.03, '#2a2c2e'); }
  if (!down) { s.ink(DARK, { wear: 0.6 }); const n = 5; for (let i = 0; i < n; i++) { const z = mix(z0 + 2, z1 - 2, i / (n - 1)); s.box([x, LIP - 1.1, z - 0.25], [out - 1.2, LIP, z + 0.25], { taper: [0, 0, 0] }); } s.box([out - 2.2, LIP - 1.1, z0 + 0.6], [out - 1.7, LIP, z1 - 0.6]); }
}

/** The hangar as one sees it through the doors: floor, far wall, ceiling with its lamps. */
function hangar(s) {
  if (s.lod > 1) return;
  const [x0, x1, z0, z1, top] = [-18.6, BEAM - 0.6, -72, 100, -3.2], hall = { kind: KIND.plain, rough: 0.7, wear: 1 };
  s.ink('#4a4d4c', { ...hall, rough: 0.45 }).quad([x0, HANGAR, z1], [x1, HANGAR, z1], [x1, HANGAR, z0], [x0, HANGAR, z0], 4);
  s.ink('#7d807a', hall).quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], 6);
  s.ink(HALL, hall).quad([x0, HANGAR, z1], [x0, HANGAR, z0], [x0, top, z0], [x0, top, z1], 3);
  s.quad([x1, HANGAR, z1], [x0, HANGAR, z1], [x0, top, z1], [x1, top, z1], 5); s.quad([x0, HANGAR, z0], [x1, HANGAR, z0], [x1, top, z0], [x0, top, z0], 5);
  if (s.lod) return;
  s.ink('#8f928b', hall); for (let z = z0 + 6; z < z1; z += 8) s.box([x0, HANGAR, z - 0.35], [x0 + 0.7, top, z + 0.35], { off: 'lb' }); // frames
  s.ink('#6d706c', hall); for (let z = z0 + 6; z < z1; z += 8) s.box([x0, top - 0.7, z - 0.2], [x1, top, z + 0.2], { off: 't', cell: 6 });
  for (const [x, y, r, hex] of [[-17.6, -4.6, 0.28, '#b7bab3'], [-17.7, -5.5, 0.16, '#9b2a1d'], [-17.7, -6.1, 0.16, '#3b6a49']]) s.ink(hex, hall).bar([x, y, z0], [x, y, z1], r, 6);
  s.ink('#96302a', hall); for (let z = z0 + 10; z < z1; z += 24) s.box([x0, HANGAR + 0.8, z], [x0 + 0.5, HANGAR + 2.3, z + 1.4], { off: 'l' });
  s.ink('#c8a63a', hall).quad([-12, HANGAR + 0.01, z1], [-11.8, HANGAR + 0.01, z1], [-11.8, HANGAR + 0.01, z0], [-12, HANGAR + 0.01, z0], 40).quad([14, HANGAR + 0.01, z1], [14.2, HANGAR + 0.01, z1], [14.2, HANGAR + 0.01, z0], [14, HANGAR + 0.01, z0], 40);
  s.ink('#ffe2ae', { kind: KIND.lamp, wear: 0.5 }); // tubes along the ceiling
  for (const x of [-13, -5, 3, 11]) for (let z = z0 + 10; z < z1 - 3; z += 8) { s.box([x - 0.12, top - 0.75, z - 1.1], [x + 0.12, top - 0.62, z + 1.1], { off: 't', cell: 9 }); s.flood([x, top - 0.9, z], [x, HANGAR, z], { cone: 170, power: 0.42, group: 1 }); }
}

/** The square stern under the ramp: transom, the open fantail, the round end of the deck. */
function stern(s) {
  const z = STERN, port = section(-1, z, true), star = section(1, z, true), sill = HANGAR, top = -4.9, [a, b] = [-13.2, 13.2];
  for (const [hex, y0, y1] of [...BANDS.slice(0, 2), [GREY, -18.4, sill]]) { s.ink(hex, { wear: hex === GREY ? 0.9 : 1 }); s.quad([-half(y0, z), y0, z], [half(y0, z), y0, z], [half(y1, z), y1, z], [-half(y1, z), y1, z], 4); }
  s.ink(GREY, { wear: 0.8 });
  const wall = (x0, x1, y0, y1) => s.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 3);
  const out = (sec, y) => sec.at(Math.min(y, GALLERY));
  s.quad([-out(port, sill), sill, z], [a, sill, z], [a, GALLERY, z], [-out(port, GALLERY), GALLERY, z], 3); s.quad([b, sill, z], [out(star, sill), sill, z], [out(star, GALLERY), GALLERY, z], [b, GALLERY, z], 3);
  wall(a, b, top, GALLERY); s.quad([-port.w, GALLERY, z], [star.w, GALLERY, z], [star.w, LIP, z], [-port.w, LIP, z], 3);
  if (s.lod < 2) { // the fantail behind it
    const d = 9; s.ink('#6b7073', { wear: 0.8 });
    s.quad([a, sill, z - d], [b, sill, z - d], [b, top, z - d], [a, top, z - d], 3).quad([a, sill, z], [b, sill, z], [b, sill, z - d], [a, sill, z - d], 3).quad([a, top, z - d], [b, top, z - d], [b, top, z], [a, top, z], 4);
    s.quad([a, sill, z], [a, sill, z - d], [a, top, z - d], [a, top, z], 3).quad([b, sill, z - d], [b, sill, z], [b, top, z], [b, top, z - d], 3);
    s.ink(GREY); for (const x of [-6.6, 0, 6.6]) s.box([x - 0.3, sill, z - 0.8], [x + 0.3, top, z - 0.1]);
    s.rail([[a, sill, z - 0.15], [b, sill, z - 0.15]]);
    s.ink('#33383b'); for (const x of [-10, -3.4, 3.4, 10]) s.box([x - 0.6, sill, z - d], [x + 0.6, sill + 2.1, z - d + 0.12], { off: 'fb' });
    s.ink('#ffd9a0', { kind: KIND.lamp, wear: 0.45 }); for (const x of [-9.5, 0, 9.5]) { s.box([x - 0.8, top - 0.12, z - 5], [x + 0.8, top - 0.02, z - 4.8], { off: 't' }); s.flood([x, top - 0.3, z - 5], [x, sill, z - 4], { cone: 165, power: 0.3, group: 1 }); }
  }
  // The ramp: the deck bends down over its end, so that a hook or a wheel that comes too low slides up.
  const n = [6, 3, 1][s.lod], curl = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 1.35; return [163.1 + 3 * Math.sin(t) * 0.98, -3 * (1 - Math.cos(t))]; }), left = edgeAt(EDGE, 163, -1), right = edgeAt(EDGE, 163, 1), cols = [16, 6, 1][s.lod];
  const line = (zz, y) => Array.from({ length: cols + 1 }, (_, i) => [mix(left, right, i / cols), y, zz]);
  s.ink('#565b5e', { kind: KIND.deck, rough: 0.8 }).skin([...curl].reverse().map(([zz, y]) => line(zz, y)), { crease: 50 });
  const [zl, yl] = curl.at(-1);
  s.ink(GREY, { wear: 0.8 }).skin([line(STERN, GALLERY - 0.2), line(zl, yl)], { crease: 10 });
  for (const [x, f] of [[left, -1], [right, 1]]) { const pts = [[x, GALLERY - 0.2, STERN], [x, yl, zl], ...[...curl].reverse().slice(1).map(([zz, y]) => [x, y, zz]), [x, 0, STERN]]; for (let i = 1; i + 1 < pts.length; i++) s.face(f < 0 ? [pts[0], pts[i], pts[i + 1]] : [pts[0], pts[i + 1], pts[i]]); }
}

/** The flight deck itself: its painted top, its edge, the plate below the edge. */
function slab(s) {
  const lift = LIFTS[2], x = half(HANGAR, 75), top = [];
  // The lift behind the island is down: a bay in the outline. The ramp ends it aft.
  const zEnd = 163.1, ring = EDGE.filter(([, z]) => z < zEnd - 0.01), port = ring.filter(([px]) => px < 1.5), star = ring.filter(([px]) => px >= 1.5);
  const bay = [[edgeAt(EDGE, lift.z0, 1), lift.z0], [x, lift.z0], [x, lift.z1], [edgeAt(EDGE, lift.z1, 1), lift.z1]];
  top.push([edgeAt(EDGE, zEnd, -1), zEnd], ...port, ...star.filter(([, z]) => z < lift.z0), ...bay, ...star.filter(([, z]) => z > lift.z1), [edgeAt(EDGE, zEnd, 1), zEnd]);
  s.ink('#565b5e', { kind: KIND.deck, rough: 0.85 }).plate(top, 0, 1);
  s.ink('#5d6366', { wear: 0.8 });
  for (let i = 0; i + 1 < top.length; i++) { const [a, b] = [top[i], top[i + 1]]; s.quad([a[0], LIP, a[1]], [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], LIP, b[1]], 4); }
  // The plate below the edge, out to the walks; under the lifts that are up it is the lift's own.
  s.ink('#4a4f52', { wear: 0.6 });
  for (const side of [-1, 1]) for (const [z0, z1] of side < 0 ? [[-160, 158]] : [[-160, LIFTS[0].z0], [LIFTS[0].z1, LIFTS[1].z0], [LIFTS[1].z1, lift.z0], [lift.z1, 158]]) {
    const n = Math.max(1, Math.round((z1 - z0) / [6, 14, 60][s.lod])), zs = Array.from({ length: n + 1 }, (_, i) => mix(z0, z1, i / n)), o = side > 0 ? [...zs].reverse() : zs;
    s.skin([o.map((z) => [edgeAt(WALL, z, side) - side * 0.1, LIP, z]), o.map((z) => [edgeAt(EDGE, z, side), LIP, z])]);
  }
  s.quad([-12, LIP, -166], [15, LIP, -166], [15, LIP, -160], [-12, LIP, -160], 6);
  for (const { z0, z1, down } of LIFTS) if (!down) s.quad([half(HANGAR, z0), LIP, z0], [edgeAt(EDGE, z0, 1), LIP, z0], [edgeAt(EDGE, z1, 1), LIP, z1], [half(HANGAR, z1), LIP, z1], 5);
}

export function hull(s) { bow(s); sides(s); stern(s); slab(s); hangar(s); }

/** Path along the edge of the deck between two places, [x, z] and the way out from it: for walks, rafts, nets. */
export function edgePath(side, z0, z1, step = 6) {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  return Array.from({ length: n + 1 }, (_, i) => { const z = mix(z0, z1, i / n), d = 0.5, x = edgeAt(EDGE, z, side), t = unit([edgeAt(EDGE, z + d, side) - edgeAt(EDGE, z - d, side), 0, 2 * d]); return { x, z, out: [side * t[2], -side * t[0]] }; });
}
/** A point of the hull's side and the way out from it. */
export function skinAt(side, y, z) {
  const f = (yy, zz) => (yy <= HANGAR || zz < MID ? half(yy, zz) : section(side, zz, true).at(yy)), p = [side * f(y, z), y, z], n = unit([1, -(f(y + 0.2, z) - f(y - 0.2, z)) / 0.4, -(f(y, z + 0.4) - f(y, z - 0.4)) / 0.8]);
  return { p, n: [side * n[0], n[1], n[2]] };
}
export { add, STERN };
