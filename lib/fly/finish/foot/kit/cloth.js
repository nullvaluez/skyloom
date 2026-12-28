import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, GLSL3, Matrix4, Mesh, OrthographicCamera, RGBAFormat, RawShaderMaterial, Scene, Vector3 } from 'three';
import { asPicture, linked } from '../../pace/when-linked.js';
import { DEPTH, FRAGMENT, LINES, VERTEX } from './cloth-glsl.js';
import { flat } from './crinkle.js';
import { NYLON } from './dyes.js';
import { POINTS, createPose } from './pose.js';

/** The wing on the card. Its three programs are there at once and link while its files are still on their way; fill() hangs mesh, films and wrinkles on them. */
export const camera0 = new OrthographicCamera();
export const sceneOf = (mesh) => { const s = new Scene(); s.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; s.add(mesh); return s; };
const v3 = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) }), five = () => ({ value: Array.from({ length: 5 }, () => new Vector3()) });

export function draw(gl, scene, target) {
  const { autoClear } = gl, old = gl.getRenderTarget();
  gl.autoClear = false; gl.setRenderTarget(target);
  try { gl.render(scene, camera0); } finally { gl.setRenderTarget(old); gl.autoClear = autoClear; }
}

/** The light that falls on whoever hangs under the wing: light.js fills it, wing and body read it. */
export const lit = () => ({
  uToSun: v3(0, 1, 0), uSun: v3(), uUp: v3(0, 1, 0), uFlat: v3(1, 0, 0), uAmb: five(), uFront: v3(), uUnder: v3(), uTint: v3(), uTop: five(), uLow: five(), uLamp: v3(), uLook: v3(0, 1, 0),
  uNylon: { value: [...NYLON.back, ...NYLON.through] }, uPx: { value: 0 }, uOpen: { value: 1 }, uBright: { value: 1 },
});

export function createCloth() {
  const smooth = flat(), u = {
    ...lit(), uNodes: { value: null }, uViewProj: { value: new Matrix4() }, uEye: v3(), uWide: { value: 0 }, uTime: { value: 0 }, uBag: { value: 0.06 }, uLimp: { value: 0 }, uGone: v3(0, 0, 1), uCrinkle: { value: smooth },
  };
  const own = { ...u, uViewProj: { value: new Matrix4() }, uWide: { value: 1e-3 }, uPx: { value: 1e-3 } }; // of the lines: they are drawn at another time, and in the pixels of the screen
  const make = (name, fragmentShader, more, uniforms = u) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, side: DoubleSide, ...more }), mesh = (m) => sceneOf(new Mesh(new BufferGeometry(), m));
  const depth = mesh(make('foot-wing-depth', DEPTH, { colorWrite: false })), color = mesh(make('foot-wing', FRAGMENT)), lines = mesh(make('foot-lines', LINES, { transparent: true, premultipliedAlpha: true, depthWrite: false }, own)), all = [depth, color, lines];
  let geometry = null, threads = null;
  const cloth = {
    u, own, depth, color, lines, pose: null,
    /** Can it be drawn without anybody waiting? */
    linked: (gl) => all.map((s) => linked(gl, s, camera0, asPicture())).every(Boolean),
    fill({ shape, films }, crinkle) {
      geometry = new BufferGeometry(); threads = new BufferGeometry(); cloth.pose = createPose({ films });
      for (const name in shape) if (name !== 'index' && name !== 'lines') for (const g of [geometry, threads]) g.setAttribute(name, g === geometry ? new BufferAttribute(shape[name], 4) : geometry.getAttribute(name));
      geometry.setIndex(new BufferAttribute(shape.index, 1)); threads.setIndex(new BufferAttribute(shape.lines, 1));
      depth.children[0].geometry = color.children[0].geometry = geometry; lines.children[0].geometry = threads;
      u.uNodes.value = new DataTexture(cloth.pose.row, POINTS, 1, RGBAFormat, FloatType); if (crinkle) { u.uCrinkle.value = crinkle; smooth.dispose(); }
    },
    dispose() { geometry?.dispose(); threads?.dispose(); u.uNodes.value?.dispose(); u.uCrinkle.value.dispose(); for (const s of all) s.children[0].material.dispose(); },
  };
  return cloth;
}
