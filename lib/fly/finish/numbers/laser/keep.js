import { trim } from '../source.js';

/**
 * What the laser has told of a z14 tile and the photograph of its yards, kept on this computer, so that the next visit has it at once and from any height: one record a tile, some 230 bytes a house.
 * A house is known by the place of its outline; what nobody could tell is kept too, or it would be asked again and again.
 *
 *   house: { x, z: middle of its outline (true metres of the tile), area, day: when it was solved, year: of the scan, told, laser: { turn, x, z, land, off, roofs } as roof.js gives them and bodies as lay.js lays them, or null: nothing to tell,
 *            or undefined: not asked; yard: as readYard of yard.js gives it, places from the middle of the outline, or null: nothing is sure, or undefined: not looked at }
 */
export const ROOFS = { name: 'fly-open-roofs-v1', most: 400, days: 200 }, today = (now = Date.now()) => Math.floor(now / 86400e3) - 18262; // days since 2020
const KEY = 'https://open-roofs.invalid/14/', MARK = 0x5246, VERSION = 2, HOUSE = 26, ROOF = 26, BODY = 13, YARD = 13, STEP = 4, HAS = { laser: 1, yard: 2, drive: 4 /* from 16 on: how many bodies */ }, FIELDS = ['from', 'to', 'near', 'far', 'ridge', 'start', 'end'];

export function pack(houses) {
  const v = new DataView(new ArrayBuffer(8 + houses.reduce((n, h) => n + HOUSE + ROOF * (h.laser?.roofs.length ?? 0) + BODY * (h.laser?.bodies?.length ?? 0) + (h.yard ? YARD + STEP * h.yard.way.length : 0), 0))); v.setUint16(0, MARK); v.setUint16(2, VERSION); v.setUint32(4, houses.length); let o = 8;
  const near = (x, most) => Math.max(-most, Math.min(most, Math.round(x))), i16 = (x, step) => { v.setInt16(o, near(x / step, 32767)); o += 2; }, u16 = (x, step) => { v.setUint16(o, Math.max(0, Math.min(65535, Math.round(x / step)))); o += 2; }, u8 = (x) => v.setUint8(o++, Math.max(0, Math.min(255, Math.round(x))));
  for (const { x, z, area, day, year = 0, told = 0, laser, yard } of houses) {
    u16(x + 100, 0.05); u16(z + 100, 0.05); u16(area, 0.1); u16(day, 1); u8(year ? year - 1980 : 0); u8(laser?.roofs.length ?? 0); u8(told * 255); u8((laser !== undefined ? HAS.laser : 0) | (yard !== undefined ? HAS.yard : 0) | (yard ? HAS.drive : 0) | ((laser?.bodies?.length ?? 0) << 4)); const [a, b] = laser?.land ?? [0, 0], [c, d] = laser?.off ?? [0, 0];
    i16(laser?.turn ?? 0, 1e-4); i16(laser ? laser.x - x : 0, 0.01); i16(laser ? laser.z - z : 0, 0.01); i16(a, 1e-4); i16(b, 1e-4); i16(c, 0.01); i16(d, 0.01);
    for (const q of laser?.roofs ?? []) { u8(q.dir); u8(0); for (const f of FIELDS) i16(q[f], 0.01); for (const y of [q.top, ...q.low]) u16(y, 0.01); }
    for (const q of laser?.bodies ?? []) { u8(q.dir | (q.hip ? 2 : 0)); for (const v of [q.from, q.to, q.ridge]) i16(v, 0.01); u16(q.half, 0.01); u16(q.top, 0.01); u16(q.s, 0.001); }
    if (yard) { for (const v of [yard.x, yard.z]) i16(v, 0.02); i16(Math.atan2(yard.nx, yard.nz), 1e-4); u8(yard.wide / 0.05); u8(yard.deep / 0.1); u8(yard.across / 0.05); u8(yard.bright); u8(yard.share * 255); u8(yard.side === 'front' ? 1 : 0); u8(yard.way.length); for (const p of yard.way) for (const v of p) i16(v, 0.02); }
  }
  return v.buffer;
}
/** The houses of a record; an empty list where it is none of ours. */
export function unpack(bytes) {
  const out = []; if (!(bytes?.byteLength >= 8)) return out; const v = new DataView(bytes); if (v.getUint16(0) !== MARK || v.getUint16(2) !== VERSION) return out; let o = 8;
  const i16 = (step) => { o += 2; return v.getInt16(o - 2) * step; }, u16 = (step) => { o += 2; return v.getUint16(o - 2) * step; }, u8 = () => v.getUint8(o++);
  for (let n = v.getUint32(4); n > 0 && o + HOUSE <= bytes.byteLength; n--) {
    const x = u16(0.05) - 100, z = u16(0.05) - 100, area = u16(0.1), day = u16(1), year = u8(), many = u8(), told = u8() / 255, has = u8(), turn = i16(1e-4), dx = i16(0.01), dz = i16(0.01), land = [i16(1e-4), i16(1e-4)], off = [i16(0.01), i16(0.01)], roofs = []; if (o + many * ROOF > bytes.byteLength) break;
    for (let k = 0; k < many; k++) { const q = { dir: u8() }; o++; for (const f of FIELDS) q[f] = i16(0.01); q.top = u16(0.01); q.low = [u16(0.01), u16(0.01), u16(0.01), u16(0.01)]; roofs.push(q); }
    const bodies = []; if (o + (has >> 4) * BODY > bytes.byteLength) break; for (let k = has >> 4; k > 0; k--) { const f = u8(); bodies.push({ dir: f & 1, hip: f > 1, from: i16(0.01), to: i16(0.01), ridge: i16(0.01), half: u16(0.01), top: u16(0.01), s: u16(0.001) }); }
    let yard = has & HAS.yard ? null : undefined; if (has & HAS.drive) { if (o + YARD > bytes.byteLength) break; const at = [i16(0.02), i16(0.02)], a = i16(1e-4); yard = { x: at[0], z: at[1], nx: Math.sin(a), nz: Math.cos(a), wide: u8() * 0.05, deep: u8() * 0.1, across: u8() * 0.05, bright: u8(), share: u8() / 255, side: u8() ? 'front' : 'side', way: [] }; const n = u8(); if (o + n * STEP > bytes.byteLength) break; for (let k = 0; k < n; k++) yard.way.push([i16(0.02), i16(0.02)]); }
    out.push({ x, z, area, day, year: year && year + 1980, told, laser: many ? { turn, x: x + dx, z: z + dz, land, off, roofs, ...(bodies.length && { bodies }) } : has & HAS.laser ? null : undefined, yard });
  }
  return out;
}

/** The record of a tile, without what is too old. store: a Cache, or a promise of one, or null. */
export async function kept(store, x, y, now) { try { const r = await (await store)?.match(`${KEY}${x}/${y}`), day = today(now); return r ? unpack(await r.arrayBuffer()).filter((h) => day - h.day < ROOFS.days) : []; } catch { return []; } }
export async function keep(store, x, y, houses) { try { const s = await store; await s?.put(`${KEY}${x}/${y}`, new Response(pack(houses))); await trim(s, ROOFS.most); } catch { /* the disk is full: it will be asked again */ } }

const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** find(outline { x, y, area }): the house of a record that stands there, or undefined where it was never asked for; shift: how far the laser lies beside the outlines round here, the middle of all houses. A new release of the outlines may move one by a hand. */
export function lookUp(houses) {
  const cells = new Map(), key = (x, z) => Math.floor(x / 4) * 8192 + Math.floor(z / 4); for (const h of houses) (cells.get(key(h.x, h.z)) ?? cells.set(key(h.x, h.z), []).get(key(h.x, h.z))).push(h);
  const off = houses.flatMap((h) => (h.laser ? [h.laser.off] : []));
  return { shift: [middle(off.map((d) => d[0])), middle(off.map((d) => d[1]))], find: ({ x, y, area }) => { let best, d = 1.2; for (const i of [-4, 0, 4]) for (const j of [-4, 0, 4]) for (const h of cells.get(key(x + i, y + j)) ?? []) { const far = Math.hypot(h.x - x, h.z - y); if (far < d && Math.abs(h.area - area) < 0.12 * area + 1) { d = far; best = h; } } return best; } };
}
