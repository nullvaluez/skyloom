/** On foot among halls and playing fields: what is drawn there stops him (homes/hall-solids.js, foot/surface.js), and the wire without a gate he gets over (foot/walk.js). */
import { check, imp } from './_physics-world.mjs';

globalThis.Worker = class { postMessage() {} terminate() {} };
const { HomesEngine } = await imp('finish/homes/homes-engine.js'), { Bricks, SURF } = await imp('finish/homes/hall-kit.js'), { buildFields } = await imp('finish/homes/fields.js'), { mercatorScale } = await imp('coords.js');
const { buildingHit } = await imp('building-contact.js'), { CLIMB, createSurface } = await imp('finish/foot/surface.js'), { WALK, createBody, stepBody, touchDown } = await imp('finish/foot/walk.js'), { Vector3 } = await import('three');
const num = (v, n = 1) => v.toFixed(n), dt = 1 / 120, N = 2 ** 14, SPAN = (2 * Math.PI * 6378137) / N, LAT = 40.17, k = mercatorScale(LAT), T = SPAN / k, still = { ahead: 0, side: 0, fast: false, yaw: 0 };
const tx = Math.floor(((-82.9 + 180) / 360) * N), ty = Math.floor(((1 - Math.asinh(Math.tan((LAT * Math.PI) / 180)) / Math.PI) / 2) * N), land = (x, z) => 240 + 0.5 * Math.sin(x / 260) + 0.6 * Math.sin(z / 300);

// ---- a ball field, a tennis court, a school and a shed, as the worker makes them ----
const diamond = { sport: 'diamond', x: 600, y: 600, w: 120, d: 118, turn: 0, points: [[540, 541], [660, 541], [660, 659], [540, 659]], dx: Math.SQRT1_2, dy: Math.SQRT1_2, hx: 560, hy: 560, reach: 98, base: 27.43 };
const tennis = { sport: 'tennis', x: 900, y: 600, w: 36.6, d: 18.3, turn: 0.4, points: [] };
const b = new Bricks(), wall = { surf: SURF.wall, rgb: [150, 100, 90] };
buildFields(b, [diamond, tennis], { T, shift: 0, world: [0, 0], golf: null });
const SCHOOL = { x: 600, y: 900, w: 60, d: 22, high: 5 }; b.site(SCHOOL.x / T, SCHOOL.y / T, 9); b.pen.size = 60; b.box(0, 0, [1, 0], SCHOOL.w, SCHOOL.d, 0, SCHOOL.high, wall); b.text('SCHOOL', [0, 3, SCHOOL.d / 2 + 0.1], [0, 1], 0.6, [30, 30, 30]);
const engine = new HomesEngine(), t = { tx, ty, n: 0, solid: new Float32Array([SCHOOL.x / T, SCHOOL.y / T, 11, SCHOOL.high + 1]), kept: new Float32Array(0), cells: new Uint32Array(257) }, adds = engine.halls.add(b.arrays(), 0);
let done = adds.next(); while (!done.done) done = adds.next(); t.stand = done.value; Object.assign(engine, { k, now: 0, feet: true }); engine.slots[0] = t;
const at = (x, y) => [(tx - N / 2 + x / T) * SPAN, (ty - N / 2 + y / T) * SPAN], columns = (x, z, r, bottom) => { const out = []; engine.now += 1; engine.collect(out, x, z, r, bottom, land); return out; };
const surface = createSurface({ normal: new Vector3(), heightAt: land, columns, hit: (from, to, c, normal) => buildingHit(from, to, c, normal ?? null), water: () => false, kind: () => 'grass' });
const middle = at(diamond.x, diamond.y); check('a field and a hall are things for feet', columns(...middle, 40 * k, -Infinity).length > 0, `${t.sites.list.length} sites, ${t.stand.count / 3} faces`);
engine.feet = false; const flown = []; engine.collect(flown, ...at(SCHOOL.x, SCHOOL.y), 40 * k, -Infinity, land); engine.feet = true;
check('for everybody else a hall stays the round column it was, and a field nothing', flown.length === 1 && !flown[0].geometry && flown[0].r === 11);

// ---- where things stand, by the plan ----
const on = (u, v) => [diamond.hx + u * diamond.dx - v * diamond.dy, diamond.hy + u * diamond.dy + v * diamond.dx], body = createBody(), events = [];
const put = (x, y, yaw = 0) => { const [X, Z] = at(x, y); surface.forget(); return touchDown(Object.assign(body, createBody()), { x: X, y: land(X, Z), z: Z, vx: 0, vy: 0, vz: 0, yaw }, true, surface, k, 0); };
const here = () => [((body.x / SPAN) + N / 2 - tx) * T, ((body.z / SPAN) + N / 2 - ty) * T], go = (hand, sec, each) => { for (let i = 0; i < sec / dt; i++) { stepBody(body, dt, { ...still, ...hand }, surface, k, i * dt, events); each?.(i * dt); } };
const dugouts = [-1, 1].map((w) => { const [x, y] = on(diamond.base * 0.42, w * (diamond.base * 0.42 + 7.5)), a = Math.atan2(diamond.dy, diamond.dx) + (w * Math.PI) / 4; return { x, y, c: Math.cos(a), s: Math.sin(a), w: 13, d: 2.6 }; });
const within = (q, x, y, in_ = 0.05) => { const dx = x - q.x, dy = y - q.y, c = q.c ?? 1, s = q.s ?? 0; return Math.abs(dx * c + dy * s) < q.w / 2 - in_ && Math.abs(dy * c - dx * s) < q.d / 2 - in_; };
let tried = 0, through = 0, over = 0;
for (const q of [...dugouts, SCHOOL]) for (let a = 0; a < 6.28; a += 0.35) {
  const far = Math.hypot(q.w, q.d) / 2 + 3; put(q.x + Math.sin(a) * far, q.y - Math.cos(a) * far); let in_ = false; tried++; events.length = 0;
  go({ ahead: 1, fast: true, yaw: a + Math.PI + 0.2 * Math.sin(9 * a) }, 9, () => { in_ ||= within(q, ...here()); }); if (in_) through++; if (events.some((e) => e.type === 'climb')) over++;
}
check('no dugout and no school lets him through', through === 0 && tried > 50, `${tried} times at a run, ${through} through, ${over} climbed`);

// ---- the wire: he stops, pushes, and is over it ----
const cross = (from, to, sec = 9) => { const yaw = Math.atan2(to[0] - from[0], -(to[1] - from[1])); put(...from); events.length = 0; let top = -9, stood = 0, leap = 0, was = null, way = 0; const foot = body.y; go({ ahead: 1, yaw }, sec, () => { top = Math.max(top, body.y + body.eye - foot); const y = body.y + body.eye - body.dip + body.lift; if (was !== null) leap = Math.max(leap, Math.abs(y - was)); was = y; if (body.speed < 0.3) stood += dt; }); way = Math.hypot(here()[0] - from[0], here()[1] - from[1]); return { climbs: events.filter((e) => e.type === 'climb'), top, stood, leap, way, end: here() }; };
const line = [on(40, -(43)), on(40, -(60))], fence = cross(...line), need = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]);
check('the wire round a ball field he climbs, once, and walks on', fence.climbs.length === 1 && fence.way > 8 && fence.climbs[0].sec > 0.9 && fence.climbs[0].sec < 1.5, `${fence.climbs.length} climb of ${num(fence.climbs[0]?.high ?? 0)} m in ${num(fence.climbs[0]?.sec ?? 0)} s, ${num(fence.way)} of ${num(need)} m`);
check('his eye goes over it as over a fence: no leap', fence.top > 1.7 + 0.4 && fence.top < 1.7 + 1.6 && fence.leap < 0.045, `${num(fence.top)} m over the ground at the most, ${num(fence.leap * 1000)} mm in a step of time`);
const back = cross(line[1], line[0]); check('and back in again', back.climbs.length === 1 && back.way > 8, `${num(back.way)} m`);
const c = Math.cos(tennis.turn), s = Math.sin(tennis.turn), court = (u, v) => [tennis.x + u * c - v * s, tennis.y + u * s + v * c], out = cross(court(0, 6), court(0, 20)); check('out of a tennis court too, three metres high', out.climbs.length === 1 && out.climbs[0].high > 2.8 && out.way > 6, `${num(out.climbs[0]?.high ?? 0)} m in ${num(out.climbs[0]?.sec ?? 0)} s`);
const stop = cross(on(-6, 0), on(-20, 0), 6); check('the backstop of five metres nobody climbs', stop.climbs.length === 0 && stop.way < 9, `${num(stop.way)} m`);

// ---- the benches of a stand are steps ----
const [bx, by] = on(-14 * 0.85 - 5, 0), front = [bx + diamond.dx * 0.9, by + diamond.dy * 0.9], up = [bx - diamond.dx * 4, by - diamond.dy * 4]; put(...front); events.length = 0; const ground = body.y; let most = 0; go({ ahead: 1, yaw: Math.atan2(up[0] - front[0], -(up[1] - front[1])) }, 7, () => { most = Math.max(most, body.y - ground); });
check('up the benches of a stand he walks as up stairs', most > 1.5 && most < 2.2, `${num(most, 2)} m up`);

// ---- letters are no wall ----
put(SCHOOL.x, SCHOOL.y + SCHOOL.d / 2 + 4); go({ ahead: 1, yaw: 0 }, 5); check('he comes up to the wall, not to the letters before it', Math.abs(here()[1] - (SCHOOL.y + SCHOOL.d / 2 + WALK.radius)) < 0.06, `${num(here()[1] - SCHOOL.y - SCHOOL.d / 2, 2)} m before it`);
check('nothing higher than that is ever tried', CLIMB.over < 3.6 && CLIMB.on < 1.5);
