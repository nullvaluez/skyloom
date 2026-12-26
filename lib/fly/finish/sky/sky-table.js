import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { SKY_PHYSICAL_GLSL } from '../../cinema-sky.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { CITY_NIGHT_ON, citySky } from '../../city-night.js';
import { hazeGroundY } from '../../cloud-calm.js';
import { eveningShare } from '../../wild/mood.js';
import { Quad } from '../image/quad.js';
import { linked } from '../pace/when-linked.js';
import { SKY_TABLE_MAP_GLSL, SKY_TABLE_SIZE } from './air-glsl.js';
import { hourAt, twilightAt } from './hours.js';
import { SKY_TABLE_UNIFORMS } from './uniforms.js';
import { skyPano } from './pano.js';

const EARTH_M = 6371000;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const FRAGMENT = /* glsl */ `
${SKY_PHYSICAL_GLSL}
${SKY_TABLE_MAP_GLSL}
uniform vec4 uHourSun,uHourSide; // light along the horizon, height of its band
uniform vec3 uHourAway,uHourMid,uHourSky; // -; hue of the sky just above it; share of that light, gain and saturation of the sky above
uniform vec4 uDuskTop,uHourBelt; // the painted twilight, as a logarithm, its share; the belt opposite a low sun, its height
uniform vec3 uDuskHigh,uDuskGlow;uniform vec2 uNight;uniform float uBeltShows; // uNight: the light of the stars and of the moon in the air
void main(){
  vec3 ray=skyTableRay(gl_FragCoord.xy);float up=max(ray.y+uSkyTableAt.z,0.);
  const vec3 LUM=vec3(.2126,.7152,.0722);
  vec3 sky=pskySky(ray)*uPskySunIllum*uHourSky.y;float l=dot(sky,LUM);
  sky=max(vec3(0.),mix(vec3(l),sky,uHourSky.z));
  float at=(up-.1)/.1;sky*=mix(vec3(1.),uHourMid,exp(-at*at));
  vec2 h=normalize(ray.xz+1e-6);float c=clamp(dot(h,uSkyTableAt.xy),-1.,1.),near=pow(max(c,0.),2.4),far=pow(max(-c,0.),1.3);
  vec3 rim=mix(mix(uHourSide.rgb,uHourAway,far),uHourSun.rgb,near);
  // The physical light round the sun stays: the band brings the colour, and lifts it where that is dim.
  float t=up/mix(uHourSide.w,uHourSun.w,near),low=exp(-pow(t,1.25));
  rim*=mix(1.,l/max(dot(rim,LUM),1e-5),.35*(1.-far));
  sky=mix(sky,rim,low*mix(uHourSky.x,min(1.,uHourSky.x*1.25),far)*(1.-uPskyGrade.y));
  if(uDuskTop.w>0.){
    // Light falls from the west: orange, cream, then through green-blue into the blue overhead.
    float west=pow(.5+.5*c,2.6);
    vec3 low=log(mix(mix(uHourSide.rgb,uHourAway,far),uHourSun.rgb,near)),d=mix(low,mix(uDuskHigh+.12,uDuskGlow,west),smoothstep(0.,.18,up));
    d=mix(d,uDuskHigh,smoothstep(.13,.42,up));d=mix(d,uDuskTop.rgb,smoothstep(.3,1.,up));
    sky=mix(sky,exp(d),uDuskTop.w);
  }
  // Opposite the sun lies the shadow of the earth, grey-blue, and a belt of rose on it.
  float b=(up-uHourBelt.w)/(.52*uHourBelt.w+.012);sky=mix(sky,uHourBelt.rgb,uBeltShows*pow(max(.5-.5*c,0.),2.2)*exp(-b*b));
  float high=pow(clamp(ray.y,0.,1.),.46);
  sky+=uNight.x*mix(vec3(.0018,.0036,.0078),vec3(.0004,.0012,.0040),high);
  if(uNight.y>0.){ // the moonlit sky after Krisciunas and Schaefer (1991), a shade steeper: pale round the moon and at the rim, nearly black overhead
    float s=clamp(ray.y,0.,1.),c=clamp(dot(ray,uCinemaMoon),-1.,1.),f=(1.06+c*c+2.5*pow(10.,-degrees(acos(c))/20.))/1.505;
    float h=pow((1.-pow(10.,-.0688/sqrt(.04+.96*s*s)))/.329,1.7),pale=.8*clamp((h-.9)/1.2,0.,1.)+.125*clamp(f-1.2,0.,2.);
    sky+=.0046*uNight.y*f*h*mix(vec3(.43,1.02,2.45),vec3(.72,1.03,1.56),pale);
  }
  ${CITY_NIGHT_ON ? `// A town's glow is a wide dim amber light some degrees high, more of it here than there; as a thin line it was a planet's rim.
  // It stands in for some of the blue there: added to it, it would be pink.
  float town=max(0.,uCityAir.z+dot(ray.xz,uCityAir.xy))*(.34*exp(-up/.034)+.17*exp(-up/.13))*(.82+.18*sin(4.*h.x+2.6*sin(3.*h.y+.7)));
  sky=sky*(1.-.45*min(town,1.))+vec3(.031,.0205,.0105)*town;` : ''}
  sky=mix(sky,mix(uPskyVeilH,uPskyVeilZ,high),uPskyGrade.y);
  oColor=vec4(max(sky,vec3(0.)),1.);
}`;

/** Draws the table and keeps the numbers of the air. Once a frame, after the atmosphere's own tables and before anything that shows or reflects the sky. */
export class SkyTable {
  constructor() {
    const [w, h] = SKY_TABLE_SIZE;
    this.target = new WebGLRenderTarget(w, 2 * h, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping });
    this.target.texture.name = 'sky-table';
    const { uSkyTable: _own, ...shared } = CINEMA_UNIFORMS; // it cannot read itself
    this.quad = new Quad('sky-table', FRAGMENT, { ...shared, uHourSun: { value: new Vector4() }, uHourSide: { value: new Vector4() }, uHourAway: { value: new Vector3() }, uHourMid: { value: new Vector3() }, uHourSky: { value: new Vector3() },
      uDuskTop: { value: new Vector4() }, uHourBelt: { value: new Vector4() }, uBeltShows: { value: 0 }, uDuskHigh: { value: new Vector3() }, uDuskGlow: { value: new Vector3() }, uNight: { value: new Vector2() } });
    this.copy = new Quad('sky-pano-copy', `uniform sampler2D uFrom;void main(){oColor=texelFetch(uFrom,ivec2(gl_FragCoord.xy)-ivec2(0,${h}),0);}`, { uFrom: { value: null } });
    this.hour = null;
  }

  update(gl, runtime, eyeM) {
    const e = runtime.cinemaEnvironment;
    if (!e || !CINEMA_UNIFORMS.uPskyView.value) return;
    const ready = [this.quad, this.copy].map((q) => linked(gl, q.scene, q.camera, this.target));
    if (ready.includes(false)) return;
    const el = (Math.asin(clamp(e.sunDir[1], -1, 1)) * 180) / Math.PI, evening = eveningShare(runtime.sun), U = SKY_TABLE_UNIFORMS, q = this.quad.uniforms;
    if (!this.hour || Math.abs(el - this.el) > 0.002 || evening !== this.evening) Object.assign(this, { hour: hourAt(el, evening), dusk: twilightAt(el), el, evening });
    const row = this.hour, eye = Math.max(0, eyeM), agl = Math.max(0, eyeM - hazeGroundY(runtime, runtime.flight?.groundElev ?? 0));
    // The table is finest toward the brightest thing. When all light of the sun is gone (hours.js), that is the moon.
    const [x, , z] = el < -14.5 && e.moonDir[1] > 0 ? e.moonDir : e.sunDir, flat = Math.hypot(x, z);
    if (flat > 1e-3) U.uSkyTableAt.value.set(x / flat, z / flat, 0, 0);
    U.uSkyTableAt.value.z = Math.sqrt((2 * eye) / EARTH_M);
    q.uHourSun.value.set(...row.sun, row.band[0]);
    q.uHourSide.value.set(...row.side, row.band[1]);
    q.uHourAway.value.set(...row.away);
    q.uHourMid.value.set(...row.mid);
    q.uHourSky.value.set(row.share, row.gain, row.sat);
    const { top, high, glow } = Object.fromEntries(['top', 'high', 'glow'].map((n) => [n, this.dusk[n].map(Math.log)]));
    q.uDuskTop.value.set(...top, this.dusk.share);
    q.uDuskHigh.value.set(...high);
    q.uDuskGlow.value.set(...glow);
    q.uHourBelt.value.set(...this.dusk.belt, this.dusk.beltAt);
    q.uBeltShows.value = this.dusk.shows;
    const dark = 1 - smooth(-13, -6, el), moon = runtime.sky?.field.moon ?? 0;
    q.uNight.value.set(dark * (1 - 0.75 * moon), dark * moon);
    // From high up the same air is seen end on and would be a white sheet, and there one wants to see far; over a city people came to see the city.
    const thin = (1 - 0.35 * citySky.strength) * (1 - 0.76 * smooth(900, 4600, agl));
    U.uSkyHaze.value.set((row.haze[0] / 1000) * thin * (1 + 2.5 * e.fog), row.haze[1] * 1000 + 0.35 * agl, agl, smooth(4, 16, el));
    U.uSkyThin.value.set(...row.thin);
    // What falls: 1 rain, which has a bow in it, -1 snow, which has none.
    const { rain = 0, snow = 0 } = runtime.sky?.field ?? {}, falls = snow > rain ? -1 : smooth(1, 3, runtime.weather?.wx?.tempC ?? 14);
    U.uSkyFar.value.set(Math.sqrt(2 * EARTH_M * Math.max(30, eye)), 5000 - 3500 * U.uSkyHaze.value.w + 1.5 * agl, 170 * (1 - 0.7 * smooth(1500, 5000, agl)), falls);
    // Below the sky alone, above it the sky with its clouds, as the last frame left it.
    const [w, h] = SKY_TABLE_SIZE, clears = gl.autoClear;
    gl.autoClear = false; // one half must not wipe the other
    this.target.viewport.set(0, 0, w, h);
    this.quad.render(gl, this.target);
    if (skyPano.texture) {
      this.copy.uniforms.uFrom.value = skyPano.texture;
      this.target.viewport.set(0, h, w, h);
      this.copy.render(gl, this.target);
    }
    gl.autoClear = clears;
    gl.setRenderTarget(null);
    U.uSkyTable.value = this.target.texture;
  }

  dispose() {
    if (SKY_TABLE_UNIFORMS.uSkyTable.value === this.target.texture) SKY_TABLE_UNIFORMS.uSkyTable.value = null;
    this.target.dispose();
    this.quad.dispose();
    this.copy.dispose();
  }
}
