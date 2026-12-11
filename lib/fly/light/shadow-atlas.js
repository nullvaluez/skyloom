/**
 * ONE WORLD LIGHT: the shadow atlas and the caster registry (light report §5
 * step 3; FLY_ONE_WORLD.md 4.1).
 *
 * ONE depth texture holds three cascades as tiles of a 2x2 atlas (the fourth
 * is spare): near, mid and far, half-widths from the LIGHT row of the preset
 * (260 / 1,500 / 8,500 m). Each cascade is a light-space orthographic box
 * centred ahead of the camera and snapped to its own texel, so it does not
 * crawl when the camera moves. The near cascade renders every frame; the mid
 * and far alternate frames (a cascade keeps the matrix it was drawn with, so a
 * receiver always reads a consistent pair).
 *
 * What casts is what a stream registered, never a scene walk: each registered
 * Mesh / InstancedMesh gets a proxy in the atlas's own caster scene that
 * shares its geometry and instance buffer (no copy), follows its world matrix
 * and visibility each frame, and is drawn only into the cascades its owner
 * allowed (layers 1..3). The proxy draws UNBENT, as the receiver's lookup is
 * unbent (core-glsl.js), so the pair agrees under the world bend.
 *
 * Frames: the atlas works in SCENE space (Mercator X/Z, metre Y). A parallel
 * projection survives that affine map, so a scene-space sun direction gives
 * the same shadow as the true one.
 */
import {
  DepthTexture,
  DoubleSide,
  GreaterEqualCompare,
  InstancedMesh,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  OrthographicCamera,
  RedFormat,
  Scene,
  UnsignedByteType,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import { LIGHT_CONFIG } from './config.js';

const CASCADES = 3;
const layerOf = (i) => 1 + i;

// ---------------------------------------------------------------------------
// Pure geometry (node-gated by scripts/verify-ow-light-shadow.mjs).
// ---------------------------------------------------------------------------

/**
 * Light-space basis for a scene direction TOWARD the light `L`: F (the way
 * light travels), R (horizontal, across the light), U = R x F.
 */
export function lightBasis(L, out = { F: new Vector3(), R: new Vector3(), U: new Vector3() }) {
  out.F.set(-L.x, -L.y, -L.z).normalize();
  out.R.set(out.F.z, 0, -out.F.x);
  if (out.R.lengthSq() < 1e-10) out.R.set(1, 0, 0);
  out.R.normalize();
  out.U.crossVectors(out.R, out.F).normalize();
  return out;
}

/**
 * The cascade's centre: the camera's ground position led along the horizontal
 * view direction, snapped in light space to a whole texel (R and U only; the
 * depth axis is not snapped). Returns the snapped centre in `out`.
 */
export function snappedCentre(cam, fwd, halfScene, texelScene, basis, lead, out = new Vector3()) {
  const fl = Math.hypot(fwd.x, fwd.z);
  const fx = fl > 1e-6 ? fwd.x / fl : 0, fz = fl > 1e-6 ? fwd.z / fl : 0;
  const cx = cam.x + fx * halfScene * lead, cy = cam.y, cz = cam.z + fz * halfScene * lead;
  const r = cx * basis.R.x + cy * basis.R.y + cz * basis.R.z;
  const u = cx * basis.U.x + cy * basis.U.y + cz * basis.U.z;
  const f = cx * basis.F.x + cy * basis.F.y + cz * basis.F.z;
  const rs = Math.round(r / texelScene) * texelScene, us = Math.round(u / texelScene) * texelScene;
  out.set(0, 0, 0).addScaledVector(basis.R, rs).addScaledVector(basis.U, us).addScaledVector(basis.F, f);
  return out;
}

/**
 * Point the cascade's orthographic camera along the light at `centre` with
 * half-width `half` and depth range +-`range` (scene units), and write the
 * scene -> tile [0,1]^3 matrix (three's LightShadow layout, reversed-depth
 * aware) into `matrix`.
 */
export function fitCascade(cam, matrix, basis, centre, half, range, reversed, scratch = new Matrix4()) {
  cam.left = -half;
  cam.right = half;
  cam.top = half;
  cam.bottom = -half;
  cam.near = -range;
  cam.far = range;
  cam._reversedDepth = reversed;
  cam.updateProjectionMatrix();
  // World matrix: columns R, U, -F (the camera looks down its -Z), at the centre.
  cam.matrixWorld.makeBasis(basis.R, basis.U, _negF.copy(basis.F).negate()).setPosition(centre);
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  if (reversed) matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1);
  else matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  matrix.multiply(scratch.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  return matrix;
}
const _negF = new Vector3();

/** Which cascades render on frame `n`: the near every frame, mid and far alternate. */
export function cascadesDue(n) {
  return [true, n % 2 === 0, n % 2 === 1];
}

// ---------------------------------------------------------------------------
// The caster registry (module state: streams register before the atlas exists).
// ---------------------------------------------------------------------------

const owners = new Map(); // owner -> { sources: Set<Object3D>, min, max }
const proxies = new Map(); // source mesh -> proxy
const casterScene = new Scene();
casterScene.matrixWorldAutoUpdate = false;
const sharedDepth = new MeshDepthMaterial({ side: DoubleSide });
sharedDepth.colorWrite = false;
const alphaDepth = new WeakMap();

function depthMaterialFor(src) {
  if (src.customDepthMaterial) return src.customDepthMaterial;
  const m = Array.isArray(src.material) ? src.material[0] : src.material;
  if (m && m.alphaTest > 0 && (m.map || m.alphaMap)) {
    let d = alphaDepth.get(m);
    if (!d) {
      d = new MeshDepthMaterial({ side: DoubleSide, map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaTest });
      d.colorWrite = false;
      alphaDepth.set(m, d);
    }
    return d;
  }
  return sharedDepth;
}

function collectMeshes(objects, out) {
  for (const o of objects ?? []) {
    if (!o) continue;
    if (o.isMesh && !o.isSkinnedMesh) out.add(o);
    else if (o.children?.length) o.traverse((c) => { if (c !== o && c.isMesh && !c.isSkinnedMesh) out.add(c); });
  }
  return out;
}

function makeProxy(src) {
  const depth = depthMaterialFor(src);
  let p;
  if (src.isInstancedMesh) {
    p = new InstancedMesh(src.geometry, depth, 0);
    p.instanceMatrix = src.instanceMatrix;
    p.count = src.count;
    p.frustumCulled = false;
  } else {
    p = new Mesh(src.geometry, depth);
    p.frustumCulled = src.frustumCulled;
  }
  p.matrixAutoUpdate = false;
  p.matrixWorldAutoUpdate = false;
  p.layers.mask = 0;
  p.userData.owSource = src;
  casterScene.add(p);
  return p;
}

function relayer() {
  const masks = new Map();
  for (const { sources, min, max } of owners.values()) {
    let m = 0;
    for (let i = min; i <= max; i++) m |= 1 << layerOf(i);
    for (const s of sources) masks.set(s, (masks.get(s) ?? 0) | m);
  }
  for (const [src, p] of proxies) {
    const m = masks.get(src);
    if (!m) {
      casterScene.remove(p);
      proxies.delete(src);
    } else p.layers.mask = m;
  }
  for (const [src, m] of masks) {
    if (proxies.has(src)) continue;
    const p = makeProxy(src);
    p.layers.mask = m;
    proxies.set(src, p);
  }
}

/** The light stream's registerShadowCasters (lib/fly/light/index.js contract). */
export function registerCasters(owner, objects, opts = {}) {
  const key = String(owner);
  const clampC = (x, d) => Math.max(0, Math.min(CASCADES - 1, Number.isFinite(x) ? Math.round(x) : d));
  const max = clampC(opts.maxCascade, CASCADES - 1);
  const min = Math.min(max, clampC(opts.minCascade, 0));
  owners.set(key, { sources: collectMeshes(objects, new Set()), min, max });
  relayer();
  return {
    update(next) {
      const o = owners.get(key);
      if (!o) return;
      o.sources = collectMeshes(next, new Set());
      relayer();
    },
    dispose() {
      if (owners.delete(key)) relayer();
    },
  };
}

/** Counts for the device report and the gates. */
export function casterCensus() {
  return { owners: owners.size, proxies: proxies.size };
}

function attachedVisible(o) {
  let n = o;
  while (n) {
    if (n.visible === false) return 0;
    if (n.isScene) return 1;
    n = n.parent;
  }
  return -1; // detached
}

function syncProxies() {
  let drop = false;
  for (const [src, p] of proxies) {
    const v = attachedVisible(src);
    if (v < 0) {
      drop = true;
      continue;
    }
    p.visible = v === 1 && src.material?.visible !== false;
    if (!p.visible) continue;
    if (p.geometry !== src.geometry) p.geometry = src.geometry;
    p.matrixWorld.copy(src.matrixWorld);
    if (src.isInstancedMesh) {
      if (p.instanceMatrix !== src.instanceMatrix) p.instanceMatrix = src.instanceMatrix;
      p.count = src.count;
    }
  }
  if (drop) {
    for (const o of owners.values()) for (const s of o.sources) if (attachedVisible(s) < 0) o.sources.delete(s);
    relayer();
  }
}

// ---------------------------------------------------------------------------
// The atlas.
// ---------------------------------------------------------------------------

export class ShadowAtlas {
  constructor(size, halfM) {
    this.size = size;
    this.tile = size / 2;
    this.halfM = halfM;
    const depthTexture = new DepthTexture(size, size, UnsignedIntType);
    depthTexture.minFilter = LinearFilter;
    depthTexture.magFilter = LinearFilter;
    depthTexture.compareFunction = LessEqualCompare;
    this.target = new WebGLRenderTarget(size, size, {
      format: RedFormat,
      type: UnsignedByteType,
      depthBuffer: true,
      depthTexture,
      generateMipmaps: false,
    });
    this.target.texture.name = 'ow-light-shadow-atlas';
    this.cams = Array.from({ length: CASCADES }, (_, i) => {
      const c = new OrthographicCamera(-1, 1, 1, -1, -1, 1);
      c.layers.set(layerOf(i));
      c.matrixAutoUpdate = false;
      c.matrixWorldAutoUpdate = false;
      return c;
    });
    this.matrices = Array.from({ length: CASCADES }, () => new Matrix4());
    this.texelScene = [0, 0, 0];
    this.drawn = [false, false, false];
    this.frame = 0;
    this._basis = lightBasis(new Vector3(0, 1, 0));
    this._c = new Vector3();
    this._fwd = new Vector3();
    this._camPos = new Vector3();
    this._m = new Matrix4();
    this.reversed = null;
  }

  /**
   * Render the cascades due this frame. `sunScene` is the scene-space unit
   * direction toward the sun; `kMerc` the Mercator scale (scene units per
   * true metre, horizontally). Returns the cascades drawn this frame.
   */
  render(renderer, camera, sunScene, kMerc) {
    const cfg = LIGHT_CONFIG.shadow;
    if (this.reversed === null) {
      const r = renderer.state?.buffers?.depth?.getReversed?.();
      this.reversed = r === true;
      this.target.depthTexture.compareFunction = this.reversed ? GreaterEqualCompare : LessEqualCompare;
    }
    syncProxies();
    const due = cascadesDue(this.frame++);
    const basis = lightBasis(sunScene, this._basis);
    camera.getWorldDirection(this._fwd);
    const camPos = this._camPos.setFromMatrixPosition(camera.matrixWorld);
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    const drawn = [false, false, false];
    for (let i = 0; i < CASCADES; i++) {
      if (!due[i]) continue;
      const half = this.halfM[i] * kMerc;
      const texel = (2 * half) / this.tile;
      const range = Math.max(cfg.depthRangeM, 2.2 * half);
      const c = snappedCentre(camPos, this._fwd, half, texel, basis, cfg.leadShare, this._c);
      const cam = this.cams[i];
      fitCascade(cam, this.matrices[i], basis, c, half, range, this.reversed, this._m);
      this.texelScene[i] = texel;
      const x = (i % 2) * this.tile, y = Math.floor(i / 2) * this.tile;
      this.target.viewport.set(x, y, this.tile, this.tile);
      this.target.scissor.set(x, y, this.tile, this.tile);
      this.target.scissorTest = true;
      renderer.setRenderTarget(this.target);
      renderer.clear(false, true, false);
      renderer.render(casterScene, cam);
      drawn[i] = true;
      this.drawn[i] = true;
    }
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.autoUpdate = prevShadow;
    return drawn;
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }
}
