import { DataTexture, UnsignedByteType, Vector4, WebGLRenderTarget } from 'three';
import { getTrueScaleK } from '../../true-scale.js';
import { CONTACT_ON, PLACE_LIGHT_ON } from '../light/gate.js';
import { placeLight } from '../light/place.js';
import { frameData } from './frame-block.js';
import { TAG_GLSL } from './chunk.js';
import { Quad } from './quad.js';
import { flyView } from './view.js';

/**
 * Where the sky does not reach (audit/image.md 4.9): ground-truth occlusion
 * from the depth of the picture, two slices a pixel, turned every frame so
 * that the rebuild gathers many. It takes sky light only: the share of a
 * pixel's light that is indirect stands in the scene's alpha. What stands
 * nearer than a metre takes a part of the sunlight too: soil, grass and gaps
 * too fine to be drawn, the dark line that makes a house stand on its lawn.
 */
/** FOOT: the light round whoever stands on the ground takes this pass's place while he is down (foot/world/near-light.js). */
export const onFoot = { light: null };
const CONTACT_M = 1.4, CONTACT_PX = 12, CONTACT = 0.75; // how near, at most how wide on the screen, how much of the light it takes
const COMMON = /* glsl */ `${TAG_GLSL}
uniform sampler2D uDepth;uniform vec4 uProj,uZ; // 1/P00 1/P11 P02 P12; C D, metre in view units, render rows a radian
bool isSky(float d){return REVERSED?d<=0.:d>=1.;}
float zOf(float d){return uZ.y/(d+uZ.x);}
`;
const SEARCH = /* glsl */ `
${COMMON}
uniform vec4 uTurn; // this frame's turn of the slices, of the first step
const float PI=3.14159265;
vec3 at(ivec2 p,ivec2 top){p=clamp(p,ivec2(0),top);float z=zOf(texelFetch(uDepth,p,0).r);return vec3(((vec2(p)+.5)/vec2(top+1)*2.-1.+uProj.zw)*uProj.xy*z,-z);}
float fastAcos(float x){float a=abs(x),r=(-.156583*a+PI*.5)*sqrt(max(0.,1.-a));return x>=0.?r:PI-r;}
float arc(vec2 h,float g,float c){float a=-fastAcos(h.y),b=fastAcos(h.x);return .25*(2.*c+2.*(a+b)*sin(g)-cos(2.*a-g)-cos(2.*b-g));} // the open part of a slice between its two horizons
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;float d=texelFetch(uDepth,p,0).r;
  if(isSky(d)||REVERSED&&d>=.97){oColor=vec4(1.);return;}
  vec3 P=at(p,top),l=P-at(p-ivec2(1,0),top),r=at(p+ivec2(1,0),top)-P,b=P-at(p-ivec2(0,1),top),t=at(p+ivec2(0,1),top)-P;
  vec3 N=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t)),V=normalize(-P);
  float dist=-P.z/uZ.z,reach=clamp(.08*dist,1.2,60.)*uZ.z,px=min(reach/-P.z*uZ.w,.25*float(top.y));
  if(px<1.5){oColor=vec4(1.);return;}
  float nearPx=min(CONTACT_M*uZ.z/-P.z*uZ.w,CONTACT_PX),near=nearPx*-P.z/uZ.w,open=0.,touch=0.;
  // Interleaved gradient noise, moved along every frame.
  vec2 q=vec2(p)+uTurn.zw;float turn=fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715)))+uTurn.x),start=fract(fract(dot(q,vec2(.7548777,.5698403)))+uTurn.y);
  for(int s=0;s<SLICES;s++){
    float phi=(float(s)+turn)*PI/float(SLICES);vec2 w=vec2(cos(phi),sin(phi));vec3 D=vec3(w,0.),O=D-dot(D,V)*V,A=normalize(cross(O,V)),n=N-A*dot(N,A);
    float len=length(n),cosN=clamp(dot(n,V)/max(len,1e-5),0.,1.),g=sign(dot(O,n))*fastAcos(cosN);
    vec2 low=vec2(cos(g+PI*.5),cos(g-PI*.5)),h=low;
    for(int side=0;side<2;side++){
      // What rises over the surface here, the nearer the more.
      vec2 o=w*max(nearPx*start,1.2);vec3 e=at(p+ivec2(round(side==0?o:-o)),top)-P;float m=length(e),k=clamp(1.-m/near,0.,1.);
      touch=max(touch,k*clamp(2.*dot(e,N)/m,0.,1.));h[side]=max(h[side],mix(low[side],dot(e,V)/m,k));
    }
    for(int k=1;k<STEPS;k++){
      float f=(float(k)+start)/float(STEPS);vec2 o=w*max(px*f*f,float(k)+1.3);
      for(int side=0;side<2;side++){
        vec3 e=at(p+ivec2(round(side==0?o:-o)),top)-P;float m=length(e),fall=clamp(1.6-1.6*m/reach,0.,1.);
        h[side]=max(h[side],mix(low[side],dot(e,V)/m,fall));
      }
    }
    open+=len*arc(h,g,cosN);
  }
  oColor=vec4(clamp(open/float(SLICES),0.,1.),1.-touch*smoothstep(1.,2.5,nearPx),0.,0.); // the sky, and what stands close by
}`;
// The noise of the search repeats in 4x4 pixels: the mean of those on the same surface. Then light comes back from near walls
// (Jimenez 2016, for a middling albedo), so a corner is dim and never black.
const APPLY = /* glsl */ `
${COMMON}
uniform sampler2D uColor,uOpen;uniform float uContact;
#ifdef PLACE
uniform sampler2D uPlace;
#endif
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;vec4 c=texelFetch(uColor,p,0);
  float share=flyShareOf(c.a),d=texelFetch(uDepth,p,0).r;
  if(isSky(d)||REVERSED&&d>=.97||share<.004){oColor=vec4(c.rgb,1.);return;}
  float z=zOf(d),ws=0.;vec2 sum=vec2(0.);vec3 place=vec3(0.);
  for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ivec2 q=clamp(p+ivec2(x,y),ivec2(0),top);float w=max(1e-3,1.-abs(zOf(texelFetch(uDepth,q,0).r)-z)/(.02*z));sum+=w*texelFetch(uOpen,q,0).rg;ws+=w;
#ifdef PLACE
    place+=w*texelFetch(uPlace,min(q,textureSize(uPlace,0)-1),0).rgb;
#endif
  }
#ifndef PLACE
  place=vec3(ws);
#endif
  float v=sum.x/ws,held=1.-uContact*(1.-sum.y/ws);v=max(v,((v*.382-1.037)*v+1.655)*v);
  oColor=vec4(c.rgb*((1.-share)*held+share*v*place/ws),1.);
}`;

export function createOcclusion(reversed) {
  const open = new WebGLRenderTarget(1, 1, { type: UnsignedByteType, depthBuffer: false });
  open.texture.name = 'fly-open';
  const depth = { value: null }, proj = { value: new Vector4() }, z = { value: new Vector4() }, defines = { REVERSED: String(reversed), SLICES: 2, STEPS: 4, CONTACT_M: CONTACT_M.toFixed(2), CONTACT_PX: CONTACT_PX.toFixed(1), ...(PLACE_LIGHT_ON ? { PLACE: 1 } : {}) };
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const search = new Quad('FlyOcclusion', SEARCH, { uDepth: depth, uProj: proj, uZ: z, uTurn: { value: new Vector4() } }, { defines });
  const apply = new Quad('FlyOcclusionApply', APPLY, { uDepth: depth, uProj: proj, uZ: z, uColor: { value: null }, uOpen: { value: open.texture }, uPlace: { value: white }, uContact: { value: CONTACT_ON ? CONTACT : 0 } }, { defines });
  return {
    quads: [search, apply], open, on: true,
    render(gl, { color, depthTexture, target, projection }) {
      const v = flyView, p = projection.elements, n = v.frame;
      if (open.width !== v.renderW || open.height !== v.renderH) open.setSize(v.renderW, v.renderH);
      depth.value = depthTexture; proj.value.set(1 / p[0], 1 / p[5], p[8], p[9]);
      const [C, D] = reversed ? [p[10], p[14]] : [(p[10] - 1) / 2, p[14] / 2];
      z.value.set(C, D, getTrueScaleK(), (p[5] * v.renderH) / 2);
      search.uniforms.uTurn.value.set((n * 0.618034) % 1, (n * 0.754878) % 1, frameData.dither[0], frameData.dither[1]);
      search.render(gl, open);
      const place = placeLight.current; // LIGHT: what the place sends in for the open sky and ground (light/light-pass.js)
      apply.uniforms.uPlace.value = place?.render({ depth: depthTexture, tag: color, proj: proj.value, z: z.value }) ? place.target.texture : white;
      apply.uniforms.uColor.value = color;
      apply.render(gl, target);
    },
    dispose() { white.dispose(); open.dispose(); search.dispose(); apply.dispose(); },
  };
}
