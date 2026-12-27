import { Matrix4, Vector3, Vector4 } from 'three';
import { TAG_GLSL } from '../image/chunk.js';
import { Quad } from '../image/quad.js';
import { BEND, COUNT } from './column.js';

/**
 * What the launch does to everything that stands in the picture: the fire paints ground, water, walls and one's own hull, brightest
 * where they face it, with a long broken mirror on the sea; and the column throws its shadow over land and water.
 */
const LAND = /* glsl */ `
uniform sampler2D uColor,uDepth,uCol;uniform mat4 uBack;uniform vec3 uBase,uFireAt,uFire,uSun;uniform vec4 uSpan,uHow,uLobe[12],uLobeBox[2];uniform float uK,uFlood;uniform vec3 uBent; // uBent: the middle of the bent Earth and how much; uHow: 1/(sun and sky on level ground), the shadow's strength, sea's roughness, seconds
${TAG_GLSL}
vec3 at(ivec2 p,ivec2 top){p=clamp(p,ivec2(0),top);vec4 q=uBack*vec4((vec2(p)+.5)/vec2(top+1)*2.-1.,texelFetch(uDepth,p,0).r,1.);return (q.xyz/q.w-uBase)/vec3(uK,1.,uK);}
float shade(vec3 p){
  if(uHow.y<=0.||uSun.y<.02)return 0.;vec2 lean=uSun.xz/uSun.y;float best=9.,much=0.;vec2 was=vec2(0.);const float N=26.;
  for(float i=0.;i<=N;i++){float u=i/N;ivec2 j=ivec2(int(u*${COUNT - 1}.+.5),0);vec4 a=texelFetch(uCol,j,0);float y=mix(uSpan.x,uSpan.y,pow(u,${BEND.toFixed(2)}));
    vec2 o=(p.xz+lean*(y-p.y)-a.xy)/a.z;if(i>0.&&y>p.y){vec2 d=o-was;float f=clamp(-dot(was,d)/max(dot(d,d),1e-6),0.,1.);float l=length(was+d*f);if(l<best){best=l;much=texelFetch(uCol,j+ivec2(0,1),0).z;}}was=o;}
  float s=smoothstep(1.05,.35,best)*clamp(much*1.15,0.,1.);if(uSpan.z<.5)s=0.;
  if(uLobeBox[0].w>0.)for(int j=0;j<12;j++){vec4 o=uLobe[j];if(o.w<=0.)continue;vec3 g=o.xyz-p;float l=max(dot(g,uSun),0.);s=max(s,smoothstep(1.,.55,length((g-uSun*l)*vec3(1.,1.3,1.))/o.w)*step(1.,o.w)*smoothstep(-.2,.3,l/o.w));}
  return s;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;vec4 c=texelFetch(uColor,p,0);float z=texelFetch(uDepth,p,0).r;oColor=c;
  if(REVERSED?z<=0.:z>=1.)return;
  vec3 w=at(p,top),r=at(p+ivec2(1,0),top)-w,l=w-at(p-ivec2(1,0),top),u=at(p+ivec2(0,1),top)-w,d=w-at(p-ivec2(0,1),top);
  vec3 n=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(u,u)<dot(d,d)?u:d)+vec3(0.,1e-6,0.)),v=normalize(uEyeAt-w);if(dot(n,v)<0.)n=-n;
  float far=length(uEyeAt-w);if(far>2500.)n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(2500.,9000.,far)));
  float s=shade(w);vec3 lit=c.rgb*(1.-s*uHow.y*(1.-flyShareOf(c.a)));
  vec3 to=uFireAt-w;float q=dot(to,to),dist=sqrt(q);to/=dist;
  vec3 e=uFire*(.18+.82*max(dot(n,to),0.))/(q+3600.)*exp(-dist*.00006);
  vec3 body=clamp(c.rgb*uHow.x,0.,.55)+.012;lit+=body*e;
  vec3 P=w*vec3(uK,1.,uK)+uBase;vec2 off_=P.xz-uBent.xy;
  if(P.y+dot(off_,off_)*uBent.z<.3&&n.y>.97){ // the sea and the lagoons, and never the land, wet or dry: a road of fire toward it
    vec3 h=normalize(v+to);float t2=(1.-h.y*h.y)/max(h.y*h.y,1e-4),blue=smoothstep(.95,1.35,(c.b+.6*c.g)/(1.5*c.r+1e-4)),f=.02+.98*pow(1.-max(dot(v,h),0.),5.);
    lit+=e/max(.18+.82*max(to.y,0.),.05)*blue*f*exp(-t2/uHow.z)/(uHow.z*4.*max(v.y,.03));
  }
  // By night the pad stands in the light of its lamps, and the vehicle in it is the whitest thing far around.
  if(uFlood>0.&&dot(w.xz,w.xz)<4e4){vec3 sum=vec3(0.);for(int i=0;i<4;i++){vec3 g=vec3(i<2?-46.:46.,24.6,(i&1)==0?-60.:60.)-w;float gg=dot(g,g);sum+=max(dot(n,g/sqrt(gg)),0.)/(gg+60.);}lit+=clamp(c.rgb*uHow.x,.04,.8)*vec3(1.,.93,.80)*sum*uFlood*smoothstep(4e4,1e4,dot(w.xz,w.xz));}
  oColor=vec4(lit,c.a);
}`;
export class Glow {
  constructor(view, reversed = true) {
    this.view = view; const { uLobe, uLobeBox, uCol, uSpan, uFireAt, uSun, uBase, uK, uEyeAt } = view.u;
    this.quad = new Quad('rocket-light', (`const bool REVERSED=${reversed};` + LAND).replace('uniform float uK,uFlood;', 'uniform float uK,uFlood;uniform vec3 uEyeAt;'), { uColor: { value: null }, uDepth: { value: null }, uBack: { value: new Matrix4() }, uLobe, uLobeBox, uCol, uSpan, uFireAt, uSun, uBase, uK, uEyeAt, uFire: { value: new Vector3() }, uFlood: { value: 0 }, uBent: { value: new Vector3() }, uHow: { value: new Vector4(1, 0.8, 0.03, 0) } });
    this.open = false;
  }
  linked() { return true; } // the quad asks by itself
  lay(ctx, back, night = 0, bend = null) {
    const { uniforms } = this.quad, { view } = this, s = view.sun, day = 0.2126 * view.floorSun[0] + 0.7152 * view.floorSun[1] + 0.0722 * view.floorSun[2], sky = view.skyLight;
    uniforms.uFlood.value = 5200 * night * view.fireGain; if (bend) uniforms.uBent.value.set(bend.cx, bend.cz, bend.k); uniforms.uColor.value = ctx.color; uniforms.uDepth.value = ctx.depth; uniforms.uBack.value.copy(back);
    uniforms.uFire.value.copy(view.u.uFire.value).multiplyScalar(15000 * view.reach);
    uniforms.uHow.value.set(Math.PI / Math.max(0.05, day * Math.max(0, s[1]) + sky) / 1.0, Math.min(1, day * 4) * 0.92, 0.035, 0);
    if (this.quad.render(ctx.gl, ctx.target)) ctx.swap();
  }
  dispose() { this.quad.dispose(); }
}
