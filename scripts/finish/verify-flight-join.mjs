/** FINISH_FLIGHT: the way to the wing of a live aircraft, flown by the game's own autopilot and flight model in node, from every side. */
import { D, check, imp } from './_physics-world.mjs';

const { FlightModel } = await imp('flight-model.js');
const { resolveAircraft } = await imp('player-aircraft.js');
const { Autopilot } = await imp('autopilot.js');
const { mercatorScale } = await imp('coords.js');
const { TARGETING } = await imp('fly-constants.js');
const LAT = 40, K = mercatorScale(LAT), HZ = 60, none = { turn: 0, pitch: 0, roll: 0, boost: false, speedPreset: 'cruise' };

/** Fly to an aircraft that stands `nm` away on the bearing `from` seen from its nose, then `beside` seconds next to it. */
export function chase({ id = 'fighter', nm = 6, from = 180, own = 0, gs = 230, up = 1500, bend = 0, beside = 30, tell = 0 }) {
  const f = new FlightModel(resolveAircraft(id).cfg), ap = new Autopilot(), yaw0 = 0.7;
  f.pos.set(8e6, 6000, -5e6); f.latDeg = LAT; f.groundElev = 0; f.heading = yaw0 + own / D;
  const way = yaw0 + from / D, m = nm * 1852, t = { yaw: yaw0, stale: 0, fix1: { vE: gs * Math.sin(yaw0), vN: gs * Math.cos(yaw0), vUp: 0 } };
  // The other aircraft stands so that we are at `from` of its nose.
  t.rx = f.pos.x - Math.sin(way) * m * K; t.rz = f.pos.z + Math.cos(way) * m * K; t.ry = t.ryd = 6000 + up;
  const slot = TARGETING.formationSlot, r = { sec: 0, g: 0, near: Infinity, bank: 0, upside: 0, wide: 0, off: 0, rush: 0, turn: 0, slowest: Infinity, past: 0, in: false };
  ap.engage('intercept');
  let since = -1;
  for (let i = 0; i < 420 * HZ; i++) {
    const s = i / HZ; t.yaw += bend / D / HZ; t.fix1.vE = gs * Math.sin(t.yaw); t.fix1.vN = gs * Math.cos(t.yaw);
    t.rx += (t.fix1.vE * K) / HZ; t.rz -= (t.fix1.vN * K) / HZ;
    f.step(1 / HZ, ap.update(1 / HZ, f, t, none) ?? none, false);
    const c = f.dynamics.core, dx = (f.pos.x - t.rx) / K, dy = f.pos.y - t.ryd, dz = (f.pos.z - t.rz) / K, fx = Math.sin(t.yaw), fz = -Math.cos(t.yaw);
    const off = Math.hypot(dx - (-fz * slot.right - fx * slot.back), dy - slot.up, dz - (fx * slot.right - fz * slot.back));
    r.near = Math.min(r.near, Math.hypot(dx, dy, dz)); r.g = Math.max(r.g, Math.abs(c.n)); r.slowest = Math.min(r.slowest, f.speed);
    if (Math.cos(f.bank) < -0.35) r.upside += 1 / HZ;
    if (off < 12) r.in = true; if (r.in) r.past = Math.max(r.past, off); // how far it leaves the slot again
    if (tell && i % (tell * HZ) === 0) console.log(`${s.toFixed(0).padStart(4)} s  other ${(dx * -fz + dz * fx).toFixed(0)} right ${(dx * fx + dz * fz).toFixed(0)} ahead ${dy.toFixed(0)} up  bank ${(f.bank * D).toFixed(0)} path ${(c.gamma * D).toFixed(0)} course ${(((f.heading - t.yaw) * D + 900) % 360 - 180).toFixed(0)}  ${f.speed.toFixed(0)} m/s ${c.n.toFixed(1)} g ${ap.mode}`);
    if (since < 0 && ap.mode === 'formation') { since = s; r.sec = s; r.off = off; r.rush = Math.hypot(c.vel.x - t.fix1.vE, c.vel.y, c.vel.z + t.fix1.vN); }
    if (since >= 0) { r.wide = Math.max(r.wide, off); r.bank = Math.max(r.bank, Math.abs(f.bank) * D); if (s - since > beside) { r.end = off; r.still = Math.hypot(c.vel.x - t.fix1.vE, c.vel.y, c.vel.z + t.fix1.vN); break; } }
  }
  if (since < 0) r.sec = Infinity;
  return r;
}
const line = (r) => `${r.sec.toFixed(0)} s, ${r.g.toFixed(1)} g, begins ${r.off.toFixed(0)} m off at ${r.rush.toFixed(0)} m/s, out again to ${r.past.toFixed(0)} m, bank ${r.bank.toFixed(0)}, upside down ${r.upside.toFixed(1)} s, never nearer than ${r.near.toFixed(0)} m, slowest ${r.slowest.toFixed(0)}, in the end ${r.end?.toFixed(0)} m off, ${r.still?.toFixed(1)} m/s`;

if (process.argv.includes('--table')) {
  for (const id of ['fighter', 'airliner', 'prop']) for (const nm of [2, 8, 22]) for (const from of [0, 45, 90, 135, 180]) console.log(id.padEnd(9), `${nm} nm`.padEnd(6), `at ${from}`.padEnd(7), line(chase({ id, nm, from, own: id === 'fighter' ? 60 : 0, gs: id === 'prop' ? 90 : 230 })));
  process.exit(0);
}
const one = process.argv.find((a) => a.startsWith('--one='));
if (one) { const [id, nm, from, own, up, bend, gs] = one.slice(6).split(',').map((v, i) => (i ? Number(v) : v)); console.log(line(chase({ id, nm, from, own, up, bend, gs, tell: 2, beside: 6 }))); process.exit(0); }
const bad = [];
for (const id of ['fighter', 'f35', 'military', 'warbird-jet']) {
  for (const [nm, from, own, up, bend, gs] of [[2, 0, 60, 1500, 0, 230], [2, 180, 200, -1200, 0, 210], [4, 300, 10, 300, 0.4, 240], [8, 0, 180, 4000, 0, 235], [8, 95, 0, -2500, -0.5, 190], [14, 180, 90, 1500, 0, 230], [14, 20, 300, 0, 0, 150]]) {
    const r = chase({ id, nm, from, own, up, bend, gs });
    if (!(r.sec < 45 + nm * 8) || r.g > 5.6 || r.upside > 1 || r.near < 80 || r.past > 25 || !(r.end < 12) || !(r.still < 6)) bad.push(`\n      ${id} ${nm} nm at ${from}, ${up} m up, turning ${bend}: ${line(r)}`);
  }
}
check('a live aircraft is met from every side at 5 g or less, never on its back, never nearer than 80 m, and the slot is kept', bad.length === 0, bad.join(''));
