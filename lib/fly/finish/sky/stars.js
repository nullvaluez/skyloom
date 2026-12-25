import { BufferAttribute, BufferGeometry, CustomBlending, Matrix3, OneFactor, Points, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { citySky } from '../../city-night.js';
import { equatorialToScene, localSiderealRad } from '../../night-sky.js';
import { random } from './cloud-map.js';
import { BRIGHT_STARS } from './star-catalogue.js';

const FAINT = 7600, DEG = Math.PI / 180;
const POLE = [192.86 * DEG, 27.13 * DEG]; // of the Milky Way
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const VERTEX = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
#define SKY_OPEN(z) (z<1e-7)
#define SKY_DEEP 0.
#else
#define SKY_OPEN(z) (z>.9999999)
#define SKY_DEEP 1.
#endif
attribute vec3 tint;
attribute vec2 aStar;    // magnitude, chance
uniform mat3 uTurn;      // from the stars' own frame to east, up, south here and now
uniform vec4 uSky;       // the faintest magnitude one sees, time (s), how much they twinkle, how deep the horizon lies (sine)
uniform float uScale;    // scene units a metre
uniform sampler2D uCloudLight,sceneDepth;
varying vec3 vTint;varying vec2 vWide; // size of the point, width of the star (pixels)
void main(){
  vec3 d=uTurn*position;vec4 at=projectionMatrix*viewMatrix*vec4(cameraPosition+d*vec3(uScale,1.,uScale)*1000.,1.);
  gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;vTint=vec3(0.);vWide=vec2(1.);
  float up=d.y+uSky.w;if(at.w<=0.||up<.002)return;
  vec2 uv=at.xy/at.w*.5+.5;
  // Air dims and reddens what stands low.
  float air=min(1./(max(up,0.)+.025),24.)-1.,mag=aStar.x+.11*air;
  float seen=1.-smoothstep(uSky.x-.7,uSky.x+.3,mag);
  if(seen<=0.||any(greaterThan(abs(uv-.5),vec2(.5))))return;
  ivec2 px=ivec2(uv*vec2(textureSize(sceneDepth,0)));
  if(!SKY_OPEN(texelFetch(sceneDepth,px,0).r))return;
  float T=textureLod(uCloudLight,uv,0.).a;
  float shake=uSky.z*(.12+.5*smoothstep(1.5,9.,air)),phase=aStar.y*6.2832,rate=5.+9.*fract(aStar.y*7.31);
  vec3 wave=sin(vec3(uSky.y*rate+phase)+vec3(0.,.9,1.8)*smoothstep(2.,8.,air))*.6+sin(uSky.y*rate*1.73+phase*3.)*.4;
  // A star is a point on every screen: its light says how bright it is. A few burn, most stand at the edge of seeing.
  vTint=tint*exp(-air*vec3(.035,.06,.11))*(1.+shake*wave)*pow(10.,-.33*mag)*.44*seen*T*T;
  float wide=1.+.55*exp(-1.1*(mag+1.46));
  gl_PointSize=ceil(wide*4.6);vWide=vec2(gl_PointSize,wide);
  gl_Position=vec4(at.xy/at.w,SKY_DEEP,1.);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vTint;varying vec2 vWide;
void main(){
  vec2 p=(gl_PointCoord-.5)*vWide.x/vWide.y;float a=exp(-dot(p,p));
  if(a<.01)discard;
  gl_FragColor=vec4(vTint*a,1.);
}`;

/** Colour index B-V to a tint, a little stronger than the eye has it. */
function tintOf(bv) {
  const at = [[-0.3, 0.60, 0.74, 1], [0, 0.78, 0.87, 1], [0.4, 0.98, 0.97, 0.94], [0.8, 1, 0.88, 0.68], [1.5, 1, 0.70, 0.42], [1.9, 1, 0.56, 0.30]];
  let i = 0;
  while (i < at.length - 2 && bv > at[i + 1][0]) i++;
  const t = Math.min(1, Math.max(0, (bv - at[i][0]) / (at[i + 1][0] - at[i][0])));
  return [1, 2, 3].map((c) => at[i][c] + (at[i + 1][c] - at[i][c]) * t);
}

/**
 * The stars: 426 at their real places (star-catalogue.js) and a faint field that grows denser toward the Milky Way,
 * four times as many a magnitude and a half further down, as in the real sky. One draw of points on the finished
 * picture (toNative), sharp at the monitor's own size; a cloud, a ridge or a tower before a star puts it out.
 */
export class Stars {
  constructor() {
    const count = BRIGHT_STARS.length / 4 + FAINT, place = new Float32Array(count * 3), tint = new Uint8Array(count * 3), star = new Float32Array(count * 2), r = random(23);
    const pole = [Math.cos(POLE[1]) * Math.cos(POLE[0]), Math.cos(POLE[1]) * Math.sin(POLE[0]), Math.sin(POLE[1])];
    let n = 0;
    const add = (x, y, z, mag, bv) => {
      place.set([x, y, z], n * 3);
      tint.set(tintOf(bv).map((v) => Math.round(v * 255)), n * 3);
      star.set([mag, r()], n * 2);
      n++;
    };
    for (let i = 0; i < BRIGHT_STARS.length; i += 4) {
      const h = BRIGHT_STARS[i], ra = (Math.floor(h) + ((h % 1) * 100) / 60) * 15 * DEG, dec = BRIGHT_STARS[i + 1] * DEG;
      add(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), BRIGHT_STARS[i + 2], BRIGHT_STARS[i + 3]);
    }
    while (n < count) {
      const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z), x = q * Math.cos(a), y = q * Math.sin(a), off = Math.abs(x * pole[0] + y * pole[1] + z * pole[2]);
      if (r() > 0.36 + 0.64 * Math.exp(-off / 0.2)) continue;
      add(x, y, z, Math.max(3.8, 6.9 + Math.log10(Math.max(1e-6, r())) / 0.5), r() < 0.62 ? 0.3 * r() - 0.15 : 0.3 + 1.2 * r());
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(place, 3));
    g.setAttribute('tint', new BufferAttribute(tint, 3, true));
    g.setAttribute('aStar', new BufferAttribute(star, 2));
    this.uniforms = { uTurn: { value: new Matrix3() }, uSky: { value: new Vector4() }, uScale: { value: 1 }, uCloudLight: { value: null }, sceneDepth: { value: null } };
    this.mesh = new Points(g, new ShaderMaterial({ name: 'sky-stars', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor })); // alpha is IMAGE's
    this.mesh.name = 'sky-stars';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.axis = new Vector3();
  }

  /** el: the sun in degrees. pass: SkyPass, whose clouds and depth stand before the stars. */
  /** moon: how bright the night is by it, 0..1. */
  update({ el, timeMs, latDeg, lonDeg, elapsed, still, dip, k, moon = 0 }, pass) {
    const u = this.uniforms;
    // The brightest come out four degrees after sunset, the last when it is wholly dark; over a city or under the moon never all of them.
    const faintest = -1.5 + 8.2 * smooth(-3, -14, el) - 1.6 * citySky.strength - 0.9 * moon;
    this.mesh.visible = el < -3 && !!pass?.uniforms.uCloudLight.value;
    if (!this.mesh.visible) return;
    u.uCloudLight.value = pass.uniforms.uCloudLight.value;
    u.sceneDepth.value = pass.uniforms.sceneDepth.value;
    const lst = localSiderealRad(timeMs, lonDeg), m = u.uTurn.value.elements;
    [[0, 0], [90 * DEG, 0], [0, 90 * DEG]].forEach(([ra, dec], i) => equatorialToScene(ra, dec, lst, latDeg * DEG, this.axis).toArray(m, i * 3));
    u.uSky.value.set(faintest, elapsed % 3600, still ? 0 : 1, dip);
    u.uScale.value = k;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
