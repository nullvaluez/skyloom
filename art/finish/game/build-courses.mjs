/**
 * node art/finish/game/build-courses.mjs <id> [--survey=<report.json>] [--out=<file>]
 *
 * Turns the rough points of courses/<id>.mjs into the file the game loads: a flyable line clear of everything the
 * running game reported (survey.js) or its own elevation pack holds, rings on the beat, and the times of a bot in every
 * aircraft the line is for (catalog.js).
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
register(pathToFileURL(path.join(ROOT, 'scripts/_node-resolve.mjs')));
const load = (p) => import(pathToFileURL(path.join(ROOT, p)));
const { layLine } = await load('lib/fly/finish/game/lay.js');
const { frameAt, toScene } = await load('lib/fly/finish/game/line.js');
const { flyLineNow } = await load('lib/fly/finish/game/bot.js');
const { packCourse, unpackCourse } = await load('lib/fly/finish/game/course.js');
const { AIRFRAMES } = await load('lib/fly/finish/flight/airframes.js');
const { LINES } = await load('lib/fly/finish/game/catalog.js');
const { readPack, readSurvey } = await import('./ground.mjs');

const [id, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const source = (await import(`./courses/${id}.mjs`)).default;
const entry = LINES.find((l) => l.id === id);
const survey = source.pack ? readPack(path.join(ROOT, 'public/regions', source.pack)) : readSurvey(args.survey ?? path.join(ROOT, `../../../.graphics-review/finish/game/survey/${source.survey ?? source.place}/report.json`));
const f = frameAt(...source.origin);
const scene = (x, z) => [f.x + x * f.k, f.z + z * f.k];
const knots = source.knots.map(([lat, lon, y, o = {}]) => { const p = toScene(lat, lon); return { x: (p.x - f.x) / f.k, z: (p.z - f.z) / f.k, y, ...o }; });

/** source.through = [lat, lon, lat, lon]: a gate that stands there is flown through, so its roof is no floor: what is left of it the knots have to know. */
const inBox = (box) => { if (!box) return () => false; const [a, b] = [toScene(box[0], box[1]), toScene(box[2], box[3])]; return (sx, sz) => sx > a.x && sx < b.x && sz < a.z && sz > b.z; };
const open = inBox(source.through);
// The highest thing within 45 m of a spot, and what the line must keep above it.
const over = (x, z, reach = 45) => {
  let ground = -Infinity;
  let roof = -Infinity;
  for (let a = -reach; a <= reach; a += 22.5) for (let c = -reach; c <= reach; c += 22.5) {
    if (Math.hypot(a, c) > reach + 1) continue;
    const [sx, sz] = scene(x + a, z + c);
    ground = Math.max(ground, survey.ground(sx, sz) ?? -Infinity);
    if (!open(sx, sz)) roof = Math.max(roof, survey.roof(sx, sz) ?? -Infinity);
  }
  return { ground, roof };
};
const clear = { ground: 25, roof: 35, ...source.clear };
/** Among sheds and piers the line may pass close over them: source.low = { box: [lat, lon, lat, lon], roof }. */
const low = inBox(source.low?.box);
const isLow = (x, z) => low(...scene(x, z));
const floor = (x, z) => { const o = over(x, z); return Math.max(o.ground + clear.ground, o.roof + (isLow(x, z) ? source.low.roof : clear.roof)); };
/** Between which offsets one flies free of the walls at the height y: the way that holds the lowest ground within REACH, less room for the wings. */
const REACH = 420;
const ROOM = 45;
const valley = (x, z, nx, nz, y) => {
  const g = (o) => survey.ground(...scene(x + nx * o, z + nz * o)) ?? 1e9;
  let low = [1e9, 0];
  for (let o = -REACH; o <= REACH; o += 12) { const v = g(o); if (v < low[0]) low = [v, o]; }
  const free = (o) => g(o) < y - clear.ground;
  let [from, to] = [low[1], low[1]];
  while (from > -900 && free(from - 12)) from -= 12;
  while (to < 900 && free(to + 12)) to += 12;
  const mid = (from + to) / 2;
  return [Math.min(mid, from + ROOM), Math.max(mid, to - ROOM)];
};
const line = layLine(knots, { step: 40, floor, valley: knots.some((k) => k.valley) ? valley : null, ...source.lay });

// ---- rings: the named ones where they are, the others on the beat between them ----
const shape = (r) => (Array.isArray(r) ? r : [r, r]);
const ends = knots.flatMap((k, i) => (k.ring ? [line.gate(line.marks[i], 60)] : []));
// How long the best pilot takes to each metre of the line.
const clock = [];
flyLineNow(line, ends, AIRFRAMES[source.pacer ?? 'fighter'], { watch: (core, s, t) => clock.push([s, t]) });
/** The other column of the clock at x, looked up in column `by`. */
const read = (x, by) => {
  const i = clock.findIndex((c) => c[by] >= x);
  if (i < 1) return clock.at(i)[1 - by]; // before the first sample, or after the last
  const [a, b] = [clock[i - 1], clock[i]];
  return a[1 - by] + ((b[1 - by] - a[1 - by]) * (x - a[by])) / Math.max(1e-6, b[by] - a[by]);
};
const when = (s) => read(s, 0);
const where = (t) => read(t, 1);
const rings = [];
const named = knots.map((k, i) => ({ ...k, s: line.marks[i] })).filter((k) => k.ring);
named.forEach((k, i) => {
  rings.push({ s: k.s, r: shape(k.ring), name: k.name });
  const to = named[i + 1];
  if (!to) return;
  const ta = when(k.s);
  const tb = when(to.s);
  const n = Math.max(1, Math.round((tb - ta) / source.beat));
  for (let j = 1; j < n; j++) rings.push({ s: where(ta + ((tb - ta) * j) / n), r: shape(source.radius ?? 50) });
});
rings.sort((a, b) => a.s - b.s);
// A ring never dips into the water or a roof: it gets smaller, and flat only where even a small one has no room.
for (const r of rings) {
  const p = line.at(r.s, {});
  const o = over(p.x, p.z, 22);
  const room = p.y - Math.max(o.ground + 4, o.roof + 8);
  if (room < r.r[1]) r.r = room >= 20 ? [room, room] : [r.r[0], Math.max(12, room)];
}
const gates = rings.map((r) => line.gate(r.s, ...r.r));

// ---- the bot, in every aircraft ----
const par = {};
let failed = 0;
const LONG_MS = 200e3; // who would need longer than this for the whole line flies a part of it: source.slow = { from, to, <aircraft>: { from, to } }, by the names of rings
for (const [ac, F] of Object.entries(AIRFRAMES)) {
  if (!entry.craft.includes(ac)) continue;
  const slow = source.slow?.[ac] ?? source.slow;
  let part = [0, gates.length - 1];
  const fly = () => {
    let least = [Infinity, 0];
    let low = [Infinity, 0];
    let tip = [Infinity, 0]; // the lower wingtip over ground, water or roof
    const r = flyLineNow(line, gates.slice(part[0], part[1] + 1), F, { watch: (core, s) => {
      if (s < gates[part[0]].s || s > gates[part[1]].s) return;
      const o = over(core.pos.x, core.pos.z, 25);
      if (core.pos.y - o.roof < least[0]) least = [core.pos.y - o.roof, s];
      if (core.pos.y - o.ground < low[0]) low = [core.pos.y - o.ground, s];
      const hangs = 0.5 * F.b * Math.abs(Math.sin(core.bank));
      const at = scene(core.pos.x, core.pos.z);
      const under = Math.max(0, survey.ground(...at) ?? 0, open(...at) ? 0 : survey.roof(...at) ?? 0);
      if (core.pos.y - hangs - under < tip[0]) tip = [core.pos.y - hangs - under, s];
    } });
    return { ...r, least, low, tip };
  };
  let r = F.ias.cruise < 100 && slow ? null : fly();
  if (slow && (!r?.done || r.ms > LONG_MS)) {
    part = [rings.findIndex((q) => q.name === slow.from), rings.findIndex((q) => q.name === slow.to)];
    r = fly();
  }
  const ok = r.done && r.misses === 0 && r.low[0] > 8 && r.least[0] > (source.low ? 5 : 15) && r.tip[0] > 4;
  if (!ok) failed++;
  console.log(`${ok ? '  ' : '! '}${ac.padEnd(13)} ${(r.ms / 1000).toFixed(1).padStart(6)} s  rings ${part[0]}-${part[1]}  missed ${r.misses}  clean ${r.clean}  worst ${(r.worst * 100).toFixed(0).padStart(3)} %  top ${(r.top * 1.944).toFixed(0)} kt  ${r.load.toFixed(1)} g  over ground ${r.low[0].toFixed(0)} m, roof ${r.least[0].toFixed(0)} m at ${r.least[1].toFixed(0)}, wingtip ${r.tip[0].toFixed(0)} m at ${r.tip[1].toFixed(0)}`);
  if (r.done) par[ac] = { from: part[0], to: part[1], splits: r.splits };
}

// ---- what it is like ----
const k = {};
let tight = [Infinity, 0];
let steep = 0;
let lowest = Infinity;
for (let s = gates[0].s; s < gates.at(-1).s; s += 20) {
  line.bend(s, k);
  const R = 1 / Math.max(1e-6, Math.hypot(k.x, k.y, k.z));
  if (R < tight[0]) tight = [R, s];
  steep = Math.max(steep, Math.abs(Math.asin(line.dir(s, k).y) * 57.3));
  lowest = Math.min(lowest, line.at(s, k).y);
}
const facts = { km: +((gates.at(-1).s - gates[0].s) / 1000).toFixed(1), rings: gates.length, tightestM: Math.round(tight[0]), steepestDeg: Math.round(steep), lowestM: Math.round(lowest) };
console.log(JSON.stringify(facts), 'tightest at', tight[1].toFixed(0));
knots.forEach((n, i) => { const s = line.marks[i]; const p = line.at(s, {}); const d = line.dir(s, {}); line.bend(s, k); console.log(String(i).padStart(2), (n.name ?? '').padEnd(20), 's', s.toFixed(0).padStart(6), 't', when(s).toFixed(1).padStart(5), 'y', p.y.toFixed(0).padStart(4), 'off', Math.hypot(p.x - n.x, p.z - n.z).toFixed(0).padStart(4), 'hdg', ((Math.atan2(d.x, -d.z) * 57.3 + 360) % 360).toFixed(0).padStart(4), 'climb', (Math.asin(d.y) * 57.3).toFixed(1).padStart(6), 'R', (1 / Math.max(1e-6, Math.hypot(k.x, k.y, k.z))).toFixed(0).padStart(6), n.ring ? 'RING ' + shape(n.ring) : ''); });
if (!args.dry && source.tune && source.tune.length !== gates.length) throw Error(`${gates.length} rings and ${source.tune.length} chords`);
const file = packCourse({ id: source.id, place: source.place, name: source.name, origin: source.origin, line, rings, par, facts, tune: source.tune ? { beat: source.beat, chords: source.tune } : null, view: source.view });
unpackCourse(file); // throws when it cannot be read back
fs.writeFileSync(args.out ?? path.join(ROOT, `lib/fly/finish/game/courses/${id}.json`), `${JSON.stringify(file)}\n`);
console.log(`courses/${id}.json ${(JSON.stringify(file).length / 1024).toFixed(1)} kB${failed ? `, ${failed} aircraft FAILED` : ''}`);
