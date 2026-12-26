/** FINISH LINE, COCKPIT: one attitude for camera, HUD and panel; light without steps; lens; interior files. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Matrix4, Quaternion, Vector2, Vector3, Euler } from 'three';
register('../_node-resolve.mjs', import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const load = (f) => import(pathToFileURL(path.join(root, 'lib/fly/finish/cockpit', f)));
const { projectSky, readAttitude, skyDirection, skyToCabin } = await load('attitude.js');
const { cabinLight, createCabinLight } = await load('light.js');
const { MODELLED, seatLens, SEATS } = await load('seats.js');
const { geometriesOf } = await load('assets.js');
const { unpackInterior } = await load('unpack.js');
const { FONT, fontField } = await load('font.js');
const { partsOf } = await load('material.js');
const { createGlassState, stepGlass } = await load('glass-state.js');
const { card, cautions, createCard, createReach, createSwing, newness, reach, sway } = await load('living.js');
const { createWiper, sincePass, stepWiper, SWEEP } = await load('wiper.js');
const { short } = await load('readings.js');
const { createThrough, frontOf, pagesOf, stepThrough } = await load('through.js');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`); };
let seed = 7;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

// 200 attitudes: the HUD's horizon, the panel's horizon and the world's own horizon through the game's camera.
const W = 5120, H = 1440, DEG = Math.PI / 180;
let worstPx = 0, worstBank = 0, worstRead = 0, counted = 0;
for (let i = 0; i < 200; i++) {
  const heading = rnd(-Math.PI, Math.PI), pitch = rnd(-60, 60) * DEG, bank = rnd(-170, 170) * DEG;
  const body = new Quaternion().setFromEuler(new Euler(pitch, -heading, -bank, 'YXZ'));
  const head = new Quaternion().setFromEuler(new Euler(rnd(-0.3, 0.1), rnd(-0.4, 0.4), 0, 'YXZ'));
  const lens = seatLens(SEATS.fighter, W / H);
  const f = 1 / Math.tan((lens.fovDeg * DEG) / 2);
  const P = new Matrix4().set(f / (W / H), 0, 0, 0, 0, f, 0, 0, 0, 0, 0, 0.05, 0, 0, -1, 0);
  const cabin = P.clone().multiply(new Matrix4().makeRotationFromQuaternion(head.clone().invert()));
  // the world: scene x and z stretched by k, seen by the anisotropic camera of lib/fly/true-scale.js
  const k = 1 / Math.cos(rnd(0, 70) * DEG);
  const eye = body.clone().multiply(head);
  const world = P.clone().multiply(new Matrix4().makeRotationFromQuaternion(eye.clone().invert())).multiply(new Matrix4().makeScale(1, k, 1));
  const a = readAttitude({}, body);
  worstRead = Math.max(worstRead, Math.abs(a.pitch - pitch), Math.abs(Math.sin(a.bank - bank)), Math.abs(Math.sin(a.heading - heading)));
  const px = (v) => [(v.x / v.w) * W / 2, (v.y / v.w) * H / 2];
  const pts = [];
  for (const d of [-0.12, 0.12]) {
    const h = projectSky(new Vector2(), heading + d, 0, body, cabin);
    const s = skyDirection(new Vector3(), heading + d, 0); // level: the scene direction is (x k, 0, z k)
    const e = world.elements;
    const w = e[3] * s.x * k + e[11] * s.z * k;
    if (!h || w <= 1e-4) continue;
    const q = px({ x: e[0] * s.x * k + e[8] * s.z * k, y: e[1] * s.x * k + e[9] * s.z * k, w });
    pts.push([[h.x * W / 2, h.y * H / 2], q]);
  }
  if (pts.length < 2) continue;
  counted++;
  for (const [u, v] of pts) if (Math.hypot(...u) < 4000) worstPx = Math.max(worstPx, Math.hypot(u[0] - v[0], u[1] - v[1]));
  // the panel's ball turns by the same bank the camera sees when the head is still
  const up = skyToCabin(new Vector3(), new Vector3(0, 1, 0), body);
  if (Math.hypot(up.x, up.y) > 0.2) worstBank = Math.max(worstBank, Math.abs(Math.sin(Math.atan2(-up.x, up.y) - a.bank)));
}
check('the HUD horizon is the horizon of the world', counted > 80 && worstPx < 0.5, `${counted} attitudes, worst ${worstPx.toFixed(4)} px`);
check('the panel turns with the world', worstBank < 0.1 * DEG && worstRead < 1e-6, `bank ${(worstBank / DEG).toExponential(1)} deg, reading ${worstRead.toExponential(1)} rad`);

// Light: a slow sweep of everything outside never makes a step.
const sky = { light: { sunDir: [0, 1, 0], sun: [5.5, 5, 4.5], moonDir: [0, 1, 0], moon: [0, 0, 0], sky: [1, 1.4, 2], ground: [0.6, 0.6, 0.5], zenith: [0.2, 0.4, 0.9], horizon: [0.8, 0.9, 1] }, air: { sunEye: 1, flash: { power: 0, dir: [0, 1, 0], color: [1, 1, 1] } } };
let before = null, step = 0;
const l = createCabinLight();
for (let i = 0; i <= 2000; i++) {
  const t = i / 2000, day = Math.max(0, Math.cos(t * Math.PI)), az = t * 12;
  sky.light.sunDir = [Math.sin(az) * 0.8, 0.6, Math.cos(az) * 0.8];
  sky.light.sun = [5.5 * day, 5 * day, 4.5 * day];
  sky.light.moon = [0.02, 0.03, 0.05];
  sky.light.horizon = [0.02 + 0.8 * day, 0.02 + 0.9 * day, 0.03 + day];
  sky.light.sky = [0.02 + day, 0.03 + 1.4 * day, 0.05 + 2 * day];
  sky.air.sunEye = 0.5 + 0.5 * Math.cos(t * 40);
  cabinLight(l, sky, new Quaternion().setFromEuler(new Euler(0.3 * Math.sin(t * 9), t * 7, Math.sin(t * 11), 'YXZ')), 1.2);
  const now = [...l.L0.toArray(), ...l.Lx.toArray(), ...l.Ly.toArray(), ...l.Lz.toArray(), ...l.key.toArray(), l.night].map((x) => x);
  if (before) step = Math.max(step, ...now.map((x, j) => Math.abs(x - before[j]) / 6));
  before = now;
}
check('cabin light has no steps', step < 0.02, `largest ${(step * 100).toFixed(2)} % of full light in one of 2000`);

for (const [name, aspect, across] of [['16:9', 16 / 9, 90], ['32:9', 32 / 9, 114]]) {
  const s = seatLens(SEATS.fighter, aspect);
  const horizon = 0.5 - Math.tan(s.tilt) / (2 * Math.tan((s.fovDeg * DEG) / 2));
  const wide = (2 * Math.atan(Math.tan((s.fovDeg * DEG) / 2) * aspect)) / DEG;
  check(`lens at ${name}`, Math.abs(wide - across) < 0.5 && horizon > 0.33 && horizon < 0.375, `${wide.toFixed(1)} deg across, horizon at ${(horizon * 100).toFixed(1)} %`);
}

// The canopy: the same weather leaves the same water, ice and mist at 30 and at 144 frames a second, and all of it goes again.
const weather = (fps) => {
  const g = createGlassState();
  const seen = {};
  const fly = (name, seconds, air) => { for (let i = 0; i < seconds * fps; i++) stepGlass(g, 1 / fps, air); seen[name] = { ...g }; };
  fly('rain', 20, { rain: 0.8, tempC: 9, airspeed: 180 });
  fly('after', 12, { tempC: 9, airspeed: 180 });
  fly('ice', 80, { inCloud: 1, tempC: -8, airspeed: 220 });
  for (let t = -8; t > -20; t--) fly('soaked', 12, { tempC: t, airspeed: 220 });
  fly('soaked', 200, { tempC: -20, airspeed: 220 });
  for (let t = -19; t < 14; t++) fly('down', 0.5, { tempC: t, humid: 0.9, airspeed: 200 });
  fly('down', 12, { tempC: 14, humid: 0.9, airspeed: 150 });
  fly('clear', 80, { tempC: 14, humid: 0.9, airspeed: 150 });
  return seen;
};
const a30 = weather(30), a144 = weather(144);
const drift = Math.max(...Object.keys(a30).flatMap((k) => ['wet', 'ice', 'mist'].map((q) => Math.abs(a30[k][q] - a144[k][q]))));
check('the canopy remembers rain, ice and mist, whatever the frame rate', drift < 0.02 && a30.rain.wet > 0.35 && a30.after.wet < 0.02 && a30.ice.ice > 0.9 && a30.down.mist > 0.3 && a30.clear.mist < 0.12 && a30.clear.ice < 0.02, `drift ${drift.toFixed(3)}, wet ${a30.rain.wet.toFixed(2)}, ice ${a30.ice.ice.toFixed(2)}, mist ${a30.down.mist.toFixed(2)} then ${a30.clear.mist.toFixed(2)}`);

// What hangs swings with the loads, comes to rest again, and does the same at every frame rate. Lamps say only what is so.
const calm = { t: 0, p: 0, n: 1, ny: 0, ax: 0, buffet: 0, alpha: 0.03, alphaMax: 0.45, agl: 900, vel: { x: 0, y: 0, z: -180 }, surf: { gear: 0 } };
const hang = (fps) => {
  const w = createSwing(), M = new Matrix4();
  let most = 0;
  for (let i = 0; i < fps * 3; i++) { sway(w, M, { ...calm, n: 6, ny: 0.4, p: 1 }, 1 / fps); most = Math.max(most, w.at.length()); }
  const held = w.at.clone();
  for (let i = 0; i < fps * 3; i++) sway(w, M, calm, 1 / fps);
  return { most, held, rest: w.at.length() };
};
const s30 = hang(30), s144 = hang(144);
check('hoses swing and settle', s30.most < 0.06 && s144.most < 0.06 && s30.rest < 1e-3 && s144.rest < 1e-3 && s30.held.distanceTo(s144.held) < 1e-3 && s30.held.length() > 0.02, `most ${(s30.most * 1000).toFixed(0)} and ${(s144.most * 1000).toFixed(0)} mm`);
const lit = (m, s, g) => Object.entries(cautions({ kt: 350, g: 1, cabinKft: 6, ...m }, { ...calm, ...s }, { ice: 0, ...g })).filter(([, v]) => v).map(([k]) => k).join();
check('caution lamps say what is so', lit({}, {}) === '' && lit({}, { vel: { y: -90 }, agl: 300 }) === 'warn,master' && lit({}, {}, { ice: 0.4 }) === 'ice,caut,master' && lit({}, { alpha: 0.4 }) === 'slow', [lit({}, {}), lit({}, { vel: { y: -90 }, agl: 300 }), lit({}, {}, { ice: 0.4 }), lit({}, { alpha: 0.4 })].join(' | '));

// The wheels start down at 1 s: the hand is at the lever before it falls, and back on the throttle soon after.
const hand = createReach();
let most = 0, early = 0, back = 0;
for (let t = 0; t < 4; t += 1 / 60) { const k = reach(hand, Math.min(1, Math.max(0, (t - 1) / 3)), 1 / 60); most = Math.max(most, k); if (hand.lever < 0.02) early = k; if (t > 3) back = Math.max(back, k); }
check('the hand goes to the gear lever and comes back', most > 0.99 && early > 0.85 && back < 0.01 && hand.lever > 0.99, `there ${most.toFixed(2)}, lever falls at ${early.toFixed(2)}, then ${back.toFixed(2)}`);

// Five minutes at 50 below outside any cloud, then warm air: frost in the corners, no ice to warn of, gone in a minute.
const cold = createGlassState();
for (let i = 0; i < 300; i++) stepGlass(cold, 1, { tempC: -50, humid: 0.2, airspeed: 230 });
const crept = cold.frost;
for (let i = 0; i < 60; i++) stepGlass(cold, 1, { tempC: 8, humid: 0.2, airspeed: 160 });
check('frost creeps in high up and melts lower down', crept > 0.28 && crept < 0.31 && cold.ice === 0 && cold.frost < 0.01, `${crept.toFixed(2)}, then ${cold.frost.toFixed(3)}`);

// A stick that swings, then stands: its part may keep nothing of the last frames, a part at rest keeps everything, and rest comes back within half a second.
const parts = [new Matrix4(), new Matrix4()], last = new Float32Array(32), news = new Float32Array(2);
newness(parts, last, news); newness(parts, last, news); news.fill(0);
let swinging = 1, quiet = 0;
for (let i = 1; i <= 30; i++) { parts[1].makeRotationX(0.02 * i); newness(parts, last, news); swinging = Math.min(swinging, news[1]); quiet = Math.max(quiet, news[0]); }
let rest = 0;
while (news[1] > 0 && rest < 100) { newness(parts, last, news); rest++; }
check('a moving part drops its past, a still one keeps it', swinging === 1 && quiet === 0 && rest < 30, `at rest after ${rest} frames`);

// Rain for 12 s, then none: the blade starts, sweeps its whole angle, says rightly when it passed a spot, and goes home.
const wiper = createWiper();
let widest = 0, wrong = 0, passed = 0, was = 0;
for (let t = 0; t < 20; t += 1 / 240) {
  const a = stepWiper(wiper, 1 / 240, t < 12 ? 0.3 : 0);
  if ((was - 0.7) * (a - 0.7) <= 0) passed = t;
  if (passed && t > 2) wrong = Math.max(wrong, Math.abs(sincePass(wiper, 0.7) - Math.min(t - passed, 99)));
  was = a; widest = Math.max(widest, a);
}
check('wipers sweep in rain, know where they passed and go home', Math.abs(widest - SWEEP) < 0.001 && wrong < 0.01 && wiper.angle === 0 && wiper.t > 6, `${widest.toFixed(2)} rad, ${(wrong * 1000).toFixed(0)} ms off`);

// The compass card goes the short way round north, swings past the new heading and rests on it.
const swim = createCard();
card(swim, 6.2, 1 / 60);
let over = 0;
for (let t = 0; t < 12; t += 1 / 60) { card(swim, 0.4, 1 / 60); over = Math.max(over, swim.at - 0.4 - 2 * Math.PI); }
check('the compass card turns the short way and settles', over > 0.02 && over < 0.35 && Math.abs(swim.at - 0.4 - 2 * Math.PI) < 0.01, `${((over * 180) / Math.PI).toFixed(0)} degrees past`);

// Looking through the aircraft: the front runs one way, opens within a second and a half and shuts again, at any frame rate.
const run = (fps) => {
  const t = createThrough();
  let open = 0, shut = 0, wrong = 0, was = frontOf(0);
  for (t.want = true; stepThrough(t, 1 / fps) < 1; open += 1 / fps) { const now = frontOf(t.k); if (now < was) wrong++; was = now; }
  for (t.want = false; stepThrough(t, 1 / fps) > 0; shut += 1 / fps);
  return { open, shut, wrong };
};
const slow = run(20), quick = run(144);
check('the aircraft opens and shuts, whatever the frame rate', slow.wrong + quick.wrong === 0 && Math.abs(slow.open - quick.open) < 0.06 && quick.open < 1.5 && quick.shut < quick.open, `${quick.open.toFixed(2)} s, ${quick.shut.toFixed(2)} s`);

const dir = path.join(root, 'public/finish/cockpit');
check('names on the displays end with a whole word', ['Christ the Redeemer', 'One World Trade Center', 'Union City NJ', 'Manhattan'].map((n) => short(n, 13)).join() === 'CHRIST,ONE WORLD,UNION CITY NJ,MANHATTAN');
check('every interior the game may show is shipped', Object.values(MODELLED).every((id) => existsSync(path.join(dir, `${id}.bin`)) && existsSync(path.join(dir, `${id}${/2$/.test(id) ? '-skin' : '-map'}/pack.json`))), Object.values(MODELLED).join());
const font = fontField();
const shipped = readFileSync(path.join(dir, 'font.bin'));
check('the font field is the shipped one', Buffer.compare(Buffer.from(font.data), shipped.subarray(0, font.data.length)) === 0 && shipped.length === FONT.cols * FONT.rows * FONT.cell ** 2);
for (const f of readdirSync(dir).filter((n) => n.endsWith('.bin') && n !== 'font.bin')) {
  const raw = readFileSync(path.join(dir, f));
  const file = await unpackInterior(raw);
  const { info, index } = file;
  const { solid } = geometriesOf(file);
  let top = 0;
  for (const i of index) top = Math.max(top, i);
  const part = solid.getAttribute('position').array;
  let parts = 0;
  for (let i = 3; i < part.length; i += 4) parts = Math.max(parts, part[i] & 63);
  if (['vector.bin', 'f35.bin', 'umbra.bin', 'bane.bin', 'shrike.bin'].includes(f)) check(`${f} opens to its last wall and keeps its displays`, frontOf(1) - 0.05 > info.centre[2] + info.half[2] && pagesOf(solid, info).index.count >= 6, `wall at ${(info.centre[2] + info.half[2]).toFixed(2)} m, ${pagesOf(solid, info).index.count / 3} triangles of glass`);
  check(`${f} is whole and inside its budget`, top < info.vertices && info.opaque / 3 <= 320000 && raw.length < 8e6 && parts < partsOf(info) && parts < Object.keys(info.parts).length, `${info.opaque / 3} triangles, ${(raw.length / 1e6).toFixed(1)} MB, ${parts} moving parts`);
}
process.exitCode = bad ? 1 : 0;
