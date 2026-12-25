import { HalfFloatType, Matrix4, Vector4, WebGLRenderTarget } from 'three';
import { AMBIENT_GLSL } from '../image/chunk.js';
import { FRAME_GLSL } from '../image/frame-block.js';
import { Quad } from '../image/quad.js';
import { flyView } from '../image/view.js';
import { FIELD_GLSL, GRIDS } from './field.js';

/**
 * The light of the place (audit/light.md, section 2). Every material was lit
 * as if it stood in the open: the whole sky above, sunlit ground below. Here
 * each pixel asks the probes round it (field.js) what light there really is.
 * The indirect share of the pixel is multiplied by that over what the open
 * would have sent, so a street is dim and blue at its foot, glows where the
 * wall opposite stands in the sun or the lamps burn, and no material knows.
 */
const PLACE = (reversed, ground, lamps) => /* glsl */ `
precision highp sampler2DArray;
${FRAME_GLSL}
${AMBIENT_GLSL}
uniform int uGrids;uniform float uShare; // 2, not told to D3D (field.js LOOPS); how much of all this is there
${FIELD_GLSL}
${ground}
${lamps}
float flyAbove(vec3 s){float g=wfHeight(s.xz,distance(s.xz,flyF.eye.xz));return g<-9e3?1e4:s.y-g;}
/** Light on a surface at scene place s that faces n (true): irradiance, and how sure this is. */
vec4 flyFieldLight(vec3 s,vec3 n,float above){
  vec4 sum=vec4(0.);float left=1.;
  for(int l=0;l<uGrids;l++){
    float cell=l==0?${GRIDS[0].toFixed(1)}:${GRIDS[1].toFixed(1)};vec2 p=s.xz+n.xz*(.55*cell*flyF.eye.w),e=abs(p-uFieldMid[l].xy)*uFieldMid[l].z;
    float w=left*(1.-smoothstep(.7,.9,max(e.x,e.y)))*uFieldMid[l].w;if(w<=0.)continue;
    vec4 t=flyFieldTap(l,p,above,n);sum+=vec4(t.rgb,1.)*(w*t.a);left-=w*t.a;
  }
  return sum.a>0.?vec4(sum.rgb/sum.a,sum.a):vec4(0.);
}
uniform sampler2D uDepth,uTag;uniform vec4 uProj,uZ;uniform mat4 uEye,uEyeInverse;uniform float uSoft;
float zOf(float d){return uZ.y/(d+uZ.x);}
vec3 at(ivec2 p,ivec2 top){p=clamp(p,ivec2(0),top);float z=zOf(texelFetch(uDepth,p,0).r);return vec3(((vec2(p)+.5)/vec2(top+1)*2.-1.+uProj.zw)*uProj.xy*z,-z);}
// The lamps stand at the kerb, a few metres before the wall. The pool on the pavement there says how near the next one is, so their
// light lies on the wall in the same rhythm, brightest just under the lamp heads and gone above them. What stands lower (cars, trees, low roofs) takes it from above.
vec3 lampLight(vec3 s,vec3 n,float above){
  if(above<.5||above>13.)return vec3(0.);
  float wall=1.15*smoothstep(10.5,5.5,above)*smoothstep(-2.,4.,above)+.05,top=(.35+.65*max(n.y,0.))*smoothstep(8.5,4.,above);
  return flyLamps(s.xz+n.xz*3.2*flyF.eye.w,.7)*(mix(wall,top,smoothstep(.3,.7,abs(n.y)))*smoothstep(.5,1.4,above)*smoothstep(13.,10.,above));
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;float d=texelFetch(uDepth,p,0).r,tag=texelFetch(uTag,p,0).a;
  oColor=vec4(1.);
  if(${reversed ? 'd<=0.||d>=.97' : 'd>=1.'}||tag>=2.||tag>=0.&&mod(tag,2.)<.004)return;
  vec3 P=at(p,top),l=P-at(p-ivec2(1,0),top),r=at(p+ivec2(1,0),top)-P,b=P-at(p-ivec2(0,1),top),t=at(p+ivec2(0,1),top)-P;
  vec3 V=cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t);
  vec3 S=(uEye*vec4(P,1.)).xyz,N=(vec4(V,0.)*uEyeInverse).xyz;N=normalize(vec3(N.x,N.y/uZ.z,N.z)); // the scene place, and the true normal
  vec2 flat_=S.xz-flyF.eye.xz;S.y+=dot(flat_,flat_)*flyF.bend.z; // the probes stand on a flat earth, things lower the farther they are
  float above=flyAbove(S);if(above>420.)return;
  vec4 E=flyFieldLight(S,N,above);vec3 open=max(flyAmbient(N),vec3(1e-4)),got;E.a*=uShare;got=mix(vec3(1.),E.rgb/open,E.a*(1.-smoothstep(230.,400.,above)));
  // Shade stays readable: the eye of a camera sees less into a street than one's own.
  float y=dot(got,vec3(.2126,.7152,.0722));got*=y<1.?pow(max(y,.02),-uSoft):1.;
  oColor=vec4(clamp(got+lampLight(S,N,above)*E.a/open,0.,96.),1.);
}`;

/** One target at render size: how much more or less indirect light a pixel gets than in the open, by colour. image/occlusion.js applies it. ground: { glsl, uniforms } with wfHeight; lamps as in field.js. */
export function createLightPass(gl, field, { ground, lamps }) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  target.texture.name = 'fly-place-light';
  const u = { ...field.read, ...ground.uniforms, ...lamps.uniforms, uGrids: { value: GRIDS.length }, uShare: { value: 1 }, uDepth: { value: null }, uTag: { value: null }, uProj: { value: new Vector4() }, uZ: { value: new Vector4() }, uEye: { value: new Matrix4() }, uEyeInverse: { value: new Matrix4() }, uSoft: { value: 0.3 } };
  const quad = new Quad('FlyPlaceLight', PLACE(gl.state.buffers.depth.getReversed(), ground.glsl, lamps.glsl), u);
  return {
    quad, target, uniforms: u,
    render({ depth, tag, proj, z }) {
      const v = flyView;
      if (target.width !== v.renderW || target.height !== v.renderH) target.setSize(v.renderW, v.renderH);
      u.uDepth.value = depth; u.uTag.value = tag; u.uProj.value.copy(proj); u.uZ.value.copy(z);
      u.uEyeInverse.value.copy(v.view); u.uEye.value.copy(v.view).invert();
      quad.render(gl, target);
    },
    dispose() { target.dispose(); quad.dispose(); },
  };
}
