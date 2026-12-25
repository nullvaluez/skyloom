import { CustomBlending, DstColorFactor, OneFactor, ShaderMaterial, Vector3, ZeroFactor } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { Pool } from './pool.js';

/**
 * What wheels and skin draw on the ground: rubber where a tyre catches up with the runway, ruts through grass, sand and
 * snow, the scratches of a wing tip. Short quads, each written once. They multiply what lies there, so its sun, its
 * shadows and its rain stay as they are. The clock is the flight's: in a rewind they are taken back.
 */
const STEP = 1.2; // m a quad is long before the next one begins
const LIFE = 180; // s
export const MARK = { rubber: 0, grass: 1, snow: 2, sand: 3, scratch: 4 };

const vertexShader = /* glsl */ `
attribute vec2 aCorner; // along 0 or 1, across -1 or 1
attribute vec4 aA, aB, aC; // x, z from, x, z to | y from, to, strength from, to | half width, kind, birth, metres along
uniform vec2 uBendCenter; uniform float uBendK, uTime, uScale, uPx;
varying vec3 vAt; // across -1..1, metres along, strength
flat varying vec4 vMark; // half width m, kind, how fine to look, how far across the light falls
uniform vec3 uSunDir;
void main(){
  float age = uTime - aC.z; gl_Position = vec4(2., 2., 2., 1.);
  vec2 way = aA.zw - aA.xy; float len = length(way); if (age < 0. || age > ${LIFE}. || len < 1e-3) return;
  way /= len; vec2 side = vec2(-way.y, way.x); float h = aCorner.x;
  vec4 w = modelMatrix * vec4(mix(aA.x, aA.z, h), mix(aB.x, aB.y, h) + .02, mix(aA.y, aA.w, h), 1.);
  // Never narrower than a pixel, only paler.
  float dist = distance(w.xyz, cameraPosition), pixel = dist / uPx / uScale, wide = max(aC.x, .7 * pixel);
  w.xz += side * aCorner.y * wide * uScale; float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK;
  vAt = vec3(aCorner.y, aC.w + h * len / uScale, mix(aB.z, aB.w, h) * aC.x / wide * smoothstep(${LIFE}., ${LIFE - 30}., age));
  vMark = vec4(wide, aC.y, log2(max(64. * pixel, 1e-4)), dot(side, uSunDir.xz) * smoothstep(0., .1, uSunDir.y));
  vec4 mv = viewMatrix * w; mv.xyz *= 1. - min(.14 / dist + .002, .3); // it lies on the ground, not in it
  gl_Position = projectionMatrix * mv;
}`;

const fragmentShader = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
varying vec3 vAt; flat varying vec4 vMark;
void main(){
  float x = vAt.x, off = abs(x), kind = vMark.y, soft = max(fwidth(x) * 1.2, .12), across = x * vMark.x, edge = 1. - smoothstep(1. - soft, 1., off);
  // Grain drawn out along the way.
  vec4 n = textureLod(uNoise, vec3(across * 2.6, vAt.y * .11, .13 + .2 * kind), max(0., vMark.z + 1.4)), m = textureLod(uNoise, vec3(across * .5 + .3, vAt.y * .035, .41), max(0., vMark.z - .9));
  float a = vAt.z * edge; vec3 tint;
  if (kind < .5) { // rubber: the shoulders of the tyre press hardest, and it smears in patches
    tint = vec3(.13, .13, .14); a *= mix(.75, 1., smoothstep(.2, .85, off)) * (.62 + .60 * smoothstep(.15, .5, n.r * .6 + m.b * .4));
  } else if (kind > 3.5) { // bare metal on stone: thin bright lines in a dark smear
    float line = smoothstep(.60, .72, textureLod(uNoise, vec3(across * 9., vAt.y * .012, .7), max(0., vMark.z - .2)).g); tint = mix(vec3(.55), vec3(2.6, 2.5, 2.4), line);
  } else { // a rut: its wall toward the sun lies in the shade, the other one catches it
    float wall = -x * vMark.w * smoothstep(.15, .8, off), deep = (1. - off * off) * (.7 + .6 * (n.b - .5));
    vec3 floor_ = kind < 1.5 ? vec3(.52, .46, .34) : kind < 2.5 ? vec3(.74, .83, .96) : vec3(.70, .66, .60);
    tint = mix(vec3(1.), floor_, clamp(deep, 0., 1.)) * (1. + (kind < 1.5 ? .25 : .55) * wall); a *= .75 + .5 * (m.a - .5);
  }
  gl_FragColor = vec4(mix(vec3(1.), tint, clamp(a, 0., 1.)), 1.);
}`;

export class Marks extends Pool {
  constructor() {
    super({
      name: 'effects-marks', most: 1536, parts: [['aA', 4], ['aB', 4], ['aC', 4]], birth: 10, corners: [0, -1, 1, -1, 1, 1, 0, 1], order: -1,
      material: new ShaderMaterial({
        name: 'effects-marks', vertexShader, fragmentShader, transparent: true, depthWrite: false, side: 2,
        uniforms: { ...shareBendUniforms({}), uNoise: { value: null }, uTime: { value: 0 }, uScale: { value: 1 }, uPx: { value: 1000 }, uSunDir: { value: new Vector3(0, 1, 0) } },
        blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      }),
    });
  }
  clear() {
    super.clear();
    this.lines = [];
  }

  /**
   * One line goes on to this point of the scene, or begins there; strength 0 ends it. key: a small number for each line;
   * k: scene units a metre; wide: half its width, m.
   */
  draw(key, x, y, z, k, time, strength, wide, kind) {
    const l = (this.lines[key] ??= { at: -1, along: 0, length: 0, x: 0, y: 0, z: 0, t: 0, kind });
    const on = strength > 0.03;
    const d = this.data;
    // Lifted, wound back or set down elsewhere: whatever comes is another line.
    const goes = l.at >= 0 && l.kind === kind && time > l.t && time - l.t < 0.4 && Math.hypot(x - l.x, z - l.z) < 8 * k;
    if (goes) {
      d[l.at + 2] = x - this.origin.x; d[l.at + 3] = z - this.origin.z; d[l.at + 5] = y; d[l.at + 7] = on ? strength : 0;
      l.length = Math.hypot(d[l.at + 2] - d[l.at], d[l.at + 3] - d[l.at + 1]) / k;
      this.changed(l.at);
    }
    if (!on) l.at = -1;
    else if (!goes || l.length > STEP) {
      const o = this.take(time + LIFE, x, z);
      l.along = goes ? l.along + l.length : 0;
      d[o] = d[o + 2] = x - this.origin.x; d[o + 1] = d[o + 3] = z - this.origin.z; d[o + 4] = d[o + 5] = y; d[o + 6] = d[o + 7] = goes ? strength : 0;
      d[o + 8] = wide; d[o + 9] = l.kind = kind; d[o + 10] = time; d[o + 11] = l.along;
      l.at = o;
      l.length = 0;
    }
    l.x = x; l.y = y; l.z = z; l.t = time;
  }

  end(time, k, px, sunDir) {
    if (!this.send(time)) return;
    this.u.uScale.value = k;
    this.u.uPx.value = px;
    this.u.uSunDir.value.copy(sunDir);
  }
}
