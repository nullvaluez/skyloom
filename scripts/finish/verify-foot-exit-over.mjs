/** Once somebody has left his aircraft its door is behind him: under the parachute nothing of the way out goes on. Found by the owner on 28 December: fast in a fighter the first J is refused, with the second one his seat flies, and its parachute opened 2.7 s later. The way
 * out ended only nine seconds after the leap and only while he still fell, so he stood at the open door for the rest of his outing: in every picture the door trembled at full strength, all five blows of the opening came anew (jolt.js was told second 0 and the second of the
 * film in turn), and the cockpit he had left was drawn. And he hung a thousand metres over the ground, for minutes. */
import { Quaternion, Vector3 } from 'three';
import { outing, smoothness } from './_foot-outing.mjs';
import { check, imp } from './_physics-world.mjs';

const { OPENS } = await imp('finish/foot/canopy.js'), D = 180 / Math.PI, KT = 3600 / 1852, FAST = { fighter: 1, military: 1, f35: 1, shrike: 1 }, IDS = ['fighter', 'military', 'f35', 'shrike', 'warbird-jet', 'a320', 'c17', 'prop', 'glider', 'flying-wing', 'bizjet'];

/** One outing over a plain: J, and again where it is refused, J at the edge, and the parachute asked for early. What the eye did under the open wing: how far the head goes back and forth from picture to picture, degrees. */
function goes(id, ways, high = 1000) {
  const turns = [], q = new Quaternion(), was = new Quaternion(), step = new Quaternion(), last = new Quaternion(); let n = 0, steps = 0, most = 0, at = null, after = 0, inside = 0, held = 0, tried = 0, opened = null, leapt = null, still = 0;
  const o = outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land: () => 200, ways, sec: 45, at: { alt: 200 + high, speed: (FAST[id] ? 370 : id === 'glider' ? 60 : id === 'prop' ? 75 : 170) / KT, heading: 0.7 }, script(o) {
    const { foot, service } = o, x = foot.exit;
    if (!foot.on && !leapt && o.t > 0.5 && o.t - tried > 1.2) { tried = o.t; service.begin(); }
    if (foot.mode === 'sill' && foot.since > 1 && !o.jumps) { o.jumps = true; o.press('j'); }
    if (foot.mode === 'fall') { leapt ??= o.t; if (foot.since > 2.2 && !o.asks && !FAST[id]) { o.asks = true; o.press('j'); } }
    if (foot.mode === 'open') opened ??= { t: o.t - leapt, agl: foot.agl };
    if (!foot.counted && foot.jolt) { foot.counted = true; const { step: s } = foot.jolt; foot.jolt.step = (...a) => { steps++; return s.apply(foot.jolt, a); }; }
    most = Math.max(most, steps); steps = 0;
    if (['open', 'canopy', 'touch', 'walk'].includes(foot.mode) && x) { after++; if (x.phase !== 'seat' && o.t - leapt > 9.5) at ??= `${foot.mode}/${x.phase}`; if (x.inside || x.cab || x.fire > 0 || x.strong > 0 || x.weak > 0 || (x.haze > 0.01 && foot.mode !== 'open')) inside++; if (x.holds) held++; }
    if (foot.mode === 'canopy' && service.c.film > OPENS.long + 1.5 && foot.agl > 20) { q.copy(o.runtime.camera.quaternion); if (n > 0) { step.copy(was).invert().multiply(q); if (n > 1) turns.push(2 * D * Math.acos(Math.min(1, Math.abs(last.invert().multiply(step).w)))); last.copy(step); } was.copy(q); n++; still += 1; }
    if (still > 600) o.over = true;
  } });
  turns.sort((a, b) => a - b); return { o, opened, leapt, shakes: turns[Math.floor(turns.length * 0.95)] ?? NaN, pictures: turns.length, most, at, after, inside, held };
}
const all = IDS.map((id) => [id, goes(id, true), goes(id, false, 700)]), told = (f) => all.map(([id, a, b]) => `${id} ${f(a, b)}`).join('  ');
check('all of them hang under it early, and nothing goes wrong', all.every(([, a, b]) => a.pictures > 200 && b.pictures > 200 && !a.o.errors.length), told((a, b) => `${a.opened ? `after ${a.opened.t.toFixed(1)} s` : 'never'} ${a.pictures} ${b.pictures}${a.o.errors[0] ? ` ${a.o.errors[0].slice(0, 90)}` : ''}`));
check('nine seconds after the leap the way out is over, whatever he hangs under by then', all.every(([, a]) => a.at === null), told((a) => a.at ?? 'over'));
check('and from the opening on he is not inside: no cockpit round him, no roar and no shaking of a door, no hand on its frame', all.every(([, a]) => a.inside === 0 && a.held === 0), told((a) => `${a.inside} and ${a.held} of ${a.after}`));
check('the springs of the neck go once a picture, never by two clocks', all.every(([, a, b]) => a.most <= 1 && b.most <= 1), told((a, b) => `${a.most} ${b.most}`));
check('and the picture hangs as still as for one who had no door at all', all.every(([, a, b]) => a.shakes < 1.25 * b.shakes + 0.01), told((a, b) => `${a.shakes.toFixed(3)} for ${b.shakes.toFixed(3)} degrees`));
const seats = all.filter(([id]) => FAST[id]); check('nobody is hung up high in the sky by his seat: it leaves him to fall until the land is near', seats.every(([, a]) => a.opened && a.opened.agl < 480), seats.map(([id, a]) => `${id} at ${a.opened?.agl.toFixed(0)} m`).join('  '));

// ---- What he sees of the cabin he has left ----
// Films of 28 December: 2.1 s after the leap the seats of every airliner stood in its belly. He had fallen under the plane of the door, and the cabin was drawn as if he stood in it again.
const { renderView } = await imp('render-view.js'), { lookOf, shownFrom } = await imp('finish/foot/exit/looks.js'), v = new Vector3(), hole = new Vector3(), way = new Vector3(), back = new Quaternion();
const looksBack = (id) => { const n = { opening: 0, whole: 0, none: 0, under: 0 }; let leapt = false; const l = lookOf(id), o = outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land: () => 200, ways: true, sec: 14, at: { alt: 1200, speed: (id === 'glider' ? 60 : id === 'prop' ? 75 : 170) / KT, heading: 0.7 }, script(q) {
  const { foot, service } = q; if (!foot.on && !leapt && q.t > 0.5 && !(q.t - q.tried < 1.2)) { q.tried = q.t; service.begin(); } if (foot.mode === 'sill' && foot.since > 1 && !q.jumps) { q.jumps = true; q.press('j'); } if (foot.mode === 'fall') leapt = true; if (leapt && foot.since > 5) q.over = true;
}, on(q, row) { if (row.mode !== 'fall') return; const { pos, orientation } = renderView(q.flight), k = row.k; back.copy(orientation).invert(); v.set((row.eye.x - pos.x) / k, row.eye.y - pos.y, (row.eye.z - pos.z) / k).applyQuaternion(back).sub(hole.fromArray(l.at)).sub(hole.fromArray(l.hole.at)); const out = v.dot(way.fromArray(l.hole.out)); if (out <= 0) n.under++; n[shownFrom(out, q.foot.mode !== 'sill') ?? 'none']++; } }); return { id, n, errors: o.errors }; };
const seen = ['a320', 'b737', 'b767', 'concorde', 'crj', 'bizjet', 'c17', 'flying-wing', 'glider', 'prop'].map(looksBack);
check('whoever has left never sees the whole cabin again, only what its door shows; from under it nothing', seen.every((s) => s.n.whole === 0 && s.n.opening + s.n.none > 60) && seen.some((s) => s.n.under > 0), seen.map((s) => `${s.id} ${s.n.under} under it, ${s.n.whole} whole${s.errors[0] ? ` ${s.errors[0].slice(0, 120)}` : ''}`).join('  '));

// ---- J is the next thing under the parachute too: high up it lets it go ----
/** Out at 1000 m, open after two seconds, and J again as soon as it stands; or J every second and a half from the first to the last. */
const lets = (id, mash) => { let leapt = null, fell = 0; const cuts = [], o = outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land: () => 200, ways: true, sec: 200, at: { alt: 1200, speed: 170 / KT, heading: 0.7 }, script(q) {
  const { foot, service } = q, { mode } = foot;
  if (!foot.on && !leapt && q.t > 0.5 && !(q.t - q.tried < 1.2)) { q.tried = q.t; service.begin(); }
  if (mode !== q.was) { if (mode === 'fall') { fell++; leapt ??= q.t; if (fell > 1) cuts.push({ from: q.was, agl: foot.agl, row: q.rows.length }); } if (mode === 'open') (q.opened ??= []).push(foot.agl); q.was = mode; }
  if (mash) { if (q.t > 2 && !(q.t - q.pressed < 1.5) && mode !== 'walk') { q.pressed = q.t; q.press('j'); } } else { if (mode === 'sill' && foot.since > 1 && !q.jumps) { q.jumps = true; q.press('j'); } if (mode === 'fall' && fell === 1 && foot.since > 2.2 && !q.asks) { q.asks = true; q.press('j'); } if (mode === 'canopy' && foot.since > 1.6 && !q.lets) { q.lets = true; q.press('j'); } }
  if (mode === 'walk' && foot.since > 1) q.over = true;
} }), cut = cuts[0]; return { id, o, cuts, sec: o.t - (leapt ?? 0), jolt: cut ? smoothness(o.rows.slice(cut.row - 20, cut.row + 40)) : null }; };
const once = ['fighter', 'a320', 'prop', 'c17'].map((id) => lets(id, false)), mashed = ['fighter', 'a320', 'glider'].map((id) => lets(id, true));
check('J under a parachute that stands high lets it go: he falls on, the next one opens near the land, and he stands', once.every((v) => v.o.over && !v.o.errors.length && v.cuts.length === 1 && v.cuts[0].from === 'canopy' && v.o.opened.length === 2 && v.o.opened[1] < 300 && v.sec < 90), once.map((v) => `${v.id} ${v.o.opened?.map((m) => m.toFixed(0)).join(' and ')} m, ${v.sec.toFixed(0)} s${v.o.errors[0] ? ` ${v.o.errors[0].slice(0, 200)}` : ''}`).join('  '));
check('and he feels no leap of the picture in it', once.every((v) => v.jolt.eye < 60 && v.jolt.look < 3), once.map((v) => `${v.id} ${v.jolt?.eye.toFixed(0)} m/s2 ${v.jolt?.look.toFixed(1)} rad/s`).join('  '));
check('whoever hammers on J comes down all the same, and never without a parachute', mashed.every((v) => v.o.over && !v.o.errors.length && v.sec < 125 && v.o.opened.at(-1) > 90 && !v.o.rows.some((r) => r.mode === 'rise')), mashed.map((v) => `${v.id} ${v.o.opened?.map((m) => m.toFixed(0)).join(', ')} m, ${v.sec.toFixed(0)} s${v.o.errors[0] ? ` ${v.o.errors[0].slice(0, 200)}` : ''}`).join('  '));
