import * as ATMOSPHERE from '../../atmosphere/model.js';
import { PHYS_SKY_ACTIVE, physSkyCpu } from '../../atmosphere/runtime.js';
import { hourAt, twilightAt } from './hours.js';

/**
 * The first sky. The real one needs a map from a worker and ten programs, and the longest of them links for minutes on a busy PC;
 * until all of it stands this one is there: the same colours, worked out on the processor for seven heights over the horizon toward
 * the sun, across it and away from it, laid over the picture by one tiny program together with a plain air on the land.
 */
export const FIRST_ROWS = 7;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** el: degrees of sun; km: height of the eye. Writes FIRST_ROWS * 3 colours (Vector3): each height toward the sun, across, away. The painting is that of sky-table.js, without its fine parts. */
export function paintFirstSky(out, el, evening, km, night) {
  const { p, trans, ms } = physSkyCpu(), mu = Math.sin((el * Math.PI) / 180), hour = hourAt(el, evening), dusk = twilightAt(el), light = PHYS_SKY_ACTIVE.sunIlluminance * hour.gain;
  for (let row = 0; row < FIRST_ROWS; row++) for (let j = 0; j < 3; j++) {
    const up = (row / (FIRST_ROWS - 1)) ** 2, c = 1 - j, near = c > 0 ? 1 : 0, far = c < 0 ? 1 : 0;
    let v = ATMOSPHERE.skyRadiance(p, trans, ms, Math.max(0.001, km), Math.max(up, 0.004), c, mu, 12).map((x) => x * light);
    const l = lum(v), mid = Math.exp(-(((up - 0.1) / 0.1) ** 2));
    v = v.map((x, i) => Math.max(0, mix(l, x, hour.sat)) * mix(1, hour.mid[i], mid));
    const base = near ? hour.sun : far ? hour.away : hour.side, fit = mix(1, l / Math.max(lum(base), 1e-5), 0.35 * (1 - far)), low = Math.exp(-((up / hour.band[near ? 0 : 1]) ** 1.25)) * Math.min(1, hour.share * (1 + 0.25 * far));
    v = v.map((x, i) => mix(x, base[i] * fit, low));
    if (dusk.share > 0) v = v.map((x, i) => {
      const high = Math.log(dusk.high[i]), west = (0.5 + 0.5 * c) ** 2.6;
      let d = mix(Math.log(base[i]), mix(high + 0.12, Math.log(dusk.glow[i]), west), smooth(0, 0.18, up));
      d = mix(mix(d, high, smooth(0.13, 0.42, up)), Math.log(dusk.top[i]), smooth(0.3, 1, up));
      return mix(x, Math.exp(d), dusk.share);
    });
    out[row * 3 + j].set(v[0] + night * 0.0014, v[1] + night * 0.003, v[2] + night * 0.0068);
  }
  return hour;
}

/** The program. uFirst: the colours above; uFirstAir: air on the way (1/m), clear metres, 1/m2, where the land ends (m); uFirstShow: how much of it is seen. */
export const FIRST_GLSL = /* glsl */ `
uniform sampler2D inputBuffer;uniform vec3 uFirst[${FIRST_ROWS * 3}];uniform vec4 uFirstAir;uniform vec3 uFirstSun;uniform float uFirstShow;
varying vec2 vUv;
vec3 firstRow(int i,float near,float far){i=clamp(i,0,${FIRST_ROWS - 1})*3;return uFirst[i+1]*(1.-near-far)+uFirst[i]*near+uFirst[i+2]*far;}
vec3 firstSky(vec3 dir){
  float c=dot(normalize(dir.xz+1e-6),normalize(uFirstSun.xz+1e-6)),near=pow(max(c,0.),2.4),far=pow(max(-c,0.),1.3),x=sqrt(clamp(dir.y+uSkyProjZ.w,0.,1.))*${(FIRST_ROWS - 1).toFixed(1)}+.5,f=fract(x);int i=int(x);
  return firstRow(i-1,near,far)*.5*(1.-f)*(1.-f)+firstRow(i,near,far)*(.5+f*(1.-f))+firstRow(i+1,near,far)*.5*f*f; // no kink where two heights meet
}
void main(){
  float perZ;vec3 dir=skyRay(vUv,perZ),scene=texture2D(inputBuffer,vUv).rgb;float z=skyZ(ivec2(vUv*vec2(textureSize(sceneDepth,0)))),s=z*perZ;
  if(z>1e8)scene=firstSky(dir)+vec3(40.,36.,30.)*smoothstep(.999984,.999991,dot(dir,uFirstSun))*step(0.,uFirstSun.y);
  else{
    vec3 rim=firstSky(vec3(dir.x,.012-uSkyProjZ.w,dir.z)),left=exp(-(uFirstAir.x*max(0.,s-uFirstAir.y)+uFirstAir.z*s*s)*vec3(.9,1.,1.12))*(1.-smoothstep(.5*uFirstAir.w,.97*uFirstAir.w,s));
    scene=scene*left+rim*(1.-left);
  }
  gl_FragColor=vec4(clamp(scene,vec3(0.),vec3(6e4)),uFirstShow);
}`;
