/** Whatever keys somebody presses, in whatever state, at whatever frame rate: nothing breaks, nothing is no number, and Escape always leads back into the seat (lib/fly/finish/foot). */
import { town } from './_foot-bed.mjs';
import { outing } from './_foot-outing.mjs';
import { TYPES, check } from './_physics-world.mjs';

const towns = [['battery', () => 8], ['sydney', (x) => 10 + 8 * Math.sin(x / 800)], ['powell', () => 280]].map(([name, land]) => ({ name, land, t: town(name, { land }) }));
const KEYS = ['w', 'a', 's', 'd', 'shift', ' '], PRESSED = ['j', 'space', 'space', 'e', 'mark', 'escape', 'j'];
const only = process.argv[2] ? +process.argv[2] : null, N = 90, bad = [], seen = new Set(), ends = [];
for (let seed = 1; seed <= N; seed++) {
  if (only && seed !== only) continue;
  let r = seed * 7919; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
  const { t, land } = pick(towns), id = pick(TYPES), wet = rnd() < 0.2, water = wet ? (x) => Math.sin(x / 300) > 0 : () => false, parks = rnd() < 0.15;
  let next = 0, calm = 0; const why = [];
  const o = outing({ id, sec: 185, fps: 60, town: t, land, water, seated: rnd() < 0.3, aspect: pick([16 / 9, 32 / 9]), place: { x: t.x + (rnd() - 0.5) * 1200, z: t.z + (rnd() - 0.5) * 1200 },
    at: parks ? { parks: true, heading: rnd() * 6 } : { agl: 40 + rnd() ** 2 * 2500, speed: 60 + rnd() * 180, bank: (rnd() - 0.5) * 6, pitch: (rnd() - 0.5) * 2, heading: rnd() * 6 },
    script(q) {
      const { foot, service } = q;
      seen.add(foot.mode + (foot.phase ? `/${foot.phase}` : ''));
      q.dt = rnd() < 0.02 ? 0.05 + 0.2 * rnd() : 1 / pick([30, 60, 60, 144]); q.halted = foot.on && q.t < 94 && rnd() < 0.01;
      if (q.t > 0.3 && !q.jed) { q.jed = true; if (parks) service.climb(); else service.begin(); }
      if (q.t < 95) { // the monkey
        if (q.t < next) return;
        next = q.t + 0.05 + 0.6 * rnd() ** 2;
        const k = rnd();
        if (k < 0.45) q.hold(pick(KEYS), rnd() < 0.6); else if (k < 0.5) q.press(pick(PRESSED)); else if (k < 0.9) q.look((rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.8);
        if (!foot.on && q.jed && rnd() < 0.3) { if (parks) service.climb(); else service.begin(); q.again = (q.again ?? 0) + 1; }
      } else { // and the hand that wants to go home
        if (!q.asks) { q.asks = q.t; for (const key of KEYS) q.hold(key, false); if (foot.on && seed % 3) q.press('escape'); }
        if (!(seed % 3) && foot.on && foot.mode !== 'rise' && foot.since > 1.5 && q.t - (q.called ?? 0) > 3) { q.called = q.t; q.press(['open', 'canopy'].includes(foot.mode) ? 'escape' : 'j'); } // the hook: J out, J home
        if (!foot.on) { calm++; if (calm > 90) q.over = true; } else if (q.t - q.asks > (seed % 3 ? 14 : 72) && !why.length) why.push(`still ${foot.mode}/${foot.phase} ${(q.t - q.asks).toFixed(0)} s after the key`);
      }
    },
    on(q, row) {
      if (why.length < 3 && ![row.eye.x, row.eye.y, row.eye.z, row.jet.x, row.jet.y, row.fov, row.yaw, row.pitch].every(Number.isFinite)) why.push(`no number in ${row.mode}`);
      if (why.length < 3 && row.on && row.eye.y < land(row.eye.x, row.eye.z) - (wet ? 1.7 : 0.2)) why.push(`the eye ${(land(row.eye.x, row.eye.z) - row.eye.y).toFixed(1)} m under the ground in ${row.mode}/${row.phase}`);
      if (why.length < 3 && row.on && !(row.fov > 20 && row.fov < 90)) why.push(`a lens of ${row.fov}`);
    } });
  if (o.errors.length) why.push(o.errors[0].slice(0, 160));
  if (!o.over) why.push(`not home: ${o.foot.mode}/${o.foot.phase}`);
  if (o.runtime.simHold.list().length || o.flight.away) why.push('the flight is still held');
  const end = o.rows.at(-1); if (!parks && !(end.jet.y > land(end.jet.x, end.jet.z) + 20)) why.push(`the aircraft at ${end.jet.y.toFixed(0)} m`);
  ends.push(o.again ?? 0);
  if (why.length) bad.push(`${seed} (${id}${parks ? ', parked' : ''}): ${why.slice(0, 2).join('; ')}`);
}
check('ninety monkeys, a minute and a half each: nothing breaks and all of them come home', !bad.length, bad.length ? `${bad.length}: ${bad.slice(0, 6).join(' | ')}` : `${ends.reduce((a, b) => a + b, 0) + N} outings`);
if (!only) check('and they have been everywhere', ['sill', 'fall', 'open', 'canopy', 'touch', 'walk', 'rise/flies', 'rise/calls', 'rise/line', 'out', 'in'].every((s) => seen.has(s)), [...seen].join(' '));
