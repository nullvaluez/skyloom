/**
 * Binoculars wherever a pilot stands (lib/fly/finish/foot/glasses.js): he comes down in the street of _foot-house.mjs, aircraft pass over it, and he looks at them. No card: the lens, the hands and the words.
 *   node verify-foot-glasses.mjs
 */
import { PerspectiveCamera } from 'three';
import { D, land, street, visit } from './_foot-house.mjs';
import { check, imp } from './_physics-world.mjs';

const { GLASS, aimAt, fovOf, nearestTo, nextTo, quarterOf, slewOf, wordsOf } = await imp('finish/foot/glasses.js'), { lensFor } = await imp('finish/foot/eye.js'), { wrap } = await imp('finish/foot/calc.js');
globalThis.fetch = async () => new Response('{}', { status: 404 }); // nobody is asked for a route here
const n = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : String(v)), K = street.k, deg = Math.PI / 180;

// ---- the numbers alone ----
{
  const wide = lensFor(52, 32 / 9), seven = fovOf(wide, 7); check('seven times is seven times, on every screen: a house that fills a tenth of the picture fills seven tenths of it', [30, 46.5, 52].every((l) => [1, 7, 20].every((m) => Math.abs(Math.tan((l / 2) * deg) / Math.tan((fovOf(l, m) / 2) * deg) - m) < 1e-9)) && Math.abs(seven - 7) < 0.4, `${n(seven, 2)} degrees at 32:9`);
  check('while the hands still swing over, both ends are in the picture', [2, 10, 30, 80].every((off) => { const m = slewOf(52, off * deg); return m >= 1 && (m === 1 || fovOf(52, m) >= 2 * off); }) && slewOf(52, 0) === Infinity);
  const ring = Array.from({ length: 8 }, (_, i) => ({ hex: String(i), yaw: wrap(i * 45 * deg), pitch: 0.4 })); let at = ring[0]; const seen = []; for (let i = 0; i < 8; i++) { at = nextTo(ring, at, 1, at.hex); seen.push(at.hex); }
  check('to the right and on to the right comes past all of them, and to the left back', seen.join('') === '12345670' && nextTo(ring, ring[0], -1, '0').hex === '7' && nearestTo(ring, { yaw: 44 * deg, pitch: 0.4 }).hex === '1' && nearestTo(ring, { yaw: 22 * deg, pitch: 0.4 }, 5 * deg) === null, seen.join(' '));
  check('the quarter of the sky has a name', quarterOf(0) === 'north' && quarterOf(-Math.PI / 2) === 'west' && quarterOf(Math.PI) === 'south' && quarterOf(-Math.PI) === 'south' && quarterOf(0.8) === 'northeast');
  const w = wordsOf({ hex: 'a1b2c3', ry: 10668, flags: 0, meta: { flight: 'DAL1234 ', t: 'A321' }, fix1: { vE: 200, vN: 120, vUp: 0 } }, 15000, { from: 'Detroit', to: 'Atlanta' }), bare = wordsOf({ hex: 'a1b2c3', ry: 3, flags: 1, meta: null, fix1: {} }, 900);
  check('it says who, what, from where to where, how high, how fast and how far', w.name === 'DAL1234' && /Delta/.test(w.airline) && /A321/.test(w.type) && w.way === 'Detroit to Atlanta' && w.high === '35,000 ft' && w.fast === '453 knots' && w.far === '9.3 miles away', Object.values(w).join(' | '));
  check('and nothing it does not know', bare.name === 'A1B2C3' && bare.airline === '' && bare.way === '' && bare.high === 'On the ground' && !/NaN|undefined|null/.test(Object.values(bare).join()), Object.values(bare).join(' | '));
}

// ---- on the street ----
/** Aircraft over the street: bearing and height angle from it, m away, course; the first crosses the sky fast and near. */
const over = [['a00001', 'DAL1234', 40, 45, 9000, 130], ['a00002', 'UAL88', 95, 30, 24000, 270], ['a00003', '', 200, 20, 60000, 10], ['a00004', 'AAL7', 300, 55, 13000, 90], ['a00005', 'N12AB', 44, 3, 2500, 0]];
function stands(plays, { items = over, ends = null, sec = 200 } = {}) {
  const made = items.map(([hex, flight, b, up, far, course]) => ({ hex, flags: 0, stale: 0, horizonFade: 1, meta: { flight, t: 'A321' }, fix1: { vE: 240 * Math.sin(course * deg), vN: 240 * Math.cos(course * deg), vUp: 0, latRad: 0.7 }, at: [Math.sin(b * deg) * Math.cos(up * deg) * far, Math.sin(up * deg) * far, -Math.cos(b * deg) * Math.cos(up * deg) * far] }));
  return visit('fighter', { sec, plays(o) {
    const { foot, runtime, service } = o; if (foot.mode !== 'walk' || foot.since < 2) return; o.w ??= o.t; const t = o.t - o.w;
    if (!o.here) { o.here = { x: foot.eye.x, y: foot.eye.y, z: foot.eye.z }; } for (const m of made) { m.rx = o.here.x + (m.at[0] + m.fix1.vE * t) * K; m.rz = o.here.z + (m.at[2] - m.fix1.vN * t) * K; m.ry = o.here.y + m.at[1]; } runtime.traffic = { items: made };
    o.G = foot.glasses; o.made = made; plays(o, t, service);
  }, ends: ends ?? ((o) => o.w && o.t - o.w > 14) });
}
const off = (o, hex) => { const q = aimAt(o.made.find((m) => m.hex === hex), o.foot.eye, o.runtime.flight.pos, o.foot.k), { E } = o.service; return Math.hypot(wrap(q.yaw - E.yaw) * Math.cos(q.pitch), q.pitch - E.pitch) / deg; };
{
  const rows = [], v = stands((o, t) => { const { G, service: { E } } = o; if (!o.set) { o.set = true; E.yaw = 60 * deg; E.pitch = 30 * deg; E.taken = true; o.foot0 = [o.foot.pos.x, o.foot.pos.z]; } if (t > 0.5 && !o.b) { o.b = true; o.press('b'); } if (o.b) rows.push([t - 0.5, G.fov, G.up, off(o, 'a00001'), G.mag, G.hex]); o.moved = Math.hypot(o.foot.pos.x - o.foot0[0], o.foot.pos.z - o.foot0[1]) / K; });
  const { G } = v.o, held = rows.filter((r) => r[0] > 1.6), steps = rows.slice(1).map((r, i) => Math.abs(Math.log(r[1] / rows[i][1]))), first = rows.findIndex((r) => r[3] < r[1] / 8 && r[4] > 6.5);
  check('B, and what passes nearest to where he looks is in them', !v.error && G.hex === 'a00001' && G.on, v.error ?? `${G.hex}`);
  check('it stands in the middle a second later and stays there while it crosses the sky at 240 m/s', first >= 0 && rows[first][0] < 1.6 && held.length > 500 && held.every((r) => r[3] < 0.05 * r[1]), `after ${n(rows[first]?.[0], 2)} s, then at most ${n(Math.max(...held.map((r) => (100 * r[3]) / r[1])), 2)} % of the picture off`);
  check('the lens goes in without a jump', Math.max(...steps) < 0.13 && Math.abs(rows.at(-1)[4] - 7) < 0.01, `${n(100 * Math.max(...steps))} % in one picture at most, ${n(rows.at(-1)[1], 2)} degrees in the end`);
  check('his feet stand still meanwhile', v.o.moved < 0.05, `${n(v.o.moved, 3)} m`);
}
{ // what the keys do, one after the other
  const seen = {}, v = stands((o, t) => {
    const { G, service: { E }, foot } = o, once = (name, at, fn) => { if (t > at && !(o.did ??= new Set()).has(name)) { o.did.add(name); fn(); } }, keep = (name, at, fn) => once(`k${name}`, at, () => { seen[name] = fn(); });
    once('look', 0, () => { E.yaw = 60 * deg; E.pitch = 30 * deg; E.taken = true; }); once('b', 0.2, () => o.press('b')); keep('first', 1.8, () => G.hex);
    once('e', 2, () => o.press('e')); keep('right', 3.6, () => [G.hex, off(o, G.hex), G.fov]); once('q', 3.8, () => o.press('q')); keep('left', 5.4, () => G.hex);
    once('3', 5.5, () => o.press('3')); keep('power', 7, () => G.mag); once('1', 7.1, () => o.press('1')); once('wheel', 8, () => o.wheel(-300)); keep('wheel', 9, () => G.mag);
    if (t > 9.1 && t < 9.5) o.look(0.02 * deg * Math.sin(40 * t), 0.02 * deg); keep('nudged', 9.6, () => G.hex); if (t > 9.7 && t < 10.1) o.look(0.5 * deg, 0); keep('pulled', 10.2, () => G.hex); keep('mode', 10.3, () => foot.mode);
    once('esc', 10.4, () => o.press('escape')); keep('down', 11.6, () => [G.on, G.up, G.mag, foot.mode, E.lens]); once('b2', 11.7, () => o.press('b')); keep('again', 12.6, () => G.on); if (t > 12.7) o.hold('w', t < 13.4); keep('walks', 13.3, () => [G.on, foot.mode]);
  });
  check('E is the next one to the right, Q the one before', seen.first === 'a00001' && seen.right?.[0] === 'a00002' && seen.right[1] < seen.right[2] / 8 && seen.left === 'a00001', JSON.stringify([seen.first, seen.right?.[0], seen.left]));
  check('1 2 3 and the wheel bring it closer', Math.abs(seen.power - 20) < 0.2 && (seen.wheel > 9 && seen.wheel < 13), `${n(seen.power)}, then ${n(seen.wheel)} times`);
  check('a trembling hand does not lose it, one that pulls away does', seen.nudged === 'a00001' && seen.pulled === null, `${seen.nudged}, ${seen.pulled}`);
  check('Escape lowers them and calls nobody; the eye is as it was', seen.down && !seen.down[0] && seen.down[1] === 0 && Math.abs(seen.down[2] - 1) < 0.01 && seen.down[3] === 'walk', JSON.stringify(seen.down));
  check('and a step lowers them, too', seen.again === true && seen.walks && !seen.walks[0] && seen.walks[1] === 'walk', JSON.stringify(seen.walks)); if (v.error) check('no error', false, v.error);
}
{ // what hides it, and an empty sky
  let hid = null, none = null; const v = stands((o, t) => { const { G, service: { E } } = o; if (!o.set) { o.set = true; const b = street.blocks.reduce((a, q) => (Math.hypot(q.x - o.here.x, q.z - o.here.z) < Math.hypot(a.x - o.here.x, a.z - o.here.z) ? q : a)); const yaw = Math.atan2(b.x - o.here.x, -(b.z - o.here.z)), m = o.made[0]; m.at = [Math.sin(yaw) * 8000, 8000 * Math.tan(9 * deg), -Math.cos(yaw) * 8000]; m.fix1.vE = m.fix1.vN = 0; E.yaw = yaw; E.pitch = 9 * deg; E.taken = true; o.made.splice(1); } if (t > 0.5 && !o.b) { o.b = true; o.press('b'); } if (t > 2 && !hid) { hid = [G.hex, G.on, G.note]; o.made.length = 0; o.press('e'); } if (t > 2.3) none ??= [G.on, G.note]; }, { ends: (o) => o.w && o.t - o.w > 3.5 });
  check('what a house hides is not taken, and he is told', !v.error && hid?.[0] === null && hid[1] && hid[2].length > 10, v.error ?? JSON.stringify(hid)); check('an empty sky says so', none?.[0] && /No other aircraft/.test(none[1]), JSON.stringify(none));
}
{ // the ground beside the little picture, and what is drawn
  const drawn = []; let wide = null; for (const w of [2560, 5120]) {
    const h = { alpha: 1, bad: 0, put(...a) { if (a.some((q) => typeof q === 'number' && !Number.isFinite(q))) h.bad++; }, group() {}, width: (t, s) => t.length * s * 0.5, text(t, x, y, s) { h.put(x, y, s); if (h.alpha > 0.4) h.said.push([t, x, y, s]); return 1; }, phrase() {}, line(...a) { h.put(...a); }, ring(...a) { h.put(...a); }, box() {}, tri(...a) { h.put(...a); }, bracket(...a) { h.put(...a); h.framed = a; }, said: [] }, view = { w, h: 1440, u: 1.33, cx: w / 2, cy: 720, half: 640 };
    const v = stands((o, t) => { const { G, service: { E } } = o; if (!o.set) { o.set = true; E.yaw = 60 * deg; E.pitch = 30 * deg; E.taken = true; } if (t > 0.3 && !o.b) { o.b = true; o.press('b'); } if (t > 3) { h.said.length = 0; G.draw(h, view, { scale: 1, project: () => ({ x: w / 2 + 3, y: 717, behind: false }) }); const c = new PerspectiveCamera(G.fov, w / 1440, 0.12, 6e5); c.updateMatrixWorld(); const q = G.wide(c); wide = q && [q.fov, 2 * Math.atan(1 / q.projectionMatrix.elements[5]) * D, G.lens]; } }, { ends: (o) => o.w && o.t - o.w > 4 });
    drawn.push({ w, bad: h.bad, framed: !!h.framed, said: h.said, error: v.error });
  }
  const inside = drawn.every((d) => d.said.length >= 4 && d.said.every(([t, x, y, s]) => x > 0 && x < d.w && y > s * 0.5 && y < 1440 - 0.2 * s)); check('the words stand in the picture on both screens, the aircraft is framed, every number exists', drawn.every((d) => !d.bad && d.framed && !d.error) && inside, drawn.map((d) => d.error ?? `${d.w}: ${d.said.map((q) => q[0]).join(' / ')}`).join('; '));
  check('the ground is chosen for the eye without them', wide && Math.abs(wide[0] - wide[2]) < 1e-6 && Math.abs(wide[1] - wide[2]) < 0.01, wide?.map((q) => n(q, 2)).join(', '));
}
