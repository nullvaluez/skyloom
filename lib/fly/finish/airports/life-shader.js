import { BufferAttribute, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, RGBADepthPacking, RGBAFormat } from 'three';
import '../image/api.js';
import { applyBend } from '../../toy-world/world-bend.js';
import { TABLE } from './life.js';

/**
 * Draws every vehicle and person of an airport at once (life.js). The corners of all models lie in one table, each
 * instance takes its own from there; those that drive find their place on their road by the clock.
 */
export const LIFE_GLSL = /* glsl */ `
uniform highp sampler2D uKitTable, uRoads; uniform float uLap;
// Where one stands (field metres) and which way it looks, from the eight numbers of life.js.
vec3 lifeAt(vec4 a, vec4 b, out vec2 look) {
  if (b.z < .5) { look = vec2(cos(a.w), sin(a.w)); return a.xyz; }
  float s = a.z + a.w * uLap + 3.4 * sin(uLap * .2094395 + b.w * 6.28), i = mod(floor(s), a.y), t = a.x + i, q = a.x + mod(i + 1., a.y);
  vec4 p = texelFetch(uRoads, ivec2(mod(t, ${TABLE}.), t / ${TABLE}.), 0), n = texelFetch(uRoads, ivec2(mod(q, ${TABLE}.), q / ${TABLE}.), 0);
  look = normalize(mix(vec2(cos(p.w), sin(p.w)), vec2(cos(n.w), sin(n.w)), fract(s)) + vec2(1e-5, 0.)); return mix(p.xyz, n.xyz, fract(s));
}`;
const VERTEX = /* glsl */ `
attribute vec4 iA, iB; uniform vec3 uEye; uniform vec2 uReach;
${LIFE_GLSL}
vec4 kit0 = vec4(0.), kit1 = vec4(0.); vec2 kitLook; vec3 kitAt; float kitSize;
void kitCorner() {
  int own = int(iB.y + .5); if (gl_VertexID < own) { int t = (int(iB.x + .5) + gl_VertexID) * 2; kit0 = texelFetch(uKitTable, ivec2(t % ${TABLE}, t / ${TABLE}), 0); kit1 = texelFetch(uKitTable, ivec2(t % ${TABLE} + 1, t / ${TABLE}), 0); }
  kitAt = lifeAt(iA, iB, kitLook); kitSize = gl_VertexID < own ? 1. - smoothstep(.9, 1., distance(kitAt.xz, uEye.xz) / uReach.x) : 0.;
}
vec3 kitTurn(vec3 p) { return vec3(-kitLook.y * p.x - kitLook.x * p.z, p.y, kitLook.x * p.x - kitLook.y * p.z); }
`;

const uniformsOf = (kit, u, road) => ({ ...u, uKitTable: { value: kit.texture }, uRoads: { value: road }, uLap: kit.uLap, uReach: kit.uReach });
const table = (data, rows) => Object.assign(new DataTexture(data, TABLE, rows, RGBAFormat, FloatType), { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, needsUpdate: true });
export const kitOf = (baked) => ({ ...baked, texture: table(baked.texels, baked.rows), uLap: { value: 0 }, uReach: { value: { x: 900, y: 0 } } });

const MOST = 900;
/** One airport's: { mesh, near(x, z), roads }. */
export function lifeMesh(d, kit, u) {
  const { still, movers, roads } = d.life, road = table(roads, roads.length / 4 / TABLE), g = new InstancedBufferGeometry(), rows = new Float32Array(Math.min(MOST, (still.length + movers.length) / 8) * 8), buffer = new InstancedInterleavedBuffer(rows, 8).setUsage(DynamicDrawUsage);
  g.setAttribute('position', new BufferAttribute(new Float32Array(kit.most * 3), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(kit.most * 3), 3, true));
  g.setAttribute('iA', new InterleavedBufferAttribute(buffer, 4, 0)); g.setAttribute('iB', new InterleavedBufferAttribute(buffer, 4, 4));
  rows.set(movers.subarray(0, rows.length)); g.instanceCount = 0;
  const uniforms = uniformsOf(kit, u, road), m = new MeshStandardMaterial({ roughness: 0.6 });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}\nuniform vec4 uWeather, uBox, uBox2; uniform sampler2D uTone; varying vec3 vKitColour, vKitMore, vKitUp; varying vec2 vKitLight;`)
      .replace('#include <beginnormal_vertex>', 'kitCorner(); vec3 objectNormal = kitTurn(vec3(floor(kit0.w / 65536.), floor(mod(kit0.w, 65536.) / 256.), mod(kit0.w, 256.)) / 127.5 - 1.);')
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = kitAt + kitTurn(kit0.xyz) * kitSize;
vKitColour = vec3(floor(kit1.x / 65536.), floor(mod(kit1.x, 65536.) / 256.), mod(kit1.x, 256.)) / 255.; vKitColour *= vKitColour; vKitMore = kit1.yzw; vKitUp = objectNormal;
float lampOn = texture2D(uTone, (kitAt.xz - uBox.xy) * uBox2.xy).r; vKitLight = vec2(lampOn * lampOn * uWeather.z, step(fract(uLap * 1.25 + iB.w * 7.), .16));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFlood; uniform vec4 uWeather; varying vec3 vKitColour, vKitMore, vKitUp; varying vec2 vKitLight;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vKitColour;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vKitMore.x, .25, uWeather.x * .6), .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKitMore.y * .6;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `int glow = int(vKitMore.z + .5); float dark_ = uWeather.z / .8;
totalEmissiveRadiance += vKitColour * uFlood * vKitLight.x * (.45 + .75 * clamp(vKitUp.y * .5 + .5, 0., 1.));
if (glow == 1) totalEmissiveRadiance += vec3(1., .84, .62) * .10 * dark_; else if (glow == 2) totalEmissiveRadiance += vec3(1., .93, .82) * mix(.05, 2.2, dark_); else if (glow == 3) totalEmissiveRadiance += vec3(1., .42, .05) * mix(.35, 3., dark_) * vKitLight.y; else if (glow == 4) totalEmissiveRadiance += vec3(1., .05, .03) * mix(.03, .7, dark_);`);
  };
  m.customProgramCacheKey = () => `finish-airport-life-1|${key}`;
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace('#include <begin_vertex>', 'kitCorner(); vec3 transformed = kitAt + kitTurn(kit0.xyz) * kitSize * step(iB.z, .5); // LIGHT keeps its maps for a while: who drives throws no shadow into them'); };
  depth.customProgramCacheKey = () => 'finish-airport-life-1|depth';
  const mesh = new Mesh(g, m);
  mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return {
    mesh, uniforms,
    /** Takes the vehicles within reach of the eye; called now and then. taken: those the near kit draws (apron.js). */
    near(x, z, reach, taken) {
      let n = Math.min(movers.length, rows.length);
      for (let i = 0; i < still.length && n < rows.length; i += 8) if (!taken?.has(i / 8) && Math.hypot(still[i] - x, still[i + 2] - z) < reach) { for (let k = 0; k < 8; k++) rows[n + k] = still[i + k]; n += 8; }
      g.instanceCount = n / 8; buffer.needsUpdate = true;
    },
    dispose() { road.dispose(); g.dispose(); m.dispose(); depth.dispose(); },
  };
}
