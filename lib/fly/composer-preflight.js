import { BackSide, ColorManagement, DoubleSide, FrontSide, Mesh, MeshDepthMaterial, Object3D, OrthographicCamera, REVISION, Scene, VSMShadowMap } from 'three';
import { Pass } from 'postprocessing';
import { ultraActive, ultraLive, ultraPaths } from './ultra-cpu.js';
import { sceneIndex } from './finish/pace/scene.js';
import { SUN_MAPS_ON } from './finish/light/gate.js';
import { behindCurtain } from './one-reveal-state.js';
import { quiet } from './finish/arrival/client.js';
import { stagedTerrain } from './staged-terrain.js';

// Live traffic and airports kilometres away have answers of their own at the curtain (finish/pace/arrivals.js) and come and go all flight long:
// a light aircraft's program at a field behind the player's back held Powell for five seconds.
const answersItself = (object, camera) => {
  for (let o = object; o; o = o.parent) {
    if (/^(?:live-aircraft|parked-fleet|traffic)/.test(o.name)) return true;
    if (/^airport-/.test(o.name)) { const p = o.matrixWorld.elements, e = camera.matrixWorld.elements; return Math.hypot(p[12] - e[12], p[14] - e[14]) > 5000; }
  }
  return false;
};
const renderable = object => object.isMesh || object.isPoints || object.isLine || object.isSprite;
// The preflight already indexes all renderables, including hidden objects
// and every child of a subtree inserted by the streamer. Reuse its live
// membership before the shadow and reflection passes. Material replacement
// in-place stays observable, even when no scene event fired.
const sceneRenderables = new WeakMap();
// Only topology is cached. Lights, material slots, layers, visibility and
// shadow-map readiness may all change without a child event. Preserve DFS
// order even when an earlier branch gains a child after the initial build.
const sceneOrder = new WeakMap();
export function orderedSceneNodes(scene) {
  const index = sceneOrder.get(scene);
  if (!index || !ultraLive || !ultraActive.scene) return null;
  if (index.dirty) {
    index.nodes.length = 0;
    scene.traverse(index.append);
    index.dirty = false;
    index.rebuilds++;
  }
  index.reads++;
  return index.nodes;
}

export function registerSceneMaterials(scene, visit) {
  const index = sceneIndex(scene);
  if (index) return index.eachNewMaterial(visit);
  const nodes = orderedSceneNodes(scene);
  if (!nodes) return scene.traverse(visit);
  for (let i = 0; i < nodes.length; i++) {
    const object = nodes[i];
    if (object.material) visit(object);
  }
}

export function visitRenderables(scene, visit) {
  const records = sceneRenderables.get(scene);
  if (!records) { scene.traverse(visit); return; }
  for (const object of records.keys()) visit(object);
}
const sides = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };
const emptyAttributes = Object.freeze({});
// Only the title's visibility switch is transparent to program preparation.
// Leave the actual meshes hidden and respect hidden children (gear, plumes).
function effectivelyVisible(object, preparingLaunch = false) {
  for (let at = object; at; at = at.parent) {
    if (!at.visible && !(preparingLaunch && at.userData.warmForLaunch)) return false;
  }
  return true;
}
/** The compiler takes programs in the order they are asked for. First what makes the picture: the ground, then the aircraft, then the rest of what one sees. */
const ground = object => { const m = object.material, one = Array.isArray(m) ? m[0] : m; return !!one?.userData?.__r25Ground || object.parent?.isTile === true; };
const rank = object => (ground(object) ? 0 : /^hero/.test(object.name) ? 1 : 2);
/** It stands in the scene and has nothing to draw yet: no ships in sight, no landmark near. Whoever finds out only as he is drawn has a hook. */
const NO_HOOK = Object3D.prototype.onBeforeRender;
const idle = object => { const g = object.geometry; return !!g && object.onBeforeRender === NO_HOOK && !object.isBatchedMesh &&
  (object.isInstancedMesh ? object.count === 0 : g.isInstancedBufferGeometry === true ? g.instanceCount === 0 : g.drawRange.count === 0 || g.attributes.position?.count === 0); };
/** The aircraft that stands in the hall is not the one that flies. */
const exhibited = object => { for (let o = object.parent; o; o = o.parent) if (o.name === 'hall') return true; return false; };
const LATER_MS = 3; // a picture, for what is asked for once the curtain is up
const visibleMaterial = material => {
  if (!Array.isArray(material)) return !!material?.visible;
  for (const entry of material) if (entry?.visible) return true;
  return false;
};

// Turning each streamed mesh into a prototype changes its shape for the
// rest of its life, including projectObject, matrix and cascade traversals.
// r185 compile() visits the holder, reads the material captured for this
// batch and forwards these live fields to WebGLPrograms.getParameters().
// No copied geometry, parent edits, draws or change in readiness timing.
class CompileView {
  constructor(source, material) {
    this.source = source;
    this.material = material;
    this.children = [];
  }
  get geometry() { return this.source.geometry; }
  get isMesh() { return this.source.isMesh; }
  get isLine() { return this.source.isLine; }
  get isSprite() { return this.source.isSprite; }
  get isPoints() { return this.source.isPoints; }
  get isSkinnedMesh() { return this.source.isSkinnedMesh; }
  get isInstancedMesh() { return this.source.isInstancedMesh; }
  get instanceColor() { return this.source.instanceColor; }
  get morphTexture() { return this.source.morphTexture; }
  get isBatchedMesh() { return this.source.isBatchedMesh; }
  get _colorsTexture() { return this.source._colorsTexture; }
}

export function compileView(object, material = object.material) {
  // Node builders may read arbitrary application fields. Keep their full
  // prototype path, as well as any unusual light/renderable hybrid.
  if (ultraLive && ultraActive.preflight && REVISION === '185' && !object.isLight &&
      !(Array.isArray(material) ? material.some(m => m?.isNodeMaterial) : material?.isNodeMaterial)) {
    return new CompileView(object, material);
  }
  const result = Object.create(object);
  result.material = material; result.children = [];
  return result;
}

/** r185 WebGLShadowMap.getDepthMaterial's directional-light parameters.
 * The retained twin only owns its material, never geometry or map textures. */
export function shadowWarmMaterial(object, source, shadowType) {
  const original = object.customDepthMaterial;
  const material = original ? original.clone() : new MeshDepthMaterial();
  if (original) {
    // Material.copy deliberately omits these; custom bend/quantized depth
    // hooks must have the exact same cache key and uniforms as the caster.
    material.onBeforeCompile = original.onBeforeCompile;
    material.customProgramCacheKey = original.customProgramCacheKey;
  }
  material.visible = source.visible; material.wireframe = source.wireframe;
  material.side = source.shadowSide !== null ? source.shadowSide : shadowType === VSMShadowMap ? source.side : sides[source.side];
  material.alphaMap = source.alphaMap;
  material.alphaTest = source.alphaToCoverage === true ? .5 : source.alphaTest;
  material.map = source.map;
  material.clipShadows = source.clipShadows; material.clippingPlanes = source.clippingPlanes; material.clipIntersection = source.clipIntersection;
  material.displacementMap = source.displacementMap; material.displacementScale = source.displacementScale; material.displacementBias = source.displacementBias;
  material.wireframeLinewidth = source.wireframeLinewidth; material.linewidth = source.linewidth;
  return material;
}

function sameLayout(saved, object) {
  if (!saved) return false;
  const g = object.geometry, a = g?.attributes ?? emptyAttributes, m = g?.morphAttributes ?? emptyAttributes;
  return saved.geometry === g && saved.colorSize === a.color?.itemSize && saved.position === !!a.position &&
    saved.tangent === !!a.tangent && saved.normal === !!a.normal && saved.uv === !!a.uv &&
    saved.uv1 === !!a.uv1 && saved.uv2 === !!a.uv2 && saved.uv3 === !!a.uv3 &&
    saved.morphPosition === (m.position?.length ?? -1) && saved.morphNormal === (m.normal?.length ?? -1) &&
    saved.morphColor === (m.color?.length ?? -1) && saved.instanced === !!object.isInstancedMesh &&
    saved.instanceColor === !!object.instanceColor && saved.morphTexture === !!object.morphTexture &&
    saved.skinned === !!object.isSkinnedMesh && saved.batched === !!object.isBatchedMesh &&
    saved.batchColors === !!object._colorsTexture && saved.receiveShadow === object.receiveShadow &&
    saved.castShadow === object.castShadow && saved.customDepth === object.customDepthMaterial &&
    saved.customDepthVersion === object.customDepthMaterial?.version;
}

/** What can change without a word from one frame to the next. Everything else of a record is compared in turns. */
function sameAtAGlance(record, object) {
  const { layout, versions } = record, { material } = object;
  if (!layout || !versions || layout.geometry !== object.geometry || layout.receiveShadow !== object.receiveShadow || layout.castShadow !== object.castShadow ||
    layout.customDepth !== object.customDepthMaterial || layout.instanceColor !== !!object.instanceColor || layout.customDepthVersion !== object.customDepthMaterial?.version) return false;
  if (!Array.isArray(material)) { const v = versions[0]; return versions.length === 1 && v.material === material && v.version === material.version && v.visible === material.visible; }
  if (versions.length !== material.length) return false;
  for (let i = 0; i < material.length; i++) if (versions[i].material !== material[i] || versions[i].version !== material[i].version || versions[i].visible !== material[i].visible) return false;
  return true;
}
const TURNS = 16;
/** What the programs of the whole world depend on, in the order of the key in prepare(). */
const KEY_PARTS = ['environment', 'its mapping', 'its size', 'fog', 'its kind', 'lights (id:visible:shadow:layers:map)', 'layers', 'shadow maps', 'their kind', 'tone', 'canvas colours', 'picture colours'];

function snapshotLayout(object) {
  const g = object.geometry, a = g?.attributes ?? emptyAttributes, m = g?.morphAttributes ?? emptyAttributes;
  return { geometry: g, colorSize: a.color?.itemSize, position: !!a.position, tangent: !!a.tangent, normal: !!a.normal,
    uv: !!a.uv, uv1: !!a.uv1, uv2: !!a.uv2, uv3: !!a.uv3, morphPosition: m.position?.length ?? -1,
    morphNormal: m.normal?.length ?? -1, morphColor: m.color?.length ?? -1, instanced: !!object.isInstancedMesh,
    instanceColor: !!object.instanceColor, morphTexture: !!object.morphTexture, skinned: !!object.isSkinnedMesh,
    batched: !!object.isBatchedMesh, batchColors: !!object._colorsTexture, receiveShadow: object.receiveShadow,
    castShadow: object.castShadow, customDepth: object.customDepthMaterial, customDepthVersion: object.customDepthMaterial?.version };
}

function sameMaterial(saved, m) {
  return saved?.material === m && saved.version === m.version && saved.side === m.side && saved.shadowSide === m.shadowSide &&
    saved.alphaTest === m.alphaTest && saved.alphaToCoverage === m.alphaToCoverage && saved.map === m.map &&
    saved.alphaMap === m.alphaMap && saved.displacementMap === m.displacementMap &&
    saved.displacementScale === m.displacementScale && saved.displacementBias === m.displacementBias &&
    saved.visible === m.visible && saved.wireframe === m.wireframe && saved.transparent === m.transparent &&
    saved.forceSinglePass === m.forceSinglePass;
}

function sameMaterials(saved, material) {
  if (!saved) return false;
  if (!Array.isArray(material)) return saved.length === (material ? 1 : 0) && (!material || sameMaterial(saved[0], material));
  if (saved.length !== material.length) return false;
  for (let i = 0; i < material.length; i++) if (!sameMaterial(saved[i], material[i])) return false;
  return true;
}

function snapshotMaterials(material) {
  const materials = Array.isArray(material) ? material : material ? [material] : [];
  return materials.map(m => ({ material: m, version: m.version, key: m.customProgramCacheKey(), side: m.side, shadowSide: m.shadowSide,
    alphaTest: m.alphaTest, alphaToCoverage: m.alphaToCoverage, map: m.map, alphaMap: m.alphaMap,
    displacementMap: m.displacementMap, displacementScale: m.displacementScale, displacementBias: m.displacementBias,
    visible: m.visible, wireframe: m.wireframe, transparent: m.transparent, forceSinglePass: m.forceSinglePass }));
}

function fullscreenPasses(composer, emptyScene, quadCamera) {
  const out = [], seen = new Set();
  const outputTarget = (pass, nested) => !nested && pass.renderToScreen ? null : composer.inputBuffer;
  const swappedMaterial = (pass, field, target) => {
    // Pass lazily creates its screen on the first material assignment. Use
    // the library's exact shared geometry without changing the live screen.
    const object = new Mesh(Pass.fullscreenGeometry, null);
    out.push({ pass, materialFor: () => pass[field], objectFor: () => object, targetFor: target,
      scene: pass.scene, camera: pass.camera });
  };
  const visit = (pass, nested = false, depth = 0) => {
    if (!pass || seen.has(pass) || depth > 3) return;
    seen.add(pass);
    // Clouds own their changing fullscreen batch and pass through while it
    // links. Warming their inactive Classic quad here creates an unused key.
    if (pass.programWarm) return;
    if (pass.effectShaderQuad?._mesh) {
      // N8AO renders bare FullScreenTriangle meshes, using its own empty
      // scene/light state and 2-component position geometry. Its accumulation
      // draw runs even when temporal accumulation is disabled in settings.
      const quad = (field, target) => out.push({ pass, materialFor: () => pass[field]?.material,
        objectFor: () => pass[field]?._mesh, targetFor: target, scene: emptyScene, camera: quadCamera });
      quad('depthDownsampleQuad', () => pass.depthDownsampleTarget);
      quad('effectShaderQuad', () => pass.writeTargetInternal);
      quad('poissonBlurQuad', () => pass.writeTargetInternal);
      quad('accumulationQuad', () => pass.accumulationRenderTarget);
      quad('effectCompositerQuad', () => pass.outputTargetInternal);
      quad('copyQuad', () => outputTarget(pass, nested));
    } else if (pass.downsamplingMaterial && pass.upsamplingMaterial) {
      swappedMaterial(pass, 'downsamplingMaterial', () => pass.downsamplingMipmaps[0] ?? pass.renderTarget);
      swappedMaterial(pass, 'upsamplingMaterial', () => pass.upsamplingMipmaps[0] ?? pass.renderTarget);
    } else if (pass.blurMaterial && pass.copyMaterial && pass.renderTargetA) {
      swappedMaterial(pass, 'blurMaterial', () => pass.renderTargetA);
      swappedMaterial(pass, 'copyMaterial', () => outputTarget(pass, nested));
    } else if (pass.scene && pass.camera && pass.fullscreenMaterial) {
      out.push({ pass, materialFor: () => pass.fullscreenMaterial, targetFor: () => outputTarget(pass, nested),
        scene: pass.scene, camera: pass.camera });
    }
    for (const effect of pass.effects ?? []) {
      for (const value of Object.values(effect)) if (value?.scene && value?.camera) visit(value, true, depth + 1);
    }
    for (const value of Object.values(pass)) {
      if (value !== pass.scene && value !== pass.camera && value?.scene && value?.camera) visit(value, true, depth + 1);
    }
  };
  for (const pass of composer.passes) if (pass.enabled) visit(pass);
  return out;
}

/** Readiness for the exact live scene and post chain. A content timeout never
 * authorizes first-use introspection of a pending driver link. New scene
 * children are observed; stable frames only compare tracked layouts/versions,
 * and never compile the complete scene or issue an extra render.
 */
export function createComposerPreflight(gl, scene, camera, composer) {
  const records = new Map(), watched = new Set(), lights = new Set(), pending = new Set();
  const retired = new Set(), keys = new Set(), drawVersions = new Set(), drawnVersions = new Map();
  const globalWait = new Set(), empty = new Scene(), shadowScene = new Scene();
  const launchPrograms = new WeakSet();
  const colorScene = Object.create(scene), visibleLights = [];
  const quadCamera = new OrthographicCamera();
  const heldObjects = [];
  // Three.compile visits the target scene only to collect lights. Use the
  // same indexed live lights for every batch, with the actual fog/environment
  // for color and the empty scene's settings for ShadowMap's scene=null path.
  colorScene.traverseVisible = shadowScene.traverseVisible = visit => {
    for (const light of visibleLights) visit(light);
  };
  let indexed = null, indexVersion = -1, tick = 0;
  let fresh = 0; // how many have come into the scene since they were last asked for
  const inOrder = []; // the records in the order of the tree, while there is an index of it
  let readyPrograms = new WeakSet(), disposed = false, presented = false, environmentKey = null, lastKey = null, passes = null, postsDirty = true;
  const state = { required: !!gl.extensions?.has?.('KHR_parallel_shader_compile'), status: 'waiting', pending: 0,
    batches: 0, sceneDispatches: 0, depthDispatches: 0, postDispatches: 0, skippedFrames: 0, heldObjects: 0, heldSeen: 0,
    initialPending: false, globalPending: false, postPending: 0, holdReason: null, error: null, programKeys: [], rekeys: [] };
  const order = ultraPaths.scene ? { nodes: [], dirty: true, rebuilds: 0, reads: 0 } : null;
  if (order) {
    order.append = object => order.nodes.push(object);
    sceneOrder.set(scene, order);
    // Expose counts only. Scene objects must never reach diagnostics JSON.
    state.sceneIndex = { get reads() { return order.reads; }, get rebuilds() { return order.rebuilds; } };
  }
  const retire = record => {
    for (const m of record.depth) retired.add(m);
    record.depth.length = 0;
    if (record.versions) for (const saved of record.versions) drawVersions.delete(saved);
  };
  const add = object => {
    if (watched.has(object)) return;
    watched.add(object); object.addEventListener('childadded', added); object.addEventListener('childremoved', removed);
    if (renderable(object)) fresh++;
    if (renderable(object)) records.set(object, { object, dirty: true, active: false, staged: false, at: -1, layout: null, versions: null, depth: [], programs: new Set(), hiddenForDraw: false });
    if (object.isLight) { lights.add(object); environmentKey = null; }
    for (const child of object.children) add(child);
  };
  const remove = object => {
    if (!watched.delete(object)) return;
    object.removeEventListener('childadded', added); object.removeEventListener('childremoved', removed);
    if (records.has(object)) { retire(records.get(object)); records.delete(object); }
    if (lights.delete(object)) environmentKey = null;
    for (const child of object.children) remove(child);
  };
  const added = event => { if (order) order.dirty = true; add(event.child); };
  const removed = event => {
    if (order) { order.dirty = true; order.nodes.length = 0; }
    remove(event.child);
  };
  add(scene);
  sceneRenderables.set(scene,records);
  const invalidate = () => {
    pending.clear(); globalWait.clear(); readyPrograms = new WeakSet(); environmentKey = null; postsDirty = true;
    presented = false;
    state.status = 'waiting'; state.error = null;
    for (const record of records.values()) record.dirty = true;
  };
  gl.domElement?.addEventListener('webglcontextrestored', invalidate);
  gl.domElement?.addEventListener('webglcontextlost', invalidate);
  const retainPrograms = (materials, dependencies) => {
    for (const material of materials) {
      const props = gl.properties.get(material), programs = props.programs?.values?.() ?? [props.currentProgram];
      for (const program of programs) {
        if (!program) throw Error('Live shader preparation produced no program');
        keys.add(program.cacheKey);
        dependencies?.add(program);
        if (!readyPrograms.has(program)) pending.add(program);
      }
    }
  };
  const compile = (objects, targetScene = colorScene, target = composer.inputBuffer, cam = camera, dependencies) => {
    const previous = gl.getRenderTarget();
    // Plain traversal holders are accepted by Three.compile and do not own or
    // mutate live parents. Geometry and all mesh feature flags stay exact.
    const holder = { traverse: fn => objects.forEach(fn), traverseVisible: fn => objects.forEach(fn) };
    try { gl.setRenderTarget(target); retainPrograms(gl.compile(holder, cam, targetScene), dependencies); }
    finally { gl.setRenderTarget(previous); }
  };
  const programsReady = programs => {
    if (!programs) return true;
    for (const program of programs) if (program.usedTimes !== 0 && !readyPrograms.has(program)) return false;
    return true;
  };
  return {
    state,
    /** Is something below this object kept out of the picture because its program is not linked yet? */
    holds: root => heldObjects.some(({ object }) => { for (let o = object; o; o = o.parent) if (o === root) return true; return false; }),
    /** Can all that stands below this object be drawn, in the look it has now? What hides under `warmForLaunch` is asked for its programs too,
     *  so whoever changes one thing for another keeps the old one until the new one is whole. */
    whole(root) {
      if (!state.required || state.status === 'failed') return true;
      let some = false, all = true;
      root.traverse((object) => {
        const record = all && records.get(object);
        if (record?.putOff) all = false; // nobody has asked for its program yet
        if (!record?.active) return;
        some = true;
        all = !record.dirty && sameMaterials(record.versions, object.material) && programsReady(record.programs);
      });
      return some && all;
    },
    /** Between two pictures: what has come into the scene is asked for now, not in the middle of the next one. */
    ahead() { if (fresh > 0 && presented && !behindCurtain()) this.prepare(); },
    /** What is kept out of the picture now, by name. */
    waits: () => heldObjects.map(({ object }) => object.name || object.type),
    canStageTerrain: model => !disposed && state.required && state.status !== 'failed' && records.has(model),
    prepare() {
      if (disposed || gl.getContext().isContextLost()) return false;
      if (!state.required) { state.status = 'unsupported'; return true; }
      if (state.status === 'failed') return true;
      try {
        fresh = 0;
        heldObjects.length = 0;
        visibleLights.length = 0;
        const environment = scene.environment;
        let lightKey = '';
        for (const light of lights) {
          const visible = effectivelyVisible(light);
          if (visible) visibleLights.push(light);
          lightKey += `${light.id}:${visible}:${light.castShadow}:${light.layers.mask}:${!!light.map},`;
        }
        const key = [environment?.id, environment?.mapping, environment?.image?.height, !!scene.fog, !!scene.fog?.isFogExp2,
          lightKey, camera.layers.mask, gl.shadowMap.enabled, gl.shadowMap.type, gl.toneMapping,
          gl.outputColorSpace, composer.inputBuffer.texture.colorSpace].join('/');
        const rekey = key !== environmentKey;
        if (rekey && lastKey !== null) { // every program of the world is made anew: whoever changes the lights, the fog or the environment in flight is named
          const was = lastKey.split('/'), it = { at: Math.round(performance.now()), what: key.split('/').flatMap((v, i) => (v === was[i] ? [] : [`${KEY_PARTS[i]} ${was[i]} > ${v}`])).join(', ') };
          if (state.rekeys.length < 40) state.rekeys.push(it);
          if (globalThis.window?.__flyPace) console.info( // a page under review
            `held: all programs of the world asked for again at ${(it.at / 1000).toFixed(1)} s, ${it.what}`);
        }
        environmentKey = lastKey = key;
        // Stable frames allocate no per-object signatures, material lists,
        // proxies, or batch arrays. Snapshots belong only to a changed object.
        // later: what has nothing to draw yet is asked for behind everything one sees, the post chain included. What is hidden until the flight begins (the hangar,
        // the fleet, a seat) is not asked for before the curtain is up: until then the compiler works for the first picture alone. In flight, a few in every picture.
        // warmForLaunch 'first': hidden until its data are here, and then the first picture needs it.
        // Nor while one falls to it out of space, and in the first seconds after the cloud (hushed).
        const covered = behindCurtain(), hushed = !covered && quiet();
        let changed, colors, depths, later, terrainHandoffs, spent = 0;
        // With PACE's index of the scene: who is visible comes from one pass over it, and a record is compared in full every sixteenth frame.
        const index = sceneIndex(scene);
        tick++;
        if (index) {
          index.see();
          if (indexed !== index || indexVersion !== index.version) {
            indexed = index; indexVersion = index.version;
            inOrder.length = 0;
            index.nodes.forEach((o, i) => { const r = records.get(o); if (r) { r.at = i; inOrder.push(r); } });
          }
          for (const model of stagedTerrain) { const r = records.get(model); if (r) r.staged = true; else if (!model.parent) stagedTerrain.delete(model); }
        }
        // three's shadow maps are drawn before setupLights on the first frame, then inherit the main light state on later frames: both exact color-
        // independent keys are retained, with no shadow-map clear or draw. The sun's own maps (finish/light/sun.js) always have the main lights.
        const shade = list => { if (!SUN_MAPS_ON) { compile(list, empty); state.depthDispatches++; } compile(list, shadowScene); state.depthDispatches++; };
        const compileLater = list => {
          compile(list.map(({ object }) => compileView(object))); state.sceneDispatches++; state.batches++;
          const shades = list.flatMap(r => r.depth.map(m => compileView(r.object, m))); if (shades.length) shade(shades);
        };
        const note = list => { for (const record of list) {
          record.versions = snapshotMaterials(record.object.material);
          record.programs.clear();
          retainPrograms(record.versions.map(saved => saved.material), record.programs);
          retainPrograms(record.depth, record.programs);
          if (!effectivelyVisible(record.object) && !record.object.userData.terrainHandoff) {
            for (const program of record.programs) launchPrograms.add(program);
          }
          for (const saved of record.versions) if (saved.transparent && saved.side === DoubleSide && saved.forceSinglePass === false) {
            saved.record = record;
            drawVersions.add(saved);
          }
        } };
        let n = 0;
        // Some 800 objects, 450 of them hidden: what a picture may skip is decided from the record and one byte, without touching the object.
        for (const record of index ? inOrder : records.values()) {
          const { object } = record, turn = !index || ((n++ + tick) & (TURNS - 1)) === 0;
          if (index && !rekey && !turn && !record.dirty && !record.staged) {
            if (index.seen[record.at] === 1) {
              if (record.active && object.layers.test(camera.layers) && sameAtAGlance(record, object)) continue;
            } else if (!record.active) continue; // hidden, as it was
          }
          // Match projectObject's visibility and camera-layer rules. Dormant
          // hangar/fleet branches and terrain held by its own readiness gate
          // should not expand the boot batch. Re-appearance is checked before
          // the first draw, including an ancestor's visibility transition.
          const handoff = object.userData.terrainHandoff;
          if (!handoff) record.staged = false;
          if (!handoff && (!effectivelyVisible(object, true) || !object.layers.test(camera.layers) || !visibleMaterial(object.material))) {
            record.active = record.putOff = false;
            // A hidden object's prior key is reusable on reappearance unless
            // the scene changed variants while it was out of the draw.
            if (rekey) record.dirty = true;
            continue;
          }
          const wasActive = record.active;
          // This tile's lit source is hidden while its child preview draws.
          // Keep it out of local holds: hiding the parent hides both.
          record.active = !handoff;
          if (handoff) (terrainHandoffs ??= []).push(record);
          if (!rekey && !record.dirty && sameLayout(record.layout, object) && sameMaterials(record.versions, object.material)
            && (wasActive || record.versions.every(saved => saved.key === saved.material.customProgramCacheKey()))) continue;
          const own = handoff || /^hero/.test(object.name) && !exhibited(object), hidden = !own && !effectivelyVisible(object), ahead = hidden || !own && idle(object); // one's own aircraft is never behind: the curtain waits for it, shown or not
          // Put off, it is not taken for whole, and if it is in sight it is kept out of the picture (its children, if it has any, are not):
          // three would make its program in the draw and wait for it, to draw nothing.
          if (ahead && (covered ? hidden && object.userData.warmForLaunch !== 'first' : hushed || spent > LATER_MS)) {
            record.active = false; record.dirty = record.putOff = true;
            if (!hidden && !object.children.length) heldObjects.push(record);
            continue;
          }
          record.putOff = false;
          record.layout = snapshotLayout(object); record.dirty = false;
          if (ahead) (later ??= []).push(record); else (colors ??= []).push(record);
          (changed ??= []).push(record);
          retire(record);
          const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
          if (gl.shadowMap.enabled && object.castShadow) for (const source of materials) {
            const material = shadowWarmMaterial(object, source, gl.shadowMap.type);
            record.depth.push(material); if (!ahead) (depths ??= []).push(compileView(object, material));
          }
          if (ahead && presented) { const t0 = performance.now(); later.length = 0; compileLater([record]); note([record]); spent += performance.now() - t0; }
        }
        if (colors) { if (!presented) colors.sort((a, b) => rank(a.object) - rank(b.object)); compile(colors.map(({ object }) => compileView(object))); state.sceneDispatches++; state.batches++; }
        if (depths) shade(depths);
        // Three may increment transparent DoubleSide material versions while
        // preparing its front/back programs. Record the post-compile version.
        if (colors) note(colors);
        if (postsDirty || passes !== composer.passes) { passes = composer.passes; this.posts = fullscreenPasses(composer, empty, quadCamera); postsDirty = false; }
        for (const entry of this.posts ?? []) {
          const material = entry.materialFor(), object = entry.objectFor?.();
          if (!material) { entry.programs?.clear(); continue; }
          const selectedTarget = entry.targetFor();
          const target = selectedTarget === undefined ? composer.inputBuffer : selectedTarget;
          const output = target === null ? gl.outputColorSpace : target.isXRRenderTarget ? target.texture.colorSpace : ColorManagement.workingColorSpace;
          if (!rekey && entry.material === material && entry.version === material.version && entry.output === output && entry.geometry === object?.geometry) continue;
          const objects = [];
          if (object) objects.push(compileView(object, material));
          else entry.scene.traverse(mesh => { if (renderable(mesh)) objects.push(compileView(mesh)); });
          entry.programs = new Set();
          compile(objects, entry.scene, target, entry.camera, entry.programs); state.postDispatches++;
          entry.material = material; entry.version = material.version; entry.output = output; entry.geometry = object?.geometry;
        }
        if (later?.length) { compileLater(later); note(later); }
        for (const program of pending) {
          if (program.usedTimes !== 0 && !program.isReady()) continue;
          // r185 defers diagnostics and uniform introspection until first use.
          // Finish that work for the selected plane while the title is up.
          if (program.usedTimes !== 0 && launchPrograms.has(program)) program.getUniforms();
          pending.delete(program);
          readyPrograms.add(program);
        }
        for (const record of terrainHandoffs ?? []) if (programsReady(record.programs)) {
          record.object.userData.terrainHandoff();
          // Only visibility changed during publication. The newly visible
          // source has the same color/depth programs this prepare just checked.
          for (const saved of record.versions) saved.visible = saved.material.visible;
          record.active = true;
        }
        state.pending = pending.size;
        if (changed || state.programKeys.length !== keys.size) state.programKeys = [...keys];
        let postPending = 0, heldSeen = 0;
        if (rekey) globalWait.clear();
        if (pending.size) {
          for (const entry of this.posts ?? []) if (!programsReady(entry.programs)) postPending++;
          let stillNeeded;
          if ((rekey && presented) || globalWait.size) stillNeeded = new Set();
          for (const record of records.values()) {
            if (!record.active || programsReady(record.programs)) continue;
            heldObjects.push(record);
            if (effectivelyVisible(record.object) && !idle(record.object) && !answersItself(record.object, camera)) heldSeen++; // the others only get ready
            if (stillNeeded) for (const program of record.programs) {
              if (pending.has(program)) stillNeeded.add(program);
            }
          }
          if (rekey && stillNeeded) {
            for (const program of stillNeeded) globalWait.add(program);
          } else if (stillNeeded) {
            for (const program of globalWait) if (!stillNeeded.has(program)) globalWait.delete(program);
          }
        }
        if (!pending.size) globalWait.clear();
        state.heldObjects = heldObjects.length; state.heldSeen = heldSeen; state.postPending = postPending;
        state.initialPending = !presented && (heldSeen > 0 || postPending > 0); // what waits hidden for the flight does not hold up the first picture
        state.globalPending = globalWait.size > 0;
        // Boot needs one complete frame. Afterwards, stream newly linked
        // renderables into a world that keeps drawing instead of freezing the
        // whole canvas whenever an asynchronous asset brings a new shader.
        // A scene-wide key transition retains the last canvas instead of
        // hiding an entire city. Snapshot only that transition's dependencies
        // so later streamed objects cannot indefinitely extend its hold.
        // A changed post chain is also atomic: its output routing cannot be
        // bypassed by disabling arbitrary intermediate or screen passes.
        state.holdReason = state.initialPending ? 'initial' : state.globalPending ? 'global' : postPending ? 'post' : heldObjects.length ? 'local' : null;
        if (state.initialPending || state.globalPending || postPending) { state.status = 'compiling'; state.skippedFrames++; return false; }
        if (!pending.size) { for (const material of retired) material.dispose(); retired.clear(); }
        state.status = heldObjects.length ? 'streaming' : 'ready'; return true;
      } catch (error) {
        heldObjects.length = 0; state.heldObjects = state.heldSeen = 0;
        state.status = 'failed'; state.error = String(error?.message ?? error);
        // Keep Three's normal diagnostics/fallback if preparation itself fails.
        // A mere slow link cannot reach this path.
        return true;
      }
    },
    beforeRender() {
      for (const record of heldObjects) if (record.object.visible) {
        record.hiddenForDraw = true; record.object.visible = false;
      }
    },
    afterRender() {
      // The hold only surrounds this draw. Simulation, scene ownership, and
      // component visibility decisions see their original value next tick.
      for (const record of heldObjects) if (record.hiddenForDraw) {
        record.object.visible = true; record.hiddenForDraw = false;
      }
    },
    didRender() {
      presented = true;
      // Three increments version for each side of a double-sided transparent
      // draw. The material must have been eligible to draw with the saved
      // shader key before we accept that version for any of its users.
      for (const saved of drawVersions) {
        const { material, record } = saved;
        if (!record.active || record.hiddenForDraw || saved.version === material.version || drawnVersions.has(material)) continue;
        if (saved.key !== material.customProgramCacheKey()) continue;
        saved.beforeDrawVersion = saved.version;
        drawnVersions.set(material, saved);
      }
      if (drawnVersions.size) {
        for (const saved of drawVersions) {
          const drawn = drawnVersions.get(saved.material);
          if (drawn?.beforeDrawVersion === saved.version && drawn.key === saved.key) saved.version = saved.material.version;
        }
        drawnVersions.clear();
      }
    },
    invalidatePosts() { postsDirty = true; },
    dispose() {
      this.afterRender();
      disposed = true;
      if(sceneRenderables.get(scene)===records)sceneRenderables.delete(scene);
      if (order) {
        if (sceneOrder.get(scene) === order) sceneOrder.delete(scene);
        order.nodes.length = 0;
      }
      gl.domElement?.removeEventListener('webglcontextrestored', invalidate);
      gl.domElement?.removeEventListener('webglcontextlost', invalidate);
      remove(scene);
      for (const material of retired) material.dispose(); retired.clear();
      pending.clear(); keys.clear(); drawVersions.clear(); globalWait.clear(); visibleLights.length = 0;
      state.status = 'disposed'; state.programKeys = [];
    },
  };
}
