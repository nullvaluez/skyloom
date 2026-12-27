import { HalfFloatType, NormalBlending, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { Quad } from './quad.js';

/**
 * What a lens does to light: a little of every point is spread wide around it.
 * Down through halves, up again with a wide tent, nothing cut off below a
 * threshold, so a lamp gets its halo and the sun its glare by brightness alone.
 */
const LEVELS = 9;
/** The light of the last picture, each point of it spread wide: what a drop of rain shows of the lamps behind it. */
export const glare = { value: null };
/**
 * Flames in this picture, written by whoever draws one and gone with it: `line` from end to end (x, y of both, 0..1), `wide` half
 * their width in heights of the picture. A flame blinds, but the sky beside it is no darker for it: where the picture judges what
 * lies round a place, a flame counts `counts` of what else is this bright, by day no more than the sky it stands in.
 */
export const flames = { line: [new Vector4(), new Vector4()], wide: [0, 0], counts: 1 };
const DOWN = /* glsl */ `
uniform sampler2D uFrom;uniform vec2 uPx;uniform float uTop;uniform vec4 uFlame[2],uFlameOf; // uFlameOf: half the width of each, the picture's width over its height, the brightest a flame may count
float most;
vec3 at(float x,float y){return min(textureLod(uFrom,vUv+vec2(x,y)*uPx,0.).rgb,vec3(most));}
float calm(vec3 c){return uTop<1e4?1./(1.+max(c.r,max(c.g,c.b))):1.;} // the first step: one glint must not flicker as a disc
void main(){
  most=uTop;
  for(int i=0;i<2;i++)if(uFlameOf[i]>0.){vec2 s=vec2(uFlameOf.z,1.),a=uFlame[i].xy*s,d=uFlame[i].zw*s-a,p=vUv*s-a;
    most=min(most,mix(uFlameOf.w,uTop,smoothstep(1.,1.6,length(p-d*clamp(dot(p,d)/max(dot(d,d),1e-9),0.,1.))/uFlameOf[i])));}
  vec3 a=at(-2.,2.),b=at(0.,2.),c=at(2.,2.),d=at(-2.,0.),e=at(0.,0.),f=at(2.,0.),g=at(-2.,-2.),h=at(0.,-2.),i=at(2.,-2.),
       j=at(-1.,1.),k=at(1.,1.),l=at(-1.,-1.),m=at(1.,-1.);
  vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25;
  float w0=.5*calm(q0),w1=.125*calm(q1),w2=.125*calm(q2),w3=.125*calm(q3),w4=.125*calm(q4);
  oColor=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.);
}`;
const UP = /* glsl */ `
uniform sampler2D uFrom;uniform vec2 uPx;uniform float uSpread;
vec3 at(float x,float y){return textureLod(uFrom,vUv+vec2(x,y)*uPx,0.).rgb;}
void main(){oColor=vec4((at(-1.,1.)+at(1.,1.)+at(-1.,-1.)+at(1.,-1.)+2.*(at(0.,1.)+at(-1.,0.)+at(1.,0.)+at(0.,-1.))+4.*at(0.,0.))/16.,uSpread);}`;

export function createLens() {
  const levels = Array.from({ length: LEVELS }, (_, i) => { const t = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }); t.texture.name = `fly-glare-${i}`; return t; });
  const down = new Quad('FlyGlareDown', DOWN, { uFrom: { value: null }, uPx: { value: new Vector2() }, uTop: { value: 0 }, uFlame: { value: flames.line }, uFlameOf: { value: new Vector4() } });
  const up = new Quad('FlyGlareUp', UP, { uFrom: { value: null }, uPx: { value: new Vector2() }, uSpread: { value: 0 } }, { transparent: true, blending: NormalBlending });
  let used = LEVELS - 1;
  glare.value = levels[0].texture;
  return {
    down, up, texture: levels[0].texture,
    get widest() { return levels[used - 1].texture; },
    /** The light round a place, thirty pixels of a 1440 line picture to a texel. */
    get around() { return levels[used - 4].texture; },
    /** top: the brightest a pixel may count, in scene light. spread: how much of the wider level each finer one takes. autoClear must be off. */
    render(gl, from, w, h, top, spread) {
      // As wide on every screen: a photograph of twice the size starts one level further down.
      used = Math.min(LEVELS, Math.max(5, Math.round(Math.log2(h / 5.6))));
      let source = from, sw = w, sh = h;
      levels.slice(0, used).forEach((t, i) => {
        const tw = Math.max(1, sw >> 1), th = Math.max(1, sh >> 1);
        if (t.width !== tw || t.height !== th) t.setSize(tw, th);
        down.uniforms.uFrom.value = source; down.uniforms.uPx.value.set(1 / sw, 1 / sh); down.uniforms.uTop.value = i ? 1e9 : top;
        if (i) down.uniforms.uFlameOf.value.set(0, 0, 1, 0); else down.uniforms.uFlameOf.value.set(flames.wide[0], flames.wide[1], w / h, top * flames.counts);
        down.render(gl, t);
        source = t.texture; sw = tw; sh = th;
      });
      flames.wide[0] = flames.wide[1] = 0;
      for (let i = used - 1; i > 0; i--) {
        up.uniforms.uSpread.value = i === 1 && used === LEVELS ? 1 : spread;
        up.uniforms.uFrom.value = levels[i].texture; up.uniforms.uPx.value.set(1 / levels[i].width, 1 / levels[i].height);
        up.render(gl, levels[i - 1]);
      }
    },
    dispose() { if (glare.value === levels[0].texture) glare.value = null; for (const t of levels) t.dispose(); down.dispose(); up.dispose(); },
  };
}
