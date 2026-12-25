import { CARRIER } from '../../../../lib/fly/finish/physics/deck.js';
import { KIND, LAMP, LENS, PART, SHIELD } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { BLACK, DARK, edgePath, GALLERY, GREY, HANGAR, LIP, skinAt, WALL } from './hull.mjs';
import { number } from './island.mjs';
import { add, edgeAt, mix } from './shape.mjs';

const WALKS = [[1, -150, -60], [1, -29, -23], [1, 8, 60], [1, 90, 150], [-1, -150, -101], [-1, -74, 36], [-1, 52, 110], [-1, 124, 150]];
const YELLOW = '#c29412', FLOOR = '#2f3437';

/** Walks below the edge of the deck, their rails, the rafts that hang there, aerials let down for flying. */
function walks(s) {
  if (s.lod > 1) return;
  for (const [side, z0, z1] of WALKS) {
    const path = edgePath(side, z0, z1, [5, 12][s.lod]), row = (d, y) => { const r = path.map((p) => [p.x + p.out[0] * d, y, p.z + p.out[1] * d]); return side > 0 ? r.reverse() : r; };
    s.ink(FLOOR, { wear: 0.4, rough: 0.8 }).skin([row(1.55, -1.72), row(-0.2, -1.72)]).skin([row(-0.2, -1.86), row(1.55, -1.86)]).ink(GREY, { wear: 0.6 }).skin([row(1.55, -1.92), row(1.55, -1.56)]);
    s.rail(row(1.52, -1.72), { rows: 2 });
    if (s.lod) continue;
    for (const p of edgePath(side, z0, z1, 5)) s.bar([p.x + p.out[0] * 1.4, -1.86, p.z + p.out[1] * 1.4], [p.x - p.out[0] * 1.45, -3.6, p.z - p.out[1] * 1.45], 0.07, 4);
    const racks = Math.floor((z1 - z0) / 15);
    for (let i = 0; i < racks; i++) {
      const z = z0 + (i + 0.6) * 15, c = edgePath(side, z, z + 0.1, 1)[0], t = [-c.out[1] * side, 0, c.out[0] * side];
      s.ink('#cfd1cd', { wear: 0.35, rough: 0.5 });
      for (const [d, y] of [[1.95, -1.95], [1.95, -1.22]]) for (const q of [-0.9, 0.9]) { const m = [c.x + c.out[0] * d, y, c.z + c.out[1] * d]; s.bar(add(m, t, q - 0.72), add(m, t, q + 0.72), 0.33, 7); }
    }
  }
  for (const [side, z] of [[1, 112], [1, 121], [1, 130], [1, 139], [-1, -112], [-1, -121], [-1, -130], [-1, 128], [-1, 137]]) { const p = edgePath(side, z, z + 0.1, 1)[0]; s.line([p.x + p.out[0] * 1.5, -1.2, p.z], [p.x + p.out[0] * 9.5, 1.3, p.z + 1], 0.045, '#c4c8c6'); if (!s.lod) s.ink(DARK).block(p.x + p.out[0] * 1.5, -1.6, p.z, 0.5, 0.7, 0.5); }
}

/** What breaks up the long grey sides: a rubbing strake, dark openings, ribs under the overhang, anchors, the number. */
function sides(s) {
  if (s.lod < 2) {
    for (const side of [-1, 1]) {
      const n = [48, 16][s.lod], zs = Array.from({ length: n + 1 }, (_, i) => mix(-146, 157, i / n)), o = side > 0 ? [...zs].reverse() : zs, row = (d, y) => o.map((z) => { const { p } = skinAt(side, HANGAR - 0.25, z); return [p[0] + side * d * Math.min(1, (z + 146) / 14), y, z]; });
      s.ink(GREY, { wear: 0.8 }).skin([row(0, HANGAR - 0.62), row(0.28, HANGAR - 0.5), row(0.28, HANGAR - 0.12), row(0, HANGAR)], { crease: 20 });
    }
    // Ribs carry the overhang: from the hull out to the gallery, deep at the hull and thin at the edge.
    for (const [side, z0, z1] of [[-1, -78, 92], [1, -92, -60], [1, 10, 58]]) for (let z = z0; z <= z1; z += [6.2, 12.4][s.lod]) {
      const at = (y) => skinAt(side, y, z).p[0], a = [at(HANGAR), HANGAR - 0.1], b = [at(GALLERY - 0.1), GALLERY - 0.1], w = 0.16, foot = [at(HANGAR), HANGAR - 1.5], mid = [mix(a[0], b[0], 0.55), mix(a[1], b[1], 0.55) - 0.75];
      const ring = [a, foot, mid, [b[0], b[1] - 0.15], b]; s.ink(GREY, { wear: 0.5 });
      for (const q of [-1, 1]) { const f = ring.map(([x, y]) => [x, y, z + q * w]); s.face((side > 0) === (q > 0) ? f.slice(0, 4) : f.slice(0, 4).reverse()); }
      for (let i = 1; i < 4; i++) { const [u, v] = [ring[i], ring[(i + 1) % 5]], f = [[u[0], u[1], z + w], [u[0], u[1], z - w], [v[0], v[1], z - w], [v[0], v[1], z + w]]; if (i < 3) s.face(side > 0 ? f : [...f].reverse()); }
    }
  }
  if (!s.lod) {
    // Openings of the gallery deck: mooring decks, stores, vents, doors to the walks.
    let k = 0;
    for (const [side, z0, z1] of [[1, -98, -61], [1, 9, 60], [1, 91, 154], [-1, -76, 154]]) for (let z = z0 + 4; z < z1 - 3; z += [5.5, 8.5, 6.5, 11][k % 4]) {
      const x = edgeAt(WALL, z, side), big = k % 5 === 2, [w, h] = big ? [3.4, 1.7] : k % 3 ? [0.95, 1.9] : [1.8, 0.9], y = big ? -3.9 : k % 3 ? LIP - 0.55 - h : -3.7; k++;
      s.ink(big ? '#121415' : '#3b4145', { kind: big ? KIND.plain : KIND.steel, wear: 0.9 }).box([side > 0 ? x - 0.1 : x - 0.05, y, z - w / 2], [side > 0 ? x + 0.05 : x + 0.1, y + h, z + w / 2], { cell: 3 });
      if (big) s.rail([[x + side * 0.12, y, z - w / 2], [x + side * 0.12, y, z + w / 2]], { high: 0.95, rows: 2 });
    }
    for (const side of [-1, 1]) { // the anchor in its pocket
      const { p, n } = skinAt(side, -8.6, -147), c = add(p, n, 0.1);
      s.ink('#15181a', { wear: 0.9 }).ball(...c, 1.15, 10).ink('#2b2f31', { wear: 1 }).bar(add(c, n, 0.9), add(add(c, n, 1.1), [0, -1, 0.1], 3.2), 0.22, 6).bar(add(add(c, n, 1.1), [0, -1, 0.1], 3.2), add(add(c, n, 1.2), [0, -0.55, -0.75], 2.4), 0.2, 5).bar(add(add(c, n, 1.1), [0, -1, 0.1], 3.2), add(add(c, n, 1.2), [0, -0.55, 0.95], 2.4), 0.2, 5);
    }
  }
  for (const side of [-1, 1]) number(s, null, [0, 0, -side], 5.6, { lift: 0.06, place: (x, y, d) => { const { p, n } = skinAt(side, -16.6 + y, -116 - side * x); return { p: add(p, n, d), n }; } });
  for (const [x, y, z, r] of [[-17.6, GALLERY, 150, 1.25], [18.2, GALLERY, 152, 1.25]]) s.ink('#7b8286').block(x, y, z, 2.6, 1.1, 2.6).ink('#d9dbd8', { wear: 0.3, rough: 0.45 }).lathe(x, z, [[r, y + 1.1], [r, y + 2.3], [r * 0.86, y + 2.95], [r * 0.5, y + 3.4], [0, y + 3.55]], [14, 7, 5][s.lod], 60);
}

/** The lens at the port edge: a column of cells between two arms of green lamps, the red ones that say no. */
function lens(s) {
  const [x, y, z] = LENS, plate = [[-29, z - 4.5], [-28.4, z + 4.5], [-34, z + 4], [-34, z - 4]];
  s.ink(DARK, { wear: 0.5 }).prism([plate[2], plate[3], plate[0], plate[1]], -1.05, -0.75);
  if (s.lod > 1) return;
  s.rail([plate[1], plate[2], plate[3], plate[0]].map(([a, b]) => [a, -0.75, b]), { rows: 2 });
  s.ink('#23282b', { wear: 0.3 }).block(x, -0.75, z, 0.9, 3.4, 0.8).box([x - 3.1, y - 0.32, z - 0.18], [x + 3.1, y + 0.32, z + 0.18]).box([x - 0.95, y - 1.1, z - 0.16], [x - 0.55, y + 1.1, z + 0.16]).box([x + 0.55, y - 1.1, z - 0.16], [x + 0.95, y + 1.1, z + 0.16]);
  if (s.lod) return;
  s.ink('#0a0c0d', { kind: KIND.glass, rough: 0.1, wear: 0 }); for (let i = 0; i < 9; i++) s.box([x - 0.3, y - 1.12 + i * 0.25, z + 0.4], [x + 0.3, y - 0.9 + i * 0.25, z + 0.44], { off: 'fb' });
  s.ink(GREY).bar([x - 2.6, y - 0.3, z], [x - 1.4, -0.75, z], 0.05).bar([x + 2.6, y - 0.3, z], [x + 1.4, -0.75, z], 0.05);
}
function lensLamps(s) {
  const [x, y, z] = LENS;
  for (const q of [-1, 1]) { for (let i = 0; i < 6; i++) s.lamp([x + q * (1.2 + i * 0.36), y, z + 0.22], '#27ff7d', 1.1, { size: 0.15, kind: LAMP.datum }); for (let i = 0; i < 4; i++) s.lamp([x + q * 0.75, y - 0.9 + i * 0.6, z + 0.2], '#ff1a10', 1.6, { size: 0.17, kind: LAMP.cut }); }
  s.lamp([x, y, z + 0.5], '#ffb02e', 3.4, { size: 0.36, kind: LAMP.ball });
}

/** The platform of those who watch the approach: a grating at the port edge, their screen against the wind. */
function platform(s) {
  const ring = [[-29.6, 111], [-25.2, 111], [-23.8, 122], [-28.4, 122]].map(([x, z]) => [x, z]); s.ink(DARK, { wear: 0.5 }).prism(ring, -1.1, -0.8);
  if (s.lod) return;
  s.rail([ring[1], ring[0], ring[3]].map(([x, z]) => [x, -0.8, z]), { rows: 2 });
  s.ink('#5c6468').block(-26, -0.8, 111.6, 1.4, 1.25, 0.5).bar([-29.4, -0.8, 111.4], [-29.4, 1.3, 111.4], 0.05).bar([-25.4, -0.8, 111.4], [-25.4, 1.3, 111.4], 0.05).bar([-29.4, 1.3, 111.4], [-25.4, 1.3, 111.4], 0.05);
  s.ink('#101a1e', { kind: KIND.glass, rough: 0.05, wear: 0 }).quad([-25.4, 0.1, 111.42], [-29.4, 0.1, 111.42], [-29.4, 1.25, 111.42], [-25.4, 1.25, 111.42], 9).quad([-29.4, 0.1, 111.44], [-25.4, 0.1, 111.44], [-25.4, 1.25, 111.44], [-29.4, 1.25, 111.44], 9);
}

/** Blast deflectors behind the two catapults, lying flat: the game stands them up. And the shuttles. */
function catapults(s) {
  CARRIER.cats.forEach((cat, i) => {
    s.at([cat.x + Math.sin(cat.turn) * SHIELD.back, 0, cat.z + Math.cos(cat.turn) * SHIELD.back], { yaw: (-cat.turn * 180) / Math.PI }, () => s.part([PART.shieldA, PART.shieldB][i], () => {
      const n = 6, w = SHIELD.wide / n;
      for (let k = 0; k < n; k++) {
        const x0 = -SHIELD.wide / 2 + k * w + 0.05, x1 = x0 + w - 0.1;
        s.ink('#5a5a56', { rough: 0.55, metal: 0.25, wear: 1 }).box([x0, -0.14, 0], [x1, 0.045, SHIELD.long], { cell: s.lod ? 9 : 1.4 });
        if (s.lod) continue;
        s.ink('#3a3d3d', { rough: 0.6, metal: 0.3, wear: 0.8 }); for (const q of [0.25, 0.75]) s.box([mix(x0, x1, q) - 0.07, -0.42, 0.3], [mix(x0, x1, q) + 0.07, -0.14, SHIELD.long - 0.3], { off: 't' });
        s.ink('#8d8f8c', { rough: 0.3, metal: 0.8, wear: 0.1 }).bar([mix(x0, x1, 0.5), -0.3, 0.2], [mix(x0, x1, 0.5), -0.3, 2.6], 0.09, 6);
      }
      s.ink('#a42d1d', { kind: KIND.plain, rough: 0.7 }).box([-SHIELD.wide / 2, 0.045, SHIELD.long - 0.35], [SHIELD.wide / 2, 0.055, SHIELD.long], { off: 'b', cell: 2 });
    }));
    if (s.lod < 2) s.at([cat.x, 0, cat.z], { yaw: (-cat.turn * 180) / Math.PI }, () => s.part([PART.shuttleA, PART.shuttleB][i], () => s.ink('#6b6a62', { rough: 0.35, metal: 0.8, wear: 0.4 }).box([-0.16, 0, -0.75], [0.16, 0.2, 0.55], { taper: [0.05, 0.45, 0.1] }).box([-0.3, 0, -0.2], [0.3, 0.1, 0.2])));
  });
}

const wheel = (s, x, y, z, r, w) => s.ink('#141516', { kind: KIND.plain, rough: 0.9 }).bar([x - w / 2, y, z], [x + w / 2, y, z], r, [10, 6, 4][s.lod]).ink('#8b8f8d', { kind: KIND.plain, rough: 0.5 }).bar([x - w / 2 - 0.02, y, z], [x + w / 2 + 0.02, y, z], r * 0.45, 6);
/** A low tractor that pulls aircraft about. */
function tractor(s, x, z, yaw, hex = YELLOW) {
  s.at([x, 0, z], { yaw }, () => {
    for (const [a, b] of [[-0.72, -0.95], [0.72, -0.95], [-0.72, 0.95], [0.72, 0.95]]) wheel(s, a, 0.33, b, 0.33, 0.26);
    s.ink(hex, { wear: 0.6, rough: 0.5 }).block(0, 0.26, 0, 1.5, 0.52, 3.1, { taper: [0.06, 0.1, 0.05] }).block(0, 0.78, -0.95, 1.25, 0.2, 1, { taper: [0.05, 0.15, 0.02] });
    if (!s.lod) s.ink('#1d1f20', { kind: KIND.plain }).block(0.3, 0.78, 0.35, 0.5, 0.18, 0.5).block(0.3, 0.9, 0.62, 0.5, 0.45, 0.1).bar([0.3, 0.85, -0.35], [0.3, 1.15, -0.1], 0.03).ink('#e8e8e2', { kind: KIND.plain }).block(-0.35, 0.78, 0.5, 0.55, 0.32, 0.9);
  });
}
/** The big crane that lifts what has come to grief, asleep behind the island; and a fire engine. */
function crane(s, x, z, yaw) {
  s.at([x, 0, z], { yaw }, () => {
    for (const b of [-2.9, 2.9]) for (const a of [-1.35, 1.35]) wheel(s, a, 0.82, b, 0.82, 0.6);
    s.ink(YELLOW, { wear: 0.7, rough: 0.55 }).block(0, 0.9, 0, 2.7, 1, 8.6, { taper: [0.1, 0.2, 0.2] }).block(0, 1.9, 1.7, 2.5, 1.5, 3.4, { taper: [0.1, 0.1, 0.3] }).block(-0.75, 1.9, -1.3, 1.1, 1.5, 1.6, { taper: [0.08, 0.2, 0] });
    s.ink('#0d1214', { kind: KIND.glass, rough: 0.08, wear: 0 }).box([-1.24, 2.35, -2.02], [-0.26, 3.2, -1.95]);
    const a = [0.5, 2.6, 2.9], b = [0.5, 5.2, -8.6];
    if (s.lod) { s.ink(YELLOW).bar(a, b, 0.4, 4); return; }
    for (const [u, v] of [[-0.42, -0.35], [0.42, -0.35], [-0.42, 0.35], [0.42, 0.35]]) s.ink(YELLOW, { wear: 0.6 }).bar(add(a, [u, v, 0]), add(b, [u * 0.5, v * 0.5, 0]), 0.075, 5);
    for (let i = 0; i < 9; i++) { const [p, q] = [mix(a, b, i / 9), mix(a, b, (i + 1) / 9)], w = mix(0.42, 0.21, i / 9), k = i % 2 ? 1 : -1; for (const e of [-1, 1]) { s.bar(add(p, [e * w, -0.35 * k, 0]), add(q, [e * w, 0.35 * k, 0]), 0.035, 4); s.bar(add(p, [-w * k, e * 0.35, 0]), add(q, [w * k, e * 0.35, 0]), 0.035, 4); } }
    s.line(add(b, [0, -0.2, 0]), add(b, [0, -2.4, 0]), 0.03, '#202324'); s.ink('#a42d1d', { kind: KIND.plain }).ball(b[0], b[1] - 2.6, b[2], 0.3, 8);
  });
}
function engine(s, x, z, yaw) {
  s.at([x, 0, z], { yaw }, () => {
    for (const b of [-1.5, 1.4]) for (const a of [-0.95, 0.95]) wheel(s, a, 0.45, b, 0.45, 0.32);
    s.ink('#a8291d', { kind: KIND.plain, rough: 0.35 }).block(0, 0.45, 0, 2, 0.75, 4.7, { taper: [0.05, 0.1, 0.05] }).block(0, 1.2, 1, 1.9, 0.75, 2.4, { taper: [0.08, 0.05, 0.05] }).ink('#d9dad5', { kind: KIND.plain, rough: 0.4 }).block(0, 1.2, -1.2, 1.8, 0.8, 1.5, { taper: [0.1, 0.35, 0] });
    if (!s.lod) s.ink('#d9dad5', { kind: KIND.plain }).bar([0, 2.05, 0.6], [0, 2.3, -0.8], 0.07);
  });
}

/** The lamps of the landing area: few, warm, and one flash that runs ahead of the pilot along the middle. */
function stripLamps(s) {
  const { strip } = CARRIER, c = Math.cos(strip.turn), q = Math.sin(strip.turn), at = (d, off, y = 0.06) => [strip.x - d * q + off * c, y, strip.z - d * c - off * q];
  for (let d = 4; d < strip.length; d += 10.5) for (const e of [-1, 1]) s.lamp(at(d, e * (strip.width / 2 + 0.6)), '#ffc27c', 0.55, { size: 0.13 });
  for (let d = 8; d < strip.length; d += 15) s.lamp(at(d, 0), '#fff0d8', 0.9, { size: 0.13, kind: LAMP.flash });
  for (const e of [-1, 1]) for (const w of [9, 10.2, 11.4]) s.lamp(at(1, e * w), '#3dff8c', 0.8, { size: 0.13 });
  for (let i = 0; i < 6; i++) s.lamp([7.1, -2.6 - i * 2.1, 166.4 - Math.min(i, 1) * 8.2], '#ff2a14', 1.2, { size: 0.2 }); // below the ramp in line with the strip: they show whether one stands beside it
  for (const [side, z0, z1] of WALKS) for (const p of edgePath(side, z0, z1, 24)) s.lamp([p.x + p.out[0] * 0.1, -0.1, p.z], '#ff9e4d', 0.4, { size: 0.12 });
  for (const { x, z, turn } of CARRIER.cats) for (let i = 0; i <= 6; i++) for (const e of [-1.3, 1.3]) { const d = i * 15; s.lamp([x - Math.sin(turn) * d + e, 0.05, z - d * Math.cos(turn)], '#ffd9a8', 0.28, { size: 0.09 }); }
  s.lamp([0, -1.5, -166.2], '#fff0d6', 0.5, { size: 0.2 });
}

export function gear(s) {
  walks(s); sides(s); lens(s); platform(s); catapults(s);
  for (const [x, z, yaw, hex] of [[23.6, 21, 8], [23.2, 25.5, -4], [23.4, 41, 172, '#c9cbc6'], [18.2, 92, 30], [20.4, -74, -20], [14.6, 6, 60]]) tractor(s, x, z, yaw, hex);
  crane(s, 28.6, 57.6, 180); engine(s, 23, 32.6, 0);
}
export function gearLights(s) { stripLamps(s); lensLamps(s); }
export { BLACK };
