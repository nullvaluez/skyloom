import { Box3, BufferGeometry, DoubleSide, GLSL3, Group, InstancedMesh, Mesh, OrthographicCamera, RawShaderMaterial } from 'three';
import { SAT_BUILDINGS } from '../../fly-constants.js';
import { gatherTerrainMeshes } from '../../terrain-shadow.js';
import { countAtLeast } from '../../toy-world/sat-stand-ins.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { sceneIndex } from '../pace/scene.js';
import { linked } from '../pace/when-linked.js';

/**
 * Who throws a shadow into which map. A mesh that casts by itself keeps its
 * depth material and its hooks. Added here are the drawn terrain, the
 * monuments, and the far city, whose boxes draw only the walls that face the
 * camera and need a depth material that turns them to the sun.
 */
// The coarsest map, metres a texel, a kind is drawn into: past it one of them is smaller than a texel or two. First match wins.
const LIMITS = [[/^(live|hero-)|-(life|moves)$/, 0], [/^nature-tree/, 0.25], [/^(city-kit-|nature-impostors|wild-forest-model)/, 0.5], [/^(homes-|parked|airport-set|airport-.*-type)/, 1.1], [/^wild-forest-impostors/, 2.4]]; // what moves by itself, aircraft and what drives or taxies on an apron, never stands in a map that is kept: it has a map of its own (sun-rig.js wing) or none
const FAR_CITY = /^(sat-stand-ins|horizon-fill-chunk|city-skyline)$/, HIDDEN = /^(sat|horizon)/; // these are hidden while the eye does not see them, and cast all the same
const farFrom = (name) => (name === 'city-skyline' ? 13 : 0.5); // the finest map each is drawn into: nearer the detailed tiles stand; the skyline begins past 10 km
const LOOSE = /^(nature|wild-forest|parked|city-kit|airport-.*-type)/; // not solid enough, or not still enough, to stand in the way of the sky
const ALWAYS = /^(landmark-|landmarks-.*-solid|monument)/;
const TALL_M = 560, NEAR_M = 500, ROUND_M = 2100, HIGH_M = 150, LOW_M = 35; // what may stand on the ground: One World Trade Center is 541 m. The maps that end within NEAR_M ask what does, those within ROUND_M whether it is a town of towers: over low houses their texels are then three times as fine up the light. Trees, homes, hangars and aircraft are lower than LOW_M
const FRESH_S = 0.3;
const NEW_TILES = 5; // so many tiles are measured in one walk, a quarter of a millisecond each; the rest in the next ones
const NEW_BYTES = 1e6; // what one map may bring to the graphics card for the first time: things behind the eye have never been drawn

// three has one program for a depth and for every number of lamps in the scene, and links another one in the middle of a flight when a lamp comes on. Raw ones stay as they are.
const depthOnly = (name, vertexShader) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader: `precision highp float;in vec3 position;uniform mat4 projectionMatrix,modelViewMatrix,modelMatrix,viewMatrix;\n${vertexShader}`, fragmentShader: 'void main(){}' });
const PLAIN = depthOnly('fly-shadow', 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}');
const EACH = depthOnly('fly-shadow-each', 'in mat4 instanceMatrix;void main(){gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}');
const holds = (m) => m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap;
/** The depth of what is nothing but its triangles; undefined: three's own, which knows holes, bones and batches. */
function plainDepth(o) {
  if (o.isSkinnedMesh || o.isBatchedMesh || !o.isMesh || o.morphTargetInfluences?.length || (Array.isArray(o.material) ? o.material.some(holds) : holds(o.material))) return undefined;
  return o.isInstancedMesh ? EACH : PLAIN;
}
/** A pool of landmarks fills from the front, and who is not needed is scaled to nothing (LandmarkMonuments.jsx). */
const nobody = (o) => { const m = o.isInstancedMesh && /^landmark-/.test(o.name) && o.instanceMatrix.array; return !!m && m[0] === 0 && m[1] === 0 && m[2] === 0; };

const VERTEX = /* glsl */ `
in vec2 aBendAnchor;in float aStandInFace,aStandInBase,aStandInBottom;in vec4 aStandInDim;
uniform vec4 uArchitectureTiles[24];uniform float uArchitectureTileCount,uArchitectureTileK[24],uArchitectureNearFade;uniform vec2 uHole,uBendCenter;
void main(){
  vec2 c=(modelMatrix*vec4(aBendAnchor.x,0.,aBendAnchor.y,1.)).xz;
  gl_Position=vec4(2.,2.,2.,1.);
  if(uHole.x>0.&&distance(c,uBendCenter)<uHole.x+.5*uHole.y)return;
  // Where a detailed tile stands, the box does not.
  for(int i=0;i<24;i++){if(float(i)>=uArchitectureTileCount)break;vec4 t=uArchitectureTiles[i];if(all(greaterThanEqual(c,t.xy))&&all(lessThan(c,t.zw))&&uArchitectureTileK[i]*uArchitectureNearFade>.5)return;}
  vec4 d=aStandInDim*vec4(1000.,1000.,1000.,6.28318531);float h=max(d.z,.5),cy=cos(d.w),sy=sin(d.w);
  vec3 sun=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]),p=position;
  if(aStandInFace>.5&&(aStandInFace<1.5?cy*sun.x+sy*sun.z:-sy*sun.x+cy*sun.z)<0.)p.xz=-p.xz;
  vec2 q=p.xz*d.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(aBendAnchor.x+cy*q.x-sy*q.y,aStandInBase+mix(aStandInBottom>0.?aStandInBottom*2047.96875:-${SAT_BUILDINGS.baseSinkM.toFixed(1)},h,p.y),aBendAnchor.y+sy*q.x+cy*q.y,1.);
}`;

/** Raw programs, so each is one, whatever stands in the scene and whoever throws the shadow. Asked for when the light is mounted: the first map of a visit
 *  drew all three in the middle of a flight, at 20 s, and one of them held the picture up for 456 ms. They stay as long as the page does. */
let first = null;
export function askDepths(renderer) {
  if (!first) { const g = new BufferGeometry(); first = new Group().add(new Mesh(g, PLAIN), new InstancedMesh(g, EACH, 1), new Mesh(g, depthOnly('fly-far-city-shadow', VERTEX))); }
  return linked(renderer, first, new OrthographicCamera());
}

const farDepths = new WeakMap();
function farDepth(material) {
  let m = farDepths.get(material);
  if (m) return m;
  const { uArchitectureTiles, uArchitectureTileCount, uArchitectureTileK, uArchitectureNearFade } = material.userData.architecture.uniforms;
  const uniforms = shareBendUniforms({ uArchitectureTiles, uArchitectureTileCount, uArchitectureTileK, uArchitectureNearFade, uHole: material.userData.nearHole ?? { value: [0, 0] } });
  const make = () => {
    const d = depthOnly('fly-far-city-shadow', VERTEX);
    d.uniforms = uniforms; d.defaultAttributeValues = { ...d.defaultAttributeValues, aStandInBottom: [0] };
    d.clone = make; // the preflight's twin shares the uniforms: the bend's are no three vectors and cannot be copied
    return d;
  };
  m = make();
  farDepths.set(material, m);
  material.addEventListener('dispose', () => { m.dispose(); farDepths.delete(material); });
  return m;
}

/** three's own box of a geometry goes through a function for every number: half a millisecond for a tile. */
function boxOf(g) {
  const p = g.attributes.position, a = p.array;
  if (g.boundingBox || !a || p.isInterleavedBufferAttribute || p.normalized || p.itemSize !== 3) { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox; }
  const { min, max } = (g.boundingBox = new Box3());
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < a.length; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  min.set(x0, y0, z0); max.set(x1, y1, z1);
  return g.boundingBox;
}
/**
 * The lowest point of a tile's surface. three-tile knows it only below the sea: for all land above it says 0, and the maps
 * then spread their texels from there to the roofs, four times too coarse in Ohio and twenty times in Denver. Its skirt
 * hangs 2e5 / z^2 under the rim (vendor/three-tile): what lies less than that under the highest point is surface.
 */
function lowOf(g, tile) {
  const { surfaceMinZ } = g.userData, { min, max } = g.boundingBox, a = g.attributes.position.array;
  if (surfaceMinZ === undefined) return min.z;
  if (surfaceMinZ !== 0 || !a || !tile?.z) return surfaceMinZ;
  const drop = 2e5 / tile.z ** 2, rim = max.z - drop; let low = max.z;
  for (let i = 2; i < a.length; i += 3) if (a[i] > rim && a[i] < low) low = a[i];
  return low - rim > 0.15 * drop ? low : 0; // mountains that reach down as far as their own skirt: one cannot tell
}
const bytes = (g) => { let n = g.index?.array?.byteLength ?? 0; for (const a of Object.values(g.attributes)) n += (a.data?.array ?? a.array)?.byteLength ?? 0; return n; };

/** Is it still in the world? A mesh keeps its parent when the group above it is taken out and its buffers are given back. */
export const stands = (o) => { while (o.parent) o = o.parent; return o.isScene === true; };

export function createCasters(runtime) {
  const meshes = [], tiles = { meshes: [], parked: [] }, boxes = new WeakMap(), ranges = [];
  let at = -Infinity, cell = 1, late = false; // late: a tile waits to be measured
  const stats = { near: 0, far: 0, terrain: 0 };

  /** A far group knows the sizes of its boxes, largest first (the skyline holds only towers, in no order): those of two texels and more are drawn. */
  function prepareFar(mesh) {
    mesh.customDepthMaterial = farDepth(mesh.material); // a birth fade wears another material for a while
    if (mesh.userData.flySunFar) return;
    mesh.userData.flySunFar = mesh.userData.paceRange = true; // paceRange: these hooks only change how many are drawn
    let count = 0;
    mesh.castShadow = true; // so that the preflight compiles the depth material before the first map wants it
    mesh.onBeforeShadow = () => { const g = mesh.geometry, size = mesh.name !== 'city-skyline' && g.attributes.aCityRank?.array, all = g.attributes.aBendAnchor?.count ?? 0; count = g.instanceCount; g.instanceCount = size ? countAtLeast(size, all, cell * 2.2) : all; };
    mesh.onAfterShadow = () => { mesh.geometry.instanceCount = count; };
  }

  function walk(o, rig) {
    if (o === rig) return; // the player's aircraft has a map of its own
    const far = o.isMesh && FAR_CITY.test(o.name);
    if (!o.visible && !(far && HIDDEN.test(o.name))) return;
    if ((o.isMesh || o.isLine || o.isPoints) && (o.castShadow || far || ALWAYS.test(o.name))) {
      if (far) prepareFar(o);
      o.userData.flySunLimit ??= LIMITS.find(([name]) => name.test(o.name))?.[1] ?? Infinity;
      meshes.push(o);
      return; // three draws what hangs below by itself
    }
    for (const child of o.children) walk(child, rig);
  }

  /** The box of a terrain tile, absolute; its skirt goes far below the surface and does not count. */
  function box(m, anchor) {
    const g = m.geometry, e = m.matrixWorld.elements;
    let b = boxes.get(m);
    if (b && b.g === g && b.x === e[12] + anchor.x && b.z === e[14] + anchor.z) return b;
    const { min, max } = boxOf(g), low = lowOf(g, m.parent);
    b = { g, x: e[12] + anchor.x, z: e[14] + anchor.z, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? max.x : min.x, y = i & 2 ? max.y : min.y, z = i & 4 ? max.z : low;
      const X = e[0] * x + e[4] * y + e[8] * z + b.x, Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + b.z;
      b.x0 = Math.min(b.x0, X); b.x1 = Math.max(b.x1, X); b.y0 = Math.min(b.y0, Y); b.y1 = Math.max(b.y1, Y); b.z0 = Math.min(b.z0, Z); b.z1 = Math.max(b.z1, Z);
    }
    boxes.set(m, b);
    return b;
  }

  function refresh(scene, anchor, all = false) {
    const now = performance.now() / 1000;
    if (now - at < (late ? FRESH_S / 3 : FRESH_S)) return false;
    at = now; meshes.length = ranges.length = 0;
    // While three draws, the scene's children are a flat list of what this eye sees (pace/scene.js): without the groups, and so without the aircraft's.
    for (const child of sceneIndex(scene)?.children ?? scene.children) walk(child, runtime.flight?.playerRig);
    gatherTerrainMeshes(runtime.engine?.map, tiles);
    let room = all ? Infinity : NEW_TILES; late = false;
    for (const m of tiles.meshes) if (m.geometry.boundingBox || room-- > 0) box(m, anchor); else late = true;
    stats.near = meshes.length; stats.terrain = tiles.meshes.length;
    return true;
  }

  /** Does a tile's box meet the lens? Only across and up: what stands nearer to the light still casts. */
  function meets(b, lens, anchor) {
    const m = lens.matrixWorld.elements, hx = (b.x1 - b.x0) / 2, hy = (b.y1 - b.y0) / 2, hz = (b.z1 - b.z0) / 2;
    const x = b.x0 + hx - anchor.x - m[12], y = b.y0 + hy - m[13], z = b.z0 + hz - anchor.z - m[14];
    for (const [i, half] of [[0, lens.right], [4, lens.top]]) if (Math.abs(x * m[i] + y * m[i + 1] + z * m[i + 2]) > half + hx * Math.abs(m[i]) + hy * Math.abs(m[i + 1]) + hz * Math.abs(m[i + 2])) return false;
    return true;
  }

  const list = [], put = [], turned = [], sent = new WeakSet(), kind = new WeakMap(); // kind: with whose program a mesh is drawn, so that those of one kind follow each other
  return {
    stats, refresh,
    /** The land's height under a place, or null. */
    under(x, z) { for (const m of tiles.meshes) { const b = boxes.get(m); if (b && b.x0 <= x && b.x1 > x && b.z0 <= z && b.z1 > z && stands(m)) return b.y0; } return null; },
    /** Lowest and highest things within a radius of a place, absolute scene units; k: units a true metre. What stands higher than a near map says is looked up in a farther one. */
    heights(x, z, radius, ground, k = 1) {
      let lo = Infinity, hi = -Infinity;
      for (const m of tiles.meshes) { const b = boxes.get(m); if (b && b.x1 > x - radius && b.x0 < x + radius && b.z1 > z - radius && b.z0 < z + radius) { lo = Math.min(lo, b.y0); hi = Math.max(hi, b.y1); } }
      if (hi < lo) { lo = ground; hi = ground; }
      const { satBuildings } = runtime;
      if (radius > ROUND_M * k || !satBuildings?.queryColumns || (radius > NEAR_M * k && satBuildings.queryColumns(x, z, radius, 1, false, hi + HIGH_M).length)) return [lo - 10, hi + TALL_M];
      return [lo - 3, satBuildings.queryColumns(x, z, radius, Infinity, false, hi + LOW_M).reduce((top, c) => Math.max(top, c.topY + 5), hi + LOW_M)];
    },
    /** The meshes for a map. above: for a map of heights, with the land's own surface. */
    take(lens, metres, anchor, above = false, all = false) {
      cell = metres; list.length = 0;
      for (const o of meshes) if (stands(o) && metres <= o.userData.flySunLimit * 1.01 && metres >= (o.userData.flySunFrom ?? (FAR_CITY.test(o.name) ? farFrom(o.name) : 0)) && !(above && LOOSE.test(o.name)) && !nobody(o)) list.push(o);
      for (const m of tiles.meshes) { const b = boxes.get(m); if (stands(m) && b && (above || b.y1 - b.y0 > metres) && meets(b, lens, anchor)) list.push(m); }
      // The rest of the new ones wait for the next drawing, which comes soon: `short`.
      let room = all ? Infinity : NEW_BYTES, n = 0; list.short = late;
      for (const o of list) {
        if (!sent.has(o.geometry)) { if (room <= 0) { list.short = true; continue; } room -= bytes(o.geometry); sent.add(o.geometry); }
        list[n++] = o;
      }
      list.length = n;
      for (const o of list) kind.set(o, (o.customDepthMaterial ?? plainDepth(o))?.id ?? 0);
      list.sort((a, b) => kind.get(a) - kind.get(b));
      return list;
    },
    /** Ready to draw, for one call of the renderer. After it: release(). above: the land is seen from both sides, for a map of heights. */
    show(meshes, above = false) {
      for (const o of meshes) {
        const plain = o.customDepthMaterial ? undefined : plainDepth(o);
        if (!o.visible || !o.castShadow || plain) { put.push(o, o.visible, o.castShadow, o.customDepthMaterial); o.visible = o.castShadow = true; if (plain) o.customDepthMaterial = plain; }
        if (above && o.material.shadowSide === null && boxes.has(o)) { o.material.shadowSide = DoubleSide; turned.push(o.material); }
      }
    },
    release() { for (let i = 0; i < put.length; i += 4) { const o = put[i]; o.visible = put[i + 1]; o.castShadow = put[i + 2]; o.customDepthMaterial = put[i + 3]; } put.length = 0; for (const m of turned) m.shadowSide = null; turned.length = 0; },
  };
}
