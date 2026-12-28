/** The ways of the eye out of the aircraft and back up, for all 27 (lib/fly/finish/foot/takes.js, exits.js, holding.js): nothing goes through a wing, nothing is faster than an eye bears. */
import { distance, hullOf } from './_foot-hull.mjs';
import { TYPES, check, imp } from './_physics-world.mjs';

const { DEG, wrap } = await imp('finish/foot/calc.js'), { createFall, stepFall } = await imp('finish/foot/fall.js'), { EXITS, exitOf } = await imp('finish/foot/exits.js');
const { RISE, SILL, chaseSpot, climbTake, groundTake, riseTake, sillTake } = await imp('finish/foot/takes.js');
const { createJet, holdOf, planPass, stepHolding, stepLevel } = await imp('finish/foot/holding.js');
const { gearOf } = await imp('finish/physics/gear.js'), { AIRFRAMES } = await imp('finish/flight/airframes.js'), { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const num = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : '-'), worst = (rows, of) => rows.reduce((a, b) => (of(b) > of(a) ? b : a)), least = (rows, of) => rows.reduce((a, b) => (of(b) < of(a) ? b : a));

/** Everything a limit is asked of, 240 times a second. ground(x, z): what is near below. */
export function measure(take, { hz = 240, ground = () => 0, sec = take.sec } = {}) {
  const at = (t) => ({ ...take.at(t, {}) }), r = { speed: 0, low: 0, accel: 0, lowAccel: 0, grows: 0, yaw: 0, pitch: 0, fov: 0 };
  let a = at(0), b = at(1 / hz);
  for (let i = 2; i <= sec * hz + 1e-9; i++) {
    const c = at(i / hz), v = Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) * hz, g = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z) * hz ** 2, over = b.y - ground(b.x, b.z);
    r.speed = Math.max(r.speed, v); r.accel = Math.max(r.accel, g);
    if (over < 25) { r.low = Math.max(r.low, v); r.lowAccel = Math.max(r.lowAccel, g); }
    r.grows = Math.max(r.grows, Math.abs(Math.log((c.y - ground(c.x, c.z) + 1.1) / (over + 1.1))) * hz);
    r.yaw = Math.max(r.yaw, (Math.abs(wrap(c.yaw - b.yaw)) * hz) / DEG); r.pitch = Math.max(r.pitch, (Math.abs(c.pitch - b.pitch) * hz) / DEG); r.fov = Math.max(r.fov, Math.abs(c.fov - b.fov) * hz);
    a = b; b = c;
  }
  return r;
}

const rows = TYPES.map((id) => {
  const tris = hullOf(id), e = exitOf(id), f = aircraftFacts(id), H = holdOf({ approach: gearOf(id).approach, roll: AIRFRAMES[id].roll, eng: AIRFRAMES[id].eng, spanM: f.spanM });
  return { id, tris, e, f, H, from: chaseSpot(f, 32 / 9) };
});
check('every aircraft has its way out', TYPES.every((id) => EXITS[id]), `${TYPES.length}`);

// ---- out over the side ----
const leaves = (r, push, v) => {
  const b = createFall(), air = { rho: 1.17, x: 0, y: 0, z: 0 };
  Object.assign(b, { vx: push[0], vy: push[1], vz: -v + push[2] });
  let near = 9;
  for (let i = 1; i < 4 * 120; i++) {
    stepFall(b, 1 / 120, { w: 0, s: 0, side: 0, yaw: 0, pitch: -0.4 }, air);
    if (i % 4 || i < 18) continue;
    const z = r.e.at[2] + b.z + (v * i) / 120;
    if (z > r.f.lengthM / 2 + 4) break;
    near = Math.min(near, distance(r.tris, r.e.at[0] + b.x, r.e.at[1] + b.y, z, 3));
  }
  return near;
};
const outs = rows.map((r) => ({ id: r.id, lean: distance(r.tris, ...r.e.at, 3), slow: leaves(r, r.e.push, r.H.v), fast: leaves(r, r.e.push, AIRFRAMES[r.id].ias.cruise) }));
const l = least(outs, (o) => o.lean), g = least(outs, (o) => Math.min(o.slow, o.fast));
check('nobody leans out through the hull', l.lean > 0.28, `nearest ${num(l.lean, 2)} m, ${l.id}`);
check('no wing and no tail catches who leaves', Math.min(g.slow, g.fast) > 0.45, `nearest ${num(Math.min(g.slow, g.fast), 2)} m, ${g.id}`);
const mustang = rows.find((r) => r.id === 'warbird-prop');
check('(the check sees a wing in the way)', leaves(mustang, [-2.6, 0.5, 0], mustang.H.v) < 0.3);
const sills = rows.map((r) => {
  const take = sillTake(r.from, r.e), m = measure(take, { ground: () => -600 }), end = take.at(take.sec), one = take.at(1 / 60), two = take.at(0.1);
  let near = 99, grow = 0;
  for (let t = 0; t <= take.sec; t += take.sec / 40) { const p = take.at(t, {}); near = Math.min(near, distance(r.tris, p.x, p.y, p.z, 3)); }
  const far = (p) => Math.hypot(p.x - r.e.at[0], p.y - r.e.at[1], p.z - r.e.at[2]) + SILL.near;
  for (let t = 0; t < take.sec - 0.02; t += 0.01) grow = Math.max(grow, Math.log(far(take.at(t, {})) / far(take.at(t + 0.01, {}))) / 0.01);
  return { id: r.id, sec: take.sec, near, grow, ...m, off: Math.hypot(end.x - r.e.at[0], end.y - r.e.at[1], end.z - r.e.at[2]), first: Math.hypot(one.x - r.from.x, one.y - r.from.y, one.z - r.from.z) / far(r.from), tenth: Math.hypot(two.x - r.from.x, two.y - r.from.y, two.z - r.from.z) / far(r.from) };
});
const s = least(sills, (o) => o.near);
check('from behind the aircraft to the edge, never through a wing', s.near > 0.2, `nearest ${num(s.near, 2)} m, ${s.id}`);
check('it ends at the edge', sills.every((o) => o.off < 1e-6), `after ${num(least(sills, (o) => o.sec).sec)} to ${num(worst(sills, (o) => o.sec).sec)} s`);
check('J answers in the next picture', sills.every((o) => o.first > 0.012 && o.tenth > 0.1), `the eye is ${num(100 * least(sills, (o) => o.first).first)} % of the way there after one, ${num(100 * least(sills, (o) => o.tenth).tenth, 0)} % after a tenth of a second`);
check('and an eye bears it', sills.every((o) => o.grow < 4.4 && o.yaw < 62 && o.pitch < 66 && o.fov < 14), `the aircraft grows by e^${num(worst(sills, (o) => o.grow).grow)} a second, the view turns by ${num(worst(sills, (o) => o.yaw).yaw, 0)} and nods by ${num(worst(sills, (o) => o.pitch).pitch, 0)} degrees a second at most`);

// ---- the aircraft without its pilot ----
const flights = rows.map(({ id, H, f }) => {
  const j = Object.assign(createJet(), { y: 600, speed: Math.min(AIRFRAMES[id].ias.cruise, 1.6 * H.v) });
  let settled = null, bank = 0, t = 0;
  for (; t < 200; t += 1 / 60) { stepHolding(j, 1 / 60, H, { x: 0, z: 0, y: H.height, floor: 0 }); bank = Math.max(bank, Math.abs(j.bank) / DEG); if (Math.abs(Math.hypot(j.x, j.z) - H.radius) < 0.04 * H.radius && Math.abs(j.y - H.height) < 8) settled ??= t; else settled = null; }
  const secs = [];
  for (let i = 0; i < 8; i++) { for (let q = 0; q < 60 * 5; q++) stepHolding(j, 1 / 60, H, { x: 0, z: 0, y: H.height, floor: 0 }); secs.push(planPass(j, H, { x: 0, z: 0, y: H.line }, () => 0, { x: 0, z: 0, y: H.height, floor: 0 })?.sec ?? NaN); }
  return { id, settled, bank, secs, size: ((f.lengthM / Math.hypot(H.radius, H.height)) * 1440) / (42 * DEG) };
});
check('it finds its circle and stays on it', flights.every((o) => o.settled != null && o.settled < 60 && o.bank < 66), `after ${num(least(flights, (o) => o.settled).settled, 0)} to ${num(worst(flights, (o) => o.settled).settled, 0)} s`);
check('from below one still sees which it is', flights.every((o) => o.size > 22), `${num(least(flights, (o) => o.size).size, 0)} rows of 1,440 at least`);
check('and it can always come back over him', flights.every((o) => o.secs.every(Number.isFinite)), `after ${num(Math.min(...flights.flatMap((o) => o.secs)), 0)} to ${num(Math.max(...flights.flatMap((o) => o.secs)), 0)} s`);
const wild = [];
for (const { id, H } of rows) for (const [name, at] of [['on its back', { bank: Math.PI * 0.98, speed: 220, y: 700 }], ['in a dive for the ground', { vy: -170, speed: 230, y: 420 }], ['in a hard turn', { bank: 1.3, turn: 0.2, speed: 200, y: 500 }], ['at 20 m', { speed: 240, y: 20 }]]) {
  const j = Object.assign(createJet(), at); let low = Infinity;
  for (let i = 0; i < 12 * 120; i++) { stepLevel(j, 1 / 120, H, { y: at.y, floor: 0 }); low = Math.min(low, j.y); }
  wild.push({ id, name, low, bank: Math.abs(j.bank) / DEG, y: j.y, ok: low > 12 && Math.abs(j.bank) < 0.05 && j.y > 85 && Number.isFinite(j.x) });
}
const bad = wild.filter((o) => !o.ok);
check('J on its back, in a dive, in a hard turn, at 20 m: it levels and never meets the ground', !bad.length, bad.length ? bad.slice(0, 4).map((o) => `${o.id} ${o.name}: ${num(o.low, 0)} m, ${num(o.bank, 0)} degrees, ends at ${num(o.y, 0)} m`).join('; ') : `lowest ${num(least(wild, (o) => o.low).low, 0)} m`);

// ---- up again ----
const ups = rows.flatMap(({ id, H, from }) => Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * 2 * Math.PI, w = -H.v / H.radius, jet = (t) => { const q = a + w * t; return { x: Math.sin(q) * H.radius, z: -Math.cos(q) * H.radius, y: H.height, heading: q - Math.PI / 2 }; };
  const off = { right: from.x, up: from.y, back: from.z, pitch: from.pitch, fov: from.fov }, first = riseTake({ x: 0, y: 1.65, z: 0, yaw: 0, pitch: 0, fov: 42 }, jet, off), end = jet(first.sec);
  const take = riseTake({ x: 0, y: 1.65, z: 0, yaw: end.heading + Math.PI - 0.01, pitch: 0, fov: 42 }, jet, off), e = take.at(take.sec, {}), s2 = Math.sin(end.heading), c2 = Math.cos(end.heading);
  const before = take.at(take.sec - 1 / 60, {}), slip = Math.abs(Math.hypot(e.x - before.x, e.z - before.z) * 60 - H.v);
  return { id, sec: take.sec, slip, miss: Math.hypot(e.x - (end.x + c2 * off.right - s2 * off.back), e.y - end.y - off.up, e.z - (end.z + s2 * off.right + c2 * off.back)), ...measure(take) };
}));
const say = (of, n = 0) => num(worst(ups, of)[Object.keys(ups[0]).find((k) => of({ [k]: 1 }) === 1)], n);
check('up again it ends behind the aircraft, with its speed', ups.every((o) => o.miss < 0.01 && o.slip < 0.2 * AIRFRAMES[o.id].ias.cruise), `${num(Math.max(...ups.map((o) => o.miss)), 3)} m off`);
check('in five to ten seconds', ups.every((o) => o.sec > 5 && o.sec < 10), `${num(Math.min(...ups.map((o) => o.sec)))} to ${num(Math.max(...ups.map((o) => o.sec)))}`);
check('out of the street like a lift that means it', ups.every((o) => o.low < 24 && o.lowAccel < 28), `${say((o) => o.low)} m/s and ${say((o) => o.lowAccel)} m/s2 at most below 25 m`);
check('and an eye bears it', ups.every((o) => o.grows < 3.1 && o.yaw < 48 && o.pitch < 34 && o.fov < 12), `height by e^${say((o) => o.grows, 2)} a second, turn ${say((o) => o.yaw)}, nod ${say((o) => o.pitch)} degrees a second`);

// ---- beside it, on the ground: from every side of it to the foot of the ladder, and up into the seat ----
const stood = rows.map(({ id, f, e, tris }) => {
  const { clearance } = gearOf(id), clear = 0.5 * Math.hypot(f.spanM, f.lengthM) + 2, far = Math.max(16, 0.62 * Math.hypot(f.spanM, f.lengthM)), r = { id, near: 9, up: 9, speed: 0, yaw: 0, sec: 0 };
  const to = { x: e.foot[0], y: 1.65, z: e.foot[1], yaw: -0.5, pitch: 0, fov: 50 };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI, take = groundTake({ x: Math.sin(a) * far, y: 3 + 0.05 * f.lengthM, z: -Math.cos(a) * far, yaw: a + Math.PI, pitch: -0.1, fov: 50 }, to, clear), m = measure(take);
    for (let t = 0; t <= take.sec; t += take.sec / 30) { const p = take.at(t, {}); r.near = Math.min(r.near, distance(tris, p.x, p.y - clearance, p.z, 3)); }
    r.speed = Math.max(r.speed, m.speed / far); r.yaw = Math.max(r.yaw, m.yaw); r.sec = Math.max(r.sec, take.sec); r.off = Math.hypot(take.at(take.sec, {}).x - to.x, take.at(take.sec, {}).z - to.z);
  }
  const climb = climbTake(to, { x: -Math.abs(e.at[0]), y: (e.kind === 'sill' ? Math.max(e.at[1], f.eye[1]) + 0.35 : e.at[1]) + clearance, z: e.at[2], yaw: -0.35, pitch: -0.12, fov: 50 });
  for (let t = 0; t <= climb.sec; t += climb.sec / 30) { const p = climb.at(t, {}); r.up = Math.min(r.up, distance(tris, p.x, p.y - clearance, p.z, 3)); }
  r.free = !e.boxes.some(([x0, z0, x1, z1]) => Math.abs(to.x) > x0 - 0.3 && Math.abs(to.x) < x1 + 0.3 && to.z > z0 - 0.3 && to.z < z1 + 0.3);
  return r;
});
const a1 = least(stood, (o) => o.near), a2 = least(stood, (o) => o.up);
check('beside each aircraft there is room to stand', stood.every((o) => o.free && o.off < 1e-6));
if (process.argv[2]) for (const o of stood) console.log(o.id, num(o.near, 2), num(o.up, 2));
check('from all round it to there, never through a wing', a1.near > 0.25, `nearest ${num(a1.near, 2)} m, ${a1.id}; ${num(worst(stood, (o) => o.sec).sec)} s at most`);
check('and up into it', a2.up > 0.12, `nearest ${num(a2.up, 2)} m, ${a2.id}`);
check('the lift of the eye is the one of takes.js', RISE.push < 7);
