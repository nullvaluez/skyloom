import { DataTexture, DataUtils, GLSL3, HalfFloatType, LinearFilter, RedFormat, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { citySky } from '../../city-night.js';
import { CITY_FIELD_GLSL, CITY_FIELD_UNIFORMS } from '../../wild/city.js';
import { nightLightsAtlas } from '../../living-ground.js';

const N = 64, SPAN_M = 64000, WORLD = 40075016.68557849, ROWS = 8; // rows a frame
const mod = (v, n) => ((v % n) + n) % n;

/**
 * The light of the real city below, for the undersides of clouds at night: 64 km
 * round the aircraft, a kilometre a texel, blurred as far as a cloud base is high.
 *
 * The satellite's night lights say where a town is, but New York is one white patch
 * of 50 km in them. What tells its towers from its suburbs is the survey of built
 * mass the ground draws with (../../wild/city.js), within ten kilometres. So the
 * satellite's map (read a few rows a frame when the aircraft has moved on; before it
 * is there, the list of cities) is a faint floor, and the survey is the light.
 */
const FRAGMENT = /* glsl */ `
precision highp float;precision highp int;
layout(location=0) out vec4 o;
uniform sampler2D uFar;
uniform vec4 uFrom;     // the map's middle and a texel of it, scene units
uniform vec3 uSceneEye;
#define cameraPosition uSceneEye
${CITY_FIELD_GLSL}
void main(){
  // A base 1,200 m up sees the ground through this kernel: half of its light comes from within 800 m.
  float sum=0.,all=0.;
  for(int i=0;i<28;i++){
    float r=sqrt((float(i)+.5)/28.)*2.4,a=float(i)*2.39996,w=1./((1.+.7*r*r)*(1.+.7*r*r));
    sum+=w*(1.-exp(-wcMass(uFrom.xy+(gl_FragCoord.xy-${N / 2}.+r*vec2(cos(a),sin(a)))*uFrom.z)/11.));all+=w;
  }
  float far=texelFetch(uFar,ivec2(gl_FragCoord.xy),0).r;
  o=vec4(max(sum/all,.14*far*far),0.,0.,1.);
}`;

export class CityLight {
  constructor(vertexShader, uSceneEye) {
    this.far = new DataTexture(new Uint16Array(N * N), N, N, RedFormat, HalfFloatType);
    this.target = new WebGLRenderTarget(N, N, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.texture = this.target.texture;
    this.texture.name = 'sky-city-light';
    this.material = new ShaderMaterial({ name: 'sky-city-light', glslVersion: GLSL3, vertexShader, fragmentShader: FRAGMENT, uniforms: { ...CITY_FIELD_UNIFORMS, uFar: { value: this.far }, uFrom: { value: new Vector4() }, uSceneEye }, depthTest: false, depthWrite: false, toneMapped: false });
    this.age = 0; // frames since it was drawn
    this.raw = new Float32Array(N * N);
    this.soft = new Float32Array(N * N);
    this.row = 0; // N: the map is done
    this.at = null; // the map's middle, absolute scene coordinates
    this.next = null;
    this.ready = -1;
  }

  /** x, z: absolute scene coordinates, k: scene units a metre. Writes uSkyCityAt. */
  update(at, x, z, k, night) {
    if (night <= 0) return at.setW(0);
    const atlas = nightLightsAtlas(), ready = atlas?.stats.ready ?? 0;
    if (!this.next && (!this.at || Math.hypot(x - this.at[0], z - this.at[1]) > 6000 * k || ready !== this.ready)) {
      this.next = [x, z];
      this.ready = ready;
      this.row = 0;
    }
    if (this.next) {
      for (const end = this.at ? this.row + ROWS : N; this.row < Math.min(N, end); this.row++) this.read(atlas, k);
      if (this.row >= N) this.finish();
    }
    return at.set(0.5 + (x - this.at[0]) / k / SPAN_M, 0.5 + (z - this.at[1]) / k / SPAN_M, 1 / SPAN_M, night);
  }

  /** Twice a second: the survey's tiles come in one by one. */
  render(draw, anchor, k, night) {
    if (night <= 0 || !this.at || (this.age = (this.age + 1) % 30) !== 1) return;
    this.material.uniforms.uFrom.value.set(this.at[0] - anchor.x, this.at[1] - anchor.z, (SPAN_M / N) * k, 0);
    draw(this.material, this.target);
  }

  read(atlas, k) {
    const j = this.row, step = (SPAN_M / N) * k;
    for (let i = 0; i < N; i++) {
      const x = this.next[0] + (i + 0.5 - N / 2) * step, z = this.next[1] + (j + 0.5 - N / 2) * step;
      let sum = 0, n = 0;
      if (atlas) {
        const data = atlas.texture.image.data, scale = atlas.tile / atlas.span;
        for (let q = 0; q < 4; q++) {
          const px = Math.floor((x + ((q & 1) - 0.5) * 0.5 * step + WORLD / 2) * scale), pz = Math.floor((z + ((q >> 1) - 0.5) * 0.5 * step + WORLD / 2) * scale), p = (mod(pz, atlas.size) * atlas.size + mod(px, atlas.size)) * 4;
          if (!data[p + 3]) continue;
          sum += ((data[p] + data[p + 1]) / 510) ** 2;
          n++;
        }
      }
      const r = Math.hypot(i + 0.5 - N / 2, j + 0.5 - N / 2);
      this.raw[j * N + i] = n ? sum / n : 0.45 * citySky.strength * Math.exp(-r * r / 90);
    }
  }

  finish() {
    // A base 1,200 m up is lit from a disc about as wide as it is high.
    for (let pass = 0; pass < 2; pass++) {
      const [from, to] = pass ? [this.soft, this.raw] : [this.raw, this.soft], get = (i, j) => from[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) to[j * N + i] = 0.25 * get(i, j) + 0.125 * (get(i - 1, j) + get(i + 1, j) + get(i, j - 1) + get(i, j + 1)) + 0.0625 * (get(i - 1, j - 1) + get(i + 1, j - 1) + get(i - 1, j + 1) + get(i + 1, j + 1));
    }
    const out = this.far.image.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const edge = Math.min(1, Math.min(i, j, N - 1 - i, N - 1 - j) / 6);
      out[j * N + i] = DataUtils.toHalfFloat(this.raw[j * N + i] * edge);
    }
    this.far.needsUpdate = true;
    this.age = 0;
    this.at = this.next;
    this.next = null;
  }

  dispose() {
    this.far.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
