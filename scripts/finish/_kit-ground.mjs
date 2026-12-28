/** The page of kit-ground.cjs, on top of _ground-stand.mjs: somebody who walks over that street, in his own boots and seen with his own eyes, with the shadow he throws. Runs in the browser. */
import { Euler, Quaternion, Vector3 } from 'three';
import { cockpitFrame } from '/lib/fly/finish/cockpit/scene-pass.js';
import { createCanopy, stepCanopy } from '/lib/fly/finish/foot/canopy.js';
import { EYE, createEye, lensFor } from '/lib/fly/finish/foot/eye.js';
import { KERB, OVER, LIFT } from '/lib/fly/finish/foot/ground/lift.js';
import { createKit } from '/lib/fly/finish/foot/kit/kit.js';
import { WALK, createBody, stepBody, touchDown } from '/lib/fly/finish/foot/walk.js';

const { stand, ground } = globalThis, { gl, scene, maps } = stand, DEG = Math.PI / 180, SHOULDER = WALK.eye - EYE.neck - EYE.over, H = 1 / 120;
const foot = { on: true, mode: 'walk', phase: null, since: 0, pos: new Vector3(), vel: new Vector3(), eye: new Vector3(), yaw: 0, agl: 0, surface: 'grass', touchdown: null, jolt: null, lift: null, fall: { speed: 0, dive: 0, track: 0, wide: 0, side: 0 }, events: [], canopy: createCanopy(), stride: { done: 0, long: 0.78, next: 0 }, stands: null, ground: { over: () => 0 } };
const runtime = { foot, origin: { anchor: { x: 0, z: 0 } }, sky: { air: { sunEye: 1 } }, flight: { aircraftVisual: { paints: () => null } } }, kit = createKit({ gl, runtime });
/** The street of _ground-stand.mjs: how high one stands at x, z. */
const WIDE = 8.4, bend = (x) => 21.3 + (x < 30 ? 0 : 0.0052 * (x - 30) ** 2) - (x > -45 ? 0 : 0.004 * (x + 45) ** 2), street = (x, z) => Math.abs(z - bend(x)) < WIDE / 2, height = (x, z) => (street(x, z) ? -KERB - 0.001 : 0);
const flat = { under: (x, y, z, k, now, out) => Object.assign(out, { y: height(x, z), kind: street(x, z) ? 'tar' : 'grass', roof: false, over: false, column: null }), move: (x, y, z, dx, dz, r, k, now, over, out) => Object.assign(out, { x: x + dx, z: z + dz, blocked: false }) };
void OVER; void LIFT; foot.stands = (x, z) => height(x, z);

/** s.walk: { from: [x, z], heading, sec, hands: [[from s, to s, { ahead, side, fast }]], looks: [[from s, to s, aside, up]], air: { agl, ... } a parachute comes down instead }; degrees. -> the picture of that moment, his eyes in s.eye and s.at. */
let him = null;
function begins({ from = [0, 12], heading = 0, air = null }) {
  him = { t: 0, b: createBody(), E: createEye(), c: null, up: 0 }; const { b, E } = him; Object.assign(b, { x: from[0], z: from[1], y: height(...from), yaw: heading * DEG }); E.yaw = b.yaw; E.pitch = -0.1; E.lens = EYE.lens.walk; Object.assign(foot, { mode: 'walk', since: 0, touchdown: null, events: [] }); Object.assign(foot.canopy, createCanopy());
  if (air) { him.c = Object.assign(foot.canopy, createCanopy(), { x: from[0], y: air.agl + SHOULDER, z: from[1], vx: Math.sin(b.yaw) * 9, vz: -Math.cos(b.yaw) * 9, vy: -4, yaw: b.yaw, film: 9, open: 1, forward: 9, sink: 4, speed: 10 }); foot.mode = 'canopy'; }
}
function goes(dt, { hands = [], looks = [] }, aspect) {
  const { b, E, c } = him, at = (l) => l.find(([a, z]) => him.t >= a && him.t < z), hand = { ahead: 0, side: 0, fast: false, left: 0, right: 0, front: 0, ...at(hands)?.[2] }, look = at(looks); foot.events.length = 0; him.t += dt; foot.since += dt; foot.dt = dt;
  const to = look ? [(foot.mode === 'canopy' ? c.yaw : b.yaw) + look[2] * DEG, look[3] * DEG] : [b.yaw, -0.08]; E.yaw += Math.atan2(Math.sin(to[0] - E.yaw), Math.cos(to[0] - E.yaw)) * (1 - Math.exp(-6 * dt)); E.pitch += (to[1] - E.pitch) * (1 - Math.exp(-6 * dt)); let high = b.y + SHOULDER;
  for (let i = 0; i < Math.round(dt / H); i++) if (foot.mode === 'canopy') {
    stepCanopy(c, H, hand, { rho: 1.2, x: 0, y: 0, z: 0 }); high = c.y; if (c.y - SHOULDER <= height(c.x, c.z)) { touchDown(b, { x: c.x, y: c.y - SHOULDER, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz, yaw: c.yaw }, c.sink < 3.1, flat, 1, him.t); foot.mode = 'touch'; foot.since = 0; foot.touchdown = { level: c.sink < 3.1 ? 'step' : 'slide' }; foot.events.push({ type: 'touch', x: b.x, y: b.y, z: b.z, heading: c.yaw }); high = b.y + SHOULDER; }
  } else { stepBody(b, H, { ahead: hand.ahead, side: hand.side, fast: hand.fast, yaw: look && look[4] ? b.yaw : E.yaw }, flat, 1, him.t, foot.events); high = b.y + SHOULDER; if (foot.mode === 'touch' && b.how === 'stands') { foot.mode = 'walk'; foot.since = 0; } }
  const flies = foot.mode === 'canopy', off = E.off({ x: 0, y: 0, z: 0 }), p = flies ? c : b, eye = [p.x + off.x, high + off.y + (flies ? 0 : b.eye - WALK.eye - b.dip + b.lift), p.z + off.z];
  foot.pos.set(p.x, flies ? c.y : b.y, p.z); foot.vel.set(p.vx, p.vy ?? 0, p.vz); foot.eye.set(...eye); foot.yaw = p.yaw; foot.agl = flies ? c.y - SHOULDER - height(c.x, c.z) : 0; foot.surface = b.on.kind; Object.assign(foot.stride, { done: b.way / b.long, long: b.long, next: b.foot > 0 ? 0 : 1 });
  if (camera) { camera.position.set(...eye); camera.quaternion.setFromEuler(new Euler(E.pitch, -E.yaw, 0, 'YXZ')); camera.fov = lensFor(flies ? EYE.lens.canopy : EYE.lens.walk, aspect); camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); kit.update(camera, dt); }
  return eye;
}
let camera = null, fresh = false; const order = maps.order.bind(maps); maps.order = (j) => order({ ...j, hero: () => foot.caster ?? null, wing: () => foot.caster?.beside ?? null });
scene.onBeforeRender = (r, s, c, target) => { if (!him || !target) return; camera = c; if (fresh) { fresh = false; foot.dt = 0; kit.update(c, 0); } cockpitFrame.current?.depth(gl, target); };
scene.onAfterRender = (r, s, c) => { const target = gl.getRenderTarget(); if (!him || !target || c !== camera) return; cockpitFrame.current?.color(gl, target); for (const stage of globalThis.__stages ?? []) stage.run({ gl, target, camera: c }); };
const { PerspectiveCamera } = await import('three');

async function take(s) {
  const [w, h] = s.size ?? [1600, 900], aspect = w / h, W = s.walk; camera ??= Object.assign(new PerspectiveCamera(50, aspect, 0.12, 6000), { _reversedDepth: true });
  for (let i = 0; i < 2400 && !(foot.kit?.wing && foot.kit.ready && kit.self.warm); i++) { if (stand.errors.length) throw Error(stand.errors[0]); foot.eye.copy(camera.position); kit.update(camera, 0.016); await new Promise((go) => { setTimeout(go, 50); }); }
  const own = camera; if (!s.goes) { begins(W); for (let t = 0; t < W.sec - 1e-6; t += 1 / 60) goes(1 / 60, W, aspect); } else for (let i = 0; i < Math.round(s.goes * 60); i++) goes(1 / 60, W, aspect);
  const eye = [...foot.eye.toArray()], d = new Vector3(0, 0, -1).applyQuaternion(new Quaternion().setFromEuler(new Euler(him.E.pitch, -him.E.yaw, 0, 'YXZ'))); fresh = true; if (s.show) kit.self.body.u.uPx.value = 0;
  const r = await ground.take({ ...s, eye, at: eye.map((v, i) => v + d.getComponent(i) * 10), fov: own.fov }); r.said += `, ${foot.mode} at ${him.t.toFixed(2)} s`; return r;
}
globalThis.kitground = { take, kit, foot };
