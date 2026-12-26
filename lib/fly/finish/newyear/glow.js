import { AddEquation, BufferAttribute, Color, CustomBlending, GLSL3, HalfFloatType, InstancedBufferGeometry, Matrix4, Mesh, OneFactor, RawShaderMaterial, OrthographicCamera, Scene, Vector2, Vector3, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { makeNoise } from '../effects/noise.js';
import { AMBIENT_GLSL } from '../image/chunk.js';
import { FRAME_GLSL } from '../image/frame-block.js';
import { cloudVeil } from '../image/veil.js';
import { Quad } from '../image/quad.js';
import { NIGHT } from './stars.js';
import { ROW_GLSL } from './stars-glsl.js';

/**
 * What the shells light. Every one that burns is laid as a pool of light on a map of the land, seen from above, two scales of
 * it round the place one looks at. From there the land takes it, roofs and lawns and snow with the colour they have, and the
 * smoke over the streets, which nobody sees until something lights it. A third map lies at the height of the clouds: what
 * goes up to them, for their undersides (skyGlsl). And whatever flies near the eye gets its light straight from the shells.
 */
const SIZE = 512, CELLS = [6, 24, 48], CEILING = 2, AHEAD = 0.72; // texels; metres a texel; which of them is the clouds'; how far the maps lie ahead, in half widths

const SPLAT_VERTEX = /* glsl */ `
precision highp float;precision highp int;
${ROW_GLSL}
uniform vec4 uAt;uniform float uGain,uCeil; // middle of the map as the rows count, 1 / half its width, metres in that half; height of the clouds' map, 0: the land's
in vec2 aCorner;out vec3 vLight;out vec4 vAt;
void main(){
  vec4 A=row(0),B=row(1),C=row(2),D=row(3),E=row(4),F=row(5);float t=uTime-A.w,shape=C.z,I=0.,h=2.;vec2 at=A.xz;vec3 light=D.rgb;
  gl_Position=vec4(2.,2.,2.,1.);vLight=vec3(0.);vAt=vec4(0.);
  if(shape==6.){float w=clamp(-t/F.w,0.,1.);if(t>.2)return;at-=F.xy*w*w*uK;h=F.z*(1.-w*w)+1.5;I=2.4*(1.-smoothstep(0.,.2,t));}
  else if(t<0.)return;
  else if(shape==5.){I=D.w*.05*smoothstep(0.,.5,t)*(1.-smoothstep(B.z,B.z+.9,t))*(.8+.4*h1(floor(t*20.)+C.w));h=5.;}
  else if(shape==10.){I=D.w*.09*smoothstep(0.,1.,t)*(1.-smoothstep(B.z,B.z+2.,t));h=14.;}
  else if(shape==7.){float slot=floor(t*24.);I=t<B.z&&h1(slot+C.w*97.)<(D.w>1.?.5:1.)?14.*fract(-t*24.):0.;h=4.;}
  else{I=D.w*(smoothstep(0.,.05,t)*(1.-smoothstep(.62*B.z,1.1*B.z+.3*C.x,t))*mix(1.,.6,step(.1,C.x))+1.6*exp(-t*16.));light=mix(light,E.rgb,E.w<0.?-E.w:E.w>1.5&&E.w<4.?smoothstep(E.w-2.4,E.w-1.6,t/B.z):smoothstep(E.w-.1,E.w+.1,t/B.z));h=max(6.,F.z-4.*t*t);if(shape==8.)I*=.35;I*=1.+13.*smoothstep(70.,260.,B.x);} // a great shell burns pounds where one from a garden burns grams
  if(I<=0.)return;
  if(uCeil>0.)h=max(uCeil-A.y,180.);
  float r=min(3.*h+12.,uCeil>0.?3600.:950.);vLight=mix(vec3(dot(light,vec3(.3,.5,.2))),light,.68)*(I*uGain*8.);vAt=vec4(aCorner*r,h,r);
  gl_Position=vec4((at-uAt.xy)*uAt.z+aCorner*r/uAt.w,0.,1.);
}`;
const SPLAT_FRAGMENT = /* glsl */ `
precision highp float;in vec3 vLight;in vec4 vAt;layout(location=0) out vec4 oColor;
void main(){float h=vAt.z,q=h*h+dot(vAt.xy,vAt.xy),r=vAt.w,e=h*h+r*r,l=h/(q*sqrt(q))-h/(e*sqrt(e));if(l<=0.)discard;oColor=vec4(vLight*l,0.);}`;

export const GLOW_GLSL = /* glsl */ `
uniform highp sampler2DArray uGlow;uniform vec4 uGlowAt[3]; // of each map: middle, 1 / width
/** Light of all shells on level ground at a place of the scene. */
vec3 nyGlow(vec2 p){
  vec2 a=(p-uGlowAt[0].xy)*uGlowAt[0].z,b=(p-uGlowAt[1].xy)*uGlowAt[1].z;float w=1.-smoothstep(.40,.48,max(abs(a.x),abs(a.y))),v=1.-smoothstep(.42,.49,max(abs(b.x),abs(b.y)));
  vec3 c=vec3(0.);if(w<1.&&v>0.)c=textureLod(uGlow,vec3(b+.5,1.),0.).rgb*v;return w>0.?mix(c,textureLod(uGlow,vec3(a+.5,0.),0.).rgb,w):c;
}
`;

/** shade: GLSL that says what a pixel sends back of the light from everywhere, `vec3 nyShade(ivec2 p)`; air: GLSL for the ground under a place, `float nyGround(vec2 p)`, and how much smoke hangs there, `float nySmoke(vec2 p)`. */
export const landGlsl = (shade) => /* glsl */ `
${FRAME_GLSL}
${AMBIENT_GLSL}
uniform sampler2D uColor,uDepth,uSmokeMap;uniform mat4 uBack;uniform float uFloor;uniform vec3 uCraftTo,uCraftLight; // for what flies beside the eye: from where most of the shells' light comes, how much there is
${GLOW_GLSL}${shade}
vec3 at(ivec2 p,ivec2 top){p=clamp(p,ivec2(0),top);vec4 q=uBack*vec4((vec2(p)+.5)/vec2(top+1)*2.-1.,texelFetch(uDepth,p,0).r,1.);return q.xyz/q.w;}
// What a surface throws back of the shells' light, in its own colour.
vec3 lit(ivec2 p,ivec2 top,float d){
  if(d<=0.)return vec3(0.);
  vec3 P=at(p,top),F=nyGlow(P.xz),off_=(P-flyF.eye.xyz)*vec3(1./flyF.eye.w,1.,1./flyF.eye.w);bool craft=dot(off_,off_)<14400.;if(craft)F=uCraftLight;if(F.r+F.g+F.b<1e-3)return vec3(0.);
  vec2 far_=P.xz-flyF.eye.xz+flyF.bend.xy;if(!craft)F*=1.-smoothstep(150.,420.,P.y+dot(far_,far_)*flyF.bend.z-uFloor); // not the aircraft high over it
  vec3 l=P-at(p-ivec2(1,0),top),r=at(p+ivec2(1,0),top)-P,b=P-at(p-ivec2(0,1),top),t=at(p+ivec2(0,1),top)-P,e=vec3(1./flyF.eye.w,1.,1./flyF.eye.w);
  vec3 N=cross((dot(l,l)<dot(r,r)?l:r)*e,(dot(b,b)<dot(t,t)?b:t)*e);N*=inversesqrt(max(dot(N,N),1e-20)); // at the picture's edge there is no neighbour: no direction, but a number
  vec3 all=flyAmbient(N);
  // Burning stars are paler than they look, and grey paint a kilometre away gets some of their light, never all of it: at most four times what the night gives it, from their side alone.
  if(craft){float f=dot(F,vec3(.3,.6,.1));F=mix(vec3(f),F,.45)/(1.+f/(4.*max(dot(all,vec3(.3,.6,.1)),.003)));}
  return min(nyShade(p)/max(all,vec3(.01)),vec3(.9))*F*(craft?.08+.92*max(dot(N,uCraftTo),0.):.45+.55*max(N.y,0.)); // its colour is what it sends back of the light from everywhere
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),top=textureSize(uDepth,0)-1;float d=texelFetch(uDepth,p,0).r;oColor=texelFetch(uColor,p,0);
  if(d>=.97){oColor.rgb*=1.+min(uCraftLight*2.2,vec3(1.6));return;} // the cabin: it flickers with them
  oColor.rgb+=lit(p,top,d);
  // The 4 x 4 samples of the small picture of the smoke round this pixel, so that their grain is gone; those at another depth count little.
  vec2 n=1./vec2(textureSize(uSmokeMap,0)),mid=floor(vUv/n+.5)*n;vec4 sum=vec4(0.);float all=0.;
  for(int i=0;i<4;i++){vec2 q=mid+(vec2(i&1,i>>1)*2.-1.)*n;float w=1e-4+max(0.,1.-abs(textureLod(uDepth,q,0.).r-d)/(.08*max(d,1e-7)));sum+=w*textureLod(uSmokeMap,q,0.);all+=w;}
  sum/=all;oColor.rgb=oColor.rgb*sum.a+sum.rgb;
}`;

export const smokeGlsl = (air) => /* glsl */ `
${FRAME_GLSL}
precision highp sampler3D;
uniform sampler2D uDepth;uniform mat4 uBack;uniform sampler3D uNoise;uniform vec4 uSmoke;uniform vec3 uDrift,uLamps;uniform vec4 uShow; // how thick (1/m), how high (m), steps, how much of it is the streets'; uShow: of a great show: where, 1 / how wide, how thick; how far the wind has carried it
${GLOW_GLSL}${air}
void main(){
  float d=textureLod(uDepth,vUv,0.).r;vec3 E=flyF.eye.xyz;float k=flyF.eye.w;vec4 q=uBack*vec4(vUv*2.-1.,max(d,1e-6),1.);
  vec3 v=(q.xyz/q.w-E)*vec3(1./k,1.,1./k);float far_=min(length(v),30000.);v=normalize(v);oColor=vec4(0.,0.,0.,1.);
  float B=flyF.bend.z*k*k,over=E.y-nyGround(E.xz),c=over-uSmoke.y,disc=v.y*v.y-4.*B*c,s0=0.,s1=far_;
  if(c>0.){if(v.y>=0.||disc<=0.)return;disc=sqrt(disc);s0=(-v.y-disc)/(2.*B);s1=min(far_,(-v.y+disc)/(2.*B));}else if(v.y>0.)s1=min(far_,-c/max(v.y,1e-3));
  if(s0>=s1)return;s1=min(s1,s0+7000.);
  float n=uSmoke.z,ds=(s1-s0)/n,T=1.,j;vec3 L=vec3(0.);
  ivec2 g=ivec2(gl_FragCoord.xy)&3;int b=g.x^g.y;j=(float(((b&1)<<3)|((g.y&1)<<2)|(b&2)|((g.y&2)>>1))+.5)/16.; // sixteen even steps in every 4 x 4
  for(float i=0.;i<n;i++){
    float s=s0+(i+j)*ds;vec2 p=E.xz+v.xz*s*k;float h=over+v.y*s+B*s*s,up=h/uSmoke.y;
    vec3 w=(vec3(p.x/k,h*1.6,p.y/k)-uDrift);float m=.62*textureLod(uNoise,w/420.,0.).b+.5*textureLod(uNoise,w/150.+.3,0.).g;
    vec2 o=(p-uShow.xy)*uShow.z;float rho=uSmoke.x*max(nySmoke(p)*uSmoke.w*smoothstep(170./uSmoke.y,40./uSmoke.y,up),uShow.w*exp(-dot(o,o)))*smoothstep(.34,.86,m)*smoothstep(-.05,.25,up)*smoothstep(1.,.55,up)*exp(-s*.00004);
    float a=1.-exp(-rho*ds);vec3 l=nyGlow(p)*.2;l/=1.+1.6*max(l.r,max(l.g,l.b));L+=T*a*(l+uLamps*(1.-up)); /* lit through, never a wall of light */ T*=1.-a;
  }
  oColor=vec4(L,T);
}`;
/** On the undersides of the clouds, laid over the finished sky: in a night of shells they burn red and green. uCeiling: height of their bases (m), how bright. */
const SKY = /* glsl */ `
${FRAME_GLSL}
${GLOW_GLSL}uniform sampler2D uFlyCloud,uFlyCloudAt;uniform mat4 uBack;uniform vec2 uCeiling;
void main(){
  vec4 c=textureLod(uFlyCloud,vUv,0.);if(c.a>.985)discard;
  vec2 w=1.5/vec2(textureSize(uFlyCloudAt,0)),at=max(max(textureLod(uFlyCloudAt,vUv+w,0.).xy,textureLod(uFlyCloudAt,vUv-w,0.).xy),max(textureLod(uFlyCloudAt,vUv+w*vec2(1.,-1.),0.).xy,textureLod(uFlyCloudAt,vUv+w*vec2(-1.,1.),0.).xy)); /* in a torn edge every other pixel holds no cloud and no way to it */ vec3 E=flyF.eye.xyz;float k=flyF.eye.w,s=mix(at.x,max(at.y,at.x),.4);vec4 q=uBack*vec4(vUv*2.-1.,1e-5,1.);
  vec3 v=normalize((q.xyz/q.w-E)*vec3(1./k,1.,1./k));vec2 p=E.xz+v.xz*s*k,a=(p-uGlowAt[2].xy)*uGlowAt[2].z;float edge=1.-smoothstep(.38,.49,max(abs(a.x),abs(a.y)));if(edge<=0.)discard;
  float up=E.y+v.y*s+flyF.bend.z*k*k*s*s-uCeiling.x,own=dot(c.rgb,vec3(.3,.5,.2));
  vec3 l=textureLod(uGlow,vec3(a+.5,2.),0.).rgb*(edge*uCeiling.y*exp(-max(up,0.)*.0022))*(.2+1.5*own/(own+.03));
  l=mix(vec3(dot(l,vec3(.3,.5,.2))),l,.55); /* so many drops scatter it that half its colour is gone */ oColor=vec4(.6*l/(1.+1.6*max(l.r,max(l.g,l.b)))*(1.-c.a)*exp(-s*.00003),0.);
}`;
const before = new Color();
const quadGeometry = () => { const g = new InstancedBufferGeometry(); g.setAttribute('aCorner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };

/** rings: those of stars.js. shade, air: see landGlsl and smokeGlsl; uniforms: what those texts read. */
export class Glow {
  constructor(rings, { shade, air, uniforms = {} }) {
    this.rings = rings; this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false; this.lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.maps = new WebGLArrayRenderTarget(SIZE, SIZE, CELLS.length, { type: HalfFloatType, depthBuffer: false }); this.maps.texture.name = 'newyear-glow';
    this.splats = rings.map((ring) => {
      const own = { ...NIGHT, uRows: { value: ring.texture }, uRange: { value: { x: 0, y: 0, z: 0 } }, uAt: { value: new Vector4() }, uCeil: { value: 0 } };
      const mesh = Object.assign(new Mesh(quadGeometry(), new RawShaderMaterial({ name: 'newyear-glow', glslVersion: GLSL3, uniforms: own, vertexShader: SPLAT_VERTEX, fragmentShader: SPLAT_FRAGMENT, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor })), { frustumCulled: false });
      this.scene.add(mesh); return { ring, own, mesh };
    });
    this.small = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }); this.small.texture.name = 'newyear-smoke';
    const shared = (this.uniforms = { uGlow: { value: this.maps.texture }, uGlowAt: { value: CELLS.map(() => new Vector4()) }, uDepth: { value: null }, uBack: { value: new Matrix4() }, ...uniforms });
    this.land = new Quad('NewYearLand', landGlsl(shade), { ...shared, uColor: { value: null }, uSmokeMap: { value: this.small.texture }, uCraftTo: { value: new Vector3(0, 1, 0) }, uCraftLight: { value: new Vector3() } });
    this.smoke = new Quad('NewYearSmoke', smokeGlsl(air), { ...shared, uNoise: { value: null }, uSmoke: { value: new Vector4(0.0011, 170, 10, 1) }, uDrift: { value: new Vector3() }, uShow: { value: new Vector4(0, 0, 0, 0) }, uLamps: { value: new Vector3(0.012, 0.008, 0.0045) } });
    this.sky = new Quad('NewYearSky', SKY, { ...cloudVeil.uniforms, uGlow: shared.uGlow, uGlowAt: shared.uGlowAt, uBack: shared.uBack, uCeiling: { value: new Vector2(1500, 0.16) } }, { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
    this.quads = [this.land, this.smoke, this.sky];
  }
  /** x, z: the eye, dx, dz: where it looks, as the picture counts; ox, oz: what the rows' places are short of that. */
  draw(gl, { x, z, dx, dz, k, ox = 0, oz = 0, ceiling = 0 }) {
    this.sky.uniforms.uCeiling.value.x = ceiling; this.sky.enabled = ceiling > 0;
    const { autoClear } = gl, alpha = gl.getClearAlpha(); gl.getClearColor(before); gl.autoClear = true; gl.setClearColor(0, 0);
    CELLS.forEach((cell, i) => {
      if (i === CEILING && !ceiling) return;
      const half = (cell * SIZE) / 2, texel = cell * k, mx = Math.round((x + dx * half * AHEAD * k) / texel) * texel, mz = Math.round((z + dz * half * AHEAD * k) / texel) * texel;
      this.uniforms.uGlowAt.value[i].set(mx, mz, 1 / (2 * half * k), 0);
      for (const { ring, own, mesh } of this.splats) { own.uAt.value.set(mx - ox, mz - oz, 1 / (half * k), half); own.uCeil.value = i === CEILING ? ceiling : 0; ring.range(own.uRange.value); mesh.geometry.instanceCount = ring.length; mesh.visible = mesh.geometry.instanceCount > 0; }
      gl.setRenderTarget(this.maps, i); gl.render(this.scene, this.lens);
    });
    gl.autoClear = autoClear; gl.setClearColor(before, alpha);
  }
  /** The picture `color` with all of that into `target`. depth: of the same size; back: from the screen to the scene; drift: metres the wind has carried the smoke. */
  lay(gl, target, { color, depth, back, drift }) {
    const { uniforms, smoke, land, small } = this, w = Math.ceil(target.width / 2), h = Math.ceil(target.height / 2);
    if (small.width !== w || small.height !== h) small.setSize(w, h);
    uniforms.uDepth.value = depth; uniforms.uBack.value.copy(back); smoke.uniforms.uNoise.value = makeNoise(gl); smoke.uniforms.uDrift.value.copy(drift); land.uniforms.uColor.value = color;
    smoke.render(gl, small); land.render(gl, target);
  }
  /** The light on the clouds, onto the finished picture: they came after the land. */
  clouds(gl, target) { if (!this.sky.enabled || !this.sky.uniforms.uFlyVeil.value) return; const { autoClear } = gl; gl.autoClear = false; this.sky.render(gl, target); gl.autoClear = autoClear; }
  /** Asks for the programs; `linked` says when they are there. */
  compile(gl, target) {
    const was = gl.getRenderTarget(), { smoke, land, sky, scene, lens } = this;
    gl.setRenderTarget(this.small); gl.compile(smoke.scene, smoke.camera); gl.setRenderTarget(target); gl.compile(land.scene, land.camera); gl.compile(sky.scene, sky.camera); gl.setRenderTarget(this.maps, 0); gl.compile(scene, lens); gl.setRenderTarget(was);
  }
  linked(gl) { return [...this.quads.map((q) => q.fullscreenMaterial), ...this.splats.map((s) => s.mesh.material)].every((m) => gl.properties.get(m).currentProgram?.isReady()); }
  dispose() { this.maps.dispose(); this.small.dispose(); for (const q of this.quads) q.dispose(); for (const { mesh } of this.splats) { mesh.geometry.dispose(); mesh.material.dispose(); } }
}
