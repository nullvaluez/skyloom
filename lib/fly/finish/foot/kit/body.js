import { BufferAttribute, BufferGeometry, CanvasTexture, DepthTexture, DoubleSide, FloatType, FrontSide, GLSL3, GreaterEqualCompare, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter, NoColorSpace, RawShaderMaterial, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { asPicture, linked } from '../../pace/when-linked.js';
import { BONES, createArms } from './arms.js';
import { DEPTH, FRAGMENT, VERTEX } from './body-glsl.js';
import { camera0, draw, lit, sceneOf } from './cloth.js';

/**
 * One's own body on the card: gloves, sleeves, altimeter, harness, legs and boots. Like the wing its programs are there at once, mesh and paint come after. Where arms and
 * legs are says arms.js; here that becomes bones, and a small picture of the body from the sun, for its own shade.
 */
const SHADE = { size: 2048, wide: 1.28, at: [0, -0.42, -0.14] }; // px; m: half of what that picture holds, and its middle
const DIAL = 1024;

/** The dial as it is painted, once: ticks, numbers, the red of the last two hundred feet; under it a row of figures for the number it tells, beside it the print of the toggles. */
function drawDial(canvas) {
  const c = canvas.getContext('2d'), R = 0.375 * DIAL, turn = (i) => (i / 50) * 2 * Math.PI, at = (a, r) => [R + Math.sin(a) * r * R, R - Math.cos(a) * r * R], font = (px, w = 600) => `${w} ${px}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  c.fillStyle = '#17181a'; c.fillRect(0, 0, DIAL, DIAL);
  c.strokeStyle = '#d8301c'; c.lineWidth = 0.055 * R; c.beginPath(); c.arc(R, R, 0.93 * R, -Math.PI / 2, -Math.PI / 2 + turn(10)); c.stroke();
  c.strokeStyle = c.fillStyle = '#ecece2'; c.lineCap = 'butt';
  for (let i = 0; i < 50; i++) { const big = i % 5 === 0; c.lineWidth = (big ? 0.030 : 0.013) * R; c.beginPath(); c.moveTo(...at(turn(i), big ? 0.79 : 0.86)); c.lineTo(...at(turn(i), 0.955)); c.stroke(); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(0.225 * R, 700);
  for (let i = 0; i < 10; i++) { const [x, y] = at(turn(i * 5), 0.645); c.fillText(String(i), x, y + 0.012 * R); }
  c.font = font(0.075 * R); c.fillText('FEET', R, R - 0.33 * R); c.font = font(0.060 * R); c.fillText('X 100', R, R - 0.245 * R);
  c.fillStyle = '#08090a'; c.beginPath(); c.roundRect?.(R - 0.27 * R, R + 0.225 * R, 0.54 * R, 0.165 * R, 0.025 * R); c.fill();
  c.fillStyle = '#000'; c.fillRect(0, 0.78 * DIAL, DIAL, 0.17 * DIAL); c.fillStyle = '#fff'; c.font = font(0.115 * DIAL, 600); for (let i = 0; i < 10; i++) c.fillText(String(i), (i + 0.5) * 0.09 * DIAL, 0.8675 * DIAL);
  // Beside the dial, along it, what is printed on the toggles (body-glsl.js YELLOW).
  c.fillStyle = '#000'; c.fillRect(0.755 * DIAL, 0, 0.245 * DIAL, 0.75 * DIAL); c.fillStyle = '#fff'; c.save(); c.translate(0.8775 * DIAL, 0.37 * DIAL); c.rotate(Math.PI / 2); c.font = font(0.158 * DIAL, 800); const wide = 0.66 * DIAL / c.measureText('SKYLOOM').width; c.scale(wide, 1.12); c.fillText('SKYLOOM', 0, 0); c.restore();
}

export function createBody({ gl }) {
  const reversed = gl.capabilities.reversedDepthBuffer, arms = createArms(), hang = new Float32Array(BONES * 12), was = new Float32Array(BONES * 12);
  const shade = new WebGLRenderTarget(SHADE.size, SHADE.size, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(SHADE.size, SHADE.size, FloatType) });
  Object.assign(shade.depthTexture, { compareFunction: reversed ? GreaterEqualCompare : LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter });
  const u = {
    ...lit(), uEye: { value: new Vector3() }, uInside: { value: 0 }, uTime: { value: 0 }, uViewProj: { value: new Matrix4() }, uUnit: { value: 5e-5 }, uBones: { value: hang }, uWas: { value: was }, uShut: { value: new Vector4(1, 1, 1, 1) }, uWind: { value: new Vector4(0, 0, 1, 0) }, uTaken: { value: 0 }, uPast: { value: 0 }, uLand: { value: Array.from({ length: 3 }, () => new Vector4()) }, uFloor: { value: new Vector4() }, uRagged: { value: 1 },
    uGone: { value: new Vector3(0, 0, 1) }, uLean: { value: null }, uSkin: { value: null }, uDial: { value: null }, uShade: { value: shade.depthTexture }, uToShade: { value: new Matrix4() }, uShadeOn: { value: new Vector4(0, 1 / SHADE.size, 0, 0) }, uHeight: { value: new Vector4() },
  };
  const sun = { ...u, uViewProj: { value: new Matrix4() } }, make = (name, fragmentShader, more, uniforms = u) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, side: DoubleSide, ...more }), mesh = (m) => sceneOf(new Mesh(new BufferGeometry(), m));
  const depth = mesh(make('foot-body-depth', DEPTH, { colorWrite: false })), color = mesh(make('foot-body', FRAGMENT)), dark = mesh(make('foot-body-shade', DEPTH, { colorWrite: false, side: FrontSide }, sun)), all = [depth, color, dark];
  const x = new Vector3(), y = new Vector3(), z = new Vector3(), bias = new Matrix4();
  let geometry = null;
  /** Twelve numbers a bone, axis by axis, as three rows for the program. */
  const rows = (from, to) => { for (let b = 0; b < BONES; b++) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) to[b * 12 + r * 4 + c] = from[b * 12 + c * 3 + r]; };

  const body = {
    u, arms, depth, color, ready: false,
    linked: () => all.map((s) => linked(gl, s, camera0, asPicture())).every(Boolean),
    /** mesh: what skin.js has unpacked; lean, skin: the two pages of its paint. */
    fill(mesh_, lean, skin) {
      geometry = new BufferGeometry(); const put = (name, n, normalized) => geometry.setAttribute(name, new BufferAttribute(mesh_[name], n, normalized));
      for (const name of ['aPos', 'aWay', 'aWay2']) put(name, 4, false); for (const name of ['aLean', 'aLean2']) put(name, 4, true); put('aUv', 2, true); put('aBone', 4, false);
      geometry.setIndex(new BufferAttribute(mesh_.index, 1)); for (const s of all) s.children[0].geometry = geometry;
      u.uUnit.value = mesh_.unit; u.uLean.value = lean; u.uSkin.value = skin; body.ready = true;
    },
    /** What the altimeter tells: feet over what is under one. */
    tells(feet, night) {
      if (!u.uDial.value && globalThis.document) { const canvas = Object.assign(document.createElement('canvas'), { width: DIAL, height: DIAL }); drawDial(canvas); u.uDial.value = Object.assign(new CanvasTexture(canvas), { flipY: false, colorSpace: NoColorSpace, anisotropy: 8, generateMipmaps: true }); }
      const h = Math.max(0, feet); u.uHeight.value.set((h / 1000) % 1, (h / 10000) % 1, Math.floor(h), night);
    },
    /** s: as arms.js wants it, and wind: where it blows to, body frame, times its force. */
    step(s) {
      const { bent, fist, taken } = arms.step(s);
      rows(arms.now, hang); rows(arms.before, was); u.uShut.value.set(fist[0], fist[1], bent[0], bent[1]); u.uTaken.value = taken || !s.risers ? 1 : 0; u.uTime.value = s.t; u.uPast.value = s.dt;
      const f = Math.hypot(...s.wind); u.uWind.value.set(s.wind[0] / (f || 1), s.wind[1] / (f || 1), s.wind[2] / (f || 1), Math.min(1.4, f));
    },
    /** Where he stands: x, y, z the harness and how it is turned (true metres, east, up, south), soles: feet.js, or null while he stands on nothing. grass: m it is high under each. */
    stands(at, turn, soles, grass, ragged) {
      const [e, s, up] = u.uLand.value, m = bias.makeRotationFromQuaternion(turn).elements, { value: f } = u.uFloor; if (!soles) { f.set(-9, -9, 0, 0); return; }
      const near = (v) => v - 16 * Math.floor(v / 16); // the blades of chance repeat, or the card has no digits left for them
      e.set(m[0], m[4], m[8], near(at.x)); s.set(m[2], m[6], m[10], near(at.z)); up.set(m[1], m[5], m[9], 0); f.set(soles[0].floor - at.y, soles[1].floor - at.y, grass[0], grass[1]); u.uRagged.value = ragged;
    },
    /** Its own shade: seen from the sun, before anything else of it is drawn. on: there is sun to shade. */
    shades(on, count) {
      u.uShadeOn.value.set(on ? 1 : 0, 1 / SHADE.size, 5.588238 * (count % 64), 0); if (!on) return;
      z.copy(u.uToSun.value).normalize(); x.set(0.3, 0, 1).cross(z).normalize(); if (Math.abs(z.y) < 0.2) x.set(0, 1, 0).cross(z).normalize(); y.crossVectors(z, x);
      const w = SHADE.wide, [a, b, c] = SHADE.at, m = sun.uViewProj.value, d = 1 / (4 * w);
      m.set(x.x / w, x.y / w, x.z / w, -(x.x * a + x.y * b + x.z * c) / w, y.x / w, y.y / w, y.z / w, -(y.x * a + y.y * b + y.z * c) / w, z.x * d, z.y * d, z.z * d, -(z.x * a + z.y * b + z.z * c) * d + 0.5, 0, 0, 0, 1); // reversed: 1 toward the sun, 0 behind him
      if (!reversed) { const e = m.elements; for (const i of [2, 6, 10]) e[i] *= -2; e[14] = 1 - 2 * e[14]; }
      u.uToShade.value.multiplyMatrices(reversed ? bias.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1) : bias.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), m);
      const old = gl.getRenderTarget(), { autoClear } = gl; gl.setRenderTarget(shade); gl.autoClear = false; gl.clear(false, true, false); gl.setRenderTarget(old); gl.autoClear = autoClear; draw(gl, dark, shade);
    },
    dispose() { geometry?.dispose(); shade.dispose(); shade.depthTexture.dispose(); u.uDial.value?.dispose(); for (const s of all) s.children[0].material.dispose(); },
  };
  return body;
}
