/**
 * Whoever leaves a fighter over its rail or by the seat that flies sees his aircraft whole. It is drawn twice there: the finer cockpit in a slice of depth of its own, before everything, and the model with a tub of its own.
 * Films of 28 December: after the shot the cockpit was gone in one picture and the land lay where it had been; on the rail a pale square, the wall before his feet, lay on the skin of the sill that covers it.
 * And his hands stopped four centimetres short of the handle of the seat, on sleeves torn into flat sheets: they are his own now, and hold it.
 * Whole outings; every picture of them again as triangles (_foot-cabin.mjs), and what is told to be drawn (exit/looks.js shellOf). --old: as it was then.
 */
import { Euler, Matrix4, Vector3 } from 'three';
import { cabinOf, modelOf, picture } from './_foot-cabin.mjs';
import { outing } from './_foot-outing.mjs';
import { check, imp } from './_physics-world.mjs';

const { renderView } = await imp('render-view.js'), { KT } = await imp('finish/foot/exit/rules.js'), { lookOf } = await imp('finish/foot/exit/looks.js'), { SEATS } = await imp('finish/cockpit/seats.js'), { setTrueScaleK } = await imp('true-scale.js');
const IDS = ['fighter', 'military', 'f35', 'warbird-jet', 'shrike'], old = process.argv.includes('--old'), only = process.argv.slice(2).find((a) => !a.startsWith('--')), HIS = new Set([15, 16, 30]), D = 180 / Math.PI, GRIP = 0.095, v = new Vector3(), rows = []; // by number in kit.py: what nobody but the pilot is made of

/** Every picture between the door and a quarter of a second after the leap: { since the leap, eye, look, fov, x: what is told }. */
function leaves(id, seat) {
  const all = []; let pressed = 0, waits = 0, leapt = null;
  const o = outing({ id, place: { x: -9.22e6, z: -4.87e6 }, land: () => 200, at: { alt: 1200, speed: (seat ? 420 : 220) / KT, heading: 0.7 }, ways: true, sec: 9, on(q, r) {
    const x = q.foot.exit; if (!q.foot.on || !['act', 'edge'].includes(x?.phase)) return; if (r.mode === 'fall') leapt ??= r.t; const { pos, orientation } = renderView(q.flight), inv = orientation.clone().invert(), eye = new Vector3((r.eye.x - pos.x) / r.k, r.eye.y - pos.y, (r.eye.z - pos.z) / r.k).applyQuaternion(inv).toArray(), e = new Euler().setFromQuaternion(inv.clone().multiply(q.runtime.camera.quaternion), 'YXZ');
    setTrueScaleK(r.k); const hold = seat && x.holds && x.open === 0 && x.holds.arms(new Matrix4(), { x: r.eye.x / r.k, y: r.eye.y, z: r.eye.z / r.k }).map((h, i) => new Vector3((i ? 1 : -1) * (h.at[0] + GRIP * h.y[0]), h.at[1] + GRIP * h.y[1], h.at[2] + GRIP * h.y[2]).applyQuaternion(inv).add(v.fromArray(eye)).toArray());
    all.push({ hold, t: r.t, out: r.mode !== 'sill', eye, look: [-e.y * D, e.x * D, -e.z * D], fov: r.fov, x: { cab: x.cab, crew: x.crew, sunk: x.sunk ?? 0, empty: x.empty } }); if (leapt && r.t - leapt > 0.25) q.over = true;
  }, script(q) { q.runtime.prompts ??= { push() {}, drop() {} }; if ((q.t > 0.4 && !pressed) || (seat && pressed === 1 && q.t > 1.2 && !q.foot.on)) { pressed++; q.service.begin(); } if (q.foot.mode === 'sill' && q.foot.exit?.phase === 'edge' && ++waits === 3) q.press('j'); } });
  for (const p of all) { p.since = p.t - leapt; if (old) Object.assign(p.x, p.out && seat ? { cab: false, crew: 3 } : { sunk: 0 }); } return { all, errors: o.errors };
}
for (const id of only ? [only] : IDS) {
  const c = await cabinOf(id), { index: I, cabin: P } = c, skin = modelOf(id, (n, m) => m !== 'glass' && !/^(canopy|cabin|neck|head)|gear|wheel|door-|oleo/.test(n)).at, tub = modelOf(id, (n, m) => m !== 'glass' && n === 'cabin').at, boxes = old ? [] : lookOf(id).gap ?? [], low = new Float32Array(tub.length);
  const taken = (i) => HIS.has(c.stuff[I[i]]) || boxes.some(([a, b]) => [0, 1, 2].every((k) => [0, 1, 2].every((n) => P[3 * I[i + k] + n] > a[n] && P[3 * I[i + k] + n] < b[n]))), gone = new Uint8Array(c.ranges.solid[1]); for (let i = 0; i < gone.length; i += 3) gone[i] = +taken(i);
  for (const seat of [false, true]) {
    const { all, errors } = leaves(id, seat), told = { id, seat, errors, fists: null, hole: [0], through: [0], rim: [0], n: 0 }; let was = null;
    for (const p of all) {
      const near = Math.abs(p.since) < 0.021 || p.out || (p.x.empty && !was?.x.empty) || was?.first; if (!near && !(p.x.empty && told.n++ % 6 === 0)) { was = { x: p.x }; continue; }
      const f = picture({ eye: p.eye, look: p.look, fov: p.fov, high: 120 }), { cab, crew, sunk } = p.x; for (let i = 0; i < low.length; i++) low[i] = tub[i] - (i % 3 === 1 ? sunk : 0);
      f.draw(skin, null, 0, skin.length / 3, 'skin'); f.draw(skin, null, 0, skin.length / 3, 'body', { both: true }); if (crew < 2) f.draw(low, null, 0, low.length / 3, 'tub'); if (cab) f.draw(c.at, I, ...c.ranges.solid, 'cab', { keep: p.x.empty ? (i) => !gone[i - c.ranges.solid[0]] : null });
      const [s, b, u, a] = ['skin', 'body', 'tub', 'cab'].map((n) => f.layer(n).near), N = s.length, F = Infinity; let hole = 0, through = 0, rim = 0; for (let i = 0; i < N; i++) { if (a[i] === F && s[i] === F && u[i] === F && b[i] < F) hole++; if (a[i] < F && s[i] < a[i] - 0.015) through++; if (a[i] === F && u[i] < s[i] && !(b[i] < F && s[i] === F)) rim++; }
      const at = `${p.since.toFixed(2)} s`; if (p.out || p.x.empty) { if (hole / N > told.hole[0]) told.hole = [hole / N, at]; if (!p.out && through / N > told.through[0]) told.through = [through / N, at]; } const before = was?.rim ?? (was?.x.crew >= 2 ? 0 : undefined), jumps = Math.abs(rim / N - before); if (jumps > told.rim[0]) told.rim = [jumps, at];
      was = { x: p.x, rim: rim / N, first: p.x.empty && !was?.x.empty };
    }
    const loop = []; for (let i = c.ranges.solid[0]; i < c.ranges.solid[0] + c.ranges.solid[1]; i++) { const [x, y, z] = P.subarray(3 * I[i], 3 * I[i] + 3); if (c.stuff[I[i]] === 11 && Math.abs(x) < 0.06 && y > -0.66 && y < -0.55 && z > -0.35 && z < -0.26) loop.push(c.at.subarray(3 * I[i], 3 * I[i] + 3)); }
    if (seat && loop.length) { const last = all.filter((p) => p.hold).at(-1), at = old ? [-1, 1].map((s) => [s * 0.029, -0.582 - c.info.eye[1] + SEATS[id].eye[1], -0.261 + SEATS[id].eye[2]]) : last.hold; told.fists = at.map((f) => Math.min(...loop.map((p) => Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2])))); }
    rows.push(told);
  }
}
const say = (key, list = rows) => list.map((r) => `${r.id}${r.seat ? ' by its seat' : ''} ${(100 * r[key][0]).toFixed(2)} %${r[key][1] ? ` at ${r[key][1]}` : ''}`).join('  ');
check('everybody got out', rows.every((r) => !r.errors.length), rows.flatMap((r) => r.errors).slice(0, 2).join(' ').slice(0, 300));
{ const { actOf } = await imp('finish/foot/exit/acts.js'), { TABLE } = await imp('finish/foot/exit/table.js'), far = Object.keys(TABLE).filter((id) => TABLE[id].seat).map((id) => [id, new Vector3(...actOf(id, 'seat').base).distanceTo(new Vector3(...SEATS[id].eye))]); check('every seat that flies begins where its pilot sits', far.every(([, d]) => d < 0.01), far.map(([id, d]) => `${id} ${d.toFixed(2)} m`).join('  ')); } // that of the B-2 stood at the hatch in its floor
check('no land lies where his aircraft is, neither on the rail nor under the seat that has just been shot', rows.every((r) => r.hole[0] < 0.01), say('hole'));
check('nothing of the cockpit shows through the hull that covers it', rows.every((r) => r.through[0] < 0.002), say('through', rows.filter((r) => !r.seat)));
check('and no rim of the model\'s own tub stands over the rail from one picture to the next', rows.every((r) => r.rim[0] < 0.006), say('rim'));
{ const held = rows.filter((r) => r.fists); check('both fists are round the yellow handle of the seat', held.length >= (only ? 1 : 4) && held.every((r) => Math.max(...r.fists) < 0.03), held.map((r) => `${r.id} ${r.fists.map((d) => (100 * d).toFixed(1)).join(' and ')} cm`).join('  ')); } // 3 cm: half of a closed glove
process.exit();
