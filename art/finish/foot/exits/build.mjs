/**
 * The table of the ways out: node art/finish/foot/exits/build.mjs [folder with the facts A.json .. D.json]
 * What people really do and what holds a door shut comes from facts.json beside this file: each number with the page it was read on. What nobody publishes is reckoned here,
 * from the size of the door and of the cabin, or it is OURS, and says so. Writes lib/fly/finish/foot/exit/table.js; with a folder it gathers facts.json anew first.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { imp } from '../../../../scripts/finish/_physics-world.mjs';

const here = new URL('./', import.meta.url), [from] = process.argv.slice(2);
if (from) {
  const kept = {}, pages = [], place = new Map();
  for (const l of 'ABCD') {
    const file = JSON.parse(readFileSync(`${from}/${l}.json`, 'utf8'));
    const at = (i) => { const s = file.sources[i], key = s?.url; if (!key) return null; if (!place.has(key)) { place.set(key, pages.length); pages.push({ url: key, title: s.title }); } return place.get(key); };
    const src = (o) => [...new Set((o?.src ?? []).map(at).filter((x) => x !== null))];
    for (const [id, f] of Object.entries(file)) {
      if (id === 'sources' || id === 'body') continue;
      kept[id] = { real: f.real, from: f.from, sure: f.sure, open_kt: f.limits.open_kt, jump_kt: f.limits.jump_kt, agl_ft: f.limits.agl_ft, limits: src(f.limits), psi: f.pressure.psi, cabin_ft: f.pressure.cabin_ft, door_m: f.pressure.door_m, pressure: src(f.pressure), closed_db: f.noise.closed_db, open_db: f.noise.open_db, noise: src(f.noise), g: f.way.g, way: src(f.way) };
    }
  }
  writeFileSync(new URL('facts.json', here), `${JSON.stringify({ note: 'Gathered by reading pages on 28 December 2026. Numbers and links only.', types: kept, pages }, null, 1)}\n`);
}
const { types: FACTS } = JSON.parse(readFileSync(new URL('facts.json', here), 'utf8'));
const { gearOf } = await imp('finish/physics/gear.js'), { AIRFRAMES } = await imp('finish/flight/airframes.js'), { aircraftFacts } = await imp('finish/aircraft/manifest.js'), { EXITS } = await imp('finish/foot/exits.js');
const { hullOf, halfWidth } = await import('../../../../scripts/finish/_foot-hull.mjs'), { boardingDoor } = await imp('fleet-layout.js'), { FLEET_FAMILIES } = await imp('fleet-types.js');

/**
 * way    how one leaves it; move: how its door goes; seat: it has one that flies
 * open   kt at which door or canopy may go at most; leaves: kt it slows to; top: ft over the sea; least: ft over the ground
 * door   m wide and high, where the facts have none; cabin: m3 of air behind it, where the model tells it wrongly
 */
const JET = { way: 'cockpit', seat: 1, open: 250, top: 50000, least: 250 }; // a pilot who stood up in an F-8 was torn out at 225 kt, two crews flew home without a canopy at 320: between them
const LINER = { way: 'liner', open: 178, top: 14000, least: 700 }; // the fastest jump run told of a jet airliner (727), and the height up to which nobody needs oxygen
const STAIRS = { ...LINER, way: 'stairs', move: 'falls' };
const OURS = {
  fighter: { ...JET, move: 'lifts' }, military: { ...JET, move: 'lifts' }, shrike: { ...JET, move: 'lifts' }, 'warbird-jet': { ...JET, move: 'slides' },
  f35: { ...JET, move: 'nose' }, // hinged before the pilot; at the pull of the handle a cord bursts it
  'warbird-prop': { way: 'mustang', move: 'slides', open: 130, leaves: 110, top: 14000, least: 500 },
  prop: { way: 'cessna', move: 'wing', open: 78, leaves: 74, top: 14000, least: 700, door: [0.92, 0.98], cabin: 3.4 },
  glider: { way: 'glider', move: 'gone', open: 108, leaves: 55, top: 14000, least: 660, door: [1.5, 0.6], cabin: 1.1 },
  c17: { way: 'ramp', move: 'ramp', open: 180, leaves: 130, top: 25000, least: 500, door: [5.5, 3.8], cabin: 592 }, // with oxygen
  'flying-wing': { way: 'hatch', move: 'floor', seat: 1, open: 250, leaves: 170, top: 14000, least: 500, door: [0.75, 0.95], cabin: 9 },
  bane: { way: 'hatch', move: 'slide', open: 250, leaves: 200, top: 14000, least: 500, door: [0.8, 1.3], cabin: 14 },
  a220: { ...LINER, move: 'out' }, a320: { ...LINER, move: 'out' }, a330: { ...LINER, move: 'out' }, a350: { ...LINER, move: 'out' }, ejet: { ...LINER, move: 'out' }, b777: { ...LINER, move: 'out' }, b787: { ...LINER, move: 'out' }, b757: { ...LINER, move: 'out' },
  b737: { ...LINER, move: 'swings', door: [0.86, 1.83] }, cargo: { ...LINER, move: 'swings', door: [1.07, 1.93], leaves: 170 }, // it turns in its frame first, then goes out edge on
  airliner: { ...LINER, move: 'up' }, b767: { ...LINER, move: 'up' }, // into the ceiling
  concorde: { ...LINER, move: 'out', open: 195, leaves: 190 }, // it does not fly any slower
  crj: STAIRS, bizjet: STAIRS, business: STAIRS,
};
/** Where the door is painted on those of our own that are no airliner of the fleet: station from the nose, from and to; height over the axis, from and to (art/finish/aircraft/*_paint.py). */
const PAINTED = { airliner: [6.82, 7.88, -0.62, 1.26], cargo: [9.0, 10.07, -0.55, 1.4], concorde: [10.92, 11.72, -0.72, 0.92], bizjet: [4.55, 5.35, -0.78, 0.78] };
/** The door in the model: [x of the skin at the sill, y of the sill, z, width, height], and the hull round it: its radius there, and how high over the sill its middle is. */
function placeOf(id, way) {
  if (way !== 'liner' && way !== 'stairs') return null;
  const h = hullOf(id); let nose = 1e9; for (let i = 2; i < h.length; i += 3) nose = Math.min(nose, h[i]);
  const p = PAINTED[id], d = p ? { station: (p[0] + p[1]) / 2, width: p[1] - p[0], sill: p[2], height: p[3] - p[2] } : boardingDoor(FLEET_FAMILIES.find((f) => f.id === id)), z = nose + d.station;
  const at = (y) => { for (const wide of [0.12, 0.2, 0.32]) { const w = halfWidth(h, z, y, 0.35, wide); if (w > 0.3) return w; } return 0; }, ys = [0, d.height / 2, d.height], xs = ys.map((y) => at(d.sill + y));
  // The circle through three points of the skin.
  const [x0, x1, x2] = xs, [y0, y1, y2] = ys, D = 2 * (x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1)), q = xs.map((x, i) => x * x + ys[i] ** 2), cx = (q[0] * (y1 - y2) + q[1] * (y2 - y0) + q[2] * (y0 - y1)) / D, cy = (q[0] * (x2 - x1) + q[1] * (x0 - x2) + q[2] * (x1 - x0)) / D;
  return { door: [x0, d.sill, z, d.width, d.height].map((x) => round(x, 3)), hull: [round(Math.hypot(x0 - cx, cy), 3), round(cy, 3)] };
}
const NARROW = [0.86, 1.83], PSI = 8.6; // of a type nobody publishes: those of its neighbours
const C = 340, KT = 1852 / 3600, round = (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n;

/** Hz of a cabin that is blown over like the neck of a bottle: its air on the spring of the rest. */
const bottle = (area, volume) => (C / (2 * Math.PI)) * Math.sqrt(area / (volume * 1.7 * Math.sqrt(area / Math.PI)));
/** Hz at which the torn air rolls up over an opening so long (Rossiter's first). */
const rolls = (speed, long) => ((speed / long) * 0.75) / (speed / C + 1 / 0.57);
/** kPa of the wind; g it pushes a body of 95 kg and .7 m2 with. */
const wind = (kt) => (0.5 * 1.225 * (kt * KT) ** 2) / 1000, blow = (kt) => (wind(kt) * 1000 * 0.7) / (95 * 9.80665);

const rows = {}, how = {}, places = {};
for (const id of Object.keys(EXITS)) {
  const f = FACTS[id], o = OURS[id], F = AIRFRAMES[id], a = aircraftFacts(id), inCockpit = o.way === 'cockpit' || o.way === 'mustang';
  const door = o.door ?? (inCockpit ? [1.15, 0.72] : f.door_m && id !== 'cargo' ? f.door_m : NARROW), psi = f.psi ?? (['cessna', 'glider', 'mustang'].includes(o.way) ? 0 : inCockpit || o.way === 'hatch' ? 5 : PSI);
  const across = Math.abs(EXITS[id].at[0]) - 0.3, cabin = o.cabin ?? (inCockpit ? 1.6 : 0.55 * Math.PI * across ** 2 * 0.72 * a.lengthM);
  const leaves = o.leaves ?? Math.min(o.open - 8, round(1.1 * gearOf(id).approach / KT));
  const v = leaves * KT, along = o.way === 'ramp' ? door[1] : door[0], hum = o.way === 'cockpit' || o.way === 'mustang' || o.way === 'glider' ? 2.4 * rolls(v, along) : bottle(door[0] * door[1], cabin), roll = rolls(v, along);
  // From 101 dB(A) in a Cessna with its windows open, at some 72 kt; the noise of torn air grows with the fifth to sixth power of its speed.
  const loud = 101 + 55 * Math.log10(leaves / 72);
  rows[id] = { way: o.way, move: o.move, ...(o.seat && { seat: 1 }), open: o.open, leaves, top: o.top, least: o.least, psi, cabin: f.cabin_ft ?? 7000, door, eng: F.eng, db: [f.closed_db ?? (o.way === 'stairs' ? 62 : o.way === 'liner' ? 74 : o.way === 'glider' ? 66 : o.way === 'ramp' ? 97 : o.way === 'cessna' ? 90 : o.way === 'hatch' ? 82 : 102), round(loud)], hz: [round(hum, 1), round(roll, 1)], blow: round(blow(leaves), 1) };
  const p = placeOf(id, o.way); if (p) places[id] = p;
  how[id] = `${f.real} | open ${f.open_kt === o.open ? 'read' : 'ours'} | leaves ${f.jump_kt && leaves >= f.jump_kt[0] && leaves <= f.jump_kt[1] ? `read ${f.jump_kt.join(' to ')}` : 'ours'} | psi ${f.psi != null ? 'read' : 'neighbour'} | door ${o.door || !f.door_m ? 'ours' : 'read'} | closed dB ${f.closed_db != null ? 'read' : 'ours'} | open dB, Hz, blow reckoned`;
}
const line = (id) => `  ${/-/.test(id) ? `'${id}'` : id}: ${JSON.stringify(rows[id]).replace(/"(\w+)":/g, '$1: ').replace(/,(?=[\w[])/g, ', ').replace(/"/g, "'").replace(/^\{/, '{ ').replace(/\}$/, ' }')}, // ${how[id]}`;
writeFileSync(new URL('../../../../lib/fly/finish/foot/exit/table.js', here), `/**
 * How one gets out of each aircraft, and when one may. Written by art/finish/foot/exits/build.mjs: read, neighbour, reckoned or ours says the end of every line; the pages stand in facts.json there.
 *   way     'cockpit' over the side, 'mustang' on one's back, 'cessna' off the step, 'glider' over the rim, 'liner' a cabin door, 'stairs' one that falls open, 'ramp', 'hatch' in the floor; seat: there is one that flies
 *   move    how door or canopy goes; door: m wide, high
 *   open    kt it may be opened at; leaves: kt the aircraft slows to; top: ft over the sea, least: ft over the ground
 *   psi     the air in the cabin at most over that outside; cabin: ft it feels like at cruise
 *   db      closed, open; hz: how the cabin hums with the door open, how the torn air rolls over the opening; blow: g the wind meets one with
 */
export const TABLE = Object.freeze({
${Object.keys(rows).map(line).join('\n')}
});
export const rowOf = (id) => TABLE[id] ?? TABLE.fighter;
/** Where the door is painted on the model, body metres: [half the hull's width at its sill, y of the sill, z of its middle, width, height]; hull: the circle it stands in, its radius and how high over the sill its middle is. */
export const PLACES = Object.freeze({
${Object.entries(places).map(([id, p]) => `  ${id}: ${JSON.stringify(p).replace(/"(\w+)":/g, '$1: ').replace(/,(?=[\w[])/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }')},`).join('\n')}
});
`);
if (!existsSync(new URL('facts.json', here))) throw Error('no facts');
console.log(Object.keys(rows).length, 'types');
