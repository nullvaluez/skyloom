import { HalfFloatType, LessEqualDepth, NearestFilter, RGFormat, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { Quad } from './quad.js';

/**
 * The rebuilt picture at full size, for what is drawn on it: sharpened as FSR 1
 * does it (contrast-adaptive, never past the neighbours), drawn out where the
 * world races past, with depth. Aircraft and cabin are never drawn out and
 * lend no colour to what is (audit/image.md 4.5, 4.11).
 */
const TILE = 16, LONGEST = 1 / 120; // px; of the picture's height
const CRISP = 0.5, CRISPER = 0.55; // sharpening at full size, and how much more the fewer samples the picture is rebuilt from: against the truth .7 is as near at .62 and keeps a tenth more of the finest detail
const PACE = /* glsl */ `
uniform sampler2D uSide;uniform vec2 uTrail;                                       // px a frame to px of trail, the longest
vec2 pace(vec4 side){vec2 e=side.yz*2.-1.;return e*abs(e)*128.;}                    // as resolve.js packs it: px a frame
// Under two pixels nothing happens: a gentle turn stays crisp.
vec2 trail(vec4 side){vec2 v=pace(side)*uTrail.x;float l=length(v);return l<1.?vec2(0.):v*smoothstep(1.,3.,l)*min(1.,uTrail.y/l);}
`;
/** For every tile the longest trail in it or close enough to reach into it. */
const SPEED = /* glsl */ `
${PACE}
void main(){
  ivec2 top=textureSize(uSide,0)-1;vec2 best=vec2(0.),p=floor(gl_FragCoord.xy)*${TILE}.+${TILE / 2}.;float wide=max(1.,(.5*uTrail.y+8.)/20.);
  for(int y=0;y<6;y++)for(int x=0;x<6;x++){vec4 s=texelFetch(uSide,clamp(ivec2(p+(vec2(x,y)*8.-20.)*wide),ivec2(0),top),0);vec2 v=s.x>.3?vec2(0.):trail(s);if(dot(v,v)>dot(best,best))best=v;}
  oColor=vec4(best,0.,1.);
}`;
// Depth: across one surface it is a plane on the screen, so between the four samples round the pixel it is exact, and glass
// that meets the hull meets it in the same line every frame. At an edge it is that of the next sample; along the outline of a
// moving body the jitter would make that one and the other by turns, so there the gathered share decides.
const NATIVE = /* glsl */ `
${PACE}
uniform sampler2D uColor,uSpeed,uTag,uDepth;uniform vec4 uRes,uJit;uniform float uCrisp;
bool isBody(ivec2 t){float a=texelFetch(uTag,t,0).a;return a>=2.&&a<16.||a<0.||REVERSED&&texelFetch(uDepth,t,0).r>=.97;}
vec3 at(ivec2 o){vec3 c=texelFetch(uColor,clamp(ivec2(gl_FragCoord.xy)+o,ivec2(0),ivec2(uRes.zw)-1),0).rgb;return c/(1.+max(c.r,max(c.g,c.b)));}
// A car or a boat, which moves by itself, streaks with the street it drives on.
bool rides(vec2 q){return texelFetch(uTag,clamp(ivec2(q*uRes.xy/uRes.zw),ivec2(0),ivec2(uRes.xy)-1),0).a<0.;}
vec4 sideAt(vec2 q){return textureLod(uSide,q/uRes.zw,0.);}
// The mean of what passed through this pixel while the shutter was open: a neighbour counts if its own trail or this pixel's reaches over.
// A sample a pixel: with fewer the pattern that places them shows as teeth.
// Along the outline of aircraft or cabin that is laid behind as much of the body as the pixel holds, so that its edge stays the smoothest of all.
vec3 drawnOut(vec3 here,vec4 side,bool rim){
  float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));ivec2 top=ivec2(uRes.zw)-1;
  vec2 most=texelFetch(uSpeed,clamp(ivec2(gl_FragCoord.xy+8.*(r-.5))/${TILE},ivec2(0),top/${TILE}),0).xy,own=trail(side);
  float reach=length(most),mine=rim?0.:length(own);if(reach<1.)return here;
  int n=int(clamp(ceil(reach),3.,14.+.12*reach));vec4 sum=vec4(0.);
  for(int i=0;i<n;i++){
    vec2 o=((i&1)==1&&mine>1.?own:most)*((float(i)+r)/float(n)-.5),q=gl_FragCoord.xy+o;vec4 s=texelFetch(uSide,clamp(ivec2(q),ivec2(0),top),0);
    sum+=vec4(textureLod(uColor,q/uRes.zw,0.).rgb,1.)*(s.x>(rim?.02:.1)&&!rides(q)?0.:clamp(.5*max(length(trail(s)),mine)-length(o)+1.,0.,1.));
  }
  if(!rim)return (sum.rgb+here*(float(n)-sum.a))/float(n);
  vec2 p=gl_FragCoord.xy,in_=vec2(sideAt(p+vec2(2.,0.)).x-sideAt(p-vec2(2.,0.)).x,sideAt(p+vec2(0.,2.)).x-sideAt(p-vec2(0.,2.)).x);p+=2.*in_/max(length(in_),1e-3);
  return sum.a<.3||sideAt(p).x<.9?here:mix(sum.rgb/sum.a,textureLod(uColor,p/uRes.zw,0.).rgb,clamp(1.4*side.x-.2,0.,1.));
}
void main(){
  vec3 e=at(ivec2(0)),b=at(ivec2(0,1)),d=at(ivec2(-1,0)),f=at(ivec2(1,0)),h=at(ivec2(0,-1));
  vec3 lo=min(min(b,d),min(f,h)),hi=max(max(b,d),max(f,h)),l=max(-lo/(4.*hi+1e-5),(1.-hi)/(4.*lo-4.-1e-5));
  vec4 side=texelFetch(uSide,ivec2(gl_FragCoord.xy),0);bool own=rides(gl_FragCoord.xy),rim=side.x>.02&&side.x<.98&&!own;
  float lobe=rim?0.:max(-.1875,min(max(l.r,max(l.g,l.b)),0.))*uCrisp;
  vec3 c=max((lobe*(b+d+f+h)+e)/(4.*lobe+1.),0.);c/=max(1.-max(c.r,max(c.g,c.b)),1e-4);
  if(uTrail.x>0.&&(side.x<.98||own))c=drawnOut(c,side,rim);
  oColor=vec4(c,1.);
  vec2 q=vUv*uRes.xy-uJit.xy;ivec2 i=ivec2(floor(q)),top=ivec2(uRes.xy)-1,t=clamp(i,ivec2(0),top);
  bool body=side.x>.5;
  if(isBody(t)!=body){
    float near=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      ivec2 n=clamp(i+ivec2(x,y),ivec2(0),top);vec2 o=vec2(n)+.5-q;
      if(isBody(n)==body&&dot(o,o)<near){near=dot(o,o);t=n;}
    }
  }
  float depth=texelFetch(uDepth,t,0).r;
  ivec2 o=ivec2(floor(q-.5));vec2 k=fract(q-.5);vec4 z;bool one=true;
  for(int j=0;j<4;j++){ivec2 n=clamp(o+ivec2(j&1,j>>1),ivec2(0),top);z[j]=texelFetch(uDepth,n,0).r;one=one&&isBody(n)==body;}
  float low=min(min(z.x,z.y),min(z.z,z.w)),high=max(max(z.x,z.y),max(z.z,z.w));
  if(one&&high-low<.03*high)depth=mix(mix(z.x,z.y,k.x),mix(z.z,z.w,k.x),k.y);
  gl_FragDepth=depth;
}`;

const u = (value) => ({ value });
export function createNative(reversed) {
  const speedMap = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
  speedMap.texture.name = 'fly-speed';
  const uSide = u(null), uTrail = u(new Vector2());
  const speed = new Quad('FlySpeed', SPEED, { uSide, uTrail });
  const uniforms = { uSide, uTrail, uColor: u(null), uSpeed: u(speedMap.texture), uTag: u(null), uDepth: u(null), uRes: u(new Vector4()), uJit: u(new Vector4()), uCrisp: u(CRISP) };
  const quad = new Quad('FlyNative', NATIVE, uniforms, { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth, defines: { REVERSED: String(reversed) } });
  return {
    quads: [speed, quad], uniforms,
    /** shutter: the part of a frame it stays open, 0 for none; long: how many times LONGEST a trail may be. The depth of `target` must be clear. */
    render(gl, { rebuilt, scene, view, jitter, shutter, long = 1, target }) {
      const U = uniforms;
      [U.uColor.value, U.uSide.value] = rebuilt.textures;
      U.uTag.value = scene.texture; U.uDepth.value = scene.depthTexture;
      U.uRes.value.set(view.renderW, view.renderH, view.outW, view.outH);
      U.uJit.value.set(jitter ? view.jitter.x : 0, jitter ? view.jitter.y : 0, 0, 0);
      U.uCrisp.value = CRISP + CRISPER * (1 - view.renderH / view.outH);
      U.uTrail.value.set(shutter, view.outH * LONGEST * long);
      if (shutter > 0) {
        const w = Math.ceil(view.outW / TILE), h = Math.ceil(view.outH / TILE);
        if (speedMap.width !== w || speedMap.height !== h) speedMap.setSize(w, h);
        speed.render(gl, speedMap);
      }
      quad.render(gl, target);
    },
    dispose() { speedMap.dispose(); speed.dispose(); quad.dispose(); },
  };
}
