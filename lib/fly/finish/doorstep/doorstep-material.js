import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, RGBAFormat, ShaderChunk, Sphere, Vector2, Vector3, Vector4 } from 'three';
import { applyBendAnchor } from '../../toy-world/world-bend.js';
import { hdrGuardSurface } from '../../hdr-guard.js';
import { softer } from '../homes/roof-look.js';
import { FRAGMENT, PLACE, SEEN, VERTEX } from './doorstep-glsl.js';
import { TONES } from './green.js';
import { WIDE } from './shade.js';
import { KIND, LAYER, PAINTS, SLOT, SPAN, linear } from './slots.js';

/** The numbers of the stuffs for the shader. heights: { name: { low, high } } in metres, from art/finish/doorstep/stuff.py; layer: name -> its place in the pack. */
export function spans(heights, layer) {
  const out = Array.from({ length: 20 }, () => new Vector4(1, -1, 0, 0));
  for (const [kind, name] of Object.entries(LAYER)) if (heights[name]) out[kind].set(1 / SPAN[name], layer(name), heights[name].low, heights[name].high);
  return out;
}

/** How a stuff is laid, where its sheet does not say: laps of 17.8 cm that stand out 8.5 mm; battens every 40 cm, 5 wide, 2 thick. */
const HOW = { siding: [0.178, 0.0085, 0, 0], boards: [0.406, 0.05, 0.019, 0], paint: [0.42, 0, 0, 0], wood: [0, 0, 0, 0] };
/** A house's paints as the shader takes them: 32 colours with their stuff, 32 rows of how it is laid. seed: a number of the house's own. */
export function paintsOf(paints, seed = 0.5) {
  const out = Array.from({ length: 64 }, () => new Vector4());
  for (const [name, slot] of Object.entries(SLOT)) { const [kind, rgb, how] = paints[name] ?? PAINTS[name]; out[slot].set(...linear(rgb), KIND[kind]); out[slot + 32].set(...(how ?? HOW[kind] ?? [0, 0, 0, 0])); }
  out[63].x = seed; return out;
}

/** Paints of what grows: lit colours are drawn 1.7 times as far apart here (numbers/facts.js, paintOf). */
const GREEN = { value: Object.values(TONES).map((rgb) => new Vector3(...linear(softer(rgb, 0.62)))) };

function once(text, from, to) { if (text.split(from).length !== 2) throw new Error(`doorstep: anchor ${from}`); return text.replace(from, () => to); }
const AMBIENT = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', EYE = 'vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );';
/** What this place sees takes the place of the game's even shade (image/shader-gate.js adds nothing then); and the sun maps are asked from where the ray leaves the house: what the house itself throws is known better (dOwnSun). */
const LIGHTS = once(once(ShaderChunk.lights_fragment_begin, EYE, `${EYE}\ngeometryPosition += mat3(viewMatrix) * (vAx * dAway.x * uBox[1].w + vec3(0., dAway.y, 0.) + vAz * dAway.z * uBox[1].w);`), AMBIENT, `${AMBIENT}\n#ifdef FLY_IMAGE\n\tirradiance += dShade( flyTrue( geometryNormal, viewMatrix ) );\n#endif`);

/** While a house takes the place of its plain twin it is drawn a little before its place, in depth alone, or their walls would fight. */
const AHEAD = 'if (uSeen.y > 0.) { float z = mvPosition.z + uSeen.y; if (z < -.5) gl_Position.z = (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z * gl_Position.w; }';

/** One program for all houses. shared: { uTone, uForm, uSpan, uNight }; paints: from paintsOf(); packed: the house (buildHouse), for what shades it; k: scene units a true metre. */
export function createDoorstepMaterial(shared, paints, { shade }, k = 1) {
  const row = new DataTexture(shade.row, WIDE, shade.row.length / 4 / WIDE, RGBAFormat, FloatType); row.needsUpdate = true;
  const own = { uSeen: { value: new Vector2(1, 0) }, uGreen: GREEN, uPaint: { value: paints }, uShade: { value: row }, uBox: { value: [new Vector4(...shade.box.slice(0, 3), shade.groups), new Vector4(...shade.box.slice(3), k)] } };
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, shadowSide: DoubleSide }); // a gutter is one sheet: seen from behind it throws its shadow too
  applyBendAnchor(m); m.name = 'doorstep'; m.userData.seen = own.uSeen.value;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer); Object.assign(shader.uniforms, shared, own);
    let v = once(shader.vertexShader, '#include <common>', `#include <common>\n${VERTEX}`);
    v = once(v, '#include <uv_vertex>', `#include <uv_vertex>\n${PLACE}`); v = once(v, '#include <beginnormal_vertex>', 'vec3 objectNormal = vNh;'); shader.vertexShader = once(v, 'vViewPosition = - mvPosition.xyz;', `vViewPosition = - mvPosition.xyz;\n${SEEN}\n${AHEAD}`);
    let f = once(shader.fragmentShader, '#include <common>', `#include <common>\n#include <fly_image>\n${FRAGMENT}`);
    f = once(f, '#include <color_fragment>', '#ifdef FLY_IMAGE\nflySkyShare = 0.; flyAbove = vP.y;\n#endif\nflyFadeIn(uSeen.x); dSurface(); dSunlight(); diffuseColor.rgb = max(dCol * (1. - .22 * uNight.z), vec3(.002));');
    f = once(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(dRough, min(dRough, .45), uNight.z * .6);'); f = once(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = dMetal;');
    f = once(f, '#include <normal_fragment_begin>', 'float faceDirection = 1.;\nvec3 normal = normalize(mat3(viewMatrix) * (vAx * dN.x + vec3(0., dN.y / length(viewMatrix[1].xyz), 0.) + vAz * dN.z)); // the up column of the view is longer than 1 away from the equator (true-scale.js)\nvec3 nonPerturbedNormal = normal;');
    f = once(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(.15), dGlass); material.specularColorBlended = mix(material.specularColorBlended, vec3(.15), dGlass);'); // two panes of it
    f = once(f, '#include <lights_fragment_begin>', LIGHTS);
    f = once(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 dDull = radiance * clamp(.25 + 1.7 * vOpen.x, .2, 1.) * dOpen;
if (dGlass > .004) { float free = dMirror(reflect(-normalize(vEh), dN));
#ifdef FLY_IMAGE
radiance = mix(dMet * flyF.amb[4].rgb * .24, radiance, free);
#else
radiance *= free;
#endif
radiance = mix(dDull, radiance, dGlass); } else radiance = dDull;`);
    f = once(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= dSun; reflectedLight.directSpecular *= dSun;');
    shader.fragmentShader = once(f, '#include <opaque_fragment>', 'outgoingLight += dLamp;\n#include <opaque_fragment>\n#ifdef FLY_IMAGE\ngl_FragColor.a = floor(gl_FragColor.a * .5) * 2. + mod(gl_FragColor.a, 2.) * .5; // what its own walls keep from it is known: the occlusion of the picture (image/occlusion.js) takes half as much, for what is small\n#endif');
  };
  m.customProgramCacheKey = () => `doorstep-3|${key}`; m.addEventListener('dispose', () => row.dispose());
  return hdrGuardSurface(m);
}

/** A packed house (mesh.js) as something three can draw: whole millimetres, so its matrix carries a thousandth. */
export function meshOf(packed, material) {
  const g = new BufferGeometry(), v = new InterleavedBuffer(packed.v, 10);
  g.setAttribute('position', new InterleavedBufferAttribute(v, 3, 0)); g.setAttribute('aTag', new InterleavedBufferAttribute(v, 1, 3)); g.setAttribute('aTurn', new InterleavedBufferAttribute(v, 2, 4)); g.setAttribute('aAux', new InterleavedBufferAttribute(v, 2, 6)); g.setAttribute('aEye', new InterleavedBufferAttribute(v, 2, 8));
  g.setAttribute('aGlow', new BufferAttribute(packed.glow, 4, true)); g.setIndex(new BufferAttribute(packed.idx, 1));
  const c = packed.lo.map((a, i) => (a + packed.hi[i]) * 500), r = Math.hypot(...packed.lo.map((a, i) => (packed.hi[i] - a) * 500)); g.boundingSphere = new Sphere(new Vector3(...c), r);
  const mesh = new Mesh(g, material); mesh.scale.setScalar(0.001); mesh.name = 'doorstep-house'; mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
