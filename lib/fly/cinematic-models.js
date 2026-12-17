import { BufferAttribute, Color, DoubleSide, MeshStandardMaterial } from 'three';
import { MODEL_SURFACE_ROLES } from './assets.js';
import { LANDMARK_CONTACTS } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { cinematicFlightOn } from './stylized-earth';

export { MODEL_SURFACE_ROLES };
const fastPlacement = pinned(LANDMARK_CONTACTS, '__flyLandmarkContactsOverride').enabled;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Authored look development, not a claim about a monument's live lighting schedule.
 * Masks use existing unit-height/radial accents; floodlight is a cheap surface approximation.
 */
export const MONUMENT_LIGHTING_PROFILES = {
  'Empire State Building': { role: 'stone', flood: '#ffe3bc', intensity: 0.16, accent: 1.7 },
  'Statue of Liberty': { role: 'copper', flood: '#e2eee2', intensity: 0.32, accent: 1.55 },
  'Eiffel Tower': { role: 'iron', flood: '#ffd29a', intensity: 0.48, accent: 1.6 },
  'Taj Mahal': { role: 'stone', flood: '#ffefd9', intensity: 0.15, accent: 0.7 },
  'Sydney Opera House': { role: 'ceramic', flood: '#ede9dc', intensity: 0.25, accent: 0.7 },
  'Big Ben': { role: 'stone', flood: '#ffe1b1', intensity: 0.26, accent: 1.45 },
  'Space Needle': { role: 'steel', flood: '#e5eced', intensity: 0.2, accent: 1.25 },
  'Gateway Arch': { role: 'steel', flood: '#dce8ef', intensity: 0.27, accent: 0.6 },
  'Colosseum': { role: 'stone', flood: '#ffd4a0', intensity: 0.34, accent: 0.6 },
  'Burj Khalifa': { role: 'glass', flood: '#dae8f1', intensity: 0.1, accent: 0.7 },
  'CN Tower': { role: 'stone', flood: '#ffdfbf', intensity: 0.19, accent: 0.9 },
  'Willis Tower': { role: 'glass', flood: '#d9e6ef', intensity: 0.08, accent: 1.4 },
};
const DEFAULT_PROFILE = { role: 'stone', flood: '#ffe5c4', intensity: 0.18, accent: 1 };

export function modelNightWeight(dayFrac = 1) {
  return clamp(1 - dayFrac / 0.22) ** 1.6;
}

export function modelAccentAt(bands, y, radius) {
  return bands?.find((b) => y >= b.yMin && y <= b.yMax &&
    (b.rMin == null || radius >= b.rMin) && (b.rMax == null || radius <= b.rMax)) ?? null;
}

/** Add surface/mask buffers BEFORE transform/merge. Geometry positions and albedo are untouched. */
export function attachCinematicModelAttributes(geometry, entry = {}) {
  const p = MONUMENT_LIGHTING_PROFILES[entry.poi] ?? DEFAULT_PROFILE;
  const role = MODEL_SURFACE_ROLES[p.role];
  const pos = geometry.getAttribute('position'), n = pos.count;
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  const height = Math.max(1e-6, b.max.y - b.min.y);
  const hx = Math.max(1e-6, Math.abs(b.min.x), Math.abs(b.max.x));
  const hz = Math.max(1e-6, Math.abs(b.min.z), Math.abs(b.max.z));
  const surface = new Float32Array(n * 2), light = new Float32Array(n * 3);
  const local = new Float32Array(n * 4);
  const bakedSurface=geometry.getAttribute('_model_surface'),bakedLight=geometry.getAttribute('_model_light');
  const towerFlood = entry.bakedArchitecture && entry.poi === 'Eiffel Tower' && bakedLight && bakedSurface;
  const kinds = {'Empire State Building':1,'Willis Tower':2,'Burj Khalifa':3,'Big Ben':4,'Eiffel Tower':5,'CN Tower':6};
  const kind = entry.baseline || entry.bakedArchitecture ? 0 : (kinds[entry.poi] ?? 0);
  const metres = entry.targetHeightM ?? 1;
  const flood = new Color(p.flood), accent = new Color();
  // Fully baked landmarks already supply both channels. The accent and
  // Eiffel wash paths below still require the full per-vertex calculation.
  const bakedOnly = fastPlacement && entry.bakedArchitecture && bakedSurface && bakedLight &&
    !towerFlood && !entry.accents?.length;
  for (let i = 0; i < n; i++) {
    const y = clamp((pos.getY(i) - b.min.y) / height);
    if (bakedOnly) {
      local[i*4] = pos.getX(i) * metres;
      local[i*4+1] = y * metres;
      local[i*4+2] = pos.getZ(i) * metres;
      surface[i*2] = bakedSurface.getX(i);
      surface[i*2+1] = bakedSurface.getY(i);
      light[i*3] = bakedLight.getX(i);
      light[i*3+1] = bakedLight.getY(i);
      light[i*3+2] = bakedLight.getZ(i);
      continue;
    }
    const radial = Math.max(Math.abs(pos.getX(i)) / hx, Math.abs(pos.getZ(i)) / hz);
    const band = kind === 4 ? null : modelAccentAt(entry.accents, y, radial);
    // Ground-mounted wash diminishes up the facade; curated accent bands stay independent.
    const ny = geometry.attributes.normal?.getY(i) ?? 0;
    const nx = geometry.attributes.normal?.getX(i) ?? 0, nz = geometry.attributes.normal?.getZ(i) ?? 0;
    const orientation = entry.baseline ? 1 : .2 + .8 * Math.max(0, nx*.55 - ny*.55 + nz*.62);
    const wash = p.intensity * (0.28 + 0.72 * (1 - y) ** 0.7) * orientation * (kind === 5 ? .6 : 1);
    local.set([pos.getX(i)*metres, y*metres, pos.getZ(i)*metres,kind],i*4);
    surface[i * 2] = bakedSurface?.getX(i) ?? role.roughness;
    surface[i * 2 + 1] = bakedSurface?.getY(i) ?? role.metalness;
    if (band) accent.set(band.color).multiplyScalar(p.accent);
    else accent.setRGB(0, 0, 0);
    let floodGain = 1;
    if (towerFlood && bakedSurface.getY(i) > 0.5) {
      // The baked iron mask has almost the same intensity on every vertical
      // face. Model floodlights outside the legs aimed up at the lattice:
      // outward and downward faces catch light, while the inner faces recede.
      const x = pos.getX(i), z = pos.getZ(i);
      const outward = (nx * x + nz * z) / Math.max(Math.hypot(x, z), 1e-6);
      const facing = Math.max(0, 0.86 * outward - 0.5 * ny);
      floodGain = 0.16 + 1.25 * facing;
    }
    light[i * 3] = (bakedLight ? bakedLight.getX(i) * floodGain : flood.r * wash) + accent.r;
    light[i * 3 + 1] = (bakedLight ? bakedLight.getY(i) * floodGain : flood.g * wash) + accent.g;
    light[i * 3 + 2] = (bakedLight ? bakedLight.getZ(i) * floodGain : flood.b * wash) + accent.b;
  }
  geometry.setAttribute('aModelSurface', new BufferAttribute(surface, 2));
  geometry.setAttribute('aModelLight', new BufferAttribute(light, 3));
  geometry.setAttribute('aModelLocal', new BufferAttribute(local, 4));
  geometry.deleteAttribute('_model_surface');
  geometry.deleteAttribute('_model_light');
  geometry.userData.materialRole = p.role;
  geometry.userData.lightingMask = 'first-party-unit-height-radial-v1';
  return geometry;
}

// Fragment masks preserve crisp detail without tessellating every window or adding lights.
const LANDMARK_ARCHITECTURAL_LIGHT = `
if (uModelNight > 0.001) {
  vec3 lp = vModelLocal.xyz;
  float kind = vModelLocal.w;
  vec3 localNormal = normalize(cross(dFdx(lp),dFdy(lp)));
  if (kind > 0.5 && kind < 3.5) {
    float face = abs(localNormal.x) > abs(localNormal.z) ? lp.z : lp.x;
    vec2 grid = vec2(face / 3.3, lp.y / 4.1);
    vec2 cell = fract(grid);
    vec2 aa = max(fwidth(grid), vec2(0.001));
    vec2 pane = smoothstep(vec2(0.18)-aa,vec2(0.18)+aa,cell) *
                (1.0-smoothstep(vec2(0.78)-aa,vec2(0.78)+aa,cell));
    float hash = fract(sin(dot(floor(grid),vec2(12.9898,78.233))) * 43758.5453);
    float lit = step(0.63,hash) * pane.x*pane.y;
    float resolve = 1.0-smoothstep(0.25,0.8,max(aa.x,aa.y));
    float wall = 1.0-smoothstep(0.3,0.7,abs(localNormal.y));
    float occupiedTop = kind < 1.5 ? 372.0 : (kind < 2.5 ? 442.0 : 690.0);
    wall *= 1.0-step(occupiedTop-0.7,lp.y);
    totalEmissiveRadiance += vec3(0.42,0.29,0.15)*lit*resolve*wall*uModelNight;
  }
  if (kind > 1.5 && kind < 2.5) {
    float roof = 1.0-smoothstep(0.4,0.9,abs(lp.y-442.0));
    float mast = smoothstep(520.0,523.0,lp.y);
    totalEmissiveRadiance += (vec3(0.65,0.45,0.22)*roof + vec3(0.5,0.65,0.8)*mast)*uModelNight;
  }
  if (kind > 3.5 && kind < 4.5) {
    float face = abs(lp.x)>abs(lp.z) ? lp.z : lp.x;
    vec2 clock = vec2(face,lp.y-62.5);
    float dial = 1.0-smoothstep(3.35,3.65,length(clock));
    float hands = max((1.0-smoothstep(.10,.22,abs(clock.x)))*step(0.0,clock.y),
                      (1.0-smoothstep(.10,.22,abs(clock.y+.6*clock.x)))*step(0.0,clock.x));
    totalEmissiveRadiance += vec3(0.85,0.66,0.32)*dial*(1.0-hands)*uModelNight;
  }
}`;

export function createCinematicModelMaterial(bend, { color = 0xffffff, merged = false } = {}) {
  const m = new MeshStandardMaterial({ color, vertexColors: true, roughness: 0.8, metalness: 0,
    envMapIntensity: 0.65, side: DoubleSide });
  const night = { value: 0 };
  m.userData.cinematicNight = night;
  bend(m);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uModelNight = night;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aModelSurface;
attribute vec3 aModelLight;
attribute vec4 aModelLocal;
varying vec4 vModelLocal;
varying vec2 vModelSurface;
varying vec3 vModelLight;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvModelSurface = aModelSurface;\nvModelLight = aModelLight; vModelLocal = aModelLocal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uModelNight;
varying vec4 vModelLocal;
varying vec2 vModelSurface;
varying vec3 vModelLight;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vModelSurface.x, 0.12, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(vModelSurface.y, 0.0, 0.9);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vModelLight * uModelNight;');
    if (merged) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${LANDMARK_ARCHITECTURAL_LIGHT}`);
  };
  m.customProgramCacheKey = () => `${key}-cinematic-model-v2${merged ? '-merged' : ''}`;
  return m;
}

export function updateCinematicModelNight(material, dayFrac) {
  if (material.userData.cinematicNight) material.userData.cinematicNight.value = modelNightWeight(dayFrac);
}

/** Reuse source PBR maps without copying ownership; the GLTF cache retains their lifetime. */
export function cinematicAircraftParameters(src, isCanopy = false) {
  const role = MODEL_SURFACE_ROLES[isCanopy ? 'canopy' : 'paintedAircraft'];
  const exposed = !isCanopy && (src?.metalness??0)>.65 && !src?.map;
  const cinematic = cinematicFlightOn('aircraft') ? isCanopy
    ? {roughness:.12,metalness:.06,clearcoat:.85,clearcoatRoughness:.12,envMapIntensity:1.15}
    : exposed ? {roughness:.39,metalness:.72,clearcoat:.08,clearcoatRoughness:.38,envMapIntensity:.5}
    : {roughness:.36,metalness:.08,clearcoat:.38,clearcoatRoughness:.24,envMapIntensity:.85} : {};
  return {
    ...role, ...cinematic, normalMap: src?.normalMap ?? null, roughnessMap: src?.roughnessMap ?? null,
    metalnessMap: src?.metalnessMap ?? null, aoMap: src?.aoMap ?? null,
    emissiveMap: src?.emissiveMap ?? null,
    emissive: src?.emissive?.clone?.() ?? new Color(0),
    emissiveIntensity: src?.emissiveIntensity ?? 1,
    side: src?.side, alphaTest: src?.alphaTest ?? 0,
  };
}
