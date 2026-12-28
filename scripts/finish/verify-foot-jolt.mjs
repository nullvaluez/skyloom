/** What the opening of the parachute does to whoever hangs under it (lib/fly/finish/foot/jolt.js), in numbers: quick, strong, over soon, the same at every rate of pictures, nothing for whoever wants no motion. */
import { Euler, Quaternion } from 'three';
import { town } from './_foot-bed.mjs';
import { outing } from './_foot-outing.mjs';
import { check, imp } from './_physics-world.mjs';

const { BLOWS, createJolt } = await imp('finish/foot/jolt.js'), { OPENS } = await imp('finish/foot/canopy.js'), { createFootPad } = await imp('finish/foot/pad.js');
const DEG = Math.PI / 180, num = (v, n = 1) => v.toFixed(n);
const run = (hz, { calm = false, ...o } = {}, sec = 7) => { const J = createJolt(), rows = []; J.begin({ speed: 50, rate: 1, side: 1, ...o }); for (let i = 1; i <= sec * hz; i++) { const film = (i / hz) * (o.rate ?? 1); J.step(1 / hz, film, calm); rows.push({ t: i / hz, film, x: J.x, y: J.y, z: J.z, pitch: J.pitch / DEG, yaw: J.yaw / DEG, roll: J.roll / DEG, lens: J.lens, strong: J.strong, weak: J.weak }); } return { J, rows }; };
const far = (rows, key, a, b) => rows.filter((r) => r.film > a && r.film < b).reduce((m, r) => (Math.abs(r[key]) > Math.abs(m[key]) ? r : m), { [key]: 0, film: a });

const { rows, J } = run(144), main = BLOWS.find((b) => b.name === 'fills').at, top = far(rows, 'pitch', main, main + 0.5);
check('the blow is there at once: the chin is down within a tenth of a second', Math.abs(top.pitch) > 9 && Math.abs(top.pitch) < 16 && top.film - main < 0.1, `${num(top.pitch)} degrees after ${num(top.film - main, 3)} s`);
check('and gone within one', ['pitch', 'yaw', 'roll'].every((k) => Math.abs(far(rows, k, main + 0.95, main + 1.5)[k]) < 0.15 * Math.abs(far(rows, k, main, main + 0.5)[k])), ['pitch', 'yaw', 'roll'].map((k) => num(far(rows, k, main + 0.95, main + 1.5)[k], 2)).join(', '));
check('every blow has its moment, the first cells the hardest', BLOWS.every((b, i) => { const p = rows.filter((r) => r.film >= b.at && r.film < b.at + 0.05); return p[0].strong > 0.3 && (i === 1 || p[0].strong < rows.find((r) => r.film >= main).strong); }), BLOWS.map((b) => `${b.name} ${num(b.at, 2)}`).join(', '));
check('after it there is nothing left to feel', J.still && rows.at(-1).pitch ** 2 + rows.at(-1).roll ** 2 < 1e-4 && rows.at(-1).weak === 0);
const [slow, quick] = [run(30), run(240)].map((r) => far(r.rows, 'pitch', main, main + 0.5).pitch);
check('30 and 240 pictures a second are thrown alike', Math.abs(slow - quick) < 0.12 * Math.abs(quick), `${num(slow)} and ${num(quick)} degrees`);
const head = far(run(144, { speed: 80, rate: 1.6 }).rows, 'pitch', main, main + 0.8), left = far(run(144, { side: -1 }).rows, 'roll', main, main + 0.5), right = far(rows, 'roll', main, main + 0.5);
check('faster and lower it opens harder, and not every time to the same side', Math.abs(head.pitch) > 1.2 * Math.abs(top.pitch) && left.roll * right.roll < 0, `${num(head.pitch)} degrees out of a dive`);
const none = run(60, { calm: true });
check('who wants no motion has none, and still feels it in his hands', none.rows.every((r) => !r.x && !r.y && !r.z && !r.pitch && !r.yaw && !r.roll && !r.lens) && none.rows.some((r) => r.strong > 0.9));

// ---- in a whole jump: what the camera does that the eyes did not want ----
const powell = town('powell', { land: () => 280 }), q = new Quaternion(), e = new Euler(0, 0, 0, 'YXZ'), seen = [];
const o = outing({ sec: 100, place: { x: powell.x, z: powell.z }, town: powell, land: () => 280, at: { agl: 700, speed: 80 }, script(q) {
  const { foot, service } = q;
  if (q.t > 0.5 && !q.jed) { q.jed = true; service.begin(); }
  if (foot.mode === 'sill' && foot.since > 2.4) q.press('j');
  if (foot.mode === 'canopy' && foot.agl < 14) q.press('space');
  if (foot.mode === 'walk' && foot.since > 3) q.over = true;
}, on({ runtime, service, foot }, r) { e.setFromQuaternion(q.copy(runtime.camera.quaternion), 'YXZ'); seen.push({ mode: r.mode, film: foot.canopy.film, pitch: (e.x - service.E.pitch) / DEG, over: r.eye.y - foot.pos.y, load: foot.canopy.load, sway: foot.canopy.sway / DEG, fov: r.fov }); } });
const opening = seen.filter((r) => r.mode === 'open' || r.mode === 'canopy'), hit = opening.filter((r) => r.film > main && r.film < main + 0.3).reduce((m, r) => (r.pitch < m.pitch ? r : m));
check('in the game the picture is thrown as far', !o.errors.length && hit.pitch < -8, o.errors[0] ?? `${num(hit.pitch)} degrees, lens ${num(hit.fov)}`);
check('the head stays over the shoulders', opening.every((r) => r.over > 0.02), `${num(100 * Math.min(...opening.map((r) => r.over)), 0)} cm at least`);
const swing = opening.filter((r) => r.film > 1.2 && r.film < 9).map((r) => r.sway), turns = swing.filter((v, i) => i > 1 && (swing[i - 1] - swing[i - 2]) * (v - swing[i - 1]) < 0).length;
check('the body swings out under the wing, and comes to rest', Math.min(...swing) < -9 && turns >= 4 && Math.abs(opening.filter((r) => r.film < 12).at(-1).sway) < 1, `${num(Math.min(...swing))} degrees, ${turns} turns`);
check('on the ground nothing of it is left', seen.filter((r) => r.mode === 'walk').every((r) => Math.abs(r.pitch) < 0.4), `${num(Math.max(...seen.filter((r) => r.mode === 'walk').map((r) => Math.abs(r.pitch))), 2)} degrees`);

// Whoever goes back up in the middle of the blow does not take it along.
const back = []; const o2 = outing({ sec: 14, place: { x: powell.x, z: powell.z }, town: powell, land: () => 280, at: { agl: 700, speed: 80 }, script(q) {
  if (q.t > 0.5 && !q.jed) { q.jed = true; q.service.begin(); }
  if (q.foot.mode === 'sill' && q.foot.since > 2.4) q.press('j');
  if (q.foot.mode === 'fall' && q.foot.since > 1.5) q.press('space');
  if (q.foot.mode === 'open' && q.foot.canopy.film > main + 0.05) q.press('escape');
}, on({ runtime, service }, r) { if (r.mode !== 'rise') return; e.setFromQuaternion(q.copy(runtime.camera.quaternion), 'YXZ'); back.push(Math.abs(e.x - service.E.pitch) / DEG); } });
check('who goes back up in the middle of the blow leaves it behind', !o2.errors.length && back.length > 10 && Math.max(...back) < 0.4, `${num(Math.max(0, ...back), 2)} degrees in ${back.length} pictures`);

// ---- the pad ----
const told = [], foot = { mode: 'open', jolt: { strong: 1, weak: 0.5 }, canopy: { speed: 40 }, fall: { speed: 0 }, events: [] }, hands = { idle: 0, motor: () => ({ playEffect(kind, x) { told.push([kind, x]); return Promise.resolve(); } }) };
const pad = createFootPad({ foot, hands, share: () => 1 }); for (let i = 0; i < 60; i++) pad.update(1 / 60);
check('a pad gets the blow, twenty times a second at most, and never more than all', told.length > 13 && told.length <= 21 && told.every(([k, x]) => k === 'dual-rumble' && x.strongMagnitude <= 1 && x.weakMagnitude <= 1 && x.duration >= 50), `${told.length} a second`);
told.length = 0; hands.idle = 60; for (let i = 0; i < 60; i++) pad.update(1 / 60); const still = told.length; hands.idle = 0; const off = createFootPad({ foot, hands, share: () => 0 }); for (let i = 0; i < 60; i++) off.update(1 / 60);
check('nothing shakes on the desk of whoever plays with the keys, or has it off', !still && !told.length);
check('the clock is the cloth\'s', BLOWS[0].at === OPENS.taut && BLOWS[1].at > OPENS.catches && BLOWS.every((b) => b.at < OPENS.long));
