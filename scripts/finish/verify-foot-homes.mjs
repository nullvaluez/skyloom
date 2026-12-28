/** On and round the houses the game draws: a roof one lands on holds, a wall stops, the porch leads to the door (homes/solids.js, foot/surface.js, foot/walk.js, foot/service.js), over five hundred homes of a dozen places on a slope. */
import { check, imp } from './_physics-world.mjs';
import { outing } from './_foot-outing.mjs';

globalThis.Worker = class { postMessage() {} terminate() {} };
const { HomesEngine } = await imp('finish/homes/homes-engine.js'), { KEEP, packHomes } = await imp('finish/homes/build.js'), { dress } = await imp('finish/homes/styles.js'), { topOf } = await imp('finish/homes/row.js');
const { hash } = await imp('finish/land/streets.js'), { mercatorScale } = await imp('coords.js'), { createSurface, roofOf } = await imp('finish/foot/surface.js'), { createBody, stepBody, touchDown } = await imp('finish/foot/walk.js');
const num = (v, n = 1) => v.toFixed(n), dt = 1 / 120, N = 2 ** 14, SPAN = (2 * Math.PI * 6378137) / N;

// ---- a tile of homes at a place, forty metres apart, each looking another way, as the worker packs them ----
const PLACES = { Ohio: [40.17, -83.07], Phoenix: [33.45, -112.07], Miami: [25.8, -80.3], 'Los Angeles': [34.05, -118.4], Perth: [-31.95, 115.86], Surrey: [51.3, -0.4], Kyoto: [35.0, 135.75], Marrakesh: [31.63, -8.0], Oslo: [59.9, 10.75], Nairobi: [-1.3, 36.8] };
const tilt = (x, z) => 100 + 0.05 * (x % 4000) * 0.4 + 2 * Math.sin(z / 260); // m: up to a metre and a half from one side of a house to the other
function estate(name) {
  const [lat, lon] = PLACES[name], tx = Math.floor(((lon + 180) / 360) * N), y = Math.asinh(Math.tan((lat * Math.PI) / 180)), ty = Math.floor(((1 - y / Math.PI) / 2) * N), k = mercatorScale(lat), T = SPAN / k, homes = [];
  for (let i = 0; i < 64; i++) {
    const r = (n) => hash(i + 100 * lat, n, 5), a = r(1) * 2 * Math.PI, W = 8 + 14 * r(2), D = 7 + 8 * r(3), h = { x: T * 0.3 + (i % 8) * 42, y: T * 0.3 + Math.floor(i / 8) * 42, fx: Math.sin(a), fy: Math.cos(a), W, D, area: W * D, rgb: r(4) < 0.5 ? [120, 100, 90] : [100, 104, 110], seed: Math.floor(r(5) * 65536), drive: { u: r(6) < 0.5 ? 6 : -6 }, reach: 9, street: { id: i >> 3 }, high: r(7) < 0.5 ? null : 3 + 5 * r(8) };
    homes.push(dress(h, { lat, lon }));
  }
  const engine = new HomesEngine(), t = { tx, ty, ...packHomes(homes, T) };
  t.own = t.rows; Object.assign(engine, { k, now: 0, feet: true, roofs: true }); engine.slots[0] = t;
  const at = homes.map((h) => ({ h, x: (tx - N / 2 + h.x / T) * SPAN, z: (ty - N / 2 + h.y / T) * SPAN })), box = at.map(({ h }) => { const o = homes.indexOf(h) * KEEP; return { x: (tx - N / 2 + t.kept[o]) * SPAN, z: (ty - N / 2 + t.kept[o + 1]) * SPAN }; });
  const columns = (x, z, r, bottom) => { const out = []; engine.now += 10; engine.collect(out, x, z, r, bottom, tilt); return out; };
  return { name, k, lat, homes, at, box, t, engine, columns, world: { heightAt: tilt, columns, hit: () => Infinity, water: () => false, kind: () => 'grass' } };
}
const all = Object.keys(PLACES).map(estate), sum = (f) => all.reduce((a, e) => a + f(e), 0);
/** Of the home at i: what of it stands round (x, z), by its plan as styles.js made it, not by what the feet are told: true inside the walls of its body or a wing. in_: m deeper than the wall. */
const inside = (e, i, x, z, in_ = 0.05) => { const { h, x: X, z: Z } = e.at[i], dx = (x - X) / e.k, dz = (z - Z) / e.k, u = dx * h.fy - dz * h.fx, v = dx * h.fx + dz * h.fy, within = (a, b, w, d) => Math.abs(u - a) < w / 2 - in_ && Math.abs(v - b) < d / 2 - in_; return within(0, 0, h.w, h.d) || [h.wingA, h.wingB].some((q) => q && within(q.x, h.d / 2 + q.out - q.d / 2, q.w, q.d)); };
const suburban = all.filter((e) => ['Ohio', 'Phoenix', 'Miami', 'Los Angeles', 'Perth'].includes(e.name));

// ---- what the feet are told against what the plan says ----
const out = {}, ridges = [];
for (const e of suburban) { const s = createSurface(e.world); e.at.forEach(({ h, x, z }, i) => { s.forget(); s.under(x, 900, z, e.k, 0, out); const floor = out.y - topOf(h) - tilt(x, z); ridges.push({ i, off: floor, h, roof: out.roof }); }); }
const plain = ridges.filter(({ h }) => !h.wingA || h.wingA.H <= h.H), off = plain.map((r) => r.off).sort((a, b) => a - b);
check('over the middle of a home its ridge is where the plan has it', plain.every((r) => r.roof) && off[0] > -0.25 && off.at(-1) < 1.9 && off[off.length >> 1] < 0.6, `${plain.length} homes, ${num(off[0], 2)} to ${num(off.at(-1), 2)} m over it: the floor follows the higher side of the land`);
const notch = sum((e) => (suburban.includes(e) ? e.at.reduce((n, { h }, i) => { const s = createSurface(e.world), A = h.wingA; if (!A || h.wingB || A.out < 1.6 || h.w - A.w < 5) return n; const side = -Math.sign(A.x), u = side * (h.w / 2 - 1.2), v = h.d / 2 + A.out - 0.4, x = e.at[i].x + (u * h.fy + v * h.fx) * e.k, z = e.at[i].z + (v * h.fy - u * h.fx) * e.k; s.under(x, 900, z, e.k, 0, out); return n + (out.y - tilt(x, z) > 3.5 ? 1 : 0); }, 0) : 0));
check('beside a garage that stands forward there is no roof in the air', notch === 0, `${notch} homes with one`);

// ---- walking: at a run at every home, from all sides, and under its eaves along it ----
const body = createBody(), still = { ahead: 0, side: 0, fast: false, yaw: 0 };
let tried = 0, through = 0; const told = [];
for (const e of all) { const s = createSurface(e.world); for (let i = 0; i < e.at.length; i += 2) for (let a = i; a < i + 6.28; a += 1.57) {
  const c = e.box[i], far = 19 * e.k, x = c.x + Math.sin(a) * far, z = c.z - Math.cos(a) * far; s.forget(); tried++;
  touchDown(Object.assign(body, createBody()), { x, y: tilt(x, z), z, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, s, e.k, 0);
  let in_ = false; for (let n = 0; n < 9 / dt; n++) { stepBody(body, dt, { ...still, ahead: 1, side: n > 6 / dt ? 0.6 : 0, fast: true, yaw: a + Math.PI + 0.25 * Math.sin(i + a) }, s, e.k, n * dt, null); if (n % 4 === 0 && body.y < tilt(body.x, body.z) + 2) in_ ||= inside(e, i, body.x, body.z); }
  if (in_) { through++; if (told.length < 4) told.push(`${e.name} ${i} style ${e.homes[i].style}`); }
} }
check('no wall of a home lets him through', through === 0 && tried > 1000, `${tried} times at a run, ${through} through${told.length ? `: ${told.join('; ')}` : ''}`);

// ---- up to the door ----
let doors = 0, reached = 0; for (const e of suburban) { const s = createSurface(e.world); e.at.forEach(({ h, x: X, z: Z }, i) => {
  if (!h.porch || h.quarter) return; const u = (h.porch.x0 + h.porch.x1) / 2, at = (v) => [X + (u * h.fy + v * h.fx) * e.k, Z + (v * h.fy - u * h.fx) * e.k], [x, z] = at(h.d / 2 + h.porch.deep + 3); if (tilt(X, Z) > tilt(x, z) + 0.25) return; doors++; s.forget();
  touchDown(Object.assign(body, createBody()), { x, y: tilt(x, z), z, vx: 0, vy: 0, vz: 0, yaw: 0 }, true, s, e.k, 0); for (let n = 0; n < 7 / dt; n++) stepBody(body, dt, { ...still, ahead: 1, yaw: Math.atan2(-h.fx, h.fy) }, s, e.k, n * dt, null);
  const v = ((body.x - X) * h.fx + (body.z - Z) * h.fy) / e.k; if (Math.abs(v - h.d / 2) < 0.7 && !inside(e, i, body.x, body.z) && Math.abs(body.y - tilt(X, Z)) < 1.7) reached++; else if (told.length < 9) told.push(`${e.name} ${i}: ${num(v - h.d / 2)} m before the door`);
}); }
check('over the porch one comes to the door', doors > 60 && reached > 0.97 * doors, `${reached} of ${doors}${reached < doors ? `; ${told.slice(-3).join('; ')}` : ''}`);

// ---- on a roof: he stands, walks, and goes over the edge ----
let on = 0, stays = 0, leaves = 0, calm = 0; for (const e of suburban) { const s = createSurface(e.world); e.at.forEach(({ h, x: X, z: Z }) => {
  const along = !(h.form & 1), v = (along ? h.d : h.w) * 0.28, [u, w] = along ? [0, v] : [v, 0], x = X + (u * h.fy + w * h.fx) * e.k, z = Z + (w * h.fy - u * h.fx) * e.k; s.forget(); s.under(x, 900, z, e.k, 0, out); if (!out.roof) return; on++;
  const top = out.y; touchDown(Object.assign(body, createBody()), { x, y: top, z, vx: 0, vy: -1, vz: 0, yaw: 0 }, true, s, e.k, 0); for (let n = 0; n < 3 / dt; n++) stepBody(body, dt, still, s, e.k, n * dt, null);
  if (Math.abs(body.y - top) < 0.05 && Math.hypot(body.x - x, body.z - z) < 0.05 * e.k) stays++;
  const events = [], yaw = along ? Math.atan2(h.fx, -h.fy) : Math.atan2(h.fy, h.fx); let leap = 0, eye = null, bx = body.x, bz = body.z; for (let n = 0; n < 9 / dt; n++) { stepBody(body, dt, { ...still, ahead: 1, yaw }, s, e.k, 3 + n * dt, events); const now = body.y + body.lift + body.eye; if (eye !== null) leap = Math.max(leap, Math.abs(now - eye), Math.hypot(body.x - bx, body.z - bz) / e.k); eye = now; bx = body.x; bz = body.z; }
  if (events.some((q) => q.type === 'edge') && body.y < top - 1) leaves++; if (leap < 0.09) calm++;
}); }
check('on a slope of the roof he stands where he is', on > 250 && stays === on, `${stays} of ${on}`);
check('and walks over the edge, let down', leaves > 0.9 * on, `${leaves} of ${on}`);
check('without a leap of the eye', calm === on, `${calm} of ${on} under 9 cm in a step of time`);

// ---- by parachute: at every fifth home, from all sides, as high as its eaves, its ridge and between, with the whole service ----
const lands = { roof: 0, beside: 0, in: 0, air: 0, bad: [] }; let jumps = 0;
for (const e of all) for (let i = 1; i < e.at.length; i += 9) {
  const c = e.box[i], a = i * 1.7, h = e.homes[i], base = tilt(e.at[i].x, e.at[i].z), high = [0.6, 1, 1.35][jumps % 3] * topOf(h), far = 20; jumps++;
  const o = outing({ sec: 60, place: { x: c.x, z: c.z }, town: { columns: e.columns }, land: tilt, at: { agl: 420, speed: 90 }, script(q) {
    const { foot, service } = q, { S } = service; if (q.t > 0.4 && !q.jed) { q.jed = true; service.begin(); q.hold('j'); }
    if (foot.mode === 'fall') q.press('space');
    if (foot.mode === 'canopy' && !q.set) { q.set = q.t; const v = 8.5, x = (c.x - S.base.x) / S.k + Math.sin(a) * far, z = (c.z - S.base.z) / S.k - Math.cos(a) * far; Object.assign(service.c, { x, z, y: base + high + 0.42 * far + 1, vx: -Math.sin(a) * v, vz: Math.cos(a) * v, vy: -3.6, yaw: a + Math.PI, bank: 0, bankV: 0 }); }
    if (q.set && foot.touchdown && !q.down) q.down = q.t; if (q.down && q.t - q.down > 2.5) q.over = true;
  } });
  const { body: b } = o.service, low = b.y < tilt(b.x, b.z) + 1.6, within = inside(e, i, b.x, b.z), top = Math.max(...e.columns(b.x, b.z, 30, -Infinity).map((q) => (roofOf(q, b.x, b.z, e.k) < b.y + 0.6 ? roofOf(q, b.x, b.z, e.k) : -Infinity)), tilt(b.x, b.z));
  if (!o.over || o.errors.length) lands.bad.push(`${e.name} ${i}: ${o.foot.mode} ${o.errors[0] ?? ''}`); else if (low && within) { lands.in++; lands.bad.push(`${e.name} ${i} inside`); } else if (Math.abs(b.y - top) > 0.05 && b.how !== 'drops') { lands.air++; lands.bad.push(`${e.name} ${i} ${num(b.y - top, 2)} m over what is there`); } else if (low) lands.beside++; else lands.roof++;
}
check('whoever comes down on a house stands on its roof or beside it, never in it', lands.in === 0 && !lands.bad.length && lands.roof > 12 && lands.beside > 5, `${jumps} jumps: ${lands.roof} on the roof, ${lands.beside} beside, ${lands.in} inside, ${lands.air} in the air${lands.bad.length ? `; ${lands.bad.slice(0, 5).join('; ')}` : ''}`);
