/**
 * node art/finish/game/build-approaches.mjs <id> [--dry] [--out=<file>]
 *
 * Turns approaches/<id>.mjs into the file the game loads: the way in as a line over the ground, its last part on the
 * path PHYSICS lands on, a few rings, the box on the runway, and for every aircraft that can stop there how far it
 * floats past that box with nobody at the stick. The runway is the one the game's own catalogue has.
 *
 * knots: [out, side, height above the threshold, { name, ring, hold, straight }] in metres from the landing threshold,
 * out before it, side + to the right of the way in. Or { at: [lat, lon], y: above the sea } for a place.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const load = (p) => import(pathToFileURL(path.join(ROOT, p)));
const { D, TYPES, imp, world } = await load('scripts/finish/_physics-world.mjs');
const { OPERATIONS_AIRPORTS, airportFrame, airportPoint, registerAirport } = await imp('operations-airports.js');
const { layLine } = await imp('finish/game/lay.js');
const { frameAt, toGeo, toScene } = await imp('finish/game/line.js');
const { packCourse, unpackCourse } = await imp('finish/game/course.js');
const { LANDING, judge, onRunway, wayIn } = await imp('finish/game/landing.js');
const { follow } = await imp('finish/game/pilot.js');
const { readSurvey } = await import('./ground.mjs');

const [id, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const source = (await import(`./approaches/${id}.mjs`)).default;

// ---- the runway ----
const DIR = path.join(ROOT, 'public/data/runways/v1/regions');
const known = OPERATIONS_AIRPORTS.find((a) => a.id === source.runway) ??
  registerAirport(fs.readdirSync(DIR).flatMap((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')).airports ?? []).find((a) => a.id === source.runway));
const { length, heading: course } = airportFrame(known);
const back = source.end === 'b';
const threshold = back ? known.thresholdB || 0 : known.thresholdA || 0;
/** A place along the way in: out metres before the landing threshold, side to the right. */
const place = (out, side = 0) => airportPoint(known, back ? length - threshold + out : threshold - out, back ? -side : side);
const heading = (course + (back ? Math.PI : 0)) % (2 * Math.PI);
const zero = place(0);
const box = place(-LANDING.aimM);
const slope = Math.tan(3 / D);

// ---- the way in ----
const survey = readSurvey(args.survey ?? path.join(ROOT, `../../../.graphics-review/finish/game/survey/${source.survey}/report.json`));
const g0 = toGeo(zero.x, zero.z);
const f = frameAt(+g0.lat.toFixed(4), +g0.lon.toFixed(4));
const local = (p) => ({ x: (p.x - f.x) / f.k, z: (p.z - f.z) / f.k });
const own = source.knots.map((k) => {
  if (!Array.isArray(k)) return { ...local(toScene(...k.at)), ...k, at: undefined };
  const [out, side, high, o = {}] = k;
  return { ...local(place(out, side)), y: zero.y + high, ...o };
});
const last = source.final ?? 1800; // m of straight before the threshold
const beam = (out) => zero.y + (out + LANDING.aimM) * slope;
const knots = [...own, { ...local(place(last)), y: beam(last), straight: true, hold: 1 }, { ...local(place(500)), y: beam(500), straight: true, hold: 1 }, { ...local(box), y: box.y, hold: 1 }];
const free = source.clear ?? 90;
const floor = (x, z, s) => {
  if (s > line0.length - last - 900) return -Infinity;
  let high = -Infinity;
  for (const a of [-60, 0, 60]) for (const c of [-60, 0, 60]) {
    const [sx, sz] = [f.x + (x + a) * f.k, f.z + (z + c) * f.k];
    high = Math.max(high, (survey.ground(sx, sz) ?? -1e4) + free, (survey.roof(sx, sz) ?? -1e4) + free - 30);
  }
  return high;
};
const line0 = layLine(knots, { step: 40, ...source.lay });
const line = layLine(knots, { step: 40, floor, ...source.lay });
const rings = own.map((k, i) => ({ ...k, s: line.marks[i] })).filter((k) => k.ring).map((k) => ({ s: k.s, r: [k.ring, k.ring], name: k.name }));
rings.push({ s: line.length - (last + LANDING.aimM) * 0.62, r: [34, 34], name: 'final' });

// ---- in every aircraft that can stop there, hands off once it is lined up ----
const strip = { at: [local(zero).x, zero.y, local(zero).z], heading, wide: known.width, length: length - threshold };
const fly = (type, terrain = (x, z) => survey.ground(x, z) ?? zero.y) => {
  const s = world(type, { terrain });
  const { flight } = s;
  const { F, crew } = flight.dynamics;
  const from = wayIn(line, crew.gear.approach);
  const p = line.at(from.s, {});
  const d = line.dir(from.s, {});
  flight.pos.set(f.x + p.x * f.k, p.y, f.z + p.z * f.k);
  Object.assign(flight, { latDeg: g0.lat, heading: Math.atan2(d.x, -d.z), pitch: Math.asin(d.y), bank: 0, speed: from.v });
  const hand = {};
  let at = from.s;
  let down = null;
  let off = 0;
  for (let i = 0; i < 60 * 420; i++) {
    const q = { x: (flight.pos.x - f.x) / f.k, y: flight.pos.y, z: (flight.pos.z - f.z) / f.k };
    const cmd = { speedPreset: 'slow' };
    if (!down && at < line.length - last - LANDING.aimM + 200) {
      follow(line, null, F, q, s.core, at, hand, { top: 1.3 * crew.gear.approach });
      at = hand.s;
      cmd.fly = hand.fly;
      const c = line.at(at, {});
      off = Math.max(off, Math.hypot(c.x - q.x, c.y - q.y, c.z - q.z));
    }
    s.frame(cmd);
    const hit = !down && s.events.find((e) => e.type === 'touchdown');
    if (hit) down = { sink: hit.sink, ...onRunway(strip, local(flight.pos)) };
    if (down && flight.speed < 2) break;
  }
  return down && { ...down, off, rolled: onRunway(strip, local(flight.pos)).alongM, sec: s.t };
};
const par = {};
for (const type of TYPES) {
  const r = fly(type);
  const room = strip.length; // to the end of the concrete
  const float = r ? r.alongM - LANDING.aimM : 0;
  const own_ = r?.on && Math.abs(r.crossM) < 8 && r.rolled - Math.max(0, float) < 0.94 * room; // it stops there for whoever hits the box
  console.log(`${own_ ? '  ' : '- '}${type.padEnd(13)} ${r ? `${r.sink.toFixed(2)} m/s, ${r.crossM.toFixed(1)} m beside, ${float.toFixed(0)} m past the box, stands after ${r.rolled.toFixed(0)} of ${room.toFixed(0)} m, ${r.sec.toFixed(0)} s, off the line ${r.off.toFixed(0)} m, ${judge(r, float).points.join('+')} points` : 'never came down'}`);
  // How far it floats hangs on the ground before the runway too: over this land, or over a plain, whichever is more.
  if (own_) par[type] = { floatM: Math.round(Math.max(float, (fly(type, () => zero.y - 0.4)?.alongM ?? 0) - LANDING.aimM)) };
}
console.log(`${known.name}, runway ${back ? known.reciprocal : known.runway}, ${length.toFixed(0)} m, heading ${((heading * D + 360) % 360).toFixed(1)}; the way in ${(line.length / 1000).toFixed(1)} km`);
own.forEach((n, i) => { const s = line.marks[i]; const p = line.at(s, {}); const d = line.dir(s, {}); const b = line.bend(s, {}); const g = survey.ground(f.x + p.x * f.k, f.z + p.z * f.k); console.log(String(i).padStart(2), (n.name ?? '').padEnd(18), 's', s.toFixed(0).padStart(6), 'y', p.y.toFixed(0).padStart(5), 'over ground', (p.y - (g ?? 0)).toFixed(0).padStart(5), 'hdg', ((Math.atan2(d.x, -d.z) * D + 360) % 360).toFixed(0).padStart(4), 'climb', (Math.asin(d.y) * D).toFixed(1).padStart(5), 'R', (1 / Math.max(1e-6, Math.hypot(b.x, b.y, b.z))).toFixed(0)); });
const facts = { km: +(line.length / 1000).toFixed(1), lengthM: Math.round(length), wide: known.width };
const file = {
  ...packCourse({ id: source.id, place: source.place, name: source.name, origin: [+g0.lat.toFixed(4), +g0.lon.toFixed(4)], line, rings, par, facts, tune: source.tune ?? null, view: source.view }),
  runway: { id: known.id, field: known.ident ?? known.id, name: back ? known.reciprocal : known.runway, heading, wide: known.width, length: Math.round(strip.length), at: strip.at.map((v) => +v.toFixed(2)), rise: +((box.y - zero.y) / LANDING.aimM).toFixed(5), final: last },
};
unpackCourse(file);
if (!args.dry || args.out) fs.writeFileSync(args.out ?? path.join(ROOT, `lib/fly/finish/game/approaches/${id}.json`), `${JSON.stringify(file)}\n`);
console.log(`${id}: ${Object.keys(par).length} aircraft, ${(JSON.stringify(file).length / 1024).toFixed(1)} kB`);
process.exit(0);
