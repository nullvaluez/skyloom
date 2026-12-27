import { BackSide, BufferGeometry, ColorManagement, Matrix3, Matrix4, Material, NoToneMapping, Object3D, REVISION, Vector3 } from 'three';
import { NOT_YET } from './links.js';

/**
 * The short way to a draw call (audit/pace.md, section 3.1).
 *
 * three sets up every draw as if it were the first: some thirty checks, a copy
 * of the material into its uniforms, and every uniform of the program compared,
 * 150 for a ground tile, of which 139 are the same for all tiles. That is 10 to
 * 20 microseconds a draw, 400 times a frame.
 *
 * Here a material three has drawn once is known: its program, which of its
 * uniforms are its own and which it shares with the program's other materials,
 * the vertex array of its geometry. In a pass (one camera into one target in
 * one render call) the first draw of a program sends everything, later ones
 * only what the material has for itself, then the matrices and the call.
 *
 * Same calls, same order, same values and textures at every draw: scripts/finish/verify-pace.mjs
 * runs both ways over a recording context, scripts/finish/pace-audit.js does it in the running
 * game. What this does not know (skins, morphs, lines, sprites, a new texture, a changed
 * version) goes three's way.
 */
const KNOWN = Symbol('pace');
const { onBeforeRender: NO_HOOK, onAfterRender: NO_AFTER, onBeforeShadow: NO_SHADOW_HOOK, onAfterShadow: NO_AFTER_SHADOW } = Object3D.prototype, NO_MATERIAL_HOOK = Material.prototype.onBeforeRender;

// Filled from the scene or the renderer, never from the material: one value for all materials of a program within a pass.
const FROM_SCENE = new Set([
  'ambientLightColor', 'lightProbe', 'directionalLights', 'directionalLightShadows', 'directionalShadowMatrix',
  'spotLights', 'spotLightShadows', 'spotLightMatrix', 'spotLightMap', 'pointLights', 'pointLightShadows', 'pointShadowMatrix',
  'rectAreaLights', 'hemisphereLights', 'ltc_1', 'ltc_2', 'dfgLUT',
]);
const FROM_FOG = new Set(['fogColor', 'fogDensity', 'fogNear', 'fogFar']);
const FROM_ENVIRONMENT = new Set(['envMap', 'envMapIntensity', 'envMapRotation']);
// Bound by three before everything else and never part of a material's list.
const SHADOW_MAPS = ['directionalShadowMap', 'spotShadowMap', 'pointShadowMap'];

const TARGET = {
  0x8b5e: 0x0de1, 0x8b62: 0x0de1, 0x8dca: 0x0de1, 0x8dd2: 0x0de1, 0x8d66: 0x0de1, // 2D
  0x8b5f: 0x806f, 0x8dcb: 0x806f, 0x8dd3: 0x806f, // 3D
  0x8b60: 0x8513, 0x8dcc: 0x8513, 0x8dd4: 0x8513, 0x8dc5: 0x8513, // cube
  0x8dc1: 0x8c1a, 0x8dcf: 0x8c1a, 0x8dd7: 0x8c1a, 0x8dc4: 0x8c1a, // 2D array
};
const TEXTURE0 = 0x84c0, TRIANGLES = 4, NONE = Symbol('not on the card');
const holdsSampler = (u) => (u.seq ? u.seq.some(holdsSampler) : TARGET[u.type] !== undefined);
/** Uniforms and who holds their values, in turns, by kind: a loop over one kind costs a fifth of a call for each. lists: arrays of vectors, sent when their contents have changed. rest: matrices and what is rare, three's own way. */
const newPlan = () => ({ ones: [], twos: [], threes: [], fours: [], lists: [], rest: [], samplers: [] });
const SINGLE = { 0x1406: 'ones', 0x8b50: 'twos', 0x8b51: 'threes', 0x8b52: 'fours' };
/** Arrays of vectors: numbers in one entry, and the call that sends them. */
const LISTS = { 0x8b50: [2, 'uniform2fv'], 0x8b51: [3, 'uniform3fv'], 0x8b52: [4, 'uniform4fv'] };

/** Vertex arrays depend on the set of buffers a geometry has. Note when the set changes, and when a geometry takes buffers with it that others use as well. */
let patched = false;
function watchLayouts() {
  if (patched) return;
  patched = true;
  const P = BufferGeometry.prototype;
  for (const name of ['setAttribute', 'deleteAttribute', 'setIndex', 'dispose']) {
    const original = P[name];
    P[name] = function layoutChanged(...a) { const l = this[KNOWN]; if (l) forgetLayout(l, name === 'dispose'); return original.apply(this, a); };
  }
}
function forgetLayout(l, gone) {
  l.valid = false;
  for (const b of l.buffers) { const users = b[KNOWN]; users.delete(l); if (gone) for (const other of users) other.sent = -1; }
  l.buffers = [];
}
const instancesGone = ({ target }) => { const O = target[KNOWN]; if (O) O.sent = -1; };
const versionsOf = (buffers) => { let n = 0; for (let i = 0; i < buffers.length; i++) n += buffers[i].version; return n; };
/**
 * Is everything of this mesh on the card as it is now? Then three need not look at it before it is drawn (scene.js, listIn). If not, three has to:
 * whoever asks hands it over in this very render, so the next answer counts from here.
 */
export function onTheCard(mesh) {
  const G = mesh.geometry[KNOWN];
  if (G === undefined || !G.valid || mesh.isSkinnedMesh === true) return false;
  let v = versionsOf(G.buffers), known = G.sent === v;
  G.sent = v;
  if (mesh.isInstancedMesh === true) {
    const O = mesh[KNOWN], { instanceMatrix: m, instanceColor: c } = mesh;
    if (O === undefined || O.G !== G || O.matrix !== m || O.color !== c) return false;
    v = m.version + (c === null ? 0 : c.version); known = known && O.sent === v; O.sent = v;
  }
  return known;
}

/* three's WebGLMaterials (r185): the material's fields into its uniforms, for the kinds the game draws most. */
const _m4 = new Matrix4(), _flip = new Matrix3().set(-1, 0, 0, 0, 1, 0, 0, 0, 1);
function transform(map, uniform) { if (map.matrixAutoUpdate === true) map.updateMatrix(); uniform.value.copy(map.matrix); }
function refreshCommon(u, m, mp) {
  u.opacity.value = m.opacity;
  if (m.color) u.diffuse.value.copy(m.color);
  if (m.emissive) u.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
  if (m.map) { u.map.value = m.map; transform(m.map, u.mapTransform); }
  if (m.alphaMap) { u.alphaMap.value = m.alphaMap; transform(m.alphaMap, u.alphaMapTransform); }
  if (m.bumpMap) { u.bumpMap.value = m.bumpMap; transform(m.bumpMap, u.bumpMapTransform); u.bumpScale.value = m.side === BackSide ? -m.bumpScale : m.bumpScale; }
  if (m.normalMap) { u.normalMap.value = m.normalMap; transform(m.normalMap, u.normalMapTransform); u.normalScale.value.copy(m.normalScale); if (m.side === BackSide) u.normalScale.value.negate(); }
  if (m.displacementMap) { u.displacementMap.value = m.displacementMap; transform(m.displacementMap, u.displacementMapTransform); u.displacementScale.value = m.displacementScale; u.displacementBias.value = m.displacementBias; }
  if (m.emissiveMap) { u.emissiveMap.value = m.emissiveMap; transform(m.emissiveMap, u.emissiveMapTransform); }
  if (m.specularMap) { u.specularMap.value = m.specularMap; transform(m.specularMap, u.specularMapTransform); }
  if (m.alphaTest > 0) u.alphaTest.value = m.alphaTest;
  const env = mp.envMap;
  if (env) {
    u.envMap.value = env;
    u.envMapRotation.value.setFromMatrix4(_m4.makeRotationFromEuler(mp.envMapRotation)).transpose();
    if (env.isCubeTexture && env.isRenderTargetTexture === false) u.envMapRotation.value.premultiply(_flip);
    u.reflectivity.value = m.reflectivity; u.ior.value = m.ior; u.refractionRatio.value = m.refractionRatio;
  }
  if (m.lightMap) { u.lightMap.value = m.lightMap; u.lightMapIntensity.value = m.lightMapIntensity; transform(m.lightMap, u.lightMapTransform); }
  if (m.aoMap) { u.aoMap.value = m.aoMap; u.aoMapIntensity.value = m.aoMapIntensity; transform(m.aoMap, u.aoMapTransform); }
}
function refreshStandard(u, m, mp) {
  refreshCommon(u, m, mp);
  u.metalness.value = m.metalness;
  if (m.metalnessMap) { u.metalnessMap.value = m.metalnessMap; transform(m.metalnessMap, u.metalnessMapTransform); }
  u.roughness.value = m.roughness;
  if (m.roughnessMap) { u.roughnessMap.value = m.roughnessMap; transform(m.roughnessMap, u.roughnessMapTransform); }
}
/** Lacquer, glass and sheen: every kind of live aircraft and one's own. What needs a map of its own or the picture behind it (transmission) stays three's. */
function refreshPhysical(u, m, mp) {
  refreshStandard(u, m, mp);
  u.ior.value = m.ior;
  if (m.sheen > 0) { u.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen); u.sheenRoughness.value = m.sheenRoughness; }
  if (m.clearcoat > 0) { u.clearcoat.value = m.clearcoat; u.clearcoatRoughness.value = m.clearcoatRoughness; }
  if (m.dispersion > 0) u.dispersion.value = m.dispersion;
  if (m.iridescence > 0) { u.iridescence.value = m.iridescence; u.iridescenceIOR.value = m.iridescenceIOR; [u.iridescenceThicknessMinimum.value, u.iridescenceThicknessMaximum.value] = m.iridescenceThicknessRange; }
  if (m.anisotropy > 0) u.anisotropyVector.value.set(m.anisotropy * Math.cos(m.anisotropyRotation), m.anisotropy * Math.sin(m.anisotropyRotation));
  u.specularIntensity.value = m.specularIntensity; u.specularColor.value.copy(m.specularColor);
}
const PHYSICAL_MAPS = ['sheenColorMap', 'sheenRoughnessMap', 'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap', 'specularColorMap', 'specularIntensityMap'];
const plainPhysical = (m) => !(m.transmission > 0) && PHYSICAL_MAPS.every((k) => !m[k]);
const refreshNothing = () => {};
/** The copy for this kind of material, or null: then three draws it. */
const refresherOf = (m) => (m.isNodeMaterial ? null : m.isMeshPhysicalMaterial ? (plainPhysical(m) ? refreshPhysical : null) : m.isShaderMaterial ? refreshNothing : m.isMeshStandardMaterial ? refreshStandard
  : m.isMeshLambertMaterial || m.isMeshBasicMaterial || m.isMeshDepthMaterial ? refreshCommon : null);

/** review: whoever is left out of a picture says so in the console. */
export function installSubmit(renderer, review = false) {
  if (REVISION !== '185' || renderer.__flyPace) return renderer.__flyPace ?? null;
  watchLayouts();
  const gl = renderer.getContext(), info = renderer.info.render, direct = renderer.renderBufferDirect;
  const multi = gl.getExtension('WEBGL_multi_draw');
  // Matrices skip the equal-value filter of frame-loop-lean.js, which keeps no copy of single ones.
  const raw = typeof WebGL2RenderingContext === 'undefined' ? gl : WebGL2RenderingContext.prototype;
  const matrix4 = raw.uniformMatrix4fv, matrix3 = raw.uniformMatrix3fv, sixteen = new Float32Array(16), nine = new Float32Array(9), eye = new Vector3();
  let props = renderer.properties, state = renderer.state;
  const stats = { short: 0, long: 0, empty: 0, arms: 0, sends: 0, left: 0, quads: 0, why: {} }, out = new Map(); // out: program -> what is left out of the pictures because of it, since when, and when last
  // touched(): a hook marked paceRange has changed a value that others share after all.
  // patient: the camera of a picture that is drawn again at once. What it sees is left out as long as its program has not linked, and nobody stands still for it.
  // left: how many draws the picture is short of. Whoever draws only once is not patient: he asks before (when-linked.js), or there would be a hole for good.
  const lane = { on: true, quads: true, lists: true, stats, touched: () => { hooks++; }, patient: null, left: 0,
    /** What the last pictures were still short of: a program that never links would keep its thing out of sight for good, and nobody would notice. */
    stillOut() { const now = performance.now(); return [...out.values()].filter((o) => now - o.last < 1000).map((o) => `${o.what} for ${((now - o.from) / 1000).toFixed(0)} s`); } };

  // Which vertex array three believes is bound, and which one is. What others bind for their own buffers three knows nothing of.
  const bindVertexArray = gl.bindVertexArray.bind(gl), deleteVertexArray = gl.deleteVertexArray.bind(gl), activeTexture = gl.activeTexture.bind(gl), bindTexture = gl.bindTexture.bind(gl);
  let threeVAO = null, realVAO = null, threeDraws = false;
  gl.bindVertexArray = (v) => { if (threeDraws) threeVAO = v; realVAO = v; bindVertexArray(v); };
  // It goes with its geometry, its mesh or its program, while a note of it may still stand below or in the lines above.
  gl.deleteVertexArray = (v) => { if (v) v.paceGone = true; if (v === threeVAO) threeVAO = null; if (v === realVAO) realVAO = null; deleteVertexArray(v); };
  // What each texture unit holds, and how often anybody has bound something. known: the same, where three's own record says so too.
  const units = [], known = [];
  let unit = 0, binds = 0, bindsSeen = 0;
  gl.activeTexture = (u) => { unit = u - TEXTURE0; activeTexture(u); };
  gl.bindTexture = (t, x) => { units[unit] = x; known[unit] = undefined; binds++; bindTexture(t, x); };

  // One pass. Its number is never used twice, so a render inside a render starts another one and so does coming back.
  let pass = 0, passCamera = null, passScene = null, passTarget = null, passFrame = -1, passSpace = '', passTone = NoToneMapping, passFog = null, cameraReady = false;
  // Known once three has drawn something lit in this pass.
  let lightsVersion = -1, passEnvironment = null;
  const passShadows = new Map(); // by name: the shadow maps of this pass, in their order
  // A hook of an object may write into a value that others share. Every hook that ran raises this, and then every program sends its shared values again.
  let hooks = 0, hookAfter = false;
  let edition = 0; // of the contents of any array of vectors
  let bound = null; // the program record whose program is bound
  let threeMaterial = null, lastMaterial = null; // the last one three drew, the last one anybody drew

  function beginPass(camera, scene, target) {
    pass++;
    passCamera = camera; passScene = scene; passTarget = target; passFrame = info.frame;
    const xr = target !== null && target.isXRRenderTarget === true;
    passSpace = target === null ? renderer.outputColorSpace : xr ? target.texture.colorSpace : ColorManagement.workingColorSpace;
    passTone = target === null || xr ? renderer.toneMapping : NoToneMapping;
    passFog = scene === null ? null : scene.fog;
    cameraReady = camera.reversedDepth === true || !state.buffers.depth.getReversed();
    lightsVersion = -1; passEnvironment = null; passShadows.clear();
  }

  /** What a texture is on the card: undefined for none at all, NONE when three has to upload it first. */
  function handleOf(t) {
    if (!t) return undefined;
    if (t.isExternalTexture) return t.sourceTexture ?? undefined;
    if (t.isVideoTexture) return NONE;
    const tp = props.get(t);
    if (tp.__webglTexture === undefined) return t.version === 0 && t.isRenderTargetTexture === false ? undefined : NONE;
    return t.isRenderTargetTexture !== true && t.version > 0 && tp.__version !== t.version ? NONE : tp.__webglTexture;
  }

  /** Everything about one material in one program. Made after three has drawn it. */
  function know(material, mp, P) {
    const refresh = refresherOf(material);
    if (refresh === null || !Array.isArray(mp.uniformsList) || material.uniformsGroups?.length > 0) return null;
    return { material, P, program: P.program, list: mp.uniformsList, values: mp.uniforms, refresh, version: -1, token: -1, lit: mp.needsLights === true,
      shared: newPlan(), own: newPlan(), plain: !mp.uniformsList.some((u) => u.seq && holdsSampler(u)),
      color4: false, tangent: false, instancing: false, instancingColor: false, batching: false, surrounded: material.isMeshStandardMaterial === true || material.isMeshLambertMaterial === true, depth: material.isMeshDepthMaterial === true };
  }

  /** Sort its uniforms into shared and own, against everything the program has seen: an id met with two holders is a material's own from then on. */
  function sort(L) {
    const { P, list, values, material } = L;
    for (const u of list) {
      const id = u.id, holder = values[id], first = P.common.get(id);
      if (P.own.has(id)) continue;
      if (first === undefined) { P.common.set(id, holder); continue; }
      if (first === holder || FROM_SCENE.has(id) || (FROM_FOG.has(id) && material.fog === true) || (FROM_ENVIRONMENT.has(id) && L.surrounded)) continue;
      P.own.add(id); P.version++;
    }
    L.version = P.version;
    L.shared = newPlan(); L.own = newPlan();
    for (const u of list) {
      const holder = values[u.id], plan = P.own.has(u.id) ? L.own : L.shared, target = u.seq ? undefined : TARGET[u.type];
      if (target !== undefined) plan.samplers.push(u, holder, target);
      else if (!u.seq && u.size > 0 && LISTS[u.type] !== undefined) plan.lists.push(u, holder, LISTS[u.type]);
      else (u.seq || u.size !== undefined ? plan.rest : plan[SINGLE[u.type]] ?? plan.rest).push(u, holder);
    }
  }

  function recordOf(program) {
    if (program[KNOWN]) return program[KNOWN];
    const map = program.getUniforms().map;
    return (program[KNOWN] = { program, armed: 0, hooks: 0, turns: 0, // turns: how often three has written into its uniforms
       common: new Map(), own: new Set(), version: 0, last: null, projection: map.projectionMatrix, view: map.viewMatrix, position: map.cameraPosition, ortho: map.isOrthographic,
      exposure: map.toneMappingExposure, batched: map.batchingTexture !== undefined || map.batchingIdTexture !== undefined, modelView: map.modelViewMatrix, normal: map.normalMatrix, model: map.modelMatrix, receive: map.receiveShadow, shadows: SHADOW_MAPS.filter((n) => map[n]).map((n) => [n, map[n]]) });
  }

  /** After three has drawn: what it left behind. */
  function learn(material, geometry, object, count) {
    const mp = props.get(material), program = mp.currentProgram;
    bound = null;
    if (!program) return;
    const P = recordOf(program);
    let L = mp[KNOWN];
    if (L === undefined || L === null || L.P !== P || L.list !== mp.uniformsList || L.values !== mp.uniforms) { L = mp[KNOWN] = know(material, mp, P); if (L) sort(L); }
    if (L && L.lit && L.surrounded && lightsVersion < 0 && !material.envMap) {
      lightsVersion = mp.lightsStateVersion; passEnvironment = mp.envMap;
    }
    if (L && L.lit && mp.lightsStateVersion === lightsVersion) for (const [name, u] of P.shadows) if (!passShadows.has(name)) passShadows.set(name, Array.from(u.cache, (n) => units[n]));
    bound = P; bindsSeen = binds;
    P.last = L; P.armed = pass; P.hooks = hooks;
    if (L) {
      if (L.version !== P.version) sort(L);
      L.color4 = mp.vertexAlphas === true; L.tangent = mp.vertexTangents === true; L.instancing = mp.instancing === true; L.instancingColor = mp.instancingColor === true; L.batching = mp.batching === true;
    }
    if (!(count >= 0) || !Number.isFinite(count)) return;
    let G = geometry[KNOWN];
    if (!G || !G.valid || G.index !== geometry.index) {
      const { attributes: a, morphAttributes: m, index } = geometry;
      if (G) forgetLayout(G, false);
      const buffers = Object.values(a).map((x) => (x.isInterleavedBufferAttribute ? x.data : x));
      G = geometry[KNOWN] = { valid: true, index, indexVersion: 0, buffers, sent: -1, type: index ? (index.isGLBufferAttribute ? index.type : index.array instanceof Uint16Array ? 0x1403 : 0x1405) : 0, bytes: index ? (index.isGLBufferAttribute ? index.elementSize : index.array.BYTES_PER_ELEMENT) : 1, // an index that lives on the card only has no array
        color4: !!a.color && a.color.itemSize === 4, tangent: !!a.tangent, morph: !!(m.position || m.normal || m.color), vaos: new Map() };
      for (const b of buffers) (b[KNOWN] ??= new Set()).add(G);
    }
    if (geometry.index !== null) G.indexVersion = geometry.index.version;
    if (!object.isInstancedMesh) { G.vaos.set(P, realVAO); return; }
    const O = object[KNOWN];
    if (O && O.G === G && O.matrix === object.instanceMatrix && O.color === object.instanceColor) O.vaos.set(P, realVAO);
    else { object[KNOWN] = { G, matrix: object.instanceMatrix, color: object.instanceColor, sent: -1, vaos: new Map([[P, realVAO]]) }; object.addEventListener('dispose', instancesGone); }
  }

  /** three draws next: give it back the state it believes in. */
  function leave(material) {
    if (realVAO !== threeVAO) { bindVertexArray(threeVAO); realVAO = threeVAO; }
    // three leaves out the uniforms of the material it drew last. If another one has used the program since, make it look again.
    if (threeMaterial === material && lastMaterial !== material) state.useProgram(null);
    threeMaterial = lastMaterial = material;
    bound = null;
  }

  /** Has code of the object or the material run just before this draw? paceRange: it only changes how much of the geometry is drawn. */
  const hooked = (o, m, shadow) => ((shadow ? o.onBeforeShadow !== NO_SHADOW_HOOK : o.onBeforeRender !== NO_HOOK) && o.userData.paceRange !== true) || m.onBeforeRender !== NO_MATERIAL_HOOK;
  const miss = (why) => { stats.why[why] = (stats.why[why] ?? 0) + 1; return false; };

  /** May this material be drawn in this pass with the program it has? What three asks before every draw. */
  function objection(L, mp, material) {
    if (L.lit && mp.lightsStateVersion !== lightsVersion) return lightsVersion < 0 ? 'first lit one' : 'lights';
    if (L.lit) for (const [name] of L.P.shadows) if (!passShadows.has(name)) return 'first with shadows';
    if (mp.lightProbeGrid || !L.plain) return 'kind';
    if (mp.outputColorSpace !== passSpace || mp.toneMapping !== (material.toneMapped ? passTone : NoToneMapping)) return 'output';
    if (material.fog === true && mp.fog !== passFog) return 'fog';
    if (material.envMap || (L.surrounded && mp.envMap !== passEnvironment)) return 'environment';
    return null;
  }

  /** An array of vectors as the card takes it. A hundred programs hold the same dozen of arrays: each is laid out once a pass, and a new edition of it only where a number differs. */
  function laidOut(v, size, step) {
    let e = v[KNOWN];
    if (e === undefined) { e = { pass: -1, hooks: -1, edition: 0, data: new Float32Array(size * step) }; Object.defineProperty(v, KNOWN, { value: e, writable: true }); }
    if (e.pass === pass && e.hooks === hooks && e.data.length >= size * step) return e;
    e.pass = pass; e.hooks = hooks;
    let { data } = e, changed = e.edition === 0;
    if (data.length < size * step) { data = e.data = new Float32Array(size * step); changed = true; }
    for (let i = 0, n = data.length / step, o = 0; i < n; i++, o += step) {
      const x = v[i], color = x.isColor === true, a = color ? x.r : x.x, b = color ? x.g : x.y;
      if (data[o] !== Math.fround(a) || data[o + 1] !== Math.fround(b)) { data[o] = a; data[o + 1] = b; changed = true; }
      if (step > 2) { const c = color ? x.b : x.z; if (data[o + 2] !== Math.fround(c)) { data[o + 2] = c; changed = true; } if (step > 3 && data[o + 3] !== Math.fround(x.w)) { data[o + 3] = x.w; changed = true; } }
    }
    if (changed) e.edition = ++edition;
    return e;
  }
  /** The values of a plan, each only where it differs from what the program has: three's own test, written out by kind. */
  function send(plan, turns) {
    let list = plan.ones;
    for (let i = 0; i < list.length; i += 2) { const u = list[i], v = list[i + 1].value, { cache } = u; if (cache[0] !== v) { gl.uniform1f(u.addr, v); cache[0] = v; } }
    list = plan.twos;
    for (let i = 0; i < list.length; i += 2) {
      const u = list[i], v = list[i + 1].value, { cache } = u, { x, y } = v;
      if (x === undefined) u.setValue(gl, v); else if (cache[0] !== x || cache[1] !== y) { gl.uniform2f(u.addr, x, y); cache[0] = x; cache[1] = y; }
    }
    list = plan.threes;
    for (let i = 0; i < list.length; i += 2) {
      const u = list[i], v = list[i + 1].value, { cache } = u, color = v.isColor === true, x = color ? v.r : v.x, y = color ? v.g : v.y, z = color ? v.b : v.z;
      if (x === undefined) u.setValue(gl, v); else if (cache[0] !== x || cache[1] !== y || cache[2] !== z) { gl.uniform3f(u.addr, x, y, z); cache[0] = x; cache[1] = y; cache[2] = z; }
    }
    list = plan.fours;
    for (let i = 0; i < list.length; i += 2) {
      const u = list[i], v = list[i + 1].value, { cache } = u, { x, y, z, w } = v;
      if (x === undefined) u.setValue(gl, v); else if (cache[0] !== x || cache[1] !== y || cache[2] !== z || cache[3] !== w) { gl.uniform4f(u.addr, x, y, z, w); cache[0] = x; cache[1] = y; cache[2] = z; cache[3] = w; }
    }
    list = plan.lists;
    for (let i = 0; i < list.length; i += 3) {
      const u = list[i], v = list[i + 1].value, [step, call] = list[i + 2], first = v?.[0];
      if (!lane.lists || !first || (first.x === undefined && first.isColor !== true)) { u.setValue(gl, v); u.paceEdition = -1; continue; } // numbers in a row: three's own way
      const e = laidOut(v, u.size, step);
      if (u.paceEdition === e.edition && u.paceTurns === turns) continue;
      u.paceEdition = e.edition; u.paceTurns = turns;
      gl[call](u.addr, e.data.length === u.size * step ? e.data : e.data.subarray(0, u.size * step));
    }
    list = plan.rest;
    for (let i = 0; i < list.length; i += 2) list[i].setValue(gl, list[i + 1].value);
  }
  /** What stands behind the samplers of a plan. False: three has to upload one of them first. */
  function look({ samplers }) {
    for (let i = 0; i < samplers.length; i += 3) {
      const t = samplers[i + 1].value;
      if (Array.isArray(t)) { for (let j = 0; j < t.length; j++) if (handleOf(t[j]) === NONE) return false; } else if ((samplers[i].paceHandle = handleOf(t)) === NONE) return false;
    }
    return true;
  }
  function attach({ samplers }) {
    for (let i = 0; i < samplers.length; i += 3) {
      const u = samplers[i], { cache } = u, t = samplers[i + 1].value, target = samplers[i + 2];
      if (Array.isArray(t)) for (let j = 0; j < t.length; j++) state.bindTexture(target, handleOf(t[j]), TEXTURE0 + cache[j]);
      else { const slot = cache[0], h = u.paceHandle; if (h === undefined || known[slot] !== h) { state.bindTexture(target, h, TEXTURE0 + slot); known[slot] = h; } }
    }
  }
  /** Straight to the card. The copy three keeps is spoiled, so that it never leaves out an upload because of it. */
  function sendMatrix4(u, m) { const e = m.elements; for (let i = 0; i < 16; i++) sixteen[i] = e[i]; matrix4.call(gl, u.addr, false, sixteen); u.cache[0] = NaN; }
  function sendMatrix3(u, m) { const e = m.elements; for (let i = 0; i < 9; i++) nine[i] = e[i]; matrix3.call(gl, u.addr, false, nine); u.cache[0] = NaN; }

  /** One call for many pieces of a mesh that has their list itself (trees, towers). */
  function drawPieces({ _multiDrawStarts: starts, _multiDrawCounts: counts, _multiDrawCount: n }, G) {
    if (G.index !== null) multi.multiDrawElementsWEBGL(TRIANGLES, counts, 0, G.type, starts, 0, n); else multi.multiDrawArraysWEBGL(TRIANGLES, starts, 0, counts, 0, n);
    let all = 0;
    for (let i = 0; i < n; i++) all += counts[i];
    info.calls++; info.triangles += all / 3;
  }

  /** The short way. False: nothing has been sent, three has to do it. */
  function draw(geometry, material, object, start, count) {
    const mp = props.get(material), L = mp[KNOWN];
    if (L === undefined || L === null) return miss('not known yet');
    if (L.program !== mp.currentProgram || L.list !== mp.uniformsList || L.values !== mp.uniforms || mp.__version !== material.version || material.uniformsNeedUpdate === true || material.wireframe === true) return miss('changed material');
    if (L.token !== pass) { const no = objection(L, mp, material); if (no !== null) return miss(no); L.token = pass; }
    const G = geometry[KNOWN];
    if (G === undefined || !G.valid || G.index !== geometry.index || (G.index !== null && G.index.version !== G.indexVersion)) return miss('new geometry');
    if (G.morph || L.color4 !== (material.vertexColors === true && G.color4) || L.tangent !== (G.tangent && (!!material.normalMap || material.anisotropy > 0))) return miss('layout');
    const { P } = L, instanced = object.isInstancedMesh === true, pieces = object.isBatchedMesh === true;
    let vao;
    if (instanced) {
      const O = object[KNOWN];
      if (!L.instancing || object.morphTexture || L.instancingColor !== (object.instanceColor !== null) || O === undefined || O.G !== G || O.matrix !== object.instanceMatrix || O.color !== object.instanceColor) return miss('instances');
      vao = O.vaos.get(P);
    } else { if (L.instancing || L.batching !== pieces) return miss('instances'); vao = G.vaos.get(P); }
    if (vao === undefined || vao.paceGone === true) return miss('new geometry');
    if (pieces && P.batched) return miss('kind');
    if (L.version !== P.version) sort(L);

    // three sends a material's values when the program or the material is another one than at the last draw, and so do we.
    const arming = P.armed !== pass, turn = arming || bound !== P;
    if (turn || P.last !== L) {
      const all = turn || P.hooks !== hooks || binds !== bindsSeen;
      if (arming && !cameraReady) return miss('new camera');
      const { values } = L;
      if (L.surrounded && passScene !== null && passScene.environment !== null) values.envMapIntensity.value = passScene.environmentIntensity;
      if (passFog && material.fog === true) {
        passFog.color.getRGB(values.fogColor.value, passSpace);
        if (passFog.isFog) { values.fogNear.value = passFog.near; values.fogFar.value = passFog.far; } else if (passFog.isFogExp2) values.fogDensity.value = passFog.density;
      }
      L.refresh(values, material, mp);
      if (!look(L.own) || (all && !look(L.shared))) return miss('new texture');
      if (bound !== P) { state.useProgram(L.program.program); bound = P; }
      if (arming) {
        stats.arms++;
        P.armed = pass;
        if (P.projection !== undefined) P.projection.setValue(gl, passCamera.projectionMatrix);
        if (P.view !== undefined) P.view.setValue(gl, passCamera.matrixWorldInverse);
        if (P.position !== undefined) P.position.setValue(gl, eye.setFromMatrixPosition(passCamera.matrixWorld));
        if (P.ortho !== undefined && !L.depth) P.ortho.setValue(gl, passCamera.isOrthographicCamera === true);
        if (P.exposure !== undefined) P.exposure.setValue(gl, renderer.toneMappingExposure);
      }
      if (arming || P.hooks !== hooks) { stats.sends++; send(L.shared, P.turns); P.hooks = hooks; }
      send(L.own, P.turns);
      attach(L.own); if (all) attach(L.shared);
      if (all && L.lit) for (const [name, { type, cache }] of P.shadows) { const maps = passShadows.get(name); for (let i = 0; i < cache.length; i++) state.bindTexture(TARGET[type], maps[i], TEXTURE0 + cache[i]); }
      bindsSeen = binds;
      P.last = L;
    }
    if (P.receive !== undefined) { P.receive.setValue(gl, object.receiveShadow); mp.receiveShadow = object.receiveShadow; }
    if (P.modelView !== undefined) sendMatrix4(P.modelView, object.modelViewMatrix);
    if (P.normal !== undefined) sendMatrix3(P.normal, object.normalMatrix);
    if (P.model !== undefined) sendMatrix4(P.model, object.matrixWorld);
    state.setMaterial(material, object.matrixWorld.determinantAffine() < 0);
    if (realVAO !== vao) { bindVertexArray(vao); realVAO = vao; }

    if (pieces) { drawPieces(object, G); return true; }
    let instances = 1;
    const many = instanced || geometry.isInstancedBufferGeometry === true;
    if (instanced) instances = object.count;
    else if (many) instances = Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity);
    if (G.index !== null) { if (many) gl.drawElementsInstanced(TRIANGLES, count, G.type, start * G.bytes, instances); else gl.drawElements(TRIANGLES, count, G.type, start * G.bytes); } else if (many) gl.drawArraysInstanced(TRIANGLES, start, count, instances); else gl.drawArrays(TRIANGLES, start, count);
    info.calls++;
    info.triangles += instances * (count / 3);
    return true;
  }

  /**
   * A scene of nothing but one full-screen triangle (finish/image/quad.js and its like, some forty a picture): no lists, no lights, no culling, only its draw.
   * False: three has to do it, and nothing has happened yet.
   */
  lane.quad = function quad(camera, scene, object) {
    const { geometry, material } = object, target = renderer.getRenderTarget(), { index, drawRange } = geometry;
    if (!lane.on || !lane.quads || renderer.autoClear || (target !== null && (target.samples > 0 || target.texture.generateMipmaps === true || target.isXRRenderTarget === true))) return false;
    const count = Math.min(drawRange.count, index !== null ? index.count : geometry.attributes.position.count);
    info.frame++; // a render of its own, as three counts them
    if (renderer.info.autoReset) renderer.info.reset();
    beginPass(camera, scene, target);
    object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld); object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
    if (!draw(geometry, material, object, drawRange.start, count)) return false;
    lastMaterial = material; stats.short++; stats.quads++; hookAfter = false;
    return true;
  };

  /** three's own way. False: left out. */
  function long(camera, scene, geometry, material, object, group) {
    const links = renderer.__flyLinks, patient = lane.patient === camera && !!links;
    threeDraws = true;
    if (patient) links.patient = true;
    try { direct.call(renderer, camera, scene, geometry, material, object, group); return true; } catch (e) {
      if (e !== NOT_YET) throw e;
      lane.left++; stats.left++;
      const { program } = props.get(material).currentProgram, now = performance.now(), known = out.get(program);
      if (known) known.last = now; else {
        out.set(program, { what: `${material.name || material.type} of ${object.name || object.type}`, from: now, last: now });
        if (review) console.info(`held: nobody, ${out.get(program).what} is left out until its program has linked, from ${(now / 1000).toFixed(1)} s on`);
      }
      return false;
    } finally { threeDraws = false; if (patient) links.patient = false; const P = props.get(material).currentProgram?.[KNOWN]; if (P) P.turns++; }
  }

  renderer.renderBufferDirect = function paceDirect(camera, scene, geometry, material, object, group) {
    if (!lane.on || object.isMesh !== true || (object.isBatchedMesh === true && (multi === null || object._matricesTexture !== null || object._colorsTexture !== null)) || object.isSkinnedMesh || renderer.localClippingEnabled || renderer.clippingPlanes.length) {
      leave(material);
      long(camera, scene, geometry, material, object, group);
      return;
    }
    const target = renderer.getRenderTarget(), from = scene !== null && scene.isScene === true ? scene : null;
    if (camera !== passCamera || info.frame !== passFrame || target !== passTarget || from !== passScene) beginPass(camera, from, target);
    if (hookAfter || hooked(object, material, from === null)) hooks++;
    hookAfter = (from === null ? object.onAfterShadow !== NO_AFTER_SHADOW : object.onAfterRender !== NO_AFTER) && object.userData.paceRange !== true;
    // As three has it. A geometry need not have a position: then its draw range alone says how much there is.
    const { drawRange, index } = geometry, { position } = geometry.attributes;
    let start = drawRange.start, end = drawRange.start + drawRange.count;
    if (group) { start = Math.max(start, group.start); end = Math.min(end, group.start + group.count); }
    if (index !== null) { start = Math.max(start, 0); end = Math.min(end, index.count); } else if (position) { start = Math.max(start, 0); end = Math.min(end, position.count); }
    const count = end - start;
    // Nothing to draw. three would set up everything, even make its program and wait for it, and then ask the card for no triangles.
    const nothing = object.isBatchedMesh === true ? object._multiDrawCount === 0 || count < 0 : count <= 0 || (object.isInstancedMesh && object.count === 0) || (geometry.isInstancedBufferGeometry && geometry.instanceCount === 0);
    if (nothing || (count === Infinity && props.get(material).currentProgram)) { stats.empty++; return; }
    if (draw(geometry, material, object, start, count)) { lastMaterial = material; stats.short++; return; }
    leave(material);
    stats.long++;
    if (long(camera, scene, geometry, material, object, group)) learn(material, geometry, object, count);
  };

  gl.canvas?.addEventListener?.('webglcontextrestored', () => { props = renderer.properties; state = renderer.state; bound = threeVAO = realVAO = threeMaterial = lastMaterial = null; units.length = known.length = 0; pass++; passFrame = -1; });
  renderer.__flyPace = lane;
  return lane;
}
