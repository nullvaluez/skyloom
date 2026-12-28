/** To a chosen house, in node: a street of our own making with one house that is his, the flight round it as address/orbit.js flies it, and whole outings from there to its door (_foot-outing.mjs); and jumps by the numbers alone. */
import { estate } from './_foot-bed.mjs';
import { outing, smoothness } from './_foot-outing.mjs';
import { imp } from './_physics-world.mjs';

const { inThinAir, orbitOf, ORBIT } = await imp('finish/address/orbit.js'), { stallSpeed } = await imp('finish/physics/gear.js'), { AIRFRAMES } = await imp('finish/flight/airframes.js'), { aircraftFacts } = await imp('finish/aircraft/manifest.js');
const { createFall, hurryAt, stepFall } = await imp('finish/foot/fall.js'), { OPENS, createCanopy, flareHand, openCanopy, opensAt, rateAt, stepCanopy } = await imp('finish/foot/canopy.js'), { wrap } = await imp('finish/foot/calc.js');
const { GUIDE, fallHand, lineTo, reachOf, wingHand } = await imp('finish/foot/guide.js');
export const D = 180 / Math.PI;

const row = (z, front, dx = 0) => Array.from({ length: 9 }, (_, i) => ({ x: (i - 4) * 24 + dx, z, wide: 14, deep: 10, high: 7, front }));
export const land = (x, z) => 240 + 4 * Math.sin(x / 900) + 3 * Math.cos(z / 700);
/** Four rows of houses, two streets between them; his stands in the middle and looks south. */
export const street = estate(-9.2e6, -4.9e6, [...row(0, Math.PI), ...row(48, 0, 7), ...row(-55, 0), ...row(104, Math.PI, 5)], { land }), his = street.blocks[4];
export const circle = (id) => { const F = AIRFRAMES[id] ?? AIRFRAMES.fighter, facts = aircraftFacts(id); return inThinAir(orbitOf({ stall: stallSpeed(F, F.flapCl ? ORBIT.flap : 0), spanM: facts.spanM, eng: F.eng, roll: F.roll }), 1); };

/**
 * One outing: the aircraft is on its circle, somebody presses J, and once more to jump, and touches nothing more. bearing: rad, where on the circle; past: he flies straight at the house instead, from so many m; target: what address/service.js target() would say otherwise;
 * hold: J stays down; plays(o): more hands; more: for outing(). Answers what came of it: m from where he should stand and from the door, degrees he stands askew, s, m/s, and how smooth it was from the leap on.
 */
export function visit(id, { bearing = 1, past = 0, hold = false, target = {}, more = {}, plays = null, sec = 260, town = street, house = his, high = 7, ends = null } = {}) {
  const O = circle(id), ground = (more.land ?? land)(house.x, house.z), away = (past || O.radius) * town.k, x = house.x + Math.sin(bearing) * away, z = house.z - Math.cos(bearing) * away, S0 = {};
  const t = { x: house.x, y: ground + high, z: house.z, number: 12, street: 'Invented Street', name: '', own: true, home: true, front: house.front ?? null, half: 8.6, ring: house.ring ?? null, top: high, ground, course: 0.4, runs: true, ...target };
  const o = outing({ id, place: { x, z }, town, land, sec, ways: true, ...more, at: { alt: ground + O.high, speed: O.v, heading: bearing - (past ? Math.PI : Math.PI / 2), bank: past ? 0 : -O.bank, ...more.at }, script(q) {
    const { foot, service } = q;
    if (q.t > 0.5 && !q.jed) { q.jed = q.t; service.begin(false, t); }
    if (foot.mode === 'sill' && service.S.run?.cut && !q.cut) q.cut = q.t;
    if (foot.mode === 'sill' && !q.cut && !more.ways && more.ways !== undefined && foot.since > 0.5) foot.run?.cut?.(3); // without a way out of its own nobody else does it
    if (foot.mode === 'sill' && foot.since > 1 && !q.pressed && !q.waits) { q.pressed = q.t; q.press('j'); }
    if (hold && foot.mode === 'sill') q.hold('j');
    if (foot.mode === 'sill' && q.ran === undefined && foot.run) q.ran = true;
    plays?.(q);
    if (service.S.run) Object.assign(S0, { aim: service.S.run.aim, guided: service.S.guided });
    if (ends ? ends(q) : foot.mode === 'walk' && foot.since > 3.2) q.over = true;
  } });
  const ev = o.rows.flatMap((r) => r.events.map((e) => ({ ...e, t: r.t }))), leap = ev.find((e) => e.type === 'out'), touch = ev.findLast((e) => e.type === 'touch'), open = ev.find((e) => e.type === 'throw'), { S, body } = o.service, { aim } = S0;
  const lx = (body.x - S.base.x) / S.k, lz = (body.z - S.base.z) / S.k, from = leap ? o.rows.findIndex((r) => r.t >= leap.t) : 0;
  return { id, o, ev, aim, touch, leap: leap ? leap.t - (o.cut ?? o.jed) : NaN, falls: open ? open.t - leap.t : NaN, sec: touch && leap ? touch.t - leap.t : NaN, sink: touch?.sink ?? NaN, off: aim ? Math.hypot(lx - aim.stands.x, lz - aim.stands.z) : NaN, door: aim?.door ? Math.hypot(lx - aim.door.x, lz - aim.door.z) : NaN, askew: aim ? D * wrap(body.yaw - aim.course) : NaN, x: lx, z: lz, smooth: smoothness(o.rows.slice(from + 2), 1 / (more.fps ?? 60)), over: !!o.over && !o.errors.length, error: o.errors[0] };
}

const HARNESS = 1.45, dt = 1 / 120, L = { left: 0, right: 0, front: 0 };
const windAt = (w, h) => { const f = Math.min(1.7, (Math.max(3, h) / 10) ** 0.16), x = w[0] * f, z = w[1] * f, l = Math.hypot(x, z), k = l > GUIDE.wind ? GUIDE.wind / l : 1; return [x * k, z * k]; };
/** From an aircraft at (x, z) `over` m above a door that looks south, flat land all round: the hands of guide.js on body and wing, no picture. */
export function drop({ x, z, over, speed, heading, wind = [0, 0], rise = 0 }) {
  const w0 = windAt(wind, 150), aim = { x: 0, z: 0, course: lineTo({ x: 0, z: 0 }, 0, { x: w0[0], z: w0[1] }, () => 0) }, body = {}, hand = {}, at = windAt(wind, over);
  const b = Object.assign(createFall(), { x, y: over + HARNESS, z, vx: Math.sin(heading) * speed, vy: 0.5, vz: -Math.cos(heading) * speed, yaw: heading }), c = createCanopy(), reach = reachOf({ x, z, speed, heading }, over, aim, { x: at[0], z: at[1] });
  let p = b, t = 0, arms = false;
  for (let n = 0; t < 400; t += dt, n++) {
    const above = p.y - HARNESS, w = windAt(wind, above), air = { rho: 1.2, x: w[0], y: rise, z: w[1] };
    if (p === b) { if (n % 4 === 0) fallHand(b, above, aim, air, body); stepFall(b, dt, body, air, hurryAt(above, b.t)); if (b.t > 0.42 && (above < opensAt(-b.vy) || body.opens)) p = openCanopy(c, b, rateAt(above, -b.vy)); } else {
      if (c.film > OPENS.slows[1] && n % 4 === 0) wingHand(c, above, aim, air, hand);
      if (above < 45) arms = true; const f = arms ? flareHand(c, above) : 0, side = hand.side ?? 0, both = f ? 0 : 0.45 * (hand.s ?? 0);
      L.left = Math.max(both + Math.max(0, -side), f); L.right = Math.max(both + Math.max(0, side), f); L.front = above < 13 ? 0 : hand.w ?? 0; stepCanopy(c, dt, L, air); c.x += (hand.x ?? 0) * dt; c.z += (hand.z ?? 0) * dt;
      if (c.y - HARNESS <= 0) return { reach, off: Math.hypot(c.x, c.z), askew: D * wrap(c.yaw - aim.course), sink: c.sink, speed: c.forward, sec: t };
    }
    if (p.y < 0) break;
  }
  return { reach, off: Infinity, askew: 180, sink: Infinity, speed: 0, sec: t };
}
/** Every place of the line past the house, every wind, slow and fast, low and high: [{ over, speed, wind, along, ... what came of it }]. */
export function* drops(every = 1) {
  let n = 0;
  for (const over of [600, 760]) for (const speed of [36, 72, 96]) for (const wv of [0, 4, 9]) for (const wd of wv ? [0, 60, 120, 180, 240, 300] : [0]) for (const along of [-1100, -900, -700, -500, -300, -100, 100]) {
    if (n++ % every) continue;
    const wind = [wv * Math.sin(wd / D), -wv * Math.cos(wd / D)], w0 = windAt(wind, 150), h = lineTo({ x: 0, z: 0 }, 0, { x: w0[0], z: w0[1] }, () => 0), s = Math.sin(h), c = Math.cos(h);
    yield { n, over, speed, wv, wd, along, ...drop({ x: along * s + 230 * c, z: -along * c + 230 * s, over, speed, heading: h, wind }) };
  }
}
