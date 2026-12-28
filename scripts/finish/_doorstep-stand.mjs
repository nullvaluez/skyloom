/** The page of doorstep-stand.cjs: one house on a lawn at a street, in the light, the sun maps, the occlusion and the last pass of the game. Runs in the browser. */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DataArrayTexture, DataTexture, DepthTexture, DirectionalLight, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshStandardMaterial, NearestFilter, PMREMGenerator, PerspectiveCamera, PlaneGeometry, RedFormat, RepeatWrapping, RGBAFormat, RGBAIntegerFormat, Scene, ShaderMaterial, TextureLoader, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import '/lib/fly/finish/image/chunk.js';
import { createCinemaEnvironment, evaluateCinemaEnvironment } from '/lib/fly/cinema-environment.js';
import { createDisplay } from '/lib/fly/finish/image/display.js';
import { flushFrameBlock, frameData } from '/lib/fly/finish/image/frame-block.js';
import { createOcclusion } from '/lib/fly/finish/image/occlusion.js';
import { Quad } from '/lib/fly/finish/image/quad.js';
import { installImageRenderer } from '/lib/fly/finish/image/shader-gate.js';
import { applySkylight, expose, picture } from '/lib/fly/finish/image/skylight.js';
import { beginView, flyView, jitterOff, jitterOn } from '/lib/fly/finish/image/view.js';
import { createSunMaps } from '/lib/fly/finish/light/sun.js';
import { linked } from '/lib/fly/finish/pace/when-linked.js';
import { lookShadowKeyGain } from '/lib/fly/look-shadow.js';

const DEG = Math.PI / 180, errors = [], anchor = { x: 0, z: 0 }, V = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) });
const gl = new WebGLRenderer({ antialias: false, reversedDepthBuffer: true, powerPreference: 'default' });
gl.debug.onShaderError = (ctx, program, vs, fs) => { const why = [ctx.getProgramInfoLog(program), ctx.getShaderInfoLog(vs), ctx.getShaderInfoLog(fs)].join('\n'); const at = /ERROR: 0:(\d+)/.exec(ctx.getShaderInfoLog(fs) || ''), text = at && ctx.getShaderSource(fs).split('\n'); errors.push(`${why}\n${at ? text.slice(Math.max(0, at[1] - 4), +at[1] + 2).join('\n') : ''}`.slice(0, 3500)); };
installImageRenderer(gl); gl.shadowMap.enabled = true;
const camera = new PerspectiveCamera(30, 16 / 9, 0.12, 6000), scene = new Scene(), env = createCinemaEnvironment(), runtime = { origin: { anchor }, sky: {}, flight: {}, cinemaEnvironment: env };
scene.matrixWorldAutoUpdate = true; camera._reversedDepth = true;
const maps = createSunMaps(gl), occlusion = createOcclusion(true), display = createDisplay();

// ---- the sky: as much light as the game says it gives, paler at the horizon, warmer round the sun; bare trees and roofs stand all round
const SKY = /* glsl */ `
uniform sampler2D uTrees; uniform vec3 uSun, uBeam, uEven, uSide, uDown; uniform float uGrey;
vec3 skyBare(vec3 d) {
  float up = max(d.y, 0.), c = max(dot(d, uSun), 0.), h = pow(1. - up, 3.2);
  vec3 clear = mix(vec3(.58, .72, .94), vec3(1.28, 1.40, 1.38), h) + vec3(1.1, .95, .7) * (.55 * pow(c, 5.) + 1.6 * pow(c, 48.)) * (1. - .6 * up);
  return mix(clear, vec3((1. + 2. * up) / 2.333), uGrey) * uEven;
}
vec3 skyOf(vec3 d) {
  if (d.y < -.035) return uDown / 3.14159;
  vec3 col = skyBare(d); float az = atan(d.x, d.z) / 6.2831853 + .5, el = asin(clamp(d.y, -1., 1.)) * 57.29578;
  vec4 t = textureLod(uTrees, vec2(az, clamp((el + 2.) / 26., 0.002, .998)), 0.); t.a *= step(el, 23.5);
  vec2 away = -normalize(d.xz); float lit = max(dot(away, normalize(uSun.xz + 1e-5)), 0.) * sqrt(max(0., 1. - uSun.y * uSun.y));
  return mix(col, t.rgb * (uSide + uBeam * lit * .55) / 3.14159, t.a);
}`;
const skyU = { uTrees: { value: null }, uSun: V(0, 1), uBeam: V(), uEven: V(1, 1, 1), uSide: V(), uDown: V(), uGrey: { value: 0 } };
const sky = new Quad('stand-sky', `${SKY}
uniform vec3 uX, uY, uZ, uDisc; uniform vec2 uLens;
void main() { vec2 p = (vUv * 2. - 1.) * uLens; vec3 d = normalize(p.x * uX + p.y * uY - uZ); vec3 c = skyOf(d); oColor = vec4(c + uDisc * smoothstep(.0050, .0044, acos(min(dot(d, uSun), 1.))) * step(0., d.y), 1.); }`, { ...skyU, uX: V(), uY: V(), uZ: V(), uDisc: V(), uLens: { value: { x: 1, y: 1 } } });
const round = new Quad('stand-round', `${SKY}void main() { float az = (vUv.x - .5) * 6.2831853, el = (vUv.y - .5) * 3.14159265; oColor = vec4(skyOf(vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el))), 1.); }`, skyU);
const surround = new Scene(); surround.add(new Mesh(new BoxGeometry(20, 20, 20), new ShaderMaterial({ side: BackSide, uniforms: skyU, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vD;\n${SKY}\nvoid main() { gl_FragColor = vec4(skyOf(normalize(vD)), 1.); }` })));

/** A wood in December as a strip of sky, -2 to 24 degrees high, all round, tree behind tree; on the side of the street the roofs of neighbours. */
function trees() {
  const W = 8192, H = 832, c = document.createElement('canvas'), x = c.getContext('2d'), py = H / 26, foot = H - 2 * py; c.width = W; c.height = H; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const limb = (a, b, turn, long, wide, depth) => { const u = a + Math.sin(turn) * long, v = b - Math.cos(turn) * long; x.lineWidth = Math.max(0.5, wide); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + u) / 2 + (r() - 0.5) * long * 0.16, (b + v) / 2, u, v); x.stroke(); if (depth) for (let i = 0, n = 2 + (r() > 0.55 ? 1 : 0); i < n; i++) limb(u, v, turn * 0.8 + (r() - 0.5) * 1.25, long * (0.62 + 0.24 * r()), wide * (0.55 + 0.12 * r()), depth - 1); };
  for (const [n, tall, wide, ink] of [[260, 1.15, 1.7, [150, 138, 130]], [170, 1.55, 2.6, [122, 108, 98]], [90, 2.1, 4.2, [96, 82, 72]], [34, 2.8, 7, [74, 62, 54]]]) for (let i = 0; i < n; i++) {
    const at = ((i + r() * 0.9) / n) * W, k = 0.86 + 0.28 * r(), [R, G, B] = ink.map((v) => (v * k) | 0);
    if (r() < 0.12) { const h = tall * py * (3.2 + 2.2 * r()), w = h * 0.19; for (let q = 0; q < 520; q++) { const z = r() ** 0.8, y = foot + py - h * z, l = w * (1 - z) * (0.4 + 0.6 * r()) * (r() < 0.5 ? -1 : 1); x.strokeStyle = `rgb(${(R * 0.42 + 14 * r()) | 0},${(G * 0.55 + 18 * r()) | 0},${(B * 0.40 + 10 * r()) | 0})`; x.lineWidth = 1.6; x.beginPath(); x.moveTo(at, y); x.quadraticCurveTo(at + l * 0.6, y + 3, at + l, y + 5 + 5 * r()); x.stroke(); } continue; }
    x.strokeStyle = `rgb(${R},${G},${B})`; limb(at, foot + py, (r() - 0.5) * 0.14, tall * py * (0.9 + 0.5 * r()), wide, 7);
  }
  // Across the street, where the house looks to (+z is the middle of the strip): two roofs and their walls, seen only in the panes.
  for (const [at, w, h] of [[W / 2 - 520, 560, 7.5], [W / 2 + 330, 640, 8.5]]) { x.fillStyle = 'rgb(168,158,140)'; x.fillRect(at, foot - h * 0.62 * py, w, h * 0.62 * py + py); x.fillStyle = 'rgb(92,86,80)'; x.beginPath(); x.moveTo(at - 14, foot - h * 0.6 * py); x.lineTo(at + w * 0.25, foot - h * py); x.lineTo(at + w * 0.75, foot - h * py); x.lineTo(at + w + 14, foot - h * 0.6 * py); x.fill(); x.fillStyle = 'rgb(46,48,52)'; for (let i = 0; i < 5; i++) for (const y of [0.14, 0.42]) x.fillRect(at + 36 + i * (w - 80) / 4.6, foot - h * (y + 0.17) * py, 44, h * 0.15 * py); }
  x.clearRect(0, 0, W, py); const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.flipY = true; t.anisotropy = 4; return t;
}
skyU.uTrees.value = trees(); skyU.uTrees.value.colorSpace = 'srgb';

const pmrem = new PMREMGenerator(gl);
/** sun: { el, side }: height and bearing of the sun, degrees; side from the way the house looks, to the right of who looks at it. */
function light({ el = 48, side = -40 }, overcast) {
  env.night = 0; evaluateCinemaEnvironment(env, { sinEl: Math.sin(el * DEG), az: -side * DEG }, { overcastT: overcast }, { enabled: true });
  env.sun *= 1 - 0.97 * overcast; applySkylight(env, runtime, 100);
  const a = frameData.amb, U = skyU; U.uSun.value.fromArray(picture.sun.dir); U.uBeam.value.set(frameData.sunE[0], frameData.sunE[1], frameData.sunE[2]); U.uSide.value.set(a[16], a[17], a[18]); U.uDown.value.set(a[4], a[5], a[6]); U.uGrey.value = overcast;
  // The same function as in the shader, added up over the dome: the sky gives level ground exactly what the game's shade takes for it.
  const got = [0, 0, 0], [sx, sy, sz] = picture.sun.dir, N = 48, M = 96, mix = (p, q, t) => p + (q - p) * t; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const y = Math.sqrt((i + 0.5) / N), l = Math.sqrt(1 - y * y), az = ((j + 0.5) / M) * 2 * Math.PI, c = Math.max(0, l * Math.sin(az) * sx + y * sy + l * Math.cos(az) * sz), h = (1 - y) ** 3.2, g = (0.55 * c ** 5 + 1.6 * c ** 48) * (1 - 0.6 * y); [[0.58, 1.28, 1.1], [0.72, 1.4, 0.95], [0.94, 1.38, 0.7]].forEach(([z, w, k], b) => { got[b] += (Math.PI / (N * M)) * mix(mix(z, w, h) + k * g, (1 + 2 * y) / 2.333, overcast); }); }
  U.uEven.value.set(a[0] / got[0], a[1] / got[1], a[2] / got[2]);
  scene.environment?.dispose(); scene.environment = pmrem.fromScene(surround, 0, 0.1, 100, { size: 256 }).texture; scene.environmentIntensity = 1;
  sun.intensity = env.sun * lookShadowKeyGain(); sun.color.fromArray(env.keyColor); sun.position.fromArray(env.keyDir).multiplyScalar(2500); display.sun.disc(picture.sun);
}
const sun = new DirectionalLight(0xffffff, 1); scene.add(sun, sun.target);

// ---- the ground: lawn, walk, kerb and street
const NOISE = 'float gh(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + 1.), f.x), f.y); }';
function patched(col, extra = '') {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  if (turf[0] && col === LAWN) m.defines.TURF = ''; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTurf: { value: turf[0] }, uBlades: { value: turf[1] } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform sampler2D uTurf, uBlades; ${NOISE}`).replace('#include <color_fragment>', `vec2 p = vAt.xz; float px = max(length(fwidth(p)), 1e-4); ${col}`).replace('#include <normal_fragment_maps>', extra); };
  m.customProgramCacheKey = () => `stand|${col}|${extra}`; return m;
}
const turf = await Promise.all(['tone', 'form'].map((k) => new TextureLoader().loadAsync(`/art/finish/doorstep/work/stuff/turf-${k}.png`).then((x) => Object.assign(x, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, flipY: false, anisotropy: 16, colorSpace: k === 'tone' ? 'srgb' : '' }), () => null))); // stuff.py turf; without it the lawn is only noise
const LAWN = `float a = gn(p * .16), b = gn(p * 1.3 + 7.), c = mix(.5, gn(p * 11.), clamp(1.2 - px * 12., 0., 1.)), d = mix(.5, gn(p * vec2(95., 70.)), clamp(1.2 - px * 60., 0., 1.));
vec3 g = mix(vec3(.050, .078, .021), vec3(.115, .128, .046), .35 * a + .3 * b + .35 * c) * (.62 + .76 * d); g = mix(g, vec3(.17, .14, .075), smoothstep(.62, .9, gn(p * 2.3 + 40.) * .6 + .4 * c) * .35);
#ifdef TURF
vec2 q = mat2(.8, .6, -.6, .8) * p * 1.37 + 3.1; float blend = smoothstep(.35, .65, gn(p * .9 + 3.)); vec3 blades = mix(texture2D(uTurf, p).rgb, texture2D(uTurf, q).rgb, blend) * 2.; g = mix(vec3(.060, .078, .027), vec3(.074, .090, .034), .35 * a + .65 * b) * mix(blades, vec3(1.), smoothstep(.008, .05, px)) * (.93 + .14 * c); g = mix(g, vec3(.115, .098, .050), .30 * smoothstep(.58, .85, gn(p * .43 + 11.) * .55 + gn(p * 2.9 + 3.) * .45)); vec2 tilt = mix(texture2D(uBlades, p).rg, texture2D(uBlades, q).rg, blend) * 2. - 1.;
#endif

float z = p.y, walk = step(abs(z - 13.9), .7), kerb = step(abs(z - 17.08), .08) + step(abs(z - 25.6), .08), road = step(17.16, z) * step(z, 25.52);
vec3 con = vec3(.40, .385, .355) * (.82 + .2 * gn(p * 2.1) + .16 * gn(p * 23.)); con *= 1. - .5 * step(abs(fract(p.x / 1.5) - .5), .5 * max(.012, px * .4) / 1.5) * walk;
vec3 tar = vec3(.135, .135, .138) * (.8 + .22 * gn(p * .7) + .3 * d); g = mix(g, con, clamp(walk + kerb, 0., 1.)); g = mix(g, tar, road); diffuseColor.rgb = g;`;
const ground = new Mesh(new PlaneGeometry(600, 600, 60, 60).rotateX(-Math.PI / 2), patched(LAWN, 'float turf = 1. - clamp(walk + kerb + road, 0., 1.);\n#ifdef TURF\nnormal = normalize(normal + turf * (viewMatrix * vec4(tilt.x * .8 * (1. - smoothstep(.006, .03, px)) + .34 * normalize(flyF.sunDir.xz + 1e-4).x, 0., -tilt.y * .8 * (1. - smoothstep(.006, .03, px)) + .34 * normalize(flyF.sunDir.xz + 1e-4).y, 0.)).xyz);\n#else\nnormal = normalize(normal + turf * .55 * (viewMatrix * vec4(gn(p * 60.) - .5, 0., gn(p * 60. + 31.) - .5, 0.)).xyz * clamp(1.3 - px * 40., 0., 1.));\n#endif\n')); ground.name = 'ground'; scene.add(ground);

// ---- today's home: the row of 64 bytes and the program of lib/fly/finish/homes
let homes = null;
async function today(row) {
  const M = '/lib/fly/finish/homes/'; if (!homes) {
    const { createHomeUniforms, createHomeMaterials } = await import(`${M}house-material.js`), { buildHouse } = await import(`${M}house-model.js`), { ROW_W, writeRow } = await import(`${M}row.js`), { HOUSE, HOUSE_PARTS } = await import(`${M}house-shader.js`);
    const data = new Uint32Array(ROW_W * 4), U = createHomeUniforms(), rows = new DataTexture(data, ROW_W, 1, RGBAIntegerFormat, UnsignedIntType); rows.internalFormat = 'RGBA32UI'; rows.minFilter = rows.magFilter = NearestFilter; U.uHomeRows.value = rows;
    const flat = new DataArrayTexture(new Float32Array(6), 1, 1, 6); flat.format = RedFormat; flat.type = FloatType; flat.needsUpdate = true; U.uWfHeights = { value: flat }; U.uWfNowAt = { value: [0, 1, 2].map((i) => new Vector4(0, 0, 1 / 9000, i * 2)) }; U.uWfWasAt = { value: [0, 1, 2].map(() => new Vector4(0, 0, 1, -1)) }; U.uWfGround = { value: new Vector4(1, 1, 1, 0) }; U.uWfReach = { value: new Vector3(3000, 3500, 3900) };
    U.uHomeTile.value[0].set(-100, -100, 200, 1); const list = [];
    for (const [l, parts, how] of [[0, false, HOUSE], [0, true, HOUSE_PARTS]]) { const src = buildHouse(l, parts), g = new InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array([0]), 1)); g.instanceCount = 1; const m = createHomeMaterials(U, { value: new Vector4(0, 200, 2200, 2600) }, how, { value: new Vector4(0, 400, 2200, 2600) }), mesh = new Mesh(g, m.color); mesh.customDepthMaterial = m.depth; mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'homes-near'; scene.add(mesh); list.push(mesh); }
    homes = { data, rows, U, list, writeRow };
  }
  homes.list.forEach((m) => { m.visible = !!row; }); if (!row) return;
  homes.U.uHomeTile.value[0].set(-100 + (row.at?.[0] ?? 0), -100 + (row.at?.[1] ?? 0), 200, 1); homes.writeRow(homes.data, 0, row, 0.5, 0.5); homes.rows.needsUpdate = true;
}

// ---- the house of this pass
let stood = null, kit = null;
async function stand(at) {
  const way = picture.sun.dir.join(); if (stood?.at === at && stood.way === way) return; if (stood) { scene.remove(stood.group); stood.dispose(); stood = null; } if (!at) return;
  kit ??= await (await import('/lib/fly/finish/doorstep/near.js')).openNear(gl); const [file, name] = at.split('#'), url = /^[A-Za-z]:/.test(file) ? `/abs/${file}` : `/${file}`, sheets = (await import(`${url}?${performance.now()}`)).default;
  stood = { at, way, ...kit.build(name ? sheets[name] : sheets, [...env.keyDir]) }; scene.add(stood.group);
}

// ---- its number, as the game writes it on a whole house (doorstep/number.js, numbers/sign-shader.js): for the signs the sheet's zero is the place of the home
let written = null;
async function write(text, at) {
  if (written) written.mesh.visible = false; if (!text || !at) return; const N = '/lib/fly/finish/numbers/', M = '/lib/fly/finish/homes/';
  const { SIGN } = await import(`${N}signs.js`), { MINE, OUT } = await import(`${M}out.js`), { rowsOf } = await import('/lib/fly/finish/doorstep/number.js'), { SIGNS, buildSign, signUniforms } = await import(`${N}sign-shader.js`), { createHomeMaterials } = await import(`${M}house-material.js`);
  if (!written) { const letters = await new TextureLoader().loadAsync('/finish/homes/letters.png'); letters.flipY = false; letters.colorSpace = ''; homes.U.uLetters.value = letters; const own = signUniforms(), m = createHomeMaterials({ ...homes.U, ...own }, { value: new Vector4(0, 320, 2200, 2600) }, SIGNS).color; Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }); const mesh = new Mesh(buildSign(), m); Object.assign(mesh, { frustumCulled: false, receiveShadow: true, renderOrder: 1 }); scene.add(mesh); written = { own, mesh }; }
  const [file, name] = at.split('#'), sheets = (await import(/^[A-Za-z]:/.test(file) ? `/abs/${file}` : `/${file}`)).default, rows = Uint32Array.from(rowsOf(name ? sheets[name] : sheets, text, { u: 0.5, v: 0.5, look: 0 }, 0, 0)); for (let i = 1; i < rows.length; i += SIGN) rows[i] |= MINE << 24;
  const b = new InstancedInterleavedBuffer(rows, SIGN), g = written.mesh.geometry; for (const k of [0, 1]) g.setAttribute(`aSign${k}`, new InterleavedBufferAttribute(b, 4, k * 4)); g.instanceCount = rows.length / SIGN; written.mesh.visible = true; homes.U.uHomeTile.value[0].set(-100, -100, 200, 1); OUT.value[0].set(0, -7, 9, 0);
  const e = camera.matrixWorld.elements, way = Math.atan2(e[4] - 0.25 * e[8], e[6] - 0.25 * e[10]) / (2 * Math.PI); written.own.uSignSide.value.set(way, way, 1); written.own.uSignAsk.value.set(1e4, 0, 0, (camera.projectionMatrix.elements[5] * gl.domElement.height) / 2); written.own.uSignShow.value.set(1, 0, 1, 0);
}

// ---- a picture
const shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthTexture: new DepthTexture(4, 4, FloatType) }), lit = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false }), sum = new WebGLRenderTarget(4, 4, { type: FloatType, depthBuffer: false });
const add = new Quad('stand-add', 'uniform sampler2D uColor;uniform float uK;void main(){vec4 c=texelFetch(uColor,ivec2(gl_FragCoord.xy),0);oColor=vec4(min(c.rgb,vec3(300.))*uK,uK);}', { uColor: { value: null }, uK: { value: 1 } }, { blending: AdditiveBlending, transparent: true, premultipliedAlpha: true });
const wait = async (what, done) => { const t = performance.now(); while (!done()) { if (errors.length || performance.now() - t > 600000) throw Error(errors[0] ?? `${what} took too long`); await new Promise((go) => { setTimeout(go, 50); }); } };
const base64 = (f) => { const b = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const floats = (target, w, h) => { const f = new Float32Array(w * h * 4); gl.readRenderTargetPixels(target, 0, 0, w, h, f); return f; };
const casters = { refresh: () => true, take: () => Object.assign(scene.children.flatMap((o) => (o.isGroup ? o.children : [o])).filter((o) => o.isMesh && o.castShadow && o.visible), { short: false }), put: [], show(meshes) { for (const o of meshes) if (!o.castShadow) { this.put.push(o); o.castShadow = true; } }, release() { for (const o of this.put.splice(0)) o.castShadow = false; } }; // as light/casters.js: what does not throw by itself throws into the map it is asked for

async function take(s) {
  const [w, h] = s.size ?? [1600, 900], n = s.samples ?? 16, t0 = performance.now(), files = {};
  gl.setPixelRatio(1); gl.setSize(w, h, false); for (const t of [shot, lit, sum]) t.setSize(w, h); gl.autoClear = false;
  camera.fov = s.fov ?? 30; camera.aspect = w / h; camera.position.set(...s.eye); camera.up.set(0, 1, 0); camera.lookAt(...s.at); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  light(s.sun ?? {}, s.overcast ?? 0); await today(s.today); await stand(s.today ? null : s.house); await write(s.number, s.today ? null : s.house); if (homes) homes.U.uHomeEye.value.copy(camera.position); if (stood) { const m = Math.max(0.5, Math.hypot(camera.position.x, camera.position.y - 3, camera.position.z + 4) - 9), rows = s.rows ?? h; stood.see(...(s.level !== undefined ? [[0, 0.02, 1][s.level], 1] : [m, (2 * Math.tan((camera.fov * DEG) / 2)) / rows])); stood.group.children[0].material.userData.seen.set(s.seen ?? 1, (s.seen ?? 1) < 1 ? 0.45 : 0); }
  if (stood) console.log(s.house, JSON.stringify(stood.stats));
  const size = { scale: 1, outW: w, outH: h, renderW: w, renderH: h };
  await wait('the passes', () => [sky, round, add, ...occlusion.quads].map((q) => linked(gl, q.scene, q.camera, sum)).every(Boolean) && display.quads.map((q) => linked(gl, q.scene, q.camera, q === display.quads.at(-1) ? null : sum)).every(Boolean));
  await wait('the light at one\'s feet', () => globalThis.stand.light?.ready() ?? true);
  if (s.dump) { const W = 2048, H = 1024, t = new WebGLRenderTarget(W, H, { type: FloatType, depthBuffer: false }); round.render(gl, t); files['sky.f32'] = base64(floats(t, W, H)); t.dispose(); files['light.json'] = btoa(JSON.stringify({ sun: [...frameData.sunE.slice(0, 3)], dir: [...picture.sun.dir], amb: [...frameData.amb], sky: [W, H], eye: s.eye, at: s.at, fov: camera.fov, size: [w, h] })); }
  gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear(true, false, false);
  if (s.through) {
    const f = new Float32Array(Uint8Array.from(atob(s.through), (c) => c.charCodeAt(0)).buffer), t = new DataTexture(f, w, h, RGBAFormat, FloatType); t.needsUpdate = true; beginView(camera, anchor, 0, size, 0); expose(camera, 1, true); flushFrameBlock(); add.uniforms.uColor.value = t; add.uniforms.uK.value = 1; add.render(gl, sum); t.dispose();
  } else for (let i = -1; i < n; i++) { // the first drawing makes the maps and links what is new: it does not count
    beginView(camera, anchor, 0, size, Math.max(0, i)); expose(camera, 1, true);
    if (i < 1) { const d = new Vector3().fromArray(env.keyDir); d.y = Math.max(d.y, 0.0157); maps.order({ scene, camera, anchor, direction: d.normalize(), strength: s.shadow ?? ((s.overcast ?? 0) > 0.8 ? 0 : 1), k: 1, vx: 0, vz: 0, dt: 0, cut: true, low: true, grows: true, heights: () => [-1.5, 14], hero: () => null, wing: () => globalThis.stand.round ?? null, casters }); }
    jitterOn(camera); flushFrameBlock();
    const m = camera.matrixWorld.elements, U = sky.uniforms, p = camera.projectionMatrix.elements; U.uX.value.set(m[0], m[1], m[2]); U.uY.value.set(m[4], m[5], m[6]); U.uZ.value.set(m[8], m[9], m[10]); U.uLens.value = { x: 1 / p[0], y: 1 / p[5] };
    const top = Math.max(...picture.sun.light, 1e-6); U.uDisc.value.fromArray(picture.sun.light).multiplyScalar((s.overcast ?? 0) > 0.5 ? 0 : 900 / top);
    gl.setRenderTarget(shot); gl.clear(true, true, false); sky.render(gl, shot); gl.setRenderTarget(shot); gl.render(scene, camera); jitterOff(camera);
    (globalThis.stand.light ?? occlusion).render(gl, { color: shot.texture, depthTexture: shot.depthTexture, target: lit, projection: camera.projectionMatrix, anchor });
    add.uniforms.uColor.value = s.plain ? shot.texture : lit.texture; add.uniforms.uK.value = 1 / n; if (i >= 0) add.render(gl, sum); gl.getContext().finish(); if (errors.length) throw Error(errors[0]); await new Promise((go) => { setTimeout(go, 0); });
  }
  if (errors.length) throw Error(errors[0]);
  if (s.raw) files.f32 = base64(floats(sum, w, h));
  flyView.cut = true; display.render(gl, sum, env); gl.setRenderTarget(null);
  const url = gl.domElement.toDataURL(s.jpg ? 'image/jpeg' : 'image/png', 0.95); files[s.jpg ? 'jpg' : 'png'] = url.slice(url.indexOf(',') + 1);
  return { files, said: `${((performance.now() - t0) / 1000).toFixed(1)} s, exposure ${picture.exposure.toFixed(2)}, ${gl.info.render.triangles} triangles in the last draw, error ${gl.getContext().getError()}` };
}
globalThis.stand = { take, errors, gl, scene, frameData, maps, env };
