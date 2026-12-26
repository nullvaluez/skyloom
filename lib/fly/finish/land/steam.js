import { BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { KIT_CELLS, PIECE } from '../city/kit.js';
import { cloudVeil } from '../image/api.js';
import { breath } from '../homes/smoke.js';
import { AIR_GLSL } from '../landmarks/air.js';
import { LAYER, SEA_UNIFORMS } from './sea-field.js';

/**
 * Winter steam over the roofs of a town. Some of the cooling towers and stacks
 * that CITY puts there breathe out: warm air rises, bends over with the wind
 * and is gone after a hundred metres. One draw of ribbons that turn to the eye;
 * where a parcel is so many seconds after it left its pipe is the vertex
 * shader's to know.
 */
export const STEAM = 128, REACH_M = 3200;
/** The boilers of a school, a mill, a shopping street: so many of its halls breathe out on a cold day, and a big one's plume leans a hundred metres over its neighbours. One sees it from two thousand feet. */
const HALLS = { share: 0.085, wide: [13, 30], most: [1.1, 2.3], great: [0.008, 0.6, 5.6] /* one in ten of the widest that steam is a plant with a plume of its own, four hundred metres long, seen from four miles */ }, SPAN = (2 * Math.PI * 6378137) / 2 ** 14;
const LONG = 14;
/** Which roof pieces steam, how many of 256, and how much at most. */
const SOURCES = [[PIECE.cooler, 26, 2.1], [PIECE.chiller, 9, 1.4], [PIECE.lift, 4, 1.1]];

const VERTEX = /* glsl */ `
#include <common>
#include <fly_image>
${AIR_GLSL}${cloudVeil.glsl}
uniform float uTime, uK, uBendK; uniform vec2 uBendCenter; uniform vec4 uBlow; // wind to x and z (m/s), its speed, how cold it is 0..1
uniform vec3 uFrom; // how long it lasts in this air (s), -, how far steam is drawn
attribute vec4 aFrom, aWhat; // where and since when; a number of its own, strength, how much farther it is seen
varying vec4 vS; varying vec3 vSide, vTo, vAir, vThrough; varying float vShow, vNumber; // vS: across, seconds old, left at, half as wide
// A parcel t seconds after it left its pipe, true metres (Briggs: a warm plume in a cross wind).
vec3 way(float t) {
  float u = max(uBlow.z, 1.2), rise = 2.4 * (1. - exp(-1.3 * t)) + 2.7 * aWhat.y * pow(u, -.33) * pow(t, .67), off = .16 * t * sin(.42 * t - .30 * uTime + 40. * aWhat.x) + .03 * t * t * (aWhat.x - .5);
  vec2 on = uBlow.xy / u; return vec3(uBlow.x * t - on.y * off, rise, uBlow.y * t + on.x * off);
}
void main() {
  float lasts = uFrom.x * (.6 + .4 * aWhat.y), age = position.y * lasts, since = max(0., uTime - aFrom.w);
  vec3 p = way(age), along = normalize(way(age + .4) - p), wide = vec3(0.); float r = .6 + .30 * p.y + .035 * uBlow.z * age;
  vec4 w = modelMatrix * vec4(aFrom.xyz, 1.); w.xyz += p * vec3(uK, 1., uK);
  vTo = (cameraPosition - w.xyz) / vec3(uK, 1., uK); float far_ = length(vTo); vTo /= max(far_, 1.);
  vSide = cross(along, vTo); float flat_ = length(vSide); vSide /= max(flat_, .02);
  float own = r; r = max(r, far_ * mix(.0011, .0018, smoothstep(0., .15, position.y))); // five pixels wide at least, and paler for it: a thread is a scratch on the picture
  w.xyz += vSide * position.x * r * vec3(uK, 1., uK);
  vS = vec4(position.x, age, uTime - age, r); vNumber = aWhat.x; vShow = uBlow.w * own / r * (1. - smoothstep(.62, 1., far_ / (uFrom.z * (1. + aWhat.z)))) * smoothstep(0., .06, position.y + .01) * pow(1. - position.y, 1.25) * smoothstep(age, age + 1.5, since) * smoothstep(.0, .25, flat_);
  float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; vec4 at = viewMatrix * w;
  gl_Position = projectionMatrix * at; vShow *= flyVeil(gl_Position, far_); lmAir(-vTo, far_, vAir, vThrough);
  if (vShow <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
#include <common>
#include <fly_image>
uniform sampler2DArray uSeaField; uniform vec3 uCinemaKey, uCinemaKeyColor, uGlow; uniform vec4 uBlow, uSkyLight;
varying vec4 vS; varying vec3 vSide, vTo, vAir, vThrough; varying float vShow, vNumber;
void main() {
  // Puffs keep their shape while they are carried on; only their edge frays.
  float x = vS.x, old = clamp(vS.y / 12., 0., 1.); vec2 at = vec2(x * vS.w + 31. * vNumber, vS.z * max(uBlow.z, 2.));
  float big = texture(uSeaField, vec3(at / 150., ${LAYER.noise}.)).a, small = texture(uSeaField, vec3(at.yx / 52., ${LAYER.noise}.)).a, n = .60 * big + .40 * small;
  float body = smoothstep(-.05, mix(.55, 1.1, old), 1. - x * x + .85 * n - .25), cover = body * (.55 + .45 * smoothstep(-.35, .45, n)) * vShow;
  if (cover < .004) discard;
  vec3 out_ = normalize(vSide * x + vTo * sqrt(max(0., 1. - x * x)) + vec3(0., .5 * n, 0.));
#ifdef FLY_IMAGE
  vec3 sun = flyF.sunE.rgb, sky = flyF.amb[0].rgb, ground = flyF.amb[1].rgb;
#else
  vec3 sun = uCinemaKeyColor, sky = uSkyLight.rgb, ground = uSkyLight.rgb * .4;
#endif
  // Lit side and shaded side, and the glow of a thin edge against the sun.
  float toward = .5 + .5 * dot(out_, uCinemaKey), against = max(0., -dot(vTo, uCinemaKey)); against *= against; against *= against;
  vec3 light = sun * (.16 + .62 * toward * toward + 1.5 * against * (1. - .7 * body)) + mix(ground, sky, .5 + .4 * out_.y) + uGlow * (.6 - .4 * out_.y);
  gl_FragColor = vec4(vec3(.90, .91, .93) * RECIPROCAL_PI * light * vThrough + vAir, .86 * cover);
}`;

export class Steam {
  constructor() {
    const g = new InstancedBufferGeometry(), at = [], index = [];
    for (let i = 0; i <= LONG; i++) { at.push(-1, i / LONG, 0, 1, i / LONG, 0); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.instanceCount = 0;
    for (const name of ['aFrom', 'aWhat']) { const a = new InstancedBufferAttribute(new Float32Array(STEAM * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); }
    this.uniforms = { ...CINEMA_UNIFORMS, ...cloudVeil.uniforms, ...shareBendUniforms({}), uSeaField: SEA_UNIFORMS.uSeaField, uTime: { value: 0 }, uK: { value: 1 }, uBlow: { value: new Vector4(3, 0, 3, 0) }, uFrom: { value: new Vector3(0, 0, REACH_M) }, uGlow: { value: new Vector3() }, uSkyLight: { value: new Vector4(0.6, 0.8, 1.2, 0) } };
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'land-steam', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true }));
    this.mesh.name = 'land-steam'; this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.born = new Map(); this.floor = new Map(); this.looked = -9; this.reach = REACH_M; this.stats = { plumes: 0 };
  }

  /** The nearest pieces that steam, from the runs CITY has laid out (city/kit-layer.js). x, z: map place of the aircraft; k: scene units a metre. */
  _find(chunks, x, z, k, now, homes, heightAt) {
    const found = [], reach = REACH_M * k, all = KIT_CELLS * KIT_CELLS;
    // Shops, schools and sheds of the suburbs (homes/halls.js), by their plans: u, v in the tile, half as wide as they are, how high.
    for (const t of homes ?? []) {
      const s = t.state === 'live' && t.solid; if (!s) continue; const wx = (t.tx - 2 ** 13) * SPAN, wz = (t.ty - 2 ** 13) * SPAN; if (Math.hypot(Math.max(0, Math.abs(wx + SPAN / 2 - x) - SPAN / 2), Math.max(0, Math.abs(wz + SPAN / 2 - z) - SPAN / 2)) > reach) continue;
      for (let i = 0; i < s.length; i += 4) {
        const wide = (s[i + 2] - HALLS.wide[0]) / (HALLS.wide[1] - HALLS.wide[0]), dice = ((s[i] * 7919.7 + s[i + 1] * 3571.3) % 1 + 1) % 1; if (wide < 0 || dice >= HALLS.share) continue; const px = wx + s[i] * SPAN, pz = wz + s[i + 1] * SPAN, d = Math.hypot(px - x, pz - z); if (d >= reach) continue;
        const key = Math.round(px) * 1e5 + (Math.round(pz) % 1e5); let y = this.floor.get(key); if (y === undefined) { y = heightAt?.(px, pz); if (!Number.isFinite(y)) continue; this.floor.set(key, y); }
        const great = dice < HALLS.great[0] && wide > HALLS.great[1]; found.push({ x: px, y: y + s[i + 3] + (great ? 14 : 1.2), z: pz, d: great ? 0 : d * 0.7, seed: dice / HALLS.share, most: great ? HALLS.great[2] : HALLS.most[0] + (HALLS.most[1] - HALLS.most[0]) * Math.min(1, wide), far: great ? 1.2 : 0 });
      }
    }
    for (const c of chunks) {
      const b = c.kit?.baked; if (!b?.whole || !c.mesh?.visible || Math.max(Math.abs(c.cx - x), Math.abs(c.cz - z)) - c.kit.span / 2 > reach) continue;
      for (const [kind, share, most] of SOURCES) for (let p = c.kit.start[kind * all], to = c.kit.start[kind * all + all]; p < to; p++) {
        const dice = b.T[p * 4 + 2]; if (dice >= share || b.P[p * 3 + 1] < -9e3) continue;
        const px = b.ox + b.P[p * 3], pz = b.oz + b.P[p * 3 + 2], d = Math.hypot(px - x, pz - z);
        if (d < reach) found.push({ x: px, y: b.P[p * 3 + 1] + 2.6, z: pz, d, seed: dice / share, most });
      }
    }
    found.sort((a, b) => a.d - b.d); this.reach = found.length > STEAM ? found[STEAM].d / k : REACH_M;
    const g = this.mesh.geometry, { aFrom, aWhat } = g.attributes, born = new Map(), ox = Math.round(x / 1000) * 1000, oz = Math.round(z / 1000) * 1000, n = Math.min(STEAM, found.length);
    for (let i = 0; i < n; i++) {
      const f = found[i], key = Math.round(f.x) * 1e5 + Math.round(f.z) % 1e5, since = this.born.get(key) ?? (this.first ? now - 60 : now); born.set(key, since); // the first ones have steamed for a while
      aFrom.setXYZW(i, f.x - ox, f.y, f.z - oz, since); aWhat.setXYZW(i, f.seed, f.most * (f.far ? 1 : 0.45 + 0.55 * ((f.seed * 7.31) % 1)), f.far ?? 0, 0);
    }
    this.first = false; this.born = born; g.instanceCount = this.stats.plumes = n; this.mesh.position.set(ox, 0, oz); aFrom.needsUpdate = aWhat.needsUpdate = true;
  }

  /** ctx: { chunks (the city's), x, z, k, now, epoch, windX, windZ (m/s), tempC (at the ground), glow: light from the streets below } */
  update({ chunks, x, z, k, now, epoch, windX, windZ, tempC, humidity = 72, glow, homes = null, heightAt = null }) {
    const u = this.uniforms, cold = Math.min(1, Math.max(0, (11 - tempC) / 11));
    if (epoch !== this.epoch) { this.epoch = epoch; this.born.clear(); this.floor.clear(); this.first = true; this.looked = -9; }
    if (cold > 0 && (chunks || homes) && now - this.looked > (this.stats.plumes ? 1.5 : 0.5)) { this.looked = now; this._find(chunks ?? [], x, z, k, now, homes, heightAt); }
    this.mesh.visible = cold > 0 && this.stats.plumes > 0 && !!SEA_UNIFORMS.uSeaField.value; if (!this.mesh.visible) return;
    u.uTime.value = now; u.uK.value = k; u.uBlow.value.set(windX * 0.8, windZ * 0.8, Math.hypot(windX, windZ) * 0.8, cold); u.uFrom.value.x = Math.min(17, 1.25 * breath(tempC, humidity, Math.hypot(windX, windZ) * 0.8, 12)); u.uFrom.value.z += (this.reach - u.uFrom.value.z) * 0.02; u.uGlow.value.fromArray(glow);
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** What a place's air is like by season alone, where no weather is known (C). lat in degrees, decl: the sun's declination in radians. */
export const usualTemp = (lat, decl) => { const off = Math.abs(lat - (decl * 180) / Math.PI); return 29 - off * off * 0.0063; };
