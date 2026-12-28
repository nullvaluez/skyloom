import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide, GLSL3, Matrix4, Mesh, PlaneGeometry, RawShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { fetchAgain } from '../../fetch-again.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { openTexturePack } from '../../texture-pack.js';
import { camera0, draw, sceneOf } from '../kit/cloth.js';
import { DEPTH, FRAGMENT, PARTS, STUFFS, VEIL, VEIL_VERTEX, VERTEX } from './set-glsl.js';

/** The files of a set (art/finish/foot/exits/bake.py) and the programs all sets are drawn with. The programs are there at once and link while the files are on their way. */
const FROM = '/finish/foot/exits/', DETAIL = '/finish/cockpit/detail/pack.json'; // the close-up surfaces of the cockpits
const v3 = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) }), v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new Vector4(x, y, z, w) }), many = (n) => ({ value: Array.from({ length: n }, () => new Vector4()) });

/** What stands in a file: { info, aPos, aNrm, aLit, index }. Columns and steps, as bake.py wrote them. */
export function unpackSet(bytes) {
  const long = new DataView(bytes).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))), n = info.corners; let at = 4 + long;
  const columns = (Type, k) => { const from = new Type(bytes.slice(at, at + n * k * Type.BYTES_PER_ELEMENT)), out = new Type(n * k); at += n * k * Type.BYTES_PER_ELEMENT; for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) out[i * k + c] = from[c * n + i]; return out; };
  const aPos = columns(Int16Array, 4), aNrm = columns(Int8Array, 4), aLit = columns(Uint8Array, 4); at += -at & 3; const steps = new Int32Array(bytes.slice(at)), index = new (info.wide ? Uint32Array : Uint16Array)(steps.length);
  for (let i = 0, a = 0; i < steps.length; i++) index[i] = a += steps[i];
  return { info, aPos, aNrm, aLit, index };
}
const gunzip = (stream) => new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

export async function loadSet(name) {
  const { info, aPos, aNrm, aLit, index } = unpackSet(await fetchAgain(`${FROM}${name}.bin`, 'arrayBuffer').then((b) => gunzip(new Blob([b]).stream()))), geometry = new BufferGeometry();
  geometry.setAttribute('aPos', new BufferAttribute(aPos, 4)); geometry.setAttribute('aNrm', new BufferAttribute(aNrm, 4)); geometry.setAttribute('aLit', new BufferAttribute(aLit, 4, true)); geometry.setIndex(new BufferAttribute(index, 1));
  return { name, info, geometry, dispose() { geometry.dispose(); } };
}

export function createDrawing({ gl }) {
  const u = {
    uViewProj: { value: new Matrix4() }, uPart: { value: Array.from({ length: PARTS }, () => new Matrix4()) }, uUnit: { value: 1 }, uHull: v4(), uGrow: { value: new Vector2() }, uFlies: { value: new Vector2(-1, 0) }, uEye: v3(), uGone: v3(), uOuter: { value: 0 }, uAway: { value: 0 },
    uHole: v3(), uOut: v3(-1, 0, 0), uTop: v3(0, 1, 0), uWide: v4(1, 1, 0.1, 0.17), uLeaf: { value: new Matrix4() }, uShut: v3(),
    uStuff: many(STUFFS), uKind: many(STUFFS), uWorn: many(STUFFS), uDetailN: { value: null }, uDetailD: { value: null },
    uToSun: v3(0, 1, 0), uSun: v3(), uUp: v3(0, 1, 0), uSky: v3(), uLand: v3(), uRim: v3(), uLamp: v3(), uBack: v3(), uShine: many(6), uOpen: { value: 0 }, uMoves: { value: 0 }, uMist: v4(), uMistLit: v3(), uMistDay: v3(),
  };
  const make = (name, vertexShader, fragmentShader, more) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: u, ...more }), mesh = (m, g = new BufferGeometry()) => sceneOf(new Mesh(g, m));
  const depth = mesh(make('foot-exit-depth', VERTEX, DEPTH, { colorWrite: false, side: FrontSide })), color = mesh(make('foot-exit', VERTEX, FRAGMENT, { side: FrontSide })), veil = mesh(make('foot-exit-mist', VEIL_VERTEX, VEIL, { side: DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: false }), new PlaneGeometry(2, 2));
  const all = [depth, color, veil]; let pack = null, worn = null;
  openTexturePack(DETAIL, gl, { whole: true }).then((p) => p.request().then(() => { pack = p; u.uDetailN.value = p.maps.normal; u.uDetailD.value = p.maps.data; })).catch((error) => console.error('[foot] the surfaces of the way out', error));
  return {
    u, get set() { return worn; },
    /** Can it be drawn without anybody waiting? */
    get ready() { return !!pack && !!worn && all.map((s) => linked(gl, s, camera0, asPicture())).every(Boolean); },
    /** set: what loadSet gave; dyes: colours of this type for some of its stuffs, { name: [r, g, b] }, linear. */
    wear(set, dyes = {}) {
      worn = set; for (const s of [depth, color]) s.children[0].geometry = set.geometry;
      u.uUnit.value = set.info.unit;
      set.info.stuffs.forEach((s, i) => { u.uStuff.value[i].set(...(dyes[s.name] ?? s.rgb), s.rough); u.uKind.value[i].set(s.metal, s.layer, s.bump, s.glow); u.uWorn.value[i].set(...s.worn, s.wear); });
    },
    depth: (target) => draw(gl, depth, target), color: (target) => draw(gl, color, target), veil: (target) => draw(gl, veil, target),
    dispose() { for (const s of all) { s.children[0].material.dispose(); } veil.children[0].geometry.dispose(); pack?.dispose?.(); },
  };
}
