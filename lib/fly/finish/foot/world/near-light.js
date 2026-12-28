import { DataTexture, HalfFloatType, Matrix4, NearestFilter, RGFormat, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { getTrueScaleK } from '../../../true-scale.js';
import { AMBIENT_GLSL, TAG_GLSL } from '../../image/chunk.js';
import { FRAME_GLSL, frameData } from '../../image/frame-block.js';
import { Quad } from '../../image/quad.js';
import { flyView } from '../../image/view.js';
import { placeLight } from '../../light/place.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { TILE, createGrain } from './grain.js';
import { GLOW, LAMPS, LAMP_M } from './lamps.js';

/**
 * The light round whoever stands on the ground, in place of the flight's occlusion (image/occlusion.js) while he is down. From the air one asks how
 * much sky a street sees; at eye height one sees what comes back: a lit lawn under a hedge, a white wall across the yard, the lit street on the
 * ceiling of a porch, each in its own colour. So the search keeps the light of what stands in the way of the sky, not only that it does; and of that
 * only what faces the place: the side of a white car lights the road before it, never the road under it.
 * Beside it: the dark line at the foot of things, as wide as it is an arm's length away; a short march toward the sun, for blades, stones, sills and
 * kerbs the sun maps are too coarse for; and the grain of what is bare, a wall, a roof, a box, in the light that rakes over it.
 * With down at 0 it says what the flight's pass says. Looked for in one pixel out of four, another one in every picture; each pixel then asks the
 * sixteen round it that lie on its own surface, and the rebuild gathers the pictures.
 */
const EACH = 2, SLICES = 2, LOOKS = 6, MARCH = 9; // looks a side
const REACH_M = 9; // how far a wall lights a lawn, at least
const FOOT_M = 0.17, FOOT_PX = 12, FOOT_FAR_M = 1.4, FOOT_DARK = 0.75; // the dark line: how wide close by, at least on the screen, at most in the distance; how much light it takes
const RAY = [0.35, 0.05, 1.6], RAY_DARK = 0.85; // m toward the sun: at least, more a metre away, at most
const GRAIN_M = 34; // from here on a wall is as smooth as it is drawn
const COMMON = /* glsl */ `${TAG_GLSL}
uniform sampler2D uDepth;uniform vec4 uProj,uZ,uDown;uniform ivec2 uShift; // 1/P00 1/P11 P02 P12; C D, metre in view units, render rows a radian; down, reach m, the brightest a look may count, does the place know its light; which of the four pixels is asked
bool isSky(float d){return REVERSED?d<=0.:d>=1.;}
float zOf(float d){return uZ.y/(d+uZ.x);}
vec3 at(ivec2 p,ivec2 top){p=clamp(p,ivec2(0),top);float z=zOf(texelFetch(uDepth,p,0).r);return vec3(((vec2(p)+.5)/vec2(top+1)*2.-1.+uProj.zw)*uProj.xy*z,-z);}
vec2 thin(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);return n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);}
vec3 full(vec2 e){vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);return normalize(n);}
`;
/** Which way every pixel faces, view space, two numbers. */
const FACING = /* glsl */ `
${COMMON}
void main(){ // on the rim of the picture that of the pixel beside it: there is no neighbour farther out
  ivec2 top=textureSize(uDepth,0)-1,p=clamp(ivec2(gl_FragCoord.xy),ivec2(1),top-1);if(isSky(texelFetch(uDepth,p,0).r)){oColor=vec4(0.,0.,0.,1.);return;}
  vec3 P=at(p,top),l=P-at(p-ivec2(1,0),top),r=at(p+ivec2(1,0),top)-P,b=P-at(p-ivec2(0,1),top),t=at(p+ivec2(0,1),top)-P;
  oColor=vec4(thin(normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t))),0.,1.);
}`;
const SEARCH = /* glsl */ `
layout(location=1) out vec4 oNear; // the dark line, the sun
${COMMON}
uniform sampler2D uColor,uFacing;uniform vec4 uTurn,uSun,uRay,uLamp; // toward the sun, view units, and how much of it there is; by night the nearest lamp instead: where it hangs, view space, how much; the ray: m at least, more a metre, m at most
const float PI=3.14159265;
float fastAcos(float x){float a=abs(x),r=(-.156583*a+PI*.5)*sqrt(max(0.,1.-a));return x>=0.?r:PI-r;}
float shut(float t,float g,float c){return .25*(c+2.*t*sin(g)-cos(2.*t-g));} // the open part of a slice between the eye and a horizon at the angle t
float sunward(vec3 P,vec3 N,float dist,float start,ivec2 top){
  vec3 to=uLamp.w>0.?uLamp.xyz-P:uSun.xyz;float most=length(to);to/=most;if(max(uSun.w,uLamp.w)<=0.||dot(N,to)<=0.)return 1.;
  float far=uLamp.w>0.?min(.9*most,3.*uZ.z):clamp(uRay.x+uRay.y*dist,uRay.x,uRay.z)*uZ.z,first=2.5*-P.z/uZ.w;vec3 A=P+N*(.0015*-P.z);
  for(int i=0;i<MARCH;i++){
    float t=(float(i)+start)/float(MARCH);t=first+(far-first)*t*t;vec3 Q=A+to*t;vec2 s=(Q.xy/-Q.z/uProj.xy-uProj.zw)*.5+.5;
    if(Q.z>-.02||any(greaterThan(abs(s-.5),vec2(.5))))break;
    float over=-Q.z-zOf(texelFetch(uDepth,ivec2(s*vec2(top+1)),0).r); // so much farther than what stands there: it is behind it
    if(over>.0022*-Q.z&&over<(.05*uZ.z+.5*t))return smoothstep(.55,1.,t/far);
  }
  return 1.;
}
void main(){
  ivec2 top=textureSize(uDepth,0)-1,p=min(ivec2(gl_FragCoord.xy)*EACH+uShift,top);float d=texelFetch(uDepth,p,0).r;
  oColor=vec4(0.,0.,0.,1.);oNear=vec4(1.);
  if(isSky(d)||REVERSED&&d>=.97)return;
  vec3 P=at(p,top),N=full(texelFetch(uFacing,p,0).rg),V=normalize(-P);
  float dist=-P.z/uZ.z,reach=mix(clamp(.08*dist,1.2,60.),clamp(.08*dist,uDown.y,60.),uDown.x)*uZ.z,px=min(reach/-P.z*uZ.w,.3*float(top.y));
  if(px<1.5)return;
  float metre=uZ.z/-P.z*uZ.w,footPx=mix(min(FOOT_FAR_M*metre,FOOT_PX),clamp(FOOT_M*metre,min(FOOT_FAR_M*metre,FOOT_PX),220.),uDown.x),foot=footPx*-P.z/uZ.w,open=0.,touch=0.;vec3 back=vec3(0.);
  vec2 q=floor(gl_FragCoord.xy)+uTurn.zw;float turn=fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715)))+uTurn.x),start=fract(fract(dot(q,vec2(.7548777,.5698403)))+uTurn.y);
  for(int s=0;s<SLICES;s++){
    float phi=(float(s)+turn)*PI/float(SLICES);vec2 w=vec2(cos(phi),sin(phi));vec3 D=vec3(w,0.),O=D-dot(D,V)*V,A=normalize(cross(O,V)),n=N-A*dot(N,A);
    float len=length(n),cosN=clamp(dot(n,V)/max(len,1e-5),0.,1.),g=sign(dot(O,n))*fastAcos(cosN);
    vec2 low=vec2(cos(g+PI*.5),cos(g-PI*.5)),h=low,part=vec2(shut(g+PI*.5,g,cosN),shut(g-PI*.5,g,cosN));
    for(int side=0;side<2;side++){
      vec2 o=w*max(footPx*start,1.2);vec3 e=at(p+ivec2(round(side==0?o:-o)),top)-P;float m=length(e),k=clamp(1.-m/foot,0.,1.);
      touch=max(touch,k*clamp(2.*dot(e,N)/m,0.,1.));
    }
    for(int k=0;k<LOOKS;k++){
      vec2 o=w*1.3*exp2(log2(max(px,3.)/1.3)*(float(k)+start)/float(LOOKS));
      for(int side=0;side<2;side++){
        ivec2 at_=clamp(p+ivec2(round(side==0?o:-o)),ivec2(0),top);vec3 e=at(at_,top)-P;float m=length(e),fall=clamp(1.6-1.6*m/reach,0.,1.),H=mix(low[side],dot(e,V)/m,fall);
        if(H>h[side]+.001){
          // What this look hides of the sky sends its own light instead.
          h[side]=H;float a=shut(side==0?fastAcos(H):-fastAcos(H),g,cosN);
          back+=len*(part[side]-a)*smoothstep(-.02,.2,-dot(full(texelFetch(uFacing,at_,0).rg),e)/m)*min(texelFetch(uColor,at_,0).rgb,vec3(uDown.z));part[side]=a;
        }
      }
    }
    open+=len*(part.x+part.y);
  }
  oColor=vec4(back*PI/float(SLICES),clamp(open/float(SLICES),0.,1.));
  oNear=vec4(1.-touch*smoothstep(1.,2.5,footPx),1.-(1.-sunward(P,N,dist,start,top))*max(uSun.w,uLamp.w),1.,1.);
}`;
const f_ = (v) => Number(v).toFixed(1);
const APPLY = /* glsl */ `
${COMMON}${FRAME_GLSL}
${AMBIENT_GLSL}
uniform sampler2D uColor,uFacing,uOpen,uNear,uPlace,uGrain;uniform float uContact;uniform mat4 uEye,uEyeInverse;uniform vec4 uGrainAt,uBeam,uLamps[${LAMPS}];uniform vec3 uGlow,uSunny,uSky; // the place in the pattern: x, z of the origin; how strong, on floors too. uBeam: the colour of the sun at luminance 1, how much of what is direct is its
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;vec4 c=texelFetch(uColor,p,0);
  float share=flyShareOf(c.a),d=texelFetch(uDepth,p,0).r;
  if(isSky(d)||REVERSED&&d>=.97||share<.004){oColor=vec4(c.rgb,1.);return;}
  float z=zOf(d),ws=0.;vec4 open=vec4(0.);vec2 near=vec2(0.);vec3 place=vec3(0.),P=at(p,top),V=full(texelFetch(uFacing,p,0).rg);
  // Of the pixels asked nearby those count that lie in the plane of this one, the nearer the more.
  ivec2 h=(p-uShift)/EACH,last=textureSize(uOpen,0)-1;
  for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){
    ivec2 g=clamp(h+ivec2(x,y),ivec2(0),last),q=min(g*EACH+uShift,top);vec2 off=vec2(q-p)/(float(EACH)*2.1);
    float w=max(1e-3,1.-abs(dot(V,at(q,top)-P))/(.012*z))*max(.04,1.-dot(off,off));
    open+=w*texelFetch(uOpen,g,0);near+=w*texelFetch(uNear,g,0).rg;ws+=w;if(uDown.w>.5)place+=w*texelFetch(uPlace,min(q,textureSize(uPlace,0)-1),0).rgb;
  }
  open/=ws;near/=ws;place=uDown.w>.5?place/ws:vec3(1.);
  vec3 N=(vec4(V,0.)*uEyeInverse).xyz;N=normalize(vec3(N.x,N.y/uZ.z,N.z)); // the true normal
  float v=open.a,held=1.-uContact*(1.-near.x),far=max(v,((v*.382-1.037)*v+1.655)*v),sun=uGlow.x>0.?1.:near.y,tone=1.,dist=z/uZ.z;
  // What a surface gets: from the sky and the ground (A), from the sun (B, by the share that is told), and from what stands round it (open.rgb): all three in their own colour.
  vec3 A=max(flyAmbient(N),vec3(1e-4)),B=mix(A,uBeam.rgb*dot(A,vec3(.2126,.7152,.0722)),uBeam.a)*(1.-share)/share,got=mix(vec3(far),v+open.rgb/A,uDown.x);
  // Grain: nothing one can touch is smooth. The sun finds it, the sky hardly.
  float bare=uGrainAt.z*smoothstep(GRAIN_M,3.,dist)*(c.a>=2.||c.a<0.?0.:1.)*mix(smoothstep(.92,.7,N.y),1.,uGrainAt.w);
  if(bare>.01){
    vec3 S=(uEye*vec4(P,1.)).xyz,a=abs(N);S.xz+=uGrainAt.xy;vec4 t;vec3 G;
    if(a.y>.72){t=texture(uGrain,S.xz/TILE_U);G=vec3(t.r-.5,0.,t.g-.5);}else if(a.x>a.z){t=texture(uGrain,S.zy/TILE_U);G=vec3(0.,t.g-.5,t.r-.5);}else{t=texture(uGrain,S.xy/TILE_U);G=vec3(t.r-.5,t.g-.5,0.);}
    float l=max(dot(N,flyF.sunDir.xyz),.05);vec3 M=normalize(N-G*.6*bare);
    sun*=mix(1.,clamp(dot(M,flyF.sunDir.xyz)/l,.6,1.4),uBeam.a*mix(1.,.3,smoothstep(.72,.92,N.y)));tone=1.+bare*(.2*(t.b-.5)+.16*(t.a-.5));
  }
  // Sun and sky each by their own measure (uSunny, uSky).
  // The lamps beside the doors: what a white thing would send back of them, times how white this one is: its part from the sky, against the sky it gets.
  vec3 own=vec3(0.);
  if(uGlow.x>0.)for(int i=0;i<${LAMPS};i++){
    if(uLamps[i].w<=0.)continue;vec3 w=(vec4(uLamps[i].xyz-P,0.)*uEyeInverse).xyz;w.xz/=uZ.z;float m=dot(w,w),e=1.-min(1.,m*m/${f_(LAMP_M ** 4)});
    own+=uGlow*uLamps[i].w*max(dot(N,w)/sqrt(m)*.92+.08,0.)*e*e/(m+.09)*(i==0?near.y:1.);
  }
  oColor=vec4(c.rgb*tone*(B*held*sun*uSunny+A*got*place*uSky)/(A+B)+min(c.rgb*share/A,vec3(.27))*own*(.35+.65*held),1.);
}`;

export function createNearLight(gl) {
  const reversed = gl.state.buffers.depth.getReversed(), found = new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, depthBuffer: false });
  found.textures[0].name = 'fly-near-open'; Object.assign(found.textures[1], { name: 'fly-near-foot', type: UnsignedByteType });
  const flat = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }); flat.texture.name = 'fly-near-facing';
  const v4 = () => ({ value: new Vector4() }), shift = { value: { x: 0, y: 0 } }, depth = { value: null }, proj = v4(), z = v4(), down = v4(), color = { value: null }, grain = createGrain();
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const f = (v) => Number(v).toFixed(4), defines = { REVERSED: String(reversed), EACH, SLICES, LOOKS, MARCH, FOOT_M: f(FOOT_M), FOOT_PX: f(FOOT_PX), FOOT_FAR_M: f(FOOT_FAR_M), GRAIN_M: f(GRAIN_M), TILE_U: f(TILE) };
  const face = { value: flat.texture }, facing = new Quad('FlyNearFacing', FACING, { uDepth: depth, uProj: proj, uZ: z, uDown: down, uShift: shift }, { defines });
  const search = new Quad('FlyNearSearch', SEARCH, { uDepth: depth, uProj: proj, uZ: z, uDown: down, uShift: shift, uColor: color, uFacing: face, uTurn: v4(), uSun: v4(), uLamp: v4(), uRay: { value: new Vector4(...RAY, 0) } }, { defines });
  const apply = new Quad('FlyNearApply', APPLY, { uDepth: depth, uProj: proj, uZ: z, uDown: down, uShift: shift, uColor: color, uFacing: face, uOpen: { value: found.textures[0] }, uNear: { value: found.textures[1] }, uPlace: { value: white }, uGrain: { value: grain.texture }, uContact: { value: FOOT_DARK }, uEye: { value: new Matrix4() }, uEyeInverse: { value: new Matrix4() }, uGrainAt: v4(), uBeam: v4(), uLamps: { value: Array.from({ length: LAMPS }, () => new Vector4()) }, uGlow: { value: new Vector3() }, uSunny: { value: new Vector3(1, 1, 1) }, uSky: { value: new Vector3(1, 1, 1) } }, { defines });
  const sun = new Vector3(), v_ = new Matrix4(), asks = [() => linked(gl, facing.scene, facing.camera, flat), () => linked(gl, search.scene, search.camera, found), () => linked(gl, apply.scene, apply.camera, asPicture())];
  const light = {
    /** Can it be drawn without anybody waiting for a program? Asked until it is true, long before the feet touch. */
    ready: () => { const all = [...asks.map((ask) => ask()), grain.bake(gl)]; return all.every(Boolean); },
    /** Its programs one by one, for whoever still sits (world.js ahead): nothing is drawn. */
    ahead: [...asks, () => grain.ahead(gl)],
    lost: grain.lost,
    /** Set by world.js in every picture. sun: how much of the short shadows there is; grain: how strong, on floors: 1 on a roof; day: 0 where lamps are what is direct. */
    tune: { down: 0, reach: REACH_M, sun: RAY_DARK, contact: FOOT_DARK, grain: 1, floors: 0, brightest: 6, day: 1, lamps: null, glow: 0, sunny: 1, sky: 1, warm: 0, cool: 0, clear: 0 }, // sunny, sky: how much of each there is under a clear sky (clear 1); warm: how much more of its own gold the sun has, cool: of blue the sky; lamps: near-lamps' list (lamps.js), glow: the light of one a metre off
    /** As the flight's pass (image/occlusion.js), and anchor: the floating origin. */
    render(gl, { color: from, depthTexture, target, projection, anchor }) {
      const v = flyView, p = projection.elements, n = v.frame, t = light.tune, k = getTrueScaleK();
      if (flat.width !== v.renderW || flat.height !== v.renderH) { flat.setSize(v.renderW, v.renderH); found.setSize(Math.ceil(v.renderW / EACH), Math.ceil(v.renderH / EACH)); }
      { const i = [0, 3, 1, 2][n % 4]; shift.value = EACH > 1 ? { x: i & 1, y: i >> 1 } : { x: 0, y: 0 }; }
      depth.value = depthTexture; color.value = from; proj.value.set(1 / p[0], 1 / p[5], p[8], p[9]);
      const [C, D] = reversed ? [p[10], p[14]] : [(p[10] - 1) / 2, p[14] / 2];
      z.value.set(C, D, k, (p[5] * v.renderH) / 2); down.value.set(t.down, t.reach, t.brightest, 0);
      const { sunDir, dither } = frameData, s = search.uniforms, a = apply.uniforms;
      s.uTurn.value.set((n * 0.618034) % 1, (n * 0.754878) % 1, dither[0], dither[1]);
      sun.set(sunDir[0] * k, sunDir[1], sunDir[2] * k).transformDirection(v.view); s.uSun.value.set(sun.x, sun.y, sun.z, sunDir[1] > 0.01 ? t.sun * t.down : 0);
      { const on = t.lamps && t.glow > 1e-6 ? t.glow * t.down : 0; a.uGlow.value.set(...GLOW).multiplyScalar(on); a.uLamps.value.forEach((v, i) => { const l = on ? t.lamps[i] : null; if (!l || !(l[3] > 0)) { v.w = 0; return; } sun.set(l[0] - anchor.x, l[1], l[2] - anchor.z).applyMatrix4(v_.copy(flyView.view)); v.set(sun.x, sun.y, sun.z, l[3]); }); s.uLamp.value.copy(a.uLamps.value[0]); if (!on) s.uLamp.value.w = 0; }
      facing.render(gl, flat); search.render(gl, found);
      const place = placeLight.current;
      const knows = !!place?.render({ depth: depthTexture, tag: from, proj: proj.value, z: z.value }); a.uPlace.value = knows ? place.target.texture : white; down.value.w = knows ? 1 : 0;
      a.uEyeInverse.value.copy(v.view); a.uEye.value.copy(v.view).invert(); a.uContact.value = t.contact;
      a.uGrainAt.value.set(anchor.x % (TILE * 64), anchor.z % (TILE * 64), t.grain * t.down, t.floors);
      { const [r, g, b] = frameData.sunE, l = Math.max(1e-6, 0.2126 * r + 0.7152 * g + 0.0722 * b); a.uBeam.value.set(r / l, g / l, b / l, t.day);
        const k = t.clear * t.down, w = [r / l, g / l, b / l].map((v) => Math.max(v, 1e-3) ** (t.warm * k)), lw = 0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2]; a.uSunny.value.set(...w).multiplyScalar((1 + (t.sunny - 1) * k) / lw); a.uSky.value.set(1 - 0.6 * t.cool * k, 1, 1 + t.cool * k).multiplyScalar(1 + (t.sky - 1) * k); }
      apply.render(gl, target);
    },
    dispose() { found.dispose(); flat.dispose(); facing.dispose(); white.dispose(); grain.dispose(); search.dispose(); apply.dispose(); },
  };
  return light;
}
