import { HalfFloatType, NormalBlending, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { PSKY_UNIFORMS } from '../../atmosphere/runtime.js';
import { getTrueScaleK } from '../../true-scale.js';
import { Quad } from './quad.js';
import { flyView } from './view.js';

/**
 * The sun in the eye. Its disc is half a degree wide and a hundred thousand
 * times brighter than the sky, so what one sees of it is mostly its glare.
 * One pixel holds how much of the disc the finished picture shows, past
 * clouds, ridges, towers and the aircraft; display.js spreads that light.
 */
const DISC = 900; // scene light of the disc's strongest colour as SKY draws it: far above anything lit, still within reach of the rebuild
const RADIUS = Math.tan((0.267 * Math.PI) / 180), FADE_S = 0.05, LEAVE_S = 0.15;
const SEEN = /* glsl */ `
uniform sampler2D uColor;uniform vec4 uAt;uniform vec2 uDisc; // place and radius, uv; its luminance unhidden, how far to follow this frame
void main(){
  float sum=0.,n=0.;
  if(uAt.z>0.)for(int i=0;i<24;i++){
    float a=float(i)*2.39996,r=sqrt((float(i)+.5)/24.)*.92;vec2 uv=uAt.xy+vec2(cos(a),sin(a))*r*uAt.zw;
    if(any(greaterThan(abs(uv-.5),vec2(.5))))continue;
    sum+=clamp((dot(textureLod(uColor,uv,0.).rgb,vec3(.2126,.7152,.0722))/uDisc.x-.013)/.987,0.,1.);n+=1.; // the brightest cloud rim is less than a hundredth
  }
  oColor=vec4(vec3(sum/max(n,1.)),uDisc.y);
}`;

/** For the display pass: scene light the sun's glare adds along a view ray. uSunE: its light on the eye; uSunAt: where it stands, view space, and how many times a glass magnifies. */
export const SUN_GLARE_GLSL = /* glsl */ `
uniform sampler2D uSunSeen;uniform vec3 uSunE;uniform vec4 uSunAt,uLens;uniform float uRays; // uLens: 1/P00 1/P11 P02 P12
float sunHash(float n){return fract(sin(n*127.1)*43758.5453);}
float sunRing(float a,float n,float s){float p=(a*.15915494+.5)*n,i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(sunHash(mod(i,n)+s),sunHash(mod(i+1.,n)+s),f);}
vec3 sunGlare(vec2 uv){
  if(uSunE.r<=0.)return vec3(0.);
  float seen=texelFetch(uSunSeen,ivec2(0),0).r;if(seen<1e-4)return vec3(0.);
  vec3 r=normalize(vec3(((uv*2.-1.)+uLens.zw)*uLens.xy,-1.))-uSunAt.xyz;
  float t=max(length(r)*57.3,.27)*uSunAt.w,g=uSunAt.w*uSunAt.w*(10./t+5.)/(t*t); // degrees; what the eye scatters (CIE)
  if(t<9.){                                                               // and the fine needles it sees round a light too strong for it
    float a=atan(r.y,r.x),reach=2.+5.*sunRing(a,41.,7.);
    g*=1.+uRays*(4.*sunRing(a,157.,3.)*sunRing(a,61.,11.)-1.)*smoothstep(.35,1.1,t)*(1.-smoothstep(.5*reach,reach,t));
  }
  return uSunE*(.16*seen*g);
}`;

export function createSunGlare() {
  const seen = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  seen.texture.name = 'fly-sun-seen';
  const quad = new Quad('FlySunSeen', SEEN, { uColor: { value: null }, uAt: { value: new Vector4() }, uDisc: { value: { x: 1, y: 1 } } }, { transparent: true, blending: NormalBlending });
  const uniforms = { uSunSeen: { value: seen.texture }, uSunE: { value: new Vector3() }, uSunAt: { value: new Vector4() }, uLens: { value: new Vector4() }, uRays: { value: 0.25 } };
  const at = new Vector3();
  let shown = 0; // s since the disc was last in the picture
  return {
    quad, uniforms,
    /** Before the sky is drawn: its disc in the light it has, not in the light a screen can show. */
    disc(sun) { const c = sun.light, k = DISC / Math.max(c[0], c[1], c[2], 1e-6); PSKY_UNIFORMS.uPskySunDisc.value.set(c[0] * k, c[1] * k, c[2] * k); },
    /** sun: { dir, light, deg } of skylight.js. autoClear must be off. */
    render(gl, picked, sun) {
      const v = flyView, P = v.projection.elements, k = getTrueScaleK(), U = quad.uniforms;
      at.set(sun.dir[0] * k, sun.dir[1], sun.dir[2] * k).transformDirection(v.view);
      const x = (P[0] * at.x + P[8] * at.z) / -at.z, y = (P[5] * at.y + P[9] * at.z) / -at.z, rx = (P[0] * RADIUS) / 2, ry = (P[5] * RADIUS) / 2;
      const inside = at.z < 0 && sun.deg > -1.5 && Math.abs(x) < 1 + rx && Math.abs(y) < 1 + ry;
      shown = v.cut || inside ? 0 : shown + v.dt;
      if (shown > 1.5 || (!inside && v.cut)) { uniforms.uSunE.value.set(0, 0, 0); return; }
      U.uColor.value = picked;
      U.uAt.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5, inside ? rx : 0, ry);
      const c = sun.light, top = Math.max(c[0], c[1], c[2], 1e-6);
      U.uDisc.value.x = (DISC * (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])) / top;
      U.uDisc.value.y = v.cut || v.dt <= 0 ? 1 : 1 - Math.exp(-v.dt / (inside ? FADE_S : LEAVE_S));
      quad.render(gl, seen);
      uniforms.uSunE.value.fromArray(c); uniforms.uSunAt.value.set(at.x, at.y, at.z, Math.max(1, P[5] / 1.8));
      uniforms.uLens.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    },
    dispose() { seen.dispose(); quad.dispose(); },
  };
}
