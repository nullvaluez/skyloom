/**
 * How much of his picture is he himself, wherever he looks, whatever his hands do, at any latitude: his eyes go all round and from his boots to the wing with the real kit (_kit-looks.mjs), and from the worst looks
 * of a coarse grid on uphill to the worst there is, or the grid steps over it. Then the look is thrown about. Bars of the integrator: a third of a picture under the horizon, a fifth of one above it, his eyes never inside.
 *   node verify-kit-looks.mjs [state] [table]      states: toggles front brakes left opens-1.7 opens-2.4 opens-3.4 reaches falls dives stands north toggles-16:9
 */
import { FIELD, jump, worn } from './_kit-outing.mjs';
import { DEG, eyes, seen, turned } from './_kit-looks.mjs';

let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); }, [, , only, table] = process.argv, WIDE = 32 / 9;
const film = (t) => ({ foot }) => { foot.canopy.film = t; foot.mode = t < 3.1 ? 'open' : 'canopy'; }, hands = (more) => ({ foot }) => Object.assign(foot.canopy, more), fall = (more) => ({ foot }) => Object.assign(foot.fall, more);
/** sets: what his hands do; low, high: share he may cover under and over the horizon; at: where on the map; near: m, cloth of his never nearer. */
const STATES = {
  toggles: {}, front: { sets: hands({ front: 1 }) }, brakes: { sets: hands({ left: 1, right: 1 }) }, left: { sets: hands({ left: 1 }) }, 'opens-1.7': { sets: film(1.72), high: 0.30 }, 'opens-2.4': { sets: film(2.4), high: 0.30 }, 'opens-3.4': { sets: film(3.4), high: 0.30 },
  reaches: { sets: film(4.4), near: 0.04 }, // for a third of a second his hands come down from the risers, past eyes that hang out over them
  falls: { mode: 'fall', low: 0.36 }, dives: { mode: 'fall', sets: fall({ dive: 1 }), high: 0.32, inner: 0.16, near: 0.035 }, // head first, looking up at his boots: into the legs of his trousers, for as long as a dive takes to end
  stands: { mode: 'walk' }, north: { z: -8.8e6 }, 'toggles-16:9': { aspect: 16 / 9, low: 0.42 }, // what covers a third of the wide picture covers more of a narrow one
};
const say = (t, key = 'share') => `${key === 'near' || key === 'cord' ? `${(100 * t[key]).toFixed(1)} cm` : `${(100 * t[key]).toFixed(0)} %`} at ${t.yaw.toFixed(0)} aside, ${t.pitch.toFixed(0)} up`, top = (list, key, sign = 1) => list.reduce((a, t) => (sign * t[key] > sign * a[key] ? t : a));
const jumps = [], turns = [];
for (const [name, { mode = 'canopy', sets, low = 0.35, high = 0.20, inner = 0.03, near = 0.06, z = -4.9e6, aspect = WIDE }] of Object.entries(STATES)) {
  if (only && only !== name) continue;
  const list = [], thrown = []; let behind = 0, done = false; const wants = ({ foot }) => foot.mode === mode && foot.since > (mode === 'fall' ? 3 : mode === 'walk' ? 1.5 : 1.8);
  await worn({ ...FIELD, place: { x: 1e6, z }, at: { agl: mode === 'fall' ? 2600 : mode === 'walk' ? 300 : 700 }, aspect, script: (mode === 'fall' ? (o) => { o.c = 1; jump()(o); if (done) o.over = true; } : jump((o) => { if (done) o.over = true; if (mode === 'walk' && o.foot.mode === 'canopy') { o.hold('w', o.foot.agl > 60); if (o.foot.agl < 9) o.press('space'); } })) }, (r, k, o) => {
    if (done || !wants(o)) return; done = true; const look = eyes(o, k); sets?.(o);
    const at = (yaw, pitch) => { for (let i = 0; i < 12; i++) look(yaw, pitch, 0.09); const t = { yaw, pitch, ...seen(k) }, ahead = turned(k.self.turn, [0, 0, -1]); if (mode === 'canopy') behind = Math.max(behind, Math.abs(Math.atan2(Math.sin(o.service.E.yaw - Math.atan2(ahead[0], -ahead[2])), Math.cos(o.service.E.yaw - Math.atan2(ahead[0], -ahead[2]))))); return t; };
    for (let pitch = -88; pitch <= 88; pitch += 16) for (let yaw = -180; yaw < 180; yaw += 20) list.push(at(yaw, pitch));
    for (const [key, sign, part] of [['share', 1, (t) => t.pitch < 0], ['share', 1, (t) => t.pitch >= 0], ['inner', 1, () => true], ['near', -1, () => true], ['cord', -1, () => true]]) for (const first of list.filter(part).sort((a, b) => sign * (b[key] - a[key])).slice(0, 3)) { // uphill
      let best = first; for (const step of [9, 4.5, 2.2]) for (let more = true, n = 0; more && n < 3; n++) { more = false; for (const [dy, dp] of [[step, 0], [-step, 0], [0, step], [0, -step]]) { const pitch = Math.max(-88, Math.min(88, best.pitch + dp)), t = at(best.yaw + dy, pitch); if (!part(t)) continue; list.push(t); if (sign * t[key] > sign * best[key]) { best = t; more = true; } } }
    }
    if (table) for (const pitch of [...new Set(list.slice(0, 216).map((t) => t.pitch))]) console.log(String(pitch).padStart(4), list.slice(0, 216).filter((t) => t.pitch === pitch).map((t) => `${(100 * t.share).toFixed(0)}${t.inner > 0.01 ? '!' : ''}`.padStart(4)).join(''));
    // The look thrown from one place to another in an eighth to half a second, and what is seen on the way.
    let dice = 7; const roll = (n) => Math.floor(((dice = (dice * 16807) % 2147483647) / 2147483647) * n), from = [0, 30, 60, 90, 130, 180, -60, -90], ups = [-80, -50, -20, 0, 35];
    if (['toggles', 'opens-2.4', 'falls', 'stands'].includes(name)) for (let q = 0; q < 30; q++) {
      const a = [from[roll(8)], ups[roll(5)]], b = [from[roll(8)], ups[roll(5)]], sec = [0.12, 0.25, 0.5][q % 3], way = ((b[0] - a[0] + 540) % 360) - 180, t = { a, b, sec, share: 0, inner: 0, near: 9, long: 0 }; at(...a); let was = null;
      for (let i = 1; i <= 42; i++) { const f = Math.min(1, i / 60 / sec), u = f * f * (3 - 2 * f); look(a[0] + way * u, a[1] + (b[1] - a[1]) * u, 1 / 60); const s = seen(k), arm = [-1, 1].map((d) => turned(k.self.turn, k.self.body.arms.at(d, 'upper', [0, 0, 0]))); t.share = Math.max(t.share, s.share); t.inner = Math.max(t.inner, s.inner); t.near = Math.min(t.near, s.near); if (s.share > 0.45) t.long += 1 / 60; if (was) turns.push(Math.max(...arm.map((p, j) => Math.hypot(...p.map((v, c) => v - was[j][c]))))); was = arm; }
      thrown.push(t);
    }
  });
  const under = top(list.filter((t) => t.pitch < 0), 'share'), over = top(list.filter((t) => t.pitch >= 0), 'share'), inside = top(list, 'inner'), nearest = top(list, 'near', -1), line = top(list, 'cord', -1);
  check(`${name}: he sees the land and the wing, and of himself no more than he may`, list.length > 216 && under.share <= low && over.share <= high, `${say(under)}; over the horizon ${say(over)}`);
  check(`${name}: his eyes are never in his own clothes, and nothing he wears comes nearer than a lens can show`, inside.inner < inner && nearest.near > near, `${say(inside, 'inner')} from its inner side, ${say(nearest, 'near')}`);
  if (line.cord < 9) check(`${name}: no brake line passes close before his eyes`, line.cord > (name === 'reaches' ? 0.05 : 0.10), say(line, 'cord'));
  if (behind) jumps.push([name, behind / DEG]);
  if (thrown.length) { const w = top(thrown, 'share'), i = top(thrown, 'inner'), n = top(thrown, 'near', -1); check(`${name}: nor while the look is thrown about`, w.share < 0.6 && top(thrown, 'long').long < 0.21 && i.inner < 0.07 && n.near > (name === 'stands' ? 0.02 : 0.055), `at most ${(100 * w.share).toFixed(0)} % (${w.a} to ${w.b} in ${w.sec} s), more than 45 % for ${top(thrown, 'long').long.toFixed(2)} s, ${(100 * i.inner).toFixed(0)} % from inside, ${(100 * n.near).toFixed(1)} cm`); }
  if (name === 'toggles') { const ahead = list.filter((t) => Math.abs(t.yaw) <= 20 && t.pitch < -60); check('straight down there is something of him to see: strap, legs, boots', ahead.every((t) => t.share > 0.02), ahead.slice(0, 6).map((t) => `${(100 * t.share).toFixed(0)} %`).join(', ')); }
}
if (jumps.length) { const [name, most] = jumps.reduce((a, b) => (b[1] > a[1] ? b : a)); check('a head that looks far aside or back takes the trunk along', most < 62, `the shoulders are at most ${most.toFixed(0)} degrees behind the eyes (${name})`); }
if (turns.length) check('while the eyes go round no elbow jumps', Math.max(...turns) < 0.13, `${(100 * Math.max(...turns)).toFixed(1)} cm from one picture to the next`);
process.exit(process.exitCode ?? 0);
