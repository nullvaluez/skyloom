/** On one's own feet, on real roofs and between real walls (lib/fly/finish/foot/surface.js, walk.js). */
import { town } from './_foot-bed.mjs';
import { check, imp } from './_physics-world.mjs';

const { createSurface, roofOf } = await imp('finish/foot/surface.js'), { TOUCH, WALK, createBody, stepBody, touchDown } = await imp('finish/foot/walk.js');
const num = (v, n = 1) => v.toFixed(n), dt = 1 / 120, still = { ahead: 0, side: 0, fast: false, yaw: 0 };
const land = (x, z) => 12 + 6 * Math.sin(x / 900) + 4 * Math.cos(z / 700);
const t = town('battery', { land }), { k } = t, surface = createSurface(t.world), out = {};
check('a real town', t.blocks.length > 800, `${t.blocks.length} buildings of the Battery`);

// ---- what is under one ----
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const spots = Array.from({ length: 400 }, () => [t.x + (rnd() - 0.5) * 0.8 * t.span, t.z + (rnd() - 0.5) * 0.8 * t.span]);
let wrong = 0, roofs = 0;
for (const [x, z] of spots) {
  const over = t.blocks.filter((b) => t.inside(b.p, x, z)), top = Math.max(land(x, z), ...over.map((b) => b.topY));
  surface.under(x, 900, z, k, rnd() * 1e6, out);
  if (Math.abs(out.y - top) > 1e-6 || out.roof !== over.length > 0) wrong++;
  roofs += +out.roof;
}
check('from the air the roof is what one lands on', !wrong && roofs > 40, `${spots.length} places, ${roofs} of them roofs`);
const hall = t.blocks.filter((b) => b.high > 30 && b.high < 60).sort((a, b) => b.r - a.r).find((b) => t.inside(b.p, b.x, b.z));
surface.under(hall.x, land(hall.x, hall.z), hall.z, k, 0, out);
check('inside a house one stands on the ground and has it overhead', !out.roof && out.over && Math.abs(out.y - land(hall.x, hall.z)) < 1e-6);
check('a house without an outline has a roof that falls away, a tank is flat', roofOf({ x: 0, z: 0, r: 6, topY: 9 }, 3, 0, 1) < 8 && roofOf({ x: 0, z: 0, r: 20, topY: 9 }, 12, 0, 1) === 9 && roofOf({ x: 0, z: 0, r: 6, topY: 9 }, 7, 0, 1) === -Infinity);
const box = { x: 0, z: 0, r: 9, topY: 9, box: { ux: 1, uz: 0, hw: 7, hd: 4, eave: 6, along: 1 } };
check('with an outline the ridge is where it is drawn', roofOf(box, 6.5, 0, 1) === 9 && Math.abs(roofOf(box, 0, 4, 1) - 6) < 1e-9 && roofOf(box, 0, 4.2, 1) === -Infinity);

// ---- walking ----
const events = [], body = createBody();
const place = (x, z, y = land(x, z)) => { surface.forget(); return touchDown(Object.assign(body, createBody()), { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, surface, k, 0); };
const walk = (hand, sec, each) => { for (let i = 0; i < sec / dt; i++) { stepBody(body, dt, { ...still, ...hand }, surface, k, i * dt, events); each?.(i * dt); } };
const street = spots.find(([x, z]) => { for (let a = 0; a < 6.3; a += 0.4) for (const r of [0, 6, 12, 18]) if (t.blocks.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 40 && t.inside(b.p, x + Math.sin(a) * r * k, z - Math.cos(a) * r * k))) return false; return true; });
place(...street); events.length = 0;
let from = { x: body.x, z: body.z }, rough = 0, was = 0; walk({ ahead: 1 }, 5, () => { rough = Math.max(rough, Math.abs(body.y + body.eye - body.dip - was)); was = body.y + body.eye - body.dip; if (rough > 5) rough = 0; });
const far = Math.hypot(body.x - from.x, body.z - from.z) / k, steps = events.filter((e) => e.type === 'step').length;
check('he walks', Math.abs(far - 5 * WALK.slow) < 0.4 && steps >= 8 && steps <= 11, `${num(far)} m and ${steps} steps in 5 s, the eye moves ${num(rough * 1000)} mm a step of time at most`);
walk({}, 1); from = [body.x, body.y, body.z, body.eye, body.dip]; walk({}, 2);
check('and stands: at rest nothing moves at all', JSON.stringify(from.slice(0, 3)) === JSON.stringify([body.x, body.y, body.z]) && Math.abs(from[3] - body.eye) < 1e-4 && body.dip === 0);

// ---- walls: from every side of sixty houses, straight at them and along them ----
let through = 0, stuck = 0, tried = 0;
const within = (x, z) => t.columns(x, z, 1).some((q) => q.bottomY < land(q.x, q.z) + 1 && t.inside(q.p, x, z));
for (const b of t.blocks.filter((q) => q.high > 6 && t.inside(q.p, q.x, q.z)).slice(0, 60)) for (let a = 0; a < 6.28; a += 2.1) {
  const x = b.x + Math.sin(a) * (b.r + 4 * k), z = b.z - Math.cos(a) * (b.r + 4 * k);
  if (within(x, z)) continue;
  tried++;
  place(x, z); const start = [body.x, body.z];
  let in_ = false; walk({ ahead: 1, fast: true, yaw: a + Math.PI + (tried % 3) * 0.35 }, 6, (sec) => { if (Math.round(sec / dt) % 6 === 0) in_ ||= within(body.x, body.z); });
  if (in_) through++;
  if (Math.hypot(body.x - start[0], body.z - start[1]) < 1) stuck++;
}
check('no wall lets him through', through === 0 && tried > 90, `${tried} times at a run, ${through} through, ${stuck} did not get anywhere`);

const under = t.blocks.find((b) => b.high > 12 && b.bottomY < land(b.x, b.z) && t.inside(b.p, b.x, b.z) && b.r > 12 && b.r < 30);
place(under.x, under.z); body.y = land(under.x, under.z); body.on.over = true; walk({ ahead: 1, fast: true }, 14);
check('whoever a house is loaded over walks out of it', !within(body.x, body.z) && body.y < under.topY - 5, `${num(Math.hypot(body.x - under.x, body.z - under.z) / k)} m`);

// ---- roofs and their edges ----
const drops = (high) => { const b = t.blocks.filter((q) => q.high > high[0] && q.high < high[1] && t.inside(q.p, q.x, q.z)).sort((p, q) => q.r - p.r)[0]; place(b.x, b.z, b.topY); events.length = 0; const top = body.y; let most = 0; walk({ ahead: 1, fast: true }, 60, () => { most = Math.min(most, body.vy); }); return { b, top, edge: events.find((e) => e.type === 'edge'), most, y: body.y, how: body.how }; };
const small = drops([8, 14]);
check('off the edge of a low roof he is let down softly', small.edge?.high > 5 && -small.most <= WALK.down + 1e-9 && small.y < small.top - 4, `${num(small.edge?.high ?? 0)} m, at ${num(-small.most)} m/s`);
const tall = drops([90, 400]);
check('a high one says how high', tall.edge?.high > WALK.rope, `${num(tall.edge?.high ?? 0, 0)} m: the parachute opens again (service.js)`);

// ---- land that is steep, wet, or loaded finer under him ----
const hill = (steep) => createSurface({ heightAt: (x) => (x / 1) * Math.tan((steep * Math.PI) / 180), columns: () => [], hit: () => Infinity, water: () => false, kind: () => 'grass' });
const climb = (steep, sec = 6) => { const s = hill(steep), b = touchDown(createBody(), { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, s, 1, 0); for (let i = 0; i < sec / dt; i++) stepBody(b, dt, { ...still, ahead: 1, yaw: Math.PI / 2 }, s, 1, i * dt, null); return b.x; };
check('a slope slows him, a wall of rock stops him', climb(5) > 9 && climb(33) < 7.5 && climb(33) > 2 && climb(50) < 0.3, `${num(climb(5))}, ${num(climb(33))} and ${num(climb(50))} m in 6 s at 5, 33 and 50 degrees`);
const down = hill(-50), falls = touchDown(createBody(), { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, down, 1, 0);
for (let i = 0; i < 6 / dt; i++) stepBody(falls, dt, { ...still, ahead: 1, yaw: Math.PI / 2 }, down, 1, i * dt, null);
check('and from a mountain one always gets away downhill', falls.x > 5);
let high = 0; const grows = createSurface({ heightAt: () => high, columns: () => [], hit: () => Infinity, water: () => false, kind: () => 'grass' }), carried = touchDown(createBody(), { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, grows, 1, 0);
for (let i = 0; i < 240; i++) stepBody(carried, dt, still, grows, 1, i * dt, null);
high = 1.8; let leap = 0, last = carried.y + carried.lift + carried.eye;
for (let i = 0; i < 240; i++) { stepBody(carried, dt, still, grows, 1, 2 + i * dt, null); const now = carried.y + carried.lift + carried.eye; leap = Math.max(leap, Math.abs(now - last)); last = now; }
check('finer land below him carries him, it does not throw him', leap < 0.04 && Math.abs(carried.y - 1.8) < 1e-6 && carried.lift === 0, `${num(leap * 1000)} mm in a step of time`);
const sea = createSurface({ heightAt: () => 0, columns: () => [], hit: () => Infinity, water: (x) => x < 20, kind: () => 'sand' }), swims = touchDown(createBody(), { x: 0, y: 0, z: 0, vx: 3, vy: -4, vz: 0, yaw: 0 }, true, sea, 1, 0), first = swims.how;
let deep = 9; for (let i = 0; i < 25 / dt; i++) { stepBody(swims, dt, { ...still, ahead: 1, fast: true, yaw: Math.PI / 2 }, sea, 1, i * dt, null); deep = Math.min(deep, swims.eye); }
check('in the water he swims, and walks out of it', first === 'swims' && swims.how === 'stands' && swims.x > 20 && Math.abs(swims.eye - WALK.eye) < 0.02 && deep > -1.2, `under for a moment: the eye at ${num(deep, 2)} m`);

// ---- the touch ----
const lands = (vy, v, good) => { const s = hill(0), b = touchDown(createBody(), { x: 0, y: 0, z: 0, vx: v, vy, vz: 0, yaw: Math.PI / 2 }, good, s, 1, 0); let low = 9, sec = 0, jolt = 0, e = b.eye; for (; sec < 8 && !(b.how === 'stands' && sec > 0.1 && Math.abs(b.eye - WALK.eye) < 0.02); sec += dt) { stepBody(b, dt, still, s, 1, sec, null); low = Math.min(low, b.eye); jolt = Math.max(jolt, Math.abs(b.eye - e)); e = b.eye; } return { low, sec, x: b.x, how: b.how }; };
const good = lands(-1.4, 6.6, true), late = lands(-4.1, 10.7, false), dive = lands(-8.4, 13.3, false);
check('a good one: two steps and he stands', good.how === 'stands' && good.sec < 1.4 && good.x < 4.2 && good.low > 1.4, `${num(good.x)} m, ${num(good.sec)} s, the knees give ${num((WALK.eye - good.low) * 100, 0)} cm`);
check('a late one: on the seat of the trousers, and up again', late.how === 'stands' && late.low < TOUCH.seat + 0.12 && late.sec < 4.6 && late.x > 6 && late.x < 14, `${num(late.x)} m, on his feet after ${num(late.sec)} s`);
check('and from a dive nobody ends under the ground', dive.how === 'stands' && dive.low > 0.2 && dive.sec < 5.5, `the eye at ${num(dive.low, 2)} m at least, ${num(dive.sec)} s`);
