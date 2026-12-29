import { hash, place as along } from '../land/streets.js';
import { KIND_OF } from '../land/traffic-lanes.js';
import { gardenOf } from '../nature/guests.js';
import { lotCars } from './bays.js';
import { LAMP_KIND } from './lamps.js';
import { garlandsInto } from './garland-kinds.js';
import { NOBODY, TOLD, XMAS, gateOf } from './row.js';
import { FREE, PARK } from './site.js';
import { dressSquare } from './square.js';
import { EARTH, THING } from './thing-kinds.js';
import { WRAP } from './wrap-kinds.js';
import { factsAt, festive } from './styles.js';
import { draw } from './world/plans.js';
import { blockAt, treeDice } from './yule.js';

/**
 * What stands round the homes of a tile: sheds, fences, play sets, pools and
 * the rest, garden and street trees, cars in the drives. Worker side, pure.
 * A thing is four floats: place in the tile 0..1; kind + 32 * colour + its turn
 * (0..1); length * 1024 + depth, both in tenths of a metre.
 */
export const THING_WORDS = 4, CELLS = 8;
/** A car as LAND's street life keeps it (traffic.js, park): place in the tile 0..1, heading, its KIND_OF (car, suv, van, pickup) + dice, three it fills itself. kind, dice: 0..1. */
const carRow = ([x, y, dx, dy, kind, dice]) => [x, y, dx, dy, (kind < 0.4 ? 0 : kind < 0.78 ? 1 : kind < 0.82 ? 2 : 5) + Math.min(0.999, dice), 0, 0, 0];
/** Radius of a crown for a metre of its height, where it is not that of a maple. */
const SLIM = { spruce: 0.20, pine: 0.24, poplar: 0.14, cypress: 0.1, palm: 0.3, shrub: 0.6, hedge: 0.6, acacia: 0.6 };
/** Shares of homes with each thing, by what a place is like. */
const HERE = { fence: 0.2, wood: 0.4, shed: 0.13, play: 0.1, tramp: 0.07, table: 0.45, hoop: 0.13, bins: 0.14, cooler: 0.85, mail: 0.92, flag: 0.025, car: 0.62, front: 0.75, street: 1, yard: 1.3 };
const DRY = { ...HERE, fence: 0.96, wood: 1, shed: 0.1, cooler: 0.3, front: 0.5, street: 0.25, yard: 0.6 }, AUSTRALIA = { ...HERE, fence: 0.94, wood: 1, shed: 0.3, play: 0.06, hoop: 0.05, flag: 0, front: 0.6, street: 0.8 };
const EUROPE = { ...HERE, fence: 0.8, wood: 0.9, shed: 0.42, play: 0.05, tramp: 0.1, hoop: 0.02, bins: 0.3, cooler: 0, mail: 0, flag: 0, front: 0.35, street: 0.25, yard: 1.1 };
const PLAIN = { ...HERE, fence: 0.5, wood: 1, shed: 0.08, play: 0, tramp: 0.01, table: 0.1, hoop: 0, cooler: 0, mail: 0, flag: 0, front: 0.4, street: 0.3, car: 0.35 };
/** Where no suburb stands the atlas says how much grows and whether there are fences (HOUSES in ../atlas/houses.js); nobody there has a mailbox at the kerb, a hoop over the drive or a cooler at the wall. */
const custom = (place) => {
  const f = factsAt(place, 0); if (f.suburb) return f.suburb === 'oceania' ? AUSTRALIA : f.suburb === 'southwest' || f.suburb === 'california' ? DRY : f.suburb === 'southernAfrica' ? PLAIN : HERE;
  return { ...(f.bare ? PLAIN : EUROPE), fence: f.fence, shed: f.bare ? 0.04 : 0.3, play: 0, tramp: f.bare ? 0 : 0.07, table: f.bare ? 0 : 0.3, bins: f.bare ? 0 : 0.2, cooler: 0, mail: 0, hoop: 0, flag: 0, car: f.bare ? 0.18 : 0.6, front: 0.4 * f.plants, street: f.bare ? 0 : 0.25, yard: 1.3 * f.plants, garden: f.garden, wall: f.wall ?? 0, earth: EARTH[f.walls.trim().split(/\s+/)[1]] ?? 4, keeps: keeps(f.keeps) };
};
const lists = new Map();
/** 'wood .5, dog .2' as [[THING, share]]. */
const keeps = (text = '') => lists.get(text) ?? lists.set(text, text.split(',').filter(Boolean).map((s) => { const [name, share] = s.trim().split(/\s+/); return [name, Number(share)]; })).get(text);

/** What people keep round a house where no suburb stands (keeps, wall in ../atlas/houses.js): a wall with a gate, firewood under the eaves, washing, an oven, hens, a dog at the gate. Own frame of the house, metres: u to the right, v to the street. */
function yardOf({ h, r, put, S, left, right, back, wall, front, kerb, away }) {
  const half = h.w / 2, gate = Math.min(kerb - 0.9, front + 14);
  if (S.wall > r(120) && h.reach > 2.6) {
    const q = S.earth, line = (u0, v0, u1, v1) => { const long = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(long / 12); if (long > 1) for (let i = 0; i < n; i++) { const m = (i + 0.5) / n; put(THING.wall, u0 + (u1 - u0) * m, v0 + (v1 - v0) * m, Math.abs(v1 - v0) > Math.abs(u1 - u0) ? Math.PI / 2 : 0, long / n + 0.1, 0, q); } }, l = left + 0.1, e = right - 0.1, b = back + 0.1, g = Math.max(l + 2.2, Math.min(e - 2.2, away * h.w * 0.22));
    line(l, b, e, b); line(l, b, l, gate); line(e, b, e, gate); line(l, gate, g - 1.5, gate); line(g + 1.5, gate, e, gate); put(THING.gate, g, gate, 0, 0, 0, q);
    if (r(121) < 0.16) put(THING.dog, g + away * 2.6, gate - 1.8, r(122) * 6.28, 0, 0, Math.floor(r(123) * 31));
  }
  S.keeps.forEach(([name, share], i) => {
    if (r(130 + i * 7) > share) return; const a = r(131 + i * 7), b = r(132 + i * 7), side = a < 0.5 ? -1 : 1, tint = Math.floor(r(133 + i * 7) * 31), room = (side < 0 ? -half - left : right - half), behind = Math.max(1.6, Math.min(wall - back - 1, 1.5 + 5 * b));
    if (name === 'wood') { const long = Math.min(h.d * 0.72, 2.4 + 3.4 * b); if (room > 0.7) put(THING.wood, side * (half + 0.36), -h.d * 0.1, side * Math.PI / 2, long, 0, tint); }
    else if (name === 'bench') put(THING.bench, away * h.w * (0.18 + 0.2 * b), front + 0.34, 0, 0, 0, tint);
    else if (name === 'barrel') put(THING.barrel, side * (half - 0.7), front + 0.5, 0, 0, 0, tint);
    else if (name === 'dog') put(THING.dog, away * (1.4 + 2 * b), front + Math.min(6, Math.max(1.2, (kerb - front) * 0.7)), a * 6.28, 0, 0, tint);
    else if (name === 'trough') { if (kerb - front > 4) put(THING.trough, away * h.w * 0.3, kerb - 1.6, 0, 0, 0, tint); }
    else if (name === 'cart') { if (room > 2.4) put(THING.cart, side * (half + 1.5), front - 2 + 3 * b, a * 6.28, 0, 0, tint); }
    else put(THING[name], (left + right) / 2 + (b - 0.5) * Math.max(0, right - left - 7), wall - behind, name === 'washing' ? (a - 0.5) * 0.7 : a * 6.28, 0, 0, tint);
  });
}

/** The letter box stands at the street beside the mouth of the drive, on the side of its house. */
const boxAt = ({ way, across }, h) => { const [[a, b], [c, d]] = way.slice(-2), l = Math.hypot(c - a, d - b) || 1, dx = (c - a) / l, dy = (d - b) / l, far = (across / 2 + 1) * (dy * (h.x - c) - dx * (h.y - d) < 0 ? -1 : 1); return [c + dy * far - 0.6 * dx, d - dx * far - 0.6 * dy]; };

/** homes: dressed, metres from the tile's corner. T: its width, shift: metres the site reaches past it, FORM: numbers of NATURE's trees, taken(x, y): something else stands there. */
export function thingsOf(homes, site, { lamps, pools, place, T, shift, FORM, squares = [], garlands = [], taken, more }) {
  const S = custom(place), garden = Number.isFinite(place?.lat) ? gardenOf(place.lat, place.lon) : null, things = [], trees = [], cars = [], guests = [], wraps = [], inside = (x, y) => x >= 0 && y >= 0 && x < T && y < T && !taken?.(x, y);
  let own = NOBODY; const thing = (kind, x, y, dx, dy, long = 0, deep = 0, tint = 0) => { if (inside(x, y)) things.push([x, y, kind, Math.atan2(dx, dy) / (2 * Math.PI), long, deep, tint, own]); }; // own: which of the homes it belongs to
  const tree = (x, y, form, r, h, seed) => { if (!inside(x, y)) return null; const t = [x / T, y / T, FORM[form], r, h, hash(seed, 12), form]; trees.push(...t.slice(0, 6)); return t; };
  /** Small lights in a tree just planted; its size and heading as the forest keeps them (nature/guests.js). */
  const wind = (t, colours, dice, parts = 2) => { const row = WRAP[t?.[6]]; if (row !== undefined) for (let part = 0; part < (row === WRAP.spruce ? parts : 1); part++) wraps.push(t[0], t[1], row + 8 * part, Math.round(t[5] * 255) * 0.0246, Math.round(t[3] / 0.12) * 0.12, Math.round(t[4] / 0.25) * 0.25, part < 2 ? colours : 1, dice); }; // the third part of a tall tree is its coloured balls
  for (const [no, h] of homes.entries()) {
    own = no; const r = (n) => hash(h.seed, n * 6151 + 29), at = (u, v) => [h.x + h.fy * u + h.fx * v, h.y - h.fx * u + h.fy * v], put = (kind, u, v, turn = 0, ...more) => { const [x, y] = at(u, v), c = Math.cos(turn), s = Math.sin(turn); thing(kind, x, y, h.fx * c + h.fy * s, h.fy * c - h.fx * s, ...more); };
    const front = h.d / 2, kerb = -h.offZ + h.D / 2 + h.reach, left = -h.offX - h.W / 2 - Math.min(h.left, 14), right = -h.offX + h.W / 2 + Math.min(h.right, 14), wall = -h.offZ - h.D / 2, back = wall - Math.min(h.back, 26), deep = wall - back;
    // Where the drive ends at the house, and where at the street: as homes by lot have it, or as the photograph shows it (../numbers/laser/yard.js).
    const A = h.wingA, gate = gateOf(h), turned = !!gate?.nx, plain = !h.garage?.on && !turned, drive = h.yard ? gate.x : gate && !plain ? gate.x + gate.nx * 4.4 : h.sideDoors ? h.sideDoors.side * (h.w / 2 + 4.4) : h.garage?.doors && A ? A.x : h.drive ? h.drive.u - h.offX : null, away = drive > 0 ? -1 : 1, foot = gate && !plain ? gate.z : A ? front + A.out : front, tint = Math.floor(r(1) * 31);
    if (S.mail > r(2) && h.reach < 40) { h.box = h.yard ? boxAt(h.yard, h) : at((drive ?? 0) + away * -3.4, kerb - 0.45); if (h.yard) thing(THING.mailbox, ...h.box, h.fx, h.fy); else put(THING.mailbox, (drive ?? 0) + away * -3.4, kerb - 0.45); }
    if (S.cooler > r(3)) put(THING.cooler, away * (h.w / 2 + 0.75), -front * 0.5);
    if (S.bins > r(4) && drive !== null && !turned) put(THING.bins, drive - away * ((A?.w ?? 5) / 2 + 0.7), foot - 1.2);
    if (S.hoop > r(5) && drive !== null && h.reach > 7 && !turned) put(THING.hoop, drive - away * 3.5, foot + 3.2, (away * Math.PI) / 2);
    if (S.flag > r(6)) put(THING.flag, away * h.w * 0.32, front + 4.5);
    const pool = pools.get(h); let busy = false;
    if (pool) thing(pool.raised ? THING.raised : THING.pool, pool.x - shift, pool.y - shift, h.fx, h.fy, pool.w, pool.d);
    if (deep > 7) {
      if (S.table > r(7) && !pool) put(THING.table, (r(8) - 0.5) * h.w * 0.5, wall - 2.6, r(9) * 1.5, 0, 0, tint);
      if (S.shed > r(10)) put(THING.shed, r(11) < 0.5 ? left + 2.6 : right - 2.6, back + 2.4, 0, 0, 0, tint);
      if (deep > 10 && S.play > r(12) && !pool) { put(THING.playset, (left + right) / 2 + (r(13) - 0.5) * 6, back + 4.6, (r(14) - 0.5) * 1.2); busy = true; }
      if (deep > 9 && S.tramp > r(15) && !busy && !pool) put(THING.trampoline, (left + right) / 2 + (r(16) - 0.5) * (right - left) * 0.5, back + 3.4, r(17));
      if (S.fence > r(18)) { // round the garden behind the house, a hand inside the lot
        const q = r(19), kind = q < S.wood ? THING.boards : q < S.wood + 0.35 ? THING.rails : THING.pickets, near = wall + h.D * 0.35, hl = -h.offX - h.W / 2, hr = -h.offX + h.W / 2;
        const line = (u0, v0, u1, v1) => { const long = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(long / 12); if (long > 1.5) for (let i = 0; i < n; i++) { const m = (i + 0.5) / n; put(kind, u0 + (u1 - u0) * m, v0 + (v1 - v0) * m, Math.abs(v1 - v0) > Math.abs(u1 - u0) ? Math.PI / 2 : 0, long / n, 0, tint); } };
        line(left + 0.2, back + 0.2, right - 0.2, back + 0.2); line(left + 0.2, back + 0.2, left + 0.2, near); line(right - 0.2, back + 0.2, right - 0.2, near); line(left + 0.2, near, hl, near); line(hr, near, right - 0.2, near);
      }
    }
    if (S.keeps) yardOf({ h, r, put, S, left, right, back, wall, front, kerb, away });
    // Trees: one before the house, some behind along the fence, low green at the wall.
    const grown = h.era === 'new' ? 0.62 : h.era === 'old' ? 1.12 : 0.9, sort = (k) => (S.garden ? draw(S.garden, k)[0] : k < 0.40 ? 'maple' : k < 0.62 ? 'oak' : k < 0.72 ? 'birch' : k < 0.84 ? 'spruce' : k < 0.93 ? 'beech' : 'pine');
    const stand = (u, v, n, size) => { const theirs = garden?.(r(n)), age = (0.6 + 0.5 * r(n + 1)) * grown * size; if (theirs) return tree(...at(u, v), theirs.name, theirs.r * age, theirs.h * age, h.seed + n); // the region's own trees (atlas/trees.js), else those of the house's manner
      const f = sort(r(n)), tall = (f === 'shrub' || f === 'hedge' ? 1.2 + r(n + 1) : f === 'palm' ? 8 + 6 * r(n + 1) : f === 'spruce' || f === 'pine' || f === 'poplar' || f === 'cypress' ? 7 + 7 * r(n + 1) : f === 'acacia' || f === 'young' ? 4 + 4 * r(n + 1) : 6 + 8 * r(n + 1)) * grown * size; return tree(...at(u, v), f, tall * (SLIM[f] ?? 0.33 + 0.08 * r(n + 2)), tall, h.seed + n); };
    if (S.front > r(20) && h.reach > 6.5 && !(h.christmas & XMAS.tree)) { const t = stand(away * h.w * (0.16 + 0.3 * r(21)), front + (kerb - front) * (0.45 + 0.2 * r(22)), 23, 0.9), q = r(96); if (h.yule?.one && h.christmas && r(95) < 0.8) wind(t, h.yule.set, treeDice(r(97), h.yule, r(57))); else if (h.christmas && r(95) < 0.46) wind(t, q < 0.76 ? 0 : q < 0.88 ? 4 : q < 0.96 ? 1 : 5, h.yule ? treeDice(r(97), h.yule, r(57)) : r(97)); }
    for (let i = 0; i < 3; i++) if (S.yard * 0.36 > r(30 + i * 5) && deep > 6) stand(left + 1.5 + (right - left - 3) * r(31 + i * 5), back + 1 + Math.min(5, deep * 0.3) * r(32 + i * 5), 33 + i * 5, 1.1);
    for (let i = 0; i < 4; i++) { const u = -h.w / 2 + (h.w * (i + 0.5)) / 4; if (r(61 + i) < 0.42 * (S.garden ? 0.4 : 1) && !(h.porch && u > h.porch.x0 - 0.8 && u < h.porch.x1 + 0.8) && !(A && Math.abs(u - A.x) < A.w / 2 + 0.6) && !(h.style === TOLD && [h.wingB, h.rear].some((w) => w?.out > 0.2 && Math.abs(u - w.x) < w.w / 2 + 0.6))) tree(...at(u, front + 0.95), r(60) < 0.6 ? 'shrub' : 'juniper', 0.45 + 0.3 * r(66 + i), 0.7 + 0.7 * r(71 + i), h.seed + i); }
    // Guests: they come for the evening in the weeks of Christmas and leave their cars at the kerb.
    if (drive !== null && h.street?.cls === 'minor' && h.reach < 34 && r(98) < 0.17) for (const s of r(99) < 0.45 ? [0, 1] : [0]) { const [x, y] = at(away * (3.4 + 5.7 * s), kerb + 1.05), nose = r(100) < 0.8 ? away : -away; if (inside(x, y)) guests.push([x / T, y / T, h.fy * nose, -h.fx * nose, r(101 + s), r(103 + s)]); }
    // Cars before the garage.
    // Nobody has looked at its yard yet, and its lane runs beside it: of seven such houses in ten the garage opens to the side, and a car before the front would stand on the lawn as soon as that is known.
    const unsure = h.open?.yard === false && h.drive && Math.abs(h.drive.u) > h.W / 2 - 1.5;
    if (drive !== null && !unsure && S.car > r(80) && h.reach > 6) for (const s of r(81) < 0.42 ? [1, -1] : [r(82) < 0.5 ? 1 : -1]) {
      const far = 3.1 + 0.8 * r(83 + s), [x, y] = turned ? at(gate.x + gate.nx * far, gate.z + s * 1.35) : at(drive + s * 1.35, foot + far), nose = r(85 + s) < 0.7 ? -1 : 1, [dx, dy] = turned ? [h.fy * gate.nx, -h.fx * gate.nx] : [h.fx, h.fy]; if (inside(x, y)) cars.push([x / T, y / T, dx * nose, dy * nose, r(88 + s), r(91 + s)]);
    }
  }
  own = NOBODY;
  // Trees in the verge of the streets, every fourteen metres where somebody planted one and no drive comes out.
  const xmas = place?.xmas ? festive(place)[0] : 0, rounds = site.heads.filter((q) => q.r), drives = new Map(); for (const h of homes) if (h.yard) (drives.get(h.street) ?? drives.set(h.street, []).get(h.street)).push(h.yard.way.at(-1)); else if (h.drive) (drives.get(h.street) ?? drives.set(h.street, []).get(h.street)).push([h.cx + h.fy * h.drive.u + h.fx * (h.D / 2 + h.reach), h.cy - h.fx * h.drive.u + h.fy * (h.D / 2 + h.reach)]);
  for (const c of new Set(homes.map((h) => h.street))) if (c.street && c.cls === 'minor') for (const way of [-1, 1]) {
    const w = c.street.walks[way < 0 ? 0 : 1], edge = c.street.off + (way * c.street.wide) / 2, off = w ? (w + edge) / 2 : edge + way * 2.2, share = (w ? 0.62 : 0.25) * S.street, form = hash(c.id, 5) < 0.6 ? 'maple' : 'oak', big = 0.75 + 0.5 * hash(c.id, 6);
    for (let s = 11, i = 0; s < c.lenM - 9; s += 14, i++) {
      if (hash(c.id, i, way + 3) > share || c.cross.some((q) => Math.abs(q.s - s) < 10)) continue;
      const [px, py] = along(c, s, off), x = px - shift, y = py - shift; if (rounds.some((q) => Math.hypot(q.p[0] - px, q.p[1] - py) < q.r + 2) || drives.get(c)?.some((d) => Math.hypot(d[0] - x, d[1] - y) < 4.8)) continue;
      const theirs = garden?.(hash(c.id, 5)), age = (0.62 + 0.3 * hash(c.id, i, 9)) * big, tall = (6 + 4 * hash(c.id, i, 9)) * big, t = theirs ? tree(x, y, theirs.name, theirs.r * age, theirs.h * age, c.id * 97 + i) : tree(x, y, form, tall * 0.34, tall, c.id * 97 + i);
      if (xmas > 0.1 && t) { const b = blockAt(place.x + x / T, place.y + y / T, xmas); if (b.trees && hash(c.id, i, way + 41) < 0.94) wind(t, b.set, treeDice(hash(c.id, i, way + 43), b, hash(c.id, i, way + 45))); }
    }
  }
  for (const q of lamps) if (q.kind < LAMP_KIND.lot) thing(q.kind === LAMP_KIND.lantern ? THING.lantern : THING.arm, q.x - shift, q.y - shift, q.dx, q.dy);
  const folk = [], hang = garlandsInto(garlands, T), walk = (x, y, a, span, speed, dice) => { if (inside(x, y)) folk.push(x / T, y / T, Math.cos(a), Math.sin(a), KIND_OF.person + dice * 0.999, span, 0, speed); }, free = (x, y, r) => { for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const q = site.solid[Math.floor((y + j + shift) / site.cell) * site.n + Math.floor((x + i + shift) / site.cell)]; if (q !== FREE && q !== PARK) return false; } return true; };
  for (const s of squares) dressSquare({ ...s, x: s.x - shift, y: s.y - shift }, free, { thing: (kind, x, y, dx, dy, ...more) => { const l = Math.hypot(dx, dy) || 1; thing(kind, x, y, dx / l, dy / l, ...more); }, tree, wind, hang, walk });
  more?.({ tree, wind, hang, walk }); // the lights of a zoo
  // Sorted by cell, so that the lists for the draws are copies of whole stretches.
  const cell = (q) => Math.floor((q[1] / T) * CELLS) * CELLS + Math.floor((q[0] / T) * CELLS), rows = new Float32Array(things.length * THING_WORDS), from = new Uint32Array(CELLS * CELLS + 1);
  things.sort((a, b) => cell(a) - cell(b)).forEach((q, i) => { from[cell(q) + 1] = i + 1; rows.set([q[0] / T, q[1] / T, q[2] + 32 * q[6] + (((q[3] % 1) + 1) % 1) * 0.999, Math.round(Math.min(63, q[4]) * 10) * 1024 + Math.round(Math.min(63, q[5]) * 10)], i * THING_WORDS); });
  for (let i = 1; i < from.length; i++) from[i] = Math.max(from[i], from[i - 1]);
  return { rows, from, of: Uint16Array.from(things, (q) => q[7]), trees: Float32Array.from(trees), cars: Float32Array.from(cars.concat(lotCars(site, T, shift)).flatMap(carRow)), wraps: Float32Array.from(wraps), folk: Float32Array.from(guests.flatMap(carRow).concat(folk)) };
}

/** Pools the photograph shows behind homes: Map(home -> { x, y, w, d, raised }), metres in the site. */
export function findPools(homes, site, { rgb, stride }) {
  const { n, cell } = site, out = new Map();
  for (const h of homes) {
    let k = 0, su = 0, sv = 0, u0 = 99, u1 = -99, v0 = 99, v1 = -99; const deep = Math.min(h.back, 26);
    for (let v = -h.D / 2 - deep; v < -h.D / 2 - 0.5; v += cell) for (let u = -h.W / 2 - Math.min(h.left, 12); u < h.W / 2 + Math.min(h.right, 12); u += cell) {
      const x = Math.floor((h.x + h.fy * u + h.fx * v) / cell), y = Math.floor((h.y - h.fx * u + h.fy * v) / cell); if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const o = (y * n + x) * stride, R = rgb[o], G = rgb[o + 1], B = rgb[o + 2]; if (!(B > R + 26 && G > R + 14 && G > 70)) continue;
      k++; su += u; sv += v; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = k * cell * cell, w = u1 - u0 + cell, d = v1 - v0 + cell; if (area < 11 || area > 130 || w > 16 || d > 16 || area < 0.38 * w * d) continue;
    const u = su / k, v = sv / k; out.set(h, { x: h.x + h.fy * u + h.fx * v, y: h.y - h.fx * u + h.fy * v, w: Math.max(3, w * 0.94), d: Math.max(2.6, d * 0.94), raised: Math.abs(w - d) < 1.4 && area < 32 && w < 7 });
  }
  return out;
}
