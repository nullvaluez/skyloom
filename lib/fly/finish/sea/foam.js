import { GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace, RawShaderMaterial, RepeatWrapping, RGFormat, Scene, Vector4, WebGLRenderTarget } from 'three';

/**
 * White water stays where it was made. A crest that breaks runs on and leaves
 * its foam behind, so a whitecap is a bright edge with a tail that fades
 * against the wind. This keeps it: one picture for the tiles of the long and
 * the short waves (land/waves.js), r and g, repeating as they do; every frame
 * it fades a little and takes what breaks now. Breaking is a crest curved more
 * sharply than all but a share of them, and that share is the wind's.
 */
export const FOAM_PX = 512;
export const FOAM_UNIFORMS = { uSeaFoam: { value: null } };
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;\n';
const SHADER = {
  vertexShader: `${HEAD}in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `${HEAD}
uniform sampler2DArray uSeaField; uniform sampler2D uWas; uniform vec4 uWind, uKeep; // downwind x z, which tile now (0 long, 1 short), start afresh; what is kept of the old foam in each tile, crest from which it breaks in each
uniform vec4 uSharp; // one over the usual curve of a crest, by tile; how far its crests have run since last time (uv)
in vec2 vUv; out vec4 o;
float bend(vec2 p, float l) { const float e = 1.25 / 256.; return textureLod(uSeaField, vec3(p - vec2(e, 0.), l), 0.).x - textureLod(uSeaField, vec3(p + vec2(e, 0.), l), 0.).x + textureLod(uSeaField, vec3(p - vec2(0., e), l), 0.).y - textureLod(uSeaField, vec3(p + vec2(0., e), l), 0.).y; }
void main() {
  vec2 was = textureLod(uWas, vUv, 0.).rg; float l = uWind.z; vec2 along = vec2(-uWind.y, uWind.x) * (l < .5 ? 2.2 : 3.) / 256.;
  // Averaged along the crest: they break in lines, not in spots.
  float c = (bend(vUv, l) * 1.2 + bend(vUv + along, l) + bend(vUv - along, l) + .6 * bend(vUv + 2. * along, l) + .6 * bend(vUv - 2. * along, l)) / 4.4 * (l < .5 ? uSharp.x : uSharp.y), from = l < .5 ? uKeep.z : uKeep.w;
  // Once it breaks it goes on breaking for a while, and runs with its crest.
  vec2 back_ = vUv - uWind.xy * (l < .5 ? uSharp.z : uSharp.w); float held = l < .5 ? textureLod(uWas, back_, 0.).r : textureLod(uWas, back_, 0.).g; from -= 1.15 * smoothstep(.72, .97, held);
  // It breaks down its front: where the water falls away the way the wave runs. And what is thick thins out at once, what is thin stays.
  float fall = -dot(textureLod(uSeaField, vec3(vUv, l), 0.).xy, uWind.xy), now = smoothstep(from, from + .5, c) * smoothstep(-.05, .06, fall);
  vec2 keep = mix(uKeep.xy, uKeep.xy * uKeep.xy * uKeep.xy * uKeep.xy * uKeep.xy, smoothstep(.45, .95, was)); if (l < .5) was.r = max(was.r * keep.x, now); else was.g = max(was.g * keep.y, now);
  if (uWind.w > .5) was = vec2(textureLod(uSeaField, vec3(vUv, 0.), 0.).a, textureLod(uSeaField, vec3(vUv, 1.), 0.).a);
  o = vec4(was, 0., 1.);
}`,
};

export class FoamHistory {
  constructor(triangle, camera) {
    const make = () => new WebGLRenderTarget(FOAM_PX, FOAM_PX, { type: HalfFloatType, format: RGFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, colorSpace: NoColorSpace, anisotropy: 8 });
    this.pair = [make(), make()]; this.camera = camera; this.u = { uSeaField: { value: null }, uWas: { value: null }, uWind: { value: new Vector4(1, 0, 0, 1) }, uKeep: { value: new Vector4() }, uSharp: { value: new Vector4() } };
    const m = new Mesh(triangle, new RawShaderMaterial({ name: 'sea-foam', glslVersion: GLSL3, ...SHADER, uniforms: this.u, depthTest: false, depthWrite: false, blending: NoBlending })); m.frustumCulled = false; m.matrixAutoUpdate = false;
    this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(m); this.since = [0, 0]; this.turn = 0; this.fresh = true;
  }
  prepare(renderer) { return renderer.compileAsync(this.scene, this.camera); }
  reset() { this.fresh = true; }
  /** What the wind of now makes: sharp [2] one over the crests' usual curve (a texel's change of slope), from [2] how many of those a crest must have to break, keepS [2] seconds a patch lasts, speed [2] how fast such crests run (uv a second). */
  weather(sharp, from, keepS, speed) { this.sharp = sharp; this.speed = speed; this.from = from; this.keepS = keepS; }
  /** One tile a frame. field: the wave tiles, whose uv have not moved. */
  step(renderer, field, dt, windX, windZ) {
    if (!this.from) return;
    this.since[0] += dt; this.since[1] += dt; const l = this.turn, u = this.u, w = u.uWind.value, s = this.since[l]; this.since[l] = 0; this.turn = 1 - l;
    u.uSeaField.value = field; u.uWas.value = this.pair[0].texture; w.set(windX, windZ, l, this.fresh ? 1 : 0); u.uKeep.value.set(Math.exp(-s / this.keepS[0]), Math.exp(-s / this.keepS[1]), this.from[0], this.from[1]);
    u.uSharp.value.set(...this.sharp, this.speed[0] * s, this.speed[1] * s);
    renderer.setRenderTarget(this.pair[1]); renderer.render(this.scene, this.camera); this.pair.reverse(); this.fresh = false; FOAM_UNIFORMS.uSeaFoam.value = this.pair[0].texture;
  }
  dispose() { for (const t of this.pair) t.dispose(); this.scene.children[0].material.dispose(); FOAM_UNIFORMS.uSeaFoam.value = null; }
}
