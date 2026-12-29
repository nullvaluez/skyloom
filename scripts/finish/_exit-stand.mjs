/** The page of exit-stand.cjs: a set of the ways out (lib/fly/finish/foot/exit/) over a plain country, in the light and through the last pass of the game. Runs in the browser. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DepthTexture, Euler, FloatType, GLSL3, HalfFloatType, Matrix4, Mesh, NoBlending, PerspectiveCamera, Quaternion, RawShaderMaterial, Scene, Vector3, WebGLRenderTarget, WebGLRenderer } from 'three';
import { MeshoptDecoder } from '/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { createCinemaEnvironment, evaluateCinemaEnvironment } from '/lib/fly/cinema-environment.js';
import { createDisplay } from '/lib/fly/finish/image/display.js';
import { frameData } from '/lib/fly/finish/image/frame-block.js';
import { Quad } from '/lib/fly/finish/image/quad.js';
import { applySkylight, expose, picture } from '/lib/fly/finish/image/skylight.js';
import { beginView, flyView, jitterOff, jitterOn } from '/lib/fly/finish/image/view.js';
import { linked } from '/lib/fly/finish/pace/when-linked.js';
import { cockpitFrame } from '/lib/fly/finish/cockpit/scene-pass.js';
import { createStage } from '/lib/fly/finish/foot/exit/stage.js';
import { lookOf, shellOf } from '/lib/fly/finish/foot/exit/looks.js';
import { rowOf } from '/lib/fly/finish/foot/exit/table.js';
import { partsAt } from '/lib/fly/finish/foot/exit/doors.js';
import { actOf, during } from '/lib/fly/finish/foot/exit/acts.js';
import { createHolds } from '/lib/fly/finish/foot/exit/holds.js';
import { createKit } from '/lib/fly/finish/foot/kit/kit.js';
import { createFlightState } from '/lib/fly/finish/flight/state.js';
import { Interior } from '/lib/fly/finish/cockpit/interior.js';
import { MODELLED } from '/lib/fly/finish/cockpit/seats.js';
import { heroSlug } from '/lib/fly/finish/aircraft/models.js';
import { unpackHero } from '/lib/fly/finish/aircraft/unpack.js';
import { solveParts } from '/lib/fly/finish/aircraft/hero-rig.js';

const DEG = Math.PI / 180, gl = new WebGLRenderer({ antialias: false, reversedDepthBuffer: true }), camera = Object.assign(new PerspectiveCamera(50, 16 / 9, 0.12, 1e5), { _reversedDepth: gl.capabilities.reversedDepthBuffer }) /* three would only see to it at the first picture */, anchor = { x: 0, z: 0 }, V = () => ({ value: new Vector3() });
const SKY = /* glsl */ `
uniform vec3 uX, uY, uZ, uSun, uDisc, uZenith, uHorizon, uLand; uniform vec2 uLens; uniform float uHigh;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  vec2 p = (vUv * 2. - 1.) * uLens; vec3 d = normalize(p.x * uX + p.y * uY - uZ); float up = max(d.y, 0.), c = dot(d, uSun);
  vec3 sky = mix(uHorizon, uZenith, pow(up, .42)) + uDisc * (.0009 * pow(max(c, 0.), 6.) + .0025 * pow(max(c, 0.), 60.));
  if (d.y < 0.) { vec2 g = d.xz / -d.y * uHigh, a = g / 210., q = floor(a + .35 * n(a * .7)); float t = h(q), far = uHigh / -d.y, haze = 1. - exp(-far / 9000.);
    vec3 col = t < .3 ? vec3(.075, .095, .035) : t < .55 ? vec3(.17, .14, .075) : t < .8 ? vec3(.10, .115, .05) : vec3(.03, .045, .02); col *= .75 + .5 * n(g * .05) * n(g * .4 + 7.);
    vec2 e = abs(fract(a + .35 * n(a * .7)) - .5); if (max(e.x, e.y) > .482) col = vec3(.2, .19, .18); sky = mix(col * uLand / 3.14159, uHorizon, haze); }
  oColor = vec4(sky + uDisc * smoothstep(.0050, .0044, acos(min(c, 1.))), 1.);
}`;
const sky = new Quad('stand-sky', SKY, { uX: V(), uY: V(), uZ: V(), uSun: V(), uDisc: V(), uZenith: V(), uHorizon: V(), uLand: V(), uLens: { value: { x: 1, y: 1 } }, uHigh: { value: 600 } }, { depthTest: true });
const add = new Quad('stand-add', 'uniform sampler2D uColor;uniform float uK;void main(){vec4 c=texelFetch(uColor,ivec2(gl_FragCoord.xy),0);oColor=vec4(c.rgb*uK,uK);}', { uColor: { value: null }, uK: { value: 1 } }, { blending: AdditiveBlending, transparent: true, premultipliedAlpha: true });
const flat = new Quad('stand-flat', 'uniform vec3 uC;void main(){oColor=vec4(uC,1.);}', { uC: V() }, { blending: NoBlending });
const shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthTexture: new DepthTexture(4, 4, FloatType) }), sum = new WebGLRenderTarget(4, 4, { type: FloatType, depthBuffer: false }), display = createDisplay(), env = createCinemaEnvironment(), errors = [];
const flight = { pos: new Vector3(0, 600, 0), orientation: new Quaternion(), aircraftId: 'a320' }, foot = { on: true, mode: 'sill', pos: new Vector3(), vel: new Vector3(), eye: new Vector3(), yaw: 0, agl: 600, surface: 'grass', touchdown: null, jolt: null, lift: null, fall: { speed: 50, dive: 0, track: 0, wide: 0, side: 0 }, events: [], exit: null, canopy: { film: 0, way: 0, left: 0, right: 0, front: 0, bank: 0, nod: 0, lean: 0 } }, runtime = { foot, flight, origin: { anchor }, sky: { air: { sunEye: 1 } } };
gl.debug.onShaderError = (ctx, program, vs, fs) => { errors.push([ctx.getProgramInfoLog(program), ctx.getShaderInfoLog(vs), ctx.getShaderInfoLog(fs)].join('\n').slice(0, 3000)); };
const stage = createStage({ gl, runtime }), kit = createKit({ gl, runtime }), holds = createHolds();
/** The aircraft he leaves, plain: what of it stands in the picture, and where; its canopy and its pilot's tub by themselves, for they go (hero-rig.js); and the C-17 with its tail open. */
const hulls = new Map(), paint = new RawShaderMaterial({ glslVersion: GLSL3, uniforms: { uSun: V(), uDir: V(), uOver: V(), uLand: V() }, vertexShader: 'in vec3 position, normal; in float dark; uniform mat4 projectionMatrix, viewMatrix, modelMatrix; out vec3 n; out float d; void main() { n = mat3(modelMatrix) * normal; d = dark; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
  fragmentShader: 'precision highp float; in vec3 n; in float d; uniform vec3 uSun, uDir, uOver, uLand; out vec4 c; void main() { vec3 N = normalize(n); c = vec4(mix(vec3(.62, .64, .66), vec3(.06), d) * (uSun * max(dot(N, uDir), 0.) + mix(uLand * .8, uOver, N.y * .5 + .5)) / 3.14159, 1.); }' });
async function hull(id) {
  if (!hulls.has(id)) {
    await MeshoptDecoder.ready; const slug = heroSlug(id), from = `/finish/aircraft/${slug}/${slug}`, [info, raw] = await Promise.all([fetch(from + '.json').then((r) => r.json()), fetch(from + '.glb').then((r) => r.arrayBuffer())]), lists = { hull: [[], [], []], canopy: [[], [], []], cabin: [[], [], []] }, gone = id === 'prop' ? /^(neck|head)/ : /^(neck|head)|gear|wheel|door-|oleo|leg/;
    for (const [name, m] of Object.entries(unpackHero(raw))) {
      const { position: p, normal: q, _rig: r } = m.attributes, l = m.levels[0]; if (!l || name === 'glass') continue; const s = p.normalized ? info.unit / 32767 : info.unit, most = q ? { 1: 127, 2: 32767 }[q.array.BYTES_PER_ELEMENT] ?? 1 : 1;
      for (let i = l[0]; i < l[0] + l[1]; i += 3) {
        const c = [0, 1, 2].map((k) => m.index[i + k]), P = c.map((v) => [0, 1, 2].map((a) => p.array[v * p.stride + a] * s)), part = r ? info.parts[r.array[c[0] * r.stride]]?.name ?? '' : ''; if (gone.test(part)) continue; const [pos, nrm, dark] = lists[part] ?? lists.hull;
        if (id === 'c17' && Math.max(...P.map((v) => Math.abs(v[0]))) < 2.9 && (P[0][2] + P[1][2] + P[2][2]) / 3 > 4.4 && (P[0][2] + P[1][2] + P[2][2]) / 3 < 16.4 && (P[0][1] + P[1][1] + P[2][1]) / 3 < 3.4) continue;
        c.forEach((v, k) => { pos.push(...P[k]); nrm.push(...[0, 1, 2].map((a) => (q ? q.array[v * q.stride + a] / most : 0))); dark.push(name === 'hard' ? 1 : 0); });
      }
    }
    const scene = new Scene(); for (const [name, [pos, nrm, dark]] of Object.entries(lists)) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3)); g.setAttribute('dark', new BufferAttribute(new Float32Array(dark), 1)); scene.add(Object.assign(new Mesh(g, paint), { name, frustumCulled: false, matrixAutoUpdate: false })); }
    scene.userData.parts = info.parts; hulls.set(id, scene);
  }
  return hulls.get(id);
}
const lies = new Matrix4(), solved = new Float32Array(16 * 96);
/** Where it is, and what of it is there: x as runtime.foot.exit, lid: how far its canopy is open. */
function stands(scene, x, lid) {
  const { parts } = scene.userData; solveParts(parts, { canopy: lid, left: x.crew ?? 0, blown: x.blown ?? 0, sunk: x.sunk ?? 0 }, solved); lies.compose(flight.pos, flight.orientation, new Vector3(1, 1, 1));
  for (const m of scene.children) { const i = parts.findIndex((p) => p.name === m.name); m.matrix.copy(lies); if (i >= 0) m.matrix.multiply(new Matrix4().fromArray(solved, 16 * i)); m.matrixWorldNeedsUpdate = true; }
}
/** One's own cockpit round him, with a flight that stands still. */
const cabs = new Map(), state = createFlightState();
async function cabOf(id) {
  if (!cabs.has(id)) cabs.set(id, await Interior.load(gl, MODELLED[id], new AbortController().signal)); const { sunE, sunDir, amb: a } = frameData, l = (i) => [a[i], a[i + 1], a[i + 2]];
  runtime.sky = { ...runtime.sky, light: { sun: [...sunE].slice(0, 3), sunDir: [...sunDir].slice(0, 3), moon: [0, 0, 0], moonDir: [0, 1, 0], sky: l(0), ground: l(4), zenith: l(0).map((v) => v / 4), horizon: l(8).map((v) => v / Math.PI) }, air: { sunEye: 1, turb: 0, rain: 0, snow: 0, inCloud: 0, flash: { power: 0, dir: [0, 1, 0], color: [1, 1, 1] } }, field: { run: [1, 1, 1, 1] } };
  flight.latDeg = 0; flight.cfg = { aircraftId: id }; state.pos.copy(flight.pos); state.q.copy(flight.orientation); state.vel.set(0, 0, -90); state.tas = 90; state.eas = 85; state.agl = 600; state.throttle = 0.4; state.spool = 0.5; Object.assign(runtime, { flightState: state, flight, cockpit: { interior: cabs.get(id) } }); return cabs.get(id);
}
const wait = async (what, done) => { const t = performance.now(); while (!done()) { if (errors.length || performance.now() - t > 120000) throw Error(errors[0] ?? `${what} took too long`); await new Promise((go) => setTimeout(go, 50)); } };

/** act: seconds into what one does in this aircraft (acts.js): eye, look, door, hands and all; turn: what the mouse adds to the look, degrees; bare: without the aircraft round it; out: so many seconds after the leap, eye and look told against the place the act counts from (tools: _foot-outing.mjs). Else s: { id, open 0..1, eye [x, y, z] in the set's frame, look [turn, up] degrees against the aircraft's nose, fov, size, sun { el, az }, day, lamps, light, mist, samples } */
async function take(s) {
  const [w, h] = s.size ?? [1600, 900], n = s.samples ?? 12, look = lookOf(s.id);
  const act = s.act !== undefined ? actOf(s.id, s.how) : null; if (act && s.out === undefined) { const t = s.act, open = during(act.door, t); s = { ...s, eye: act.eye(t, []), look: act.look(t, []).map((a, i) => a + (s.turn?.[i] ?? 0)), open, lever: during(act.lever, t), t, wind: open, masks: s.high && t > act.door[0] ? Math.min(1, (t - act.door[0]) / 0.45) : 0, flies: Math.max(0, t - act.door[0]), light: open < 0.9 ? 'red' : 'green', mist: s.high && t > act.door[0] ? { thick: 0.55 * Math.exp(-1.9 * (t - act.door[0])), flown: 1.6 * (t - act.door[0]) ** 2, torn: 0.8 } : null }; s.eye[1] += act.bob?.(t) ?? 0; } else if (act) s = { ...s, act: act.sec, t: act.sec + s.out, open: 1, lever: 1, wind: 1, light: 'green', flies: act.sec - act.door[0] }; foot.mode = s.out === undefined ? 'sill' : 'fall'; foot.since = s.out ?? 0;
  gl.setPixelRatio(1); gl.setSize(w, h, false); shot.setSize(w, h); sum.setSize(w, h); env.night = 0;
  evaluateCinemaEnvironment(env, { sinEl: Math.sin((s.sun?.el ?? 30) * DEG), az: (s.sun?.az ?? -60) * DEG + Math.PI }, { overcastT: 0 }, { enabled: true }); applySkylight(env, runtime, 100); display.sun.disc(picture.sun);
  flight.orientation.setFromEuler(new Euler((s.pitch ?? 3) * DEG, 0, -(s.bank ?? 0) * DEG, 'YXZ'));
  camera.fov = s.fov ?? 50; camera.aspect = w / h; camera.updateProjectionMatrix(); const at = new Vector3(...s.eye).add(new Vector3(...(act?.base ?? look.at))).applyQuaternion(flight.orientation).add(flight.pos);
  camera.position.copy(at); camera.quaternion.copy(flight.orientation).multiply(new Quaternion().setFromEuler(new Euler(s.look[1] * DEG, -s.look[0] * DEG, -(s.look[2] ?? 0) * DEG, 'YXZ'))); camera.updateMatrixWorld(); foot.eye.copy(at);
  foot.exit = { id: s.id, set: act?.seat ? null : look.set, there: 1, day: s.day ?? (look.glass ? 1 : Math.min(1, s.open * 3)), lamps: s.lamps ?? 1, light: s.light ?? '', mist: s.mist ?? null, flies: s.flies ?? 0, moves: 0, ...partsAt(s.id, { open: s.open, lever: s.lever ?? Math.min(1, s.open * 6), masks: s.masks ?? 0, t: s.t ?? 0, wind: s.wind ?? 0, left: s.left ?? s.out ?? -1, since: act ? s.t - act.door[0] : -1, outs: s.out !== undefined || (!!act?.outs && s.t > act.outs) }) };
  if (act) Object.assign(foot.exit, { empty: s.act >= (act.gets ?? 0) ? (act.seat ? 1 : 2) : 0, sits: act.seat && s.out !== undefined ? 1 : 0, haze: s.haze ?? 0, fire: s.fire ?? 0 }, shellOf(look, act, { inside: s.out === undefined, out: s.out !== undefined, outs: s.out === undefined && s.act > (act.outs ?? 99), empty: s.act >= (act.gets ?? 0), at: s.act, gone: s.out ?? 0, id: s.id }));
  if (act) { foot.exit.holds = holds.tell({ X: { phase: 'act', at: s.act, act, row: rowOf(s.id) }, look, attitude: flight.orientation, from: flight.pos, yaw: s.look[0] * DEG, day: foot.exit.day, dt: 9, parts: foot.exit.parts }); foot.pos.copy(at).y -= 0.2; await wait('one\'s own body', () => { kit.update(camera, 0.016); return foot.kit?.ready && kit.self.warm; }); for (let i = 0; i < 40; i++) kit.update(camera, 0.03); }
  if (s.bare) foot.exit.cab = false; else if (foot.exit.cab ?? look.cab) { await cabOf(s.id); Object.assign(foot.exit, { cab: true, lever: act && !act.seat ? s.lever : 0, throws: act?.gets > 0 ? Math.min(1, s.t / 0.16) * Math.max(0, Math.min(1, (0.95 - s.t) / 0.4)) : 0 }); }
  const plain = s.bare ? null : await hull(s.id); if (plain) stands(plain, foot.exit, s.open ?? 0);
  await wait('the set', () => stage.ready(s.id)); await wait('the last pass', () => [sky, add, flat].map((q) => linked(gl, q.scene, q.camera, shot)).every(Boolean) && display.quads.map((q) => linked(gl, q.scene, q.camera, q === display.quads.at(-1) ? null : sum)).every(Boolean));
  const size = { scale: 1, outW: w, outH: h, renderW: w, renderH: h }; gl.autoClear = false; flat.uniforms.uC.value.set(0, 0, 0); flat.render(gl, sum);
  for (let i = 0; i < 90; i++) stage.update(camera, 1 / 30); // the eyes have got used to it
  for (let i = 0; i < n; i++) {
    beginView(camera, anchor, 0, size, i); expose(camera, 1, true); cockpitFrame.current = null; if (act) kit.update(camera, 0); stage.update(camera, 0); stage.enter(); jitterOn(camera); gl.setRenderTarget(shot); gl.clear(true, true, false);
    const m = camera.matrixWorld.elements, U = sky.uniforms, p = camera.projectionMatrix.elements;
    U.uX.value.set(m[0], m[1], m[2]); U.uY.value.set(m[4], m[5], m[6]); U.uZ.value.set(m[8], m[9], m[10]); U.uLens.value = { x: 1 / p[0], y: 1 / p[5] }; U.uSun.value.fromArray(picture.sun.dir); U.uHigh.value = camera.position.y;
    const top = Math.max(...picture.sun.light, 1e-6), day = picture.sun.deg > -1 ? 900 / top : 0, over = frameData.amb; U.uDisc.value.fromArray(picture.sun.light).multiplyScalar(day);
    U.uZenith.value.set(over[0] * 0.17, over[1] * 0.23, over[2] * 0.30); U.uHorizon.value.set(over[0] * 0.55, over[1] * 0.50, over[2] * 0.40); U.uLand.value.set(...[0, 1, 2].map((c) => frameData.sunE[c] * Math.max(0, frameData.sunDir[1]) + frameData.amb[c]));
    cockpitFrame.current?.depth(gl, shot); sky.render(gl, shot); if (plain) { const { uSun, uDir, uOver, uLand } = paint.uniforms; uSun.value.fromArray(frameData.sunE); uDir.value.fromArray(frameData.sunDir); uOver.value.set(over[0], over[1], over[2]); uLand.value.set(over[4], over[5], over[6]); gl.setRenderTarget(shot); gl.render(plain, camera); } cockpitFrame.current?.color(gl, shot); for (const { name, run } of globalThis.__stages ?? []) if (name.startsWith('foot exit')) run({ gl, target: shot }); jitterOff(camera);
    add.uniforms.uColor.value = shot.texture; add.uniforms.uK.value = 1 / n; add.render(gl, sum);
  }
  if (errors.length) throw Error(errors[0]);
  flyView.cut = true; display.render(gl, sum, env); gl.setRenderTarget(null);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(gl.domElement, 0, 0); return c.toDataURL('image/jpeg', 0.92).slice(23);
}
globalThis.stand = { take, stage, runtime, drawn: () => gl.info.render };
