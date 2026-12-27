/** What a landing foretells must come true: where the wheels will touch, where it will stand, and whether it works at all. */
import { TYPES, check } from './_physics-world.mjs';

process.argv[2] = 'none';
const { land } = await import('./verify-landing.mjs');

// What is foretold 20 s and 10 s before the wheels meet the runway, and what happens.
const tells = (type, wet, held) => {
  const seen = [];
  let step = 0;
  let was = null;
  const r = land(type, { ...(type === 'glider' ? { out: 3000, high: 300 } : type === 'prop' ? { out: 3000, high: 170 } : {}), keys: (t) => ({ brake: +(t > 1 && (held || t < 2.2)) }), watch: (s, L) => {
    s.runtime.sky.wetness = wet;
    if (!['approach', 'flare', 'roll'].includes(L.phase)) return;
    seen.push([s.t, L.touch.along, L.stop.along]);
    if (was != null && (held || s.t > 4)) step = Math.max(step, Math.abs(L.stop.along - was) - L.speed / 60);
    was = L.stop.along;
  } });
  const at = (sec) => seen.findLast((q) => q[0] <= r.down?.t - sec) ?? seen[0];
  const off = [20, 10].map((sec) => [at(sec)[1] - r.down?.along, at(sec)[2] - r.end?.along]);
  return { name: `${type}${wet ? ' wet' : ''}${held ? '' : ' let go'}`, touch: Math.max(...off.map((o) => Math.abs(o[0]))), stop: Math.max(...off.map((o) => Math.abs(o[1]))), whole: r.end?.along, step };
};
const some = ['fighter', 'prop', 'a320', 'b777', 'c17'];
const cases = [...TYPES.map((t) => tells(t, 0, true)), ...some.map((t) => tells(t, 0, false)), ...some.map((t) => tells(t, 1, true)), tells('a320', 1, false)];
let off = cases.filter((c) => !(c.touch < 80));
check('from 20 s before, the place where the wheels will touch is told within 80 m', !off.length, off.length ? off.map((c) => `${c.name} ${c.touch.toFixed(0)} m`).join('; ') : `${cases.length} landings, worst ${Math.max(...cases.map((c) => c.touch)).toFixed(0)} m`);
off = cases.filter((c) => !(c.stop < Math.max(60, 0.1 * c.whole)));
check('and the place where it will stand within 10 in a hundred, dry and wet, pressed or left alone', !off.length, off.length ? off.map((c) => `${c.name} ${c.stop.toFixed(0)} of ${c.whole?.toFixed(0)} m`).join('; ') : `worst ${Math.max(...cases.map((c) => (100 * c.stop) / c.whole)).toFixed(0)} in a hundred`);
off = cases.filter((c) => !(c.step < 8));
check('neither ever jumps', !off.length, off.length ? off.map((c) => `${c.name} ${c.step.toFixed(1)} m`).join('; ') : `at most ${Math.max(...cases.map((c) => c.step)).toFixed(1)} m a picture`);

// Whether it works, 6 s before the runway begins: on runways of any length, high, fast and close. Works: it stands before the end.
const tries = [];
let lies = 0; // pictures of an offer that is known to end behind the runway
for (const [type, lengths] of [['fighter', [650, 900, 1300]], ['a320', [1050, 1300, 2000]], ['b777', [1250, 1600, 2400]], ['prop', [380, 520, 800]]]) {
  for (const [i, length] of lengths.entries()) for (const [out, high, fast] of [[[4000, 230, 1], [2600, 260, 1.1]], [[5000, 420, 1], [2400, 140, 1.2]], [[3000, 190, 1.1], [2100, 200, 1]]][i]) {
    let said = null;
    const near = type === 'prop' ? 0.5 : 1;
    const r = land(type, { out: out * near, high: high * near, fast, watch: (s, L, r) => {
      if (L.phase === 'offer' && L.verdict !== 'no' && L.strip.length === length && L.stop.spare < 0) lies++;
      if (L.strip) L.strip.length = length;
      if (!r.down && L.strip && L.along < -6 * L.speed) said = ['offer', 'approach'].includes(L.phase) ? [L.verdict, L.why] : null; // an offer that is withdrawn promises nothing any more
    } });
    tries.push({ name: `${type} ${out * near} m out, ${high * near} m high, runway ${length}`, said, works: r.stopped && r.down.kind === 'runway' && r.end.along > 0 && r.end.along < length, by: length - r.end?.along });
  }
}
const low = ['b777', 'a320', 'fighter', 'cargo'].map((t) => land(t, { high: 200 }));
check('taken low it stays level first and still meets the touchdown zone', low.every((r) => r.down?.along < 900), low.map((r) => `${r.type} ${r.down?.along.toFixed(0)} m`).join(', '));
const good = (t) => !!t.said && t.said[0] !== 'no'; // a runway that is not offered promises nothing
const wrong = tries.filter((t) => good(t) !== t.works);
check('whether it works is told 6 s before the runway, right in 19 of 20, and never says so of one that is too short', wrong.length <= tries.length / 20 && !wrong.some(good), `${tries.filter((t) => t.works).length} of ${tries.length} worked${wrong.length ? `; wrong: ${wrong.map((t) => `${t.name}: said ${t.said}, ${t.by?.toFixed(0)} m left`).join('; ')}` : ''}`);
check('no picture offers a landing that is known to end behind the runway', !lies, `${lies} pictures`);
