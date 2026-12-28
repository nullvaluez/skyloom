/** One's own legs and boots, and how one's body gets from one way of being held to the next (lib/fly/finish/foot/kit/: feet.js, arms.js, self.js): a sole that stands stands, and it is heard when it comes down; out of the door, at the touch, after a slide and on the line of the hook nothing of him leaps; and nothing is drawn that has not come yet.   node verify-kit-boots.mjs [part of a name] */
import { FIELD, jump, worn } from './_kit-outing.mjs';
import { DEG, boots, seen, slid } from './_kit-looks.mjs';

const imp = (p) => import(`../../lib/fly/${p}`), { createFeet, tipped } = await imp('finish/foot/kit/feet.js'), { createBody, stepBody } = await imp('finish/foot/walk.js'), { LENGTH, bone } = await imp('finish/foot/kit/arms.js');
let bad = 0; const only = process.argv[2], check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); }, num = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : String(v)), about = async (name, f) => { if (!only || name.includes(only)) await f(); };
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), most = (list, f) => list.reduce((m, x) => Math.max(m, f(x)), 0), GROUND = 200; // of FIELD

await about('steps', async () => {
  // The feet alone, on a plain, under the very steps walk.js takes: he stands, walks, runs, stops, goes back and turns on the spot.
  const plain = { under: (x, y, z, k, now, out) => Object.assign(out, { y: 0, kind: 'grass', roof: false, over: false, column: null }), move: (x, y, z, dx, dz, r, k, now, over, out) => Object.assign(out, { x: x + dx, z: z + dz, blocked: false }) };
  const F = createFeet(), b = createBody(), list = []; F.stand({ x: 0, y: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 60 * 17; i++) {
    const t = i / 60, hand = { ahead: t > 1 && t < 9 ? 1 : t > 12 && t < 14 ? -1 : 0, side: 0, fast: t > 5, yaw: t > 15 ? 1.3 : 0 }, events = []; for (let j = 0; j < 2; j++) stepBody(b, 1 / 120, hand, plain, 1, t, events); if (t > 15) b.yaw = Math.min(1.3, b.yaw + 0.05);
    F.step(1 / 60, { x: b.x, y: 0, z: b.z, yaw: b.yaw, vx: b.vx, vz: b.vz, done: b.way / b.long, long: b.long, next: b.foot > 0 ? 0 : 1 });
    list.push({ t, x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, heard: events.filter((e) => e.type === 'step').map((e) => (e.side > 0 ? 1 : 0)), soles: F.soles.map((s) => ({ ...s })) });
  }
  let slides = 0, high = 0, late = 0, steps = 0, cross = 9, stretch = 0, leap = 0; const when = {};
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], c = list[i]; for (const s of [0, 1]) {
      const p = a.soles[s], q = c.soles[s], d = Math.hypot(q.x - p.x, q.z - p.z); if (p.t >= 1 && q.t >= 1) slides = Math.max(slides, d); high = Math.max(high, q.y); if (d * 60 > leap) { leap = d * 60; when.leap = c.t; }
      const [fore, up] = tipped(q.tip, 0.092), dx = q.x + Math.sin(q.yaw) * fore - c.x, dz = q.z - Math.cos(q.yaw) * fore - c.z, out = dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw); if (c.speed > 0.4) { cross = Math.min(cross, s ? out : -out); const l = q.t >= 1 ? Math.hypot(dx, dz, 0.85 - q.y - up) : 0; if (l > stretch) { stretch = l; when.stretch = c.t; } }
    }
    for (const s of c.heard) { steps++; if (c.t > 2 && !(list.slice(i, i + 3).some((r) => r.soles[s].t >= 1) && list[i - 4].soles[s].t < 1)) late++; }
  }
  const still = [list.at(60 * 11.5), list.at(-1)].map(({ x, z, yaw, soles }) => soles.map((s, i) => Math.hypot(s.x - x - Math.cos(yaw) * (i ? 0.105 : -0.105), s.z - z - Math.sin(yaw) * (i ? 0.105 : -0.105)))).flat();
  check('a sole that stands does not slide, and it leaves the ground to take a step', slides < 1e-9 && high > 0.05 && high < 0.3 && steps > 15, `${num(slides * 1000, 2)} mm, ${steps} steps, lifted ${num(high * 100, 0)} cm at most`);
  check('it comes down in the picture in which it is heard, walking and running', late === 0, `${late} of ${steps} come later, or stood there before`);
  check('no leg has to be longer than it is, and none crosses the other', stretch < LENGTH.thigh + LENGTH.shin + 0.02 && cross > 0.04, `hip to ankle ${num(stretch * 100, 0)} of ${num((LENGTH.thigh + LENGTH.shin) * 100, 0)} cm, never nearer to the middle than ${num(cross * 100, 0)} cm; at ${num(when.stretch)} s`);
  check('who stops or has turned on the spot has his feet under him', Math.max(...still) < 0.165, `${num(Math.max(...still) * 100, 0)} cm beside their place at most`);
  check('no foot is thrown', leap < 13, `${num(leap, 1)} m/s at most, at ${num(when.leap)} s`);
});

await about('ground', async () => {
  // The boots that are drawn, in the game: a good landing, a walk, a run, a halt. In the north a true metre is more of the map: nothing may change with that.
  for (const [where, z] of [['40 degrees north', -4.9e6], ['62 degrees north', -8.8e6]]) {
    const rows = []; await worn({ ...FIELD, place: { x: 1e6, z }, at: { agl: 300 }, aspect: 32 / 9, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy') { o.hold('w', foot.agl > 60); if (foot.agl < 9) o.press('space'); } if (foot.mode === 'walk') { o.hold('w', foot.since > 1.5 && foot.since < 7); o.hold('shift', foot.since > 4.5); if (foot.since > 8.5) o.over = true; } }) }, (r, k, o) => { if (r.body && ['touch', 'walk'].includes(o.foot.mode)) rows.push({ mode: o.foot.mode, since: o.foot.since, yaw: o.foot.yaw, planted: k.self.feet.soles.map((s) => s.t >= 1), run: o.foot.vel.length(), ...boots(o, k) }); });
    let slip = 0, sunk = 0, hover = 0, knee = -9, side = -9, toes = -9, n = 0;
    for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], c = rows[i], fwd = [Math.sin(c.yaw), 0, -Math.cos(c.yaw)], right = [Math.cos(c.yaw), 0, Math.sin(c.yaw)], along = (v, w) => v[0] * w[0] + v[2] * w[2]; if (c.mode !== 'walk' || c.since < 0.7 || c.since > 7) continue;
      for (const s of [0, 1]) { const low = Math.min(...c.soles[s].map((p) => p[1])); sunk = Math.max(sunk, -low); if (a.planted[s] && c.planted[s]) { n++; slip = Math.max(slip, slid(a.soles[s], c.soles[s]) * 60); hover = Math.max(hover, low); } if (c.run < 0.1) knee = Math.max(knee, along(c.ankle[s], fwd) - along(c.knee[s], fwd)); side = Math.max(side, -(s ? 1 : -1) * along(c.ankle[s], right)); toes = Math.max(toes, -along(c.toe[s].map((v, j) => v - c.ankle[s][j]), fwd)); } }
    check(`${where}: a boot that stands is on the ground and stays there`, n > 300 && slip < 0.06 && sunk < 0.012 && hover < 0.012, `${num(slip, 3)} m/s, ${num(sunk * 100, 1)} cm in it, ${num(hover * 100, 1)} cm over it, in ${n} pictures`);
    check(`${where}: the left one is on the left, the toes ahead, the knees over them`, side < 0 && toes < 0 && knee < 0.02, `${num(-side * 100, 0)}, ${num(-toes * 100, 0)} and ${num(-knee * 100, 0)} cm the right way at the least`);
  }
});

/** How far hand, knee and foot go against his eyes from one picture to the next, beyond what the picture before promised, m. v: m/s he comes in with: so much a foot that meets the ground may stop. */
const leaps = (rows) => { const m = { hand: 0, knee: 0, ankle: 0 }, at = {}; for (let i = 2; i < rows.length; i++) for (const key in m) for (const s of [0, 1]) { const [a, b, c] = rows.slice(i - 2, i + 1).map((r) => r[key][s]), d = far(c, b.map((v, j) => 2 * v - a[j])) - (rows[i - 1].v ?? 0) / 60; if (d > m[key]) { m[key] = d; at[key] = `${rows[i].mode} at ${num(rows[i].since)}`; } } return { m, at, say: Object.entries(m).map(([key, v]) => `${key} ${num(v * 100, 0)} cm (${at[key]})`).join(', ') }; };

await about('leaps', async () => {
  for (const [how, good] of [['a good landing', true], ['a slide', false]]) {
    const rows = []; let level = ''; await worn({ ...FIELD, at: { agl: 300 }, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy') { o.hold('w', foot.agl > (good ? 60 : 0)); if (good && foot.agl < 9) o.press('space'); } if (foot.mode === 'walk' && foot.since > 1.6) o.over = true; }) }, (r, k, o) => { if (o.foot.touchdown) level = o.foot.touchdown.level; if (r.body && (o.foot.mode === 'touch' || o.foot.mode === 'walk' || (o.foot.mode === 'canopy' && o.foot.agl < 3))) rows.push({ mode: o.foot.mode, since: o.foot.since, v: o.foot.mode === 'walk' ? 0 : o.foot.vel.length(), planted: k.self.feet.on ? k.self.feet.soles.map((s) => s.t >= 1) : [false, false], ...boots(o, k) }); });
    if (good) { let slip = 0; for (let i = 1; i < rows.length; i++) for (const s of [0, 1]) if (rows[i].mode === 'touch' && rows[i].since > 0.05 && rows[i - 1].planted[s] && rows[i].planted[s]) slip = Math.max(slip, slid(rows[i - 1].soles[s], rows[i].soles[s]) * 60); check('where a boot touches the ground there it stays, from the first moment on', slip < 0.6, `${num(slip)} m/s at most`); }
    const { m, say } = leaps(rows); check(`at the touch no leg leaps, and none when he gets up again: ${how}`, rows.length > 60 && (level === 'slide') !== good && m.ankle < 0.10 && m.knee < 0.16 && m.hand < 0.12, `${level}: ${say}`);
    if (!good) { const sits = rows.filter((r) => r.mode === 'touch' && r.since > 0.5 && r.since < 1.2), low = Math.min(...sits.flatMap((r) => r.soles.flat().map((p) => p[1]))), ahead = most(sits, (r) => r.ankle[0][1]); void ahead; check('who slides has his heels on the ground before him, and nothing in it', sits.length > 10 && low > -0.03 && sits.every((r) => r.knee.every((p) => p[1] + r.eye[1] > 0)), `the lowest of his boots ${num(low * 100, 1)} cm`); }
  }
});

await about('door', async () => {
  // Out of the door: the hands come from behind him; the picture before shows nothing of him, the first one hardly anything.
  for (const [name, more] of [['the first jump', 0], ['and the second, after an Escape with his face turned back', 1]]) {
    const rows = []; let jumps = 0; await worn({ ...FIELD, at: { agl: 2600 }, aspect: 32 / 9, script: (o) => { const { foot, service } = o; if (foot.mode === 'seat' && (o.next ??= 0.3) < o.t && !o.waits) { o.waits = 1; jumps++; service.begin(); } if (foot.mode === 'sill' && foot.since > 0.6 && !o.out) { o.out = 1; o.press('j'); } if (foot.mode === 'fall' && more && jumps === 1) { o.look(0.1, 0); if (foot.since > 1.4 && !o.esc) { o.esc = 1; o.press('escape'); } } if (o.esc && foot.mode === 'seat' && o.waits) { o.waits = o.out = 0; o.next = o.t + 1; o.esc = 0; } if (foot.mode === 'fall' && foot.since > 0.8 && jumps === 1 + more) o.over = true; } }, (r, k, o) => { const { foot } = o; if (jumps === 1 + more && foot.mode === 'fall') rows.push({ mode: 'fall', since: foot.since, ...(r.body ? { ...seen(k), ...boots(o, k) } : { share: 0 }) }); });
    const first = rows[0]?.share ?? 1, grows = Math.max(...rows.slice(1).map((r, i) => r.share - rows[i].share)), { m, say } = leaps(rows.filter((r) => r.hand));
    check(`out of the door his hands come into the picture, they are not there at once: ${name}`, rows.length > 30 && first < 0.01 && grows < 0.08 && most(rows, (r) => r.share) > 0.05, `${num(first * 100, 1)} % of the first picture, ${num(grows * 100, 1)} % more from one to the next, then up to ${num(most(rows, (r) => r.share) * 100, 0)} %`);
    check(`and nothing of him leaps: ${name}`, m.hand < 0.12 && m.knee < 0.12, say);
  }
});

await about('late', async () => {
  // Whoever leaps before his body has come, or before its programs have linked, falls without one and nobody waits; then it is there.
  for (const [what, keep] of [['its file', (k, on) => { k.self.body.ready = on; }], ['its programs', (k, on) => { k.self.body.linked = () => on; }]]) {
    let early = 0, later = 0, jumped = 0; await worn({ ...FIELD, at: { agl: 2600 }, script: jump((o) => { if (o.foot.mode === 'fall') { jumped ||= o.t; if (o.foot.since > 1.4) o.c = 1; } if (jumped && o.t > jumped + 4) o.over = true; }), before: (k, o) => keep(k, !!jumped && o.t > jumped + 2) }, (r, k, o) => { const n = r.draws.filter((d) => d.name.startsWith('foot-body')).length; if (!jumped) return; if (o.t < jumped + 1.9) early += n; else if (o.t > jumped + 3) later += n; });
    check(`whoever leaps before ${what} has come falls without a body: nothing of it is drawn, and later it is there`, early === 0 && later > 10, `${early} draws before, ${later} after`);
  }
});

await about('hook', async () => {
  // J on foot: on the line he looks where he likes, his shoulders with him; nothing of the last flight hangs at his ears.
  const rows = [], legs = []; await worn({ ...FIELD, at: { agl: 300 }, sec: 300, script: jump((o) => { const { foot } = o; if (foot.mode === 'canopy') { o.hold('w', foot.agl > 60); if (foot.agl < 9) o.press('space'); } if (foot.mode === 'walk') { o.look(foot.since > 1 && foot.since < 2 ? 3 / 60 : 0, 0); if (foot.since > 2.5 && !o.j) { o.j = 1; o.press('j'); } } if (foot.mode === 'seat' && o.j) o.over = true; }) }, (r, k, o) => {
    const { foot } = o; if (foot.mode !== 'rise' || (foot.phase !== 'line' && foot.phase !== 'calls') || !r.body) return; const { now } = k.self.body.arms, held = Math.hypot(...now.subarray(bone(-1, 'front') * 12, bone(-1, 'front') * 12 + 9)), t = k.self.turn, ahead = Math.atan2(-2 * (t.x * t.z + t.w * t.y), 1 - 2 * (t.x * t.x + t.y * t.y));
    legs.push({ mode: foot.phase, since: foot.since, ...boots(o, k) }); if (foot.phase === 'line') rows.push({ since: foot.since, risers: held, cords: !!k.self.cords, askew: Math.abs(Math.atan2(Math.sin(o.service.E.yaw - ahead), Math.cos(o.service.E.yaw - ahead))), ...seen(k) });
  });
  check('on the line of the hook no risers and no toggles float before him', rows.length > 60 && rows.every((r) => r.risers < 1e-6 && !r.cords), `${rows.length} pictures`);
  check('his shoulders look where he looks, not where the wing lies', most(rows.filter((r) => r.since > 0.5), (r) => r.askew) / DEG < 46, `${num(most(rows.filter((r) => r.since > 0.5), (r) => r.askew) / DEG, 0)} degrees beside it at most`);
  check('and he does not cover the picture', most(rows, (r) => r.share) < 0.2 && most(rows, (r) => r.inner) < 0.012, `${num(most(rows, (r) => r.share) * 100, 0)} %`);
  const { m, say } = leaps(legs); check('from the ground to the line nothing of him leaps', m.hand < 0.12 && m.ankle < 0.12, say);
});
process.exit(process.exitCode ?? 0);
