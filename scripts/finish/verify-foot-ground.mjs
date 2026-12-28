/** The ground at one's feet (lib/fly/finish/foot/ground/): it stands higher than the terrain by a kerb, the same for whoever draws and whoever walks; streets keep the terrain; grass is mown beside them; and with the switch off nobody hears of any of it. */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, imp } from './_physics-world.mjs';

const { FOOT_LIFT, KERB, LIFT, LIFT_GLSL, OVER, RAISE_GLSL, RIM, ROAD, liftAt, packed } = await imp('finish/foot/ground/lift.js'), num = (v, n = 1) => v.toFixed(n);
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, fract = (x) => x - Math.floor(x);
/** wfRaise() of RAISE_GLSL in numbers, from its own words. */
const words = /return uWfGround\.w > 0\. \? ([\d.]+) \* fract\(uWfGround\.w\) \/ \.99 \* \(1\. - smoothstep\(([\d.]+), ([\d.]+), d \/ floor\(uWfGround\.w\)\)\) : 0\.;/.exec(RAISE_GLSL);
check('the shader says it in the words this check knows', !!words && LIFT_GLSL.includes(`smoothstep(${RIM[0]}, ${RIM[1]}, distance(p, uFootLift.xy) / uFootLift.z)`), RAISE_GLSL.trim().split('\n')[1]);
const raise = (w, d) => (w > 0 ? (Number(words[1]) * fract(Math.fround(w))) / 0.99 * (1 - step(Number(words[2]), Number(words[3]), d / Math.floor(w))) : 0);

// ---- one height for the picture and for the feet ----
let worst = 0, most = 0;
for (const share of [0, 0.02, 0.3, 0.77, 1]) for (const reach of [100, 131, 167]) for (let d = 0; d < 1.2 * reach; d += 0.7) {
  FOOT_LIFT.value.set(40, -7, reach, LIFT * share); const a = liftAt(40 + d * 0.6, -7 + d * 0.8), b = raise(packed(reach, share), d); worst = Math.max(worst, Math.abs(a - b)); most = Math.max(most, a);
}
check('whoever draws and whoever walks have the same ground', worst < 5e-4 && Math.abs(most - LIFT) < 1e-9, `${num(worst * 1000, 2)} mm apart at most, ${num(most * 100)} cm at the feet`);
FOOT_LIFT.value.set(0, 0, 131, LIFT); let steep = 0; for (let d = 0; d < 140; d += 0.5) steep = Math.max(steep, Math.abs(liftAt(d + 0.5, 0) - liftAt(d, 0)) / 0.5);
check('at its rim it runs out into the terrain, flatter than anybody sees', liftAt(0.91 * 131, 0) === 0 && steep < 0.007, `${num(steep * 100, 2)} cm a metre`);
FOOT_LIFT.value.set(0, 0, 1, 0); check('and while everybody sits it is the terrain', liftAt(0, 0) === 0 && packed(131, 0) === 0 && raise(0, 3) === 0);
check('a street lies three centimetres over the terrain, its kerb thirteen over that', Math.abs(LIFT * (1 - ROAD) - (OVER + 0.018)) < 1e-9 && KERB === 0.13, `${num(LIFT * (1 - ROAD) * 100)} cm`);

// ---- what the card has read back ----
const { Footprint } = await imp('finish/foot/ground/footprint.js'), print = new Footprint(), SIDE = Math.sqrt(print.room.length / 4), k = 1.31, x0 = -9249000, z0 = -4891500;
check('nobody has looked yet: no height of its own', print.over(x0, z0) === null && print.road(x0, z0) === false);
print.now = { x: x0, z: z0, k }; for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) print.room.set([i < SIDE / 2 ? LIFT : LIFT - KERB, i < SIDE / 2 ? 0 : 2, i > SIDE - 6 ? 0 : 1, 1], (j * SIDE + i) * 4); // a kerb through the middle; at the right edge nobody knows
const at = (m) => print.over(x0 + m * k, z0);
check('a kerb is where it was drawn, in true metres', Math.abs(at(-0.5) - LIFT) < 1e-6 && Math.abs(at(0.5) - (LIFT - KERB)) < 1e-6 && at(-0.03) > at(0.03) && at(0) > LIFT - KERB && !print.road(x0 - k, z0) && print.road(x0 + k, z0), `${num(at(-0.5) * 100)} and ${num(at(0.5) * 100)} cm`);
check('where it does not know it says so', at(3.1) === null && at(-4) === null && at(9) === null);
print.dispose();

// ---- feet on it ----
const { WALK, createBody, stepBody } = await imp('finish/foot/walk.js'), { createSurface } = await imp('finish/foot/surface.js');
const ground = { up: 0, kerbAt: null }, land = (x) => 280 + ground.up + (ground.kerbAt !== null && x > ground.kerbAt ? KERB : 0), surface = createSurface({ heightAt: land, columns: () => [], hit: () => Infinity, water: () => false, kind: () => 'grass' });
const make = () => { const b = createBody(); Object.assign(b, { x: 0, z: 0, y: land(0), how: 'stands' }); return b; }, dt = 1 / 120;
{ // the land comes up under somebody who walks: he goes with it and gets as far as ever
  const go = (rises) => { ground.up = 0; ground.kerbAt = null; const b = make(); let jerk = 0, last = null, v = null; for (let i = 0; i < 6 / dt; i++) { ground.up = rises ? LIFT * step(0, 1, (i * dt - 1) / 2.4) : 0; stepBody(b, dt, { ahead: 1, side: 0, fast: false, yaw: Math.PI / 2 }, surface, 1, i * dt, null); const eye = b.y + b.lift + b.eye; if (last !== null) { const w = (eye - last) / dt; if (v !== null) jerk = Math.max(jerk, Math.abs(w - v)); v = w; } last = eye; } return { far: b.x, y: b.y - 280, jerk }; };
  const flat = go(false), rising = go(true);
  check('land that comes up under a walker carries him, he never sticks in it', Math.abs(rising.far - flat.far) < 0.05 && Math.abs(rising.y - LIFT) < 1e-3, `${num(rising.far, 2)} m of ${num(flat.far, 2)}, ${num(rising.y * 100)} cm up`);
}
{ // up a kerb: the foot at once, the eye softly
  ground.up = 0; ground.kerbAt = 2; const b = make(); let leap = 0, last = null; for (let i = 0; i < 4 / dt; i++) { stepBody(b, dt, { ahead: 1, side: 0, fast: false, yaw: Math.PI / 2 }, surface, 1, i * dt, null); const eye = b.y + b.lift + b.eye; if (last !== null) leap = Math.max(leap, Math.abs(eye - last)); last = eye; }
  check('he goes up a kerb without a halt, and the eye does not jump', b.x > 4 && Math.abs(b.y - 280 - KERB) < 1e-3 && leap < 0.02, `${num(b.x)} m, the eye ${num(leap * 1000)} mm a step of time at most`);
}

// ---- with the switch off nobody hears of it ----
const child = (on) => {
  const code = `globalThis.window = { __flyFinishFootOverride: { enabled: ${on} }, location: { search: '', href: 'http://localhost/' }, addEventListener() {}, localStorage: { getItem: () => null } }; const at = (p) => import(${JSON.stringify(new URL('../../lib/fly/', import.meta.url).href)} + p); const [g, s, t] = await Promise.all(['wild/forest-ground.js', 'finish/numbers/sign-shader.js', 'finish/land/traffic-shaders.js'].map(at)); const text = [g.GROUND_GLSL, s.SIGNS.vertex, ...Object.values(t).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).filter((q) => typeof q === 'string') : []))].join('\\n'); const { FOOT_GROUND_ON } = await at('finish-line.js'); console.log(JSON.stringify({ on: FOOT_GROUND_ON, raise: (text.match(/wfRaise/g) ?? []).length, field: (text.match(/uFootField/g) ?? []).length, letters: text.length }));`;
  const r = spawnSync(process.execPath, ['--import', `data:text/javascript,import{register}from'node:module';register(${JSON.stringify(new URL('../_node-resolve.mjs', import.meta.url).href)});register(${JSON.stringify(new URL('../_alias-loader.mjs', import.meta.url).href)});`, '--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' }, cwd: fileURLToPath(new URL('../../', import.meta.url)) });
  try { return JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { return { error: (r.stderr || r.stdout).slice(-400) }; }
};
const off = child(false), on = child(true);
check('with the switch off no shader knows a word of it, with it on the heights, the signs and the cars do', off.on === false && off.raise === 0 && off.field === 0 && on.on === true && on.raise >= 4 && on.field >= 1, `${JSON.stringify(off)} ${JSON.stringify(on)}`);
