/** The page of kit-stand.cjs: the wing of lib/fly/finish/foot/kit/ over a plain country, in the light and through the last pass of the game. Runs in the browser. */
import { AdditiveBlending, FloatType, HalfFloatType, DepthTexture, NoBlending, PerspectiveCamera, Quaternion, Euler, Vector3, WebGLRenderTarget, WebGLRenderer } from 'three';
import { createCinemaEnvironment, evaluateCinemaEnvironment } from '/lib/fly/cinema-environment.js';
import { createDisplay } from '/lib/fly/finish/image/display.js';
import { frameData } from '/lib/fly/finish/image/frame-block.js';
import { Quad } from '/lib/fly/finish/image/quad.js';
import { applySkylight, expose, picture } from '/lib/fly/finish/image/skylight.js';
import { beginView, flyView, jitterOff, jitterOn } from '/lib/fly/finish/image/view.js';
import { linked } from '/lib/fly/finish/pace/when-linked.js';
import { cockpitFrame } from '/lib/fly/finish/cockpit/scene-pass.js';
import { createKit } from '/lib/fly/finish/foot/kit/kit.js';
import { OPENS, createCanopy, openCanopy, stepCanopy } from '/lib/fly/finish/foot/canopy.js';
import { EYE, createEye, lensFor } from '/lib/fly/finish/foot/eye.js';

const DEG = Math.PI / 180, gl = new WebGLRenderer({ antialias: false, reversedDepthBuffer: true }), camera = new PerspectiveCamera(50, 16 / 9, 0.12, 1e5), anchor = { x: 0, z: 0 };
const V = () => ({ value: new Vector3() });
const SKY = /* glsl */ `
uniform vec3 uX, uY, uZ, uSun, uDisc, uZenith, uHorizon, uUp, uLand; uniform vec2 uLens; uniform float uNight, uHigh;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  vec2 p = (vUv * 2. - 1.) * uLens; vec3 d = normalize(p.x * uX + p.y * uY - uZ); float up = max(d.y, 0.), c = dot(d, uSun);
  vec3 sky = mix(uHorizon, uZenith, pow(up, .42)) + uDisc * (.0009 * pow(max(c, 0.), 6.) + .0025 * pow(max(c, 0.), 60.));
  if (d.y < 0.) { // fields, a wood, roads, by night the lamps of a town, and the air before them
    vec2 g = d.xz / -d.y * uHigh, a = g / 210., q = floor(a + .35 * n(a * .7)); float t = h(q), far = uHigh / -d.y, haze = 1. - exp(-far / 9000.);
    vec3 col = t < .3 ? vec3(.075, .095, .035) : t < .55 ? vec3(.17, .14, .075) : t < .8 ? vec3(.10, .115, .05) : vec3(.03, .045, .02); col *= .75 + .5 * n(g * .05) * n(g * .4 + 7.);
    vec2 e = abs(fract(a + .35 * n(a * .7)) - .5); if (max(e.x, e.y) > .482) col = vec3(.2, .19, .18);
    vec3 land = col * uLand / 3.14159; vec2 s = g / 26., b = fract(s) - .5; float lit = step(.72, h(floor(s) + 3.)) * step(length(b), .06) * uNight * smoothstep(.45, .6, n(g / 900.)); land += vec3(1., .62, .30) * lit * 1.4; sky = mix(land, uHorizon, haze);
  }
  oColor = vec4(sky + uDisc * smoothstep(.0050, .0044, acos(min(c, 1.))), 1.);
}`;
const sky = new Quad('stand-sky', SKY, { uX: V(), uY: V(), uZ: V(), uSun: V(), uDisc: V(), uZenith: V(), uHorizon: V(), uUp: V(), uLand: V(), uLens: { value: { x: 1, y: 1 } }, uNight: { value: 0 }, uHigh: { value: 600 } }, { depthTest: true }); // it lies behind everything, as the world does
const add = new Quad('stand-add', 'uniform sampler2D uColor;uniform float uK;void main(){vec4 c=texelFetch(uColor,ivec2(gl_FragCoord.xy),0);oColor=vec4(c.rgb*uK,uK);}', { uColor: { value: null }, uK: { value: 1 } }, { blending: AdditiveBlending, transparent: true, premultipliedAlpha: true });
const flat = new Quad('stand-flat', 'uniform vec3 uC;void main(){oColor=vec4(uC,1.);}', { uC: V() }, { blending: NoBlending });
const shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthTexture: new DepthTexture(4, 4, FloatType) }), sum = new WebGLRenderTarget(4, 4, { type: FloatType, depthBuffer: false });
const display = createDisplay(), env = createCinemaEnvironment(), errors = [];
const foot = { on: true, mode: 'canopy', pos: new Vector3(), vel: new Vector3(), eye: new Vector3(), yaw: 0, agl: 600, surface: 'grass', touchdown: null, jolt: null, lift: null, fall: { speed: 50, dive: 0, track: 0, wide: 0, side: 0 }, events: [], canopy: { film: 9, way: 0, left: 0, right: 0, front: 0, bank: 0, nod: 0, lean: 0 } };
const runtime = { foot, origin: { anchor }, sky: { air: { sunEye: 1 } }, flight: { aircraftVisual: { paints: () => runtime.paints } }, paints: null };
gl.debug.onShaderError = (ctx, program, vs, fs) => { errors.push([ctx.getProgramInfoLog(program), ctx.getShaderInfoLog(vs), ctx.getShaderInfoLog(fs)].join('\n').slice(0, 3000)); };
const kit = createKit({ gl, runtime });
const wait = async (what, done) => { const t = performance.now(); while (!done()) { if (errors.length || performance.now() - t > 240000) throw Error(errors[0] ?? `${what} took too long`); await new Promise((go) => setTimeout(go, 50)); } if (performance.now() - t > 1000) console.warn(what, 'took', Math.round(performance.now() - t), 'ms'); };

/** el, az: degrees of the sun, az from ahead of a heading of 0, clockwise. */
function light({ el = 52, az = 25, overcast = 0, town = 0 }) {
  globalThis.__town = town; env.night = 0;
  evaluateCinemaEnvironment(env, { sinEl: Math.sin(el * DEG), az: az * DEG + Math.PI }, { overcastT: overcast }, { enabled: true });
  applySkylight(env, runtime, 100);
  display.sun.disc(picture.sun);
}
/** Light laid down by number, to stand beside a path tracer: sun, up, down, front as irradiance. */
function laid({ el, az, sun, up, down, front }) {
  const { amb, sunDir, sunE } = frameData;
  for (let i = 0; i < 3; i++) { amb[i] = up[i]; amb[4 + i] = down[i]; amb[8 + i] = amb[12 + i] = amb[16 + i] = front[i]; sunE[i] = sun[i]; }
  sunDir[0] = Math.sin(az * DEG) * Math.cos(el * DEG); sunDir[1] = Math.sin(el * DEG); sunDir[2] = -Math.cos(az * DEG) * Math.cos(el * DEG); frameData.flags[0] = 0; frameData.mist[3] = 0; picture.sunDeg = el;
}

/**
 * A jump as JUMP flies it, from the hand that throws: his parachute (canopy.js), his eye (eye.js), as service.js ride() puts them together.
 *   { from: { vy, vz }, hands: [[from s, to s, { left, right, front }]], looks: [[from s, to s, turn, up in degrees]] }   s after the throw
 */
let jump = null;
function play({ from = {}, hands = [], looks = [] }) {
  const c = openCanopy(createCanopy(), { x: 0, y: 900, z: 0, vx: 0, vy: -50, vz: -9, yaw: 0, ...from }), E = createEye(); E.pitch = -35 * DEG; E.lens = 55;
  jump = { c, E, hands, looks, t: 0, z0: 0 }; foot.canopy = c; foot.mode = 'open'; foot.events = [{ type: 'throw' }];
}
const HOLDS = 4.2; // s: so long the eyes stay on the open wing (service.js, ride)
const air = { rho: 1.2, x: 0, y: 0, z: 0 }, off = { x: 0, y: 0, z: 0 }, pose = {};
function fly(dt, aspect) {
  const { c, E } = jump, at = (list) => list.find(([a, b]) => jump.t >= a && jump.t < b), hand = { left: 0, right: 0, front: 0, ...at(jump.hands)?.[2] }, look = at(jump.looks), was = c.yaw;
  for (let i = 0, n = Math.round(dt * 120); i < n; i++) stepCanopy(c, 1 / 120, hand, air);
  jump.t += dt; const t = c.film, still = Math.min(1, Math.max(0, (t - OPENS.slows[1]) / 3)); foot.mode = t < OPENS.long ? 'open' : 'canopy';
  if (t > OPENS.full) E.yaw += c.yaw - was;
  if (look) E.lead(c.yaw + look[2] * DEG, look[3] * DEG, dt, 3); else if (t < 0.95) E.lead(E.yaw, E.pitch, dt); else if (t < HOLDS) E.lead(E.yaw, foot.kit?.gaze ?? EYE.cloth, dt, 3.6, 175 * DEG); else E.lead(c.yaw, -13 * DEG, dt, 1.5);
  E.feel({ roll: EYE.roll * c.lean, sag: 0.035 * Math.min(4, Math.max(0, c.load - 1)), quick: t < OPENS.taut ? 1.6 : t < 3.6 ? 2.6 : 0.8, lens: t < OPENS.taut ? E.lens : t < 3.6 ? EYE.lens.still : EYE.lens.canopy, shake: (1 - still) * (EYE.wind * (c.speed / 50) ** 2 + 0.16 * Math.min(4, Math.max(0, c.load - 1)) * (t > OPENS.taut ? 1 : 0)) }, dt);
  E.off(off); E.see(c.x + off.x, c.y + off.y, c.z + off.z, 1, pose);
  foot.pos.set(c.x, c.y, c.z); foot.vel.set(c.vx, c.vy, c.vz); foot.agl = c.y; foot.yaw = c.yaw; foot.eye.set(pose.x, pose.y, pose.z); camera.position.set(pose.x, pose.y, pose.z); camera.quaternion.setFromEuler(new Euler(pose.pitch, -pose.yaw, -pose.roll, 'YXZ')); camera.fov = lensFor(pose.fov, aspect); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

/** s: { canopy: { film, way, left ... }, look: [turn, up] degrees, fov, size: [w, h], samples, sun | laid, high, heading, roll, paints, raw }; dt: the next picture of the jump that plays */
async function take(s) {
  const [w, h] = s.size ?? [1280, 720], n = s.samples ?? 16, k = s.clock ?? 1 / 60;
  gl.setPixelRatio(1); gl.setSize(w, h, false); shot.setSize(w, h); sum.setSize(w, h);
  if (s.laid) laid(s.laid); else light(s.sun ?? {});
  runtime.paints = s.paints ? s.paints.map(([r, g, b]) => ({ r, g, b })) : null;
  if (s.play && !s.goes) play(s.play);
  if (!s.play) { Object.assign(foot, { mode: s.mode ?? 'canopy', yaw: (s.heading ?? 0) * DEG }); Object.assign(foot.canopy, { film: 9, way: 0, left: 0, right: 0, front: 0, bank: 0, nod: 0, lean: 0 }, s.canopy); }
  const [yaw, pitch] = s.look ?? [0, 78], a = yaw * DEG, e = pitch * DEG;
  camera.fov = s.fov ?? 50; camera.aspect = w / h; camera.updateProjectionMatrix(); if (!s.play) {
  camera.quaternion.setFromEuler(new Euler(e, -a, -(s.roll ?? 0) * DEG, 'YXZ')); camera.position.set(0, s.high ?? 600, 0); camera.updateMatrixWorld();
  // The neck: whoever looks up or down moves his eyes (EYE in lib/fly/finish/foot/eye.js).
  const head = new Vector3(0, 0.11, -0.115).applyQuaternion(new Quaternion().setFromEuler(new Euler(e, -a, 0, 'YXZ')));
  foot.pos.copy(camera.position).sub(head).y -= 0.09; foot.eye.copy(camera.position); if (s.from) { camera.position.add(new Vector3(...s.from)); camera.updateMatrixWorld(); } }
  await wait('the wing', () => { kit.update(camera, 0.016); return foot.kit?.wing && foot.kit.ready && kit.self.warm; });
  await wait('the last pass', () => [sky, add, flat].map((q) => linked(gl, q.scene, q.camera, shot)).every(Boolean) && display.quads.map((q) => linked(gl, q.scene, q.camera, q === display.quads.at(-1) ? null : sum)).every(Boolean));
  kit.light.plain = kit.self.hidden = !!s.ramp; if (s.ramp) { kit.wing.u.uNylon.value = s.nylon; kit.light.dyed(s.ramp); } // the cloth of a path tracer's scene
  const down = s.speed ?? (foot.mode === 'fall' ? 50 : 4); foot.vel.set(0, -down, foot.mode === 'fall' ? 0 : -11); foot.agl = s.agl ?? 600; Object.assign(foot.fall, { speed: down, dive: 0, track: 0, wide: 0, side: 0 }, s.fall);
  if (s.play) { for (let t = 0; t < (s.until ?? 0) - 1e-6; t += k) { fly(k, w / h); kit.update(camera, k); foot.events = []; } fly(k, w / h); } else {
    foot.events = [{ type: foot.mode === 'fall' ? 'out' : 'throw' }]; kit.update(camera, k); foot.events = [];
    if (s.landed != null) { foot.mode = 'walk'; const { x, y, z } = foot.pos; foot.events = [{ type: 'touch', x, y: y - 1.42, z }]; kit.update(camera, 0); foot.events = []; for (let t = 0; t < s.landed; t += 1 / 60) kit.update(camera, 1 / 60); }
  }
  if (s.before) { Object.assign(foot.canopy, s.before); kit.update(camera, k); Object.assign(foot.canopy, s.canopy); }
  for (let i = 0; i < (s.landed != null || s.until ? 1 : s.settle ?? 60); i++) { kit.update(camera, k); foot.events = []; }
  const size = { scale: 1, outW: w, outH: h, renderW: w, renderH: h }; gl.autoClear = false;
  flat.uniforms.uC.value.set(0, 0, 0); flat.render(gl, sum);
  for (let i = 0; i < n; i++) {
    beginView(camera, anchor, 0, size, i); expose(camera, 1, true); jitterOn(camera);
    gl.setRenderTarget(shot); gl.clear(true, true, false);
    const m = camera.matrixWorld.elements, U = sky.uniforms, p = camera.projectionMatrix.elements;
    U.uX.value.set(m[0], m[1], m[2]); U.uY.value.set(m[4], m[5], m[6]); U.uZ.value.set(m[8], m[9], m[10]); U.uLens.value = { x: 1 / p[0], y: 1 / p[5] }; U.uSun.value.fromArray(picture.sun.dir); U.uHigh.value = camera.position.y; U.uNight.value = env.night;
    const top = Math.max(...picture.sun.light, 1e-6), day = picture.sun.deg > -1 ? 900 / top : 0; U.uDisc.value.fromArray(picture.sun.light).multiplyScalar(day);
    const over = frameData.amb; U.uZenith.value.set(over[0] * 0.17, over[1] * 0.23, over[2] * 0.30); U.uHorizon.value.set(over[0] * 0.55, over[1] * 0.50, over[2] * 0.40); // a sky that gives the light the game says it gives
    U.uLand.value.set(...[0, 1, 2].map((c) => frameData.sunE[c] * Math.max(0, frameData.sunDir[1]) + frameData.amb[c]));
    if (s.empty) { flat.uniforms.uC.value.set(-1, -1, -1); flat.render(gl, shot); }
    cockpitFrame.current?.depth(gl, shot); if (!s.empty) sky.render(gl, shot); cockpitFrame.current?.color(gl, shot); // his depth, the world, his colour: the order of image/pipeline.js
     for (const stage of globalThis.__stages ?? []) stage.run({ gl, target: shot, camera, depth: shot.depthTexture }); jitterOff(camera); // the lines too: here every sample has them, in the game the finished picture (kit.js)
    add.uniforms.uColor.value = shot.texture; add.uniforms.uK.value = 1 / n; add.render(gl, sum);
  }
  if (errors.length) throw Error(errors[0]);
  if (s.raw) { const f = new Float32Array(w * h * 4); gl.readRenderTargetPixels(sum, 0, 0, w, h, f); let out = ''; const b = new Uint8Array(f.buffer); for (let i = 0; i < b.length; i += 32768) out += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(out); }
  flyView.cut = true; display.render(gl, sum, env); gl.setRenderTarget(null);
  return gl.domElement.toDataURL('image/png').slice(22);
}
globalThis.stand = { take, errors, kit, foot, gl };
