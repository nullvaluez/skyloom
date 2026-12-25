import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NM, SLEIGH, SleighFlight, sleighDay, whereabouts } from '../../lib/fly/finish/aircraft/sleigh-flight.js';
import { rememberSleigh, sleighMarks } from '../../lib/fly/finish/aircraft/sleigh-log.js';

// Santa, 24 to 26 December: on those days only, small enough, always near, over land and roofs, and one gets to him.
const day = (text) => sleighDay(new Date(text));
assert.deepEqual(['2026-12-23T23:59', '2026-12-24T00:00', '2026-12-26T23:59', '2026-12-27T00:01', '2026-06-25T12:00'].map(day), [false, true, true, false, false], 'from the 24th to the 26th of December, no other day');

const bytes = fs.readFileSync(new URL('../../public/finish/aircraft/sleigh.bin', import.meta.url));
const { parts, bones, frames } = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0)).toString());
const triangles = (parts['deer.index'][1] / 3) * 9 + parts['ride.index'][1] / 3;
assert(triangles <= 80000, `${triangles} triangles, at most 80,000`);
assert.equal(parts.clip[1], bones * frames * 4, 'the gallop has a pose for every bone and phase');

let seed = 1;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** The world under them, metres: sea, a plain, towers among streets, mountains. */
const LAND = {
  sea: () => 0,
  Powell: (x, z) => 280 + 12 * Math.sin(x / 900) * Math.cos(z / 1100),
  Midtown: (x, z) => 12 + (Math.hypot(x % 700, z % 900) < 120 ? 381 : 60),
  Alps: (x, z) => 1500 + 1300 * Math.sin(x / 5200) * Math.cos(z / 6100) + 420 * Math.sin(x / 1700 + z / 2300),
};
const LOOK = [0, 2, 4.5, 8];

/** Ten minutes with a pilot who goes his own way. o: { v, likes, turn(t), land, jumpAt, seek, minutes } */
function fly(o) {
  const him = new SleighFlight(random), k = 1.31, p = { x: 5e6 * random(), y: 0, z: 5e6 * random(), k, vx: 0, vy: 0, vz: 0, heading: 6.28 * random(), wide: 14, likes: o.likes }, land = (x, z) => o.land(x / k, z / k);
  const seen = { news: [], far: [], unsought: Infinity, most: 0, low: Infinity, step: 0, first: null, jump: null, waved: null };
  p.y = Math.max(land(p.x, p.z) + 300, 600);
  him.expect(3);
  let before = null, jumped = false;
  const dt = 1 / 30;
  for (let t = 0; t < (o.minutes ?? 10) * 60; t += dt) {
    if (o.seek && him.here) p.heading += Math.max(-0.1, Math.min(0.1, whichWay(him, p))) * dt; else p.heading += o.turn(t) * dt;
    p.vx = Math.sin(p.heading) * o.v; p.vz = -Math.cos(p.heading) * o.v; p.x += p.vx * dt * k; p.z += p.vz * dt * k;
    const under = land(p.x, p.z) + 300; p.vy = Math.max(-20, Math.min(40, (under - p.y) * 0.4)); if (p.y < under || o.follow) p.y += p.vy * dt;
    if (o.jumpAt && t > o.jumpAt && !jumped) {
      jumped = true; him.joined(p); before = null;
      Object.assign(p, { x: him.x - Math.sin(him.heading) * SLEIGH.jumpM * k, z: him.z + Math.cos(him.heading) * SLEIGH.jumpM * k, y: him.y + 5, heading: him.heading });
      seen.jump = { t, speed: him.speed };
    }
    const floor = () => Math.max(...LOOK.map((s) => land(him.x + Math.sin(him.heading) * s * him.speed * k, him.z - Math.cos(him.heading) * s * him.speed * k))) + (him.away > 3000 ? 260 : 90);
    const news = him.step(dt, p, true, { floor, lid: Infinity, side: 1 });
    if (news) { seen.news.push(news); if (news === 'far') seen.first ??= t; if (news === 'wave') seen.waved ??= t; if (news === 'falls') before = null; }
    if (!him.here) { before = null; continue; }
    assert([him.x, him.y, him.z, him.heading, him.bank, him.star, him.speed].every(Number.isFinite), 'every number is one');
    seen.low = Math.min(seen.low, him.y - land(him.x, him.z));
    if (him.state === 'far') { seen.most = Math.max(seen.most, him.away); if (him.sought < 1.5 && !seen.news.includes('comes')) seen.unsought = Math.min(seen.unsought, him.away); seen.far.push(him.away); }
    if (before && him.state !== 'falls' && him.state !== 'leaves') seen.step = Math.max(seen.step, Math.hypot((him.x - before[0]) / k, him.y - before[1], (him.z - before[2]) / k) / dt);
    before = [him.x, him.y, him.z];
  }
  return { ...seen, him };
}
const whichWay = (him, p) => { const d = Math.atan2(him.x - p.x, -(him.z - p.z)) - p.heading; return Math.atan2(Math.sin(d), Math.cos(d)); };

let flights = 0, near = Infinity, wide = 0, low = Infinity;
for (const [place, land] of Object.entries(LAND)) for (let i = 0; i < 50; i++) {
  const v = 55 + 200 * random(), a = 0.05 * random(), b = 12 + 50 * random(), c = 0.02 * (random() - 0.5);
  const r = fly({ v, likes: v, land, turn: (t) => a * Math.sin(t / b) + c });
  flights++;
  assert(r.first !== null && r.first < 10, `${place}: he is there within ten seconds of free flight (${r.first?.toFixed(1)})`);
  assert(r.most < 10.2 * NM, `${place}, ${v.toFixed(0)} m/s: never further than about ten miles (${(r.most / NM).toFixed(1)})`);
  assert(r.unsought > 2.6 * NM, `${place}, ${v.toFixed(0)} m/s: never nearer than about three without the player's doing (${(r.unsought / NM).toFixed(2)})`);
  assert(r.low > 40, `${place}: over land and roofs (${r.low.toFixed(0)} m)`);
  assert(r.step < Math.max(260, v + 420) * 1.2, `${place}: never a leap (${r.step.toFixed(0)} m/s)`);
  near = Math.min(near, r.unsought); wide = Math.max(wide, r.most); low = Math.min(low, r.low);
}
for (const [place, land] of Object.entries(LAND)) {
  const r = fly({ v: 192, likes: 192, land, turn: () => 0, jumpAt: 40, minutes: 5 });
  assert(r.jump.speed <= 192.1 && r.waved - r.jump.t < 6, `${place}: who jumps to him flies as fast as he does, and is waved at within seconds (${(r.waved - r.jump.t).toFixed(1)})`);
  assert(r.news.filter((n) => n === 'wave').length === 1 && r.news.slice(r.news.indexOf('wave')).join().startsWith('wave,gone,falls,far'), `${place}: then he climbs into his star and is back at his distance: ${r.news}`);
}
const sought = fly({ v: 192, likes: 192, land: LAND.sea, turn: () => 0, seek: true });
assert(sought.news.includes('comes') && sought.news.includes('wave'), `who flies at him gets to him: ${sought.news}`);
assert.deepEqual([[6 * NM, 0.5], [4.4 * NM, -1.4], [9 * NM, 3.1], [5 * NM, -0.05]].map(([m, a]) => whereabouts(m, a)), ['6 nm away, ahead to the right', '4 nm away, to the left', '9 nm away, behind you', '5 nm away, straight ahead']);

const kept = new Map();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, v) => kept.set(key, v) };
assert.deepEqual(sleighMarks(), [], 'nothing in the journal before');
for (const [t, place] of [[5, 'Powell'], [6, 'Powell'], [7, 'Tokyo']]) rememberSleigh({ at: t, lat: 40, lon: 139, place });
assert.deepEqual(sleighMarks().map((m) => `${m.name} ${m.what}`), ['Flew with Santa over Tokyo', 'Flew with Santa over Powell'], 'one mark for each place');
console.log(`ok sleigh: ${Math.round(triangles)} triangles; ${flights} flights of ten minutes: ${(near / NM).toFixed(1)} to ${(wide / NM).toFixed(1)} nm, at least ${low.toFixed(0)} m over what stands there`);
