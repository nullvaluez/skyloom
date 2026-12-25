import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MathUtils, Matrix4, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { getTrueScaleK } from '../../true-scale.js';
import { TAG_GLSL } from '../image/chunk.js';
import { FRAME_GLSL, frameData } from '../image/frame-block.js';
import { Quad } from '../image/quad.js';
import { addStage } from '../image/stages.js';
import { flyView } from '../image/view.js';
import { lampsLit } from '../land/night-palette.js';
import { SKY_TABLE_GLSL } from '../sky/air-glsl.js';
import { SKY_RADIANCE_GLSL, SKY_TABLE_UNIFORMS, SKY_UNIFORMS } from '../sky/uniforms.js';
import { WET_GROUND, WET_UNIFORMS } from './wet-ground.js';
import { streetLamps, suburbLamps } from './wet-lamps.js';

/**
 * Wet streets mirror the town. In rain, and for as long as the ground is wet,
 * asphalt and stone are darker and what is over them stands in them upside
 * down: lit windows, lamps, the bright sky at the end of an avenue, a low sun.
 * One pass after the occlusion, and none while the ground is dry. What is paved
 * says so in the scene's alpha (wet-flag.js).
 */
const DRY = 0.02, HIGH_M = [1800, 2600]; // from higher up nobody sees what a street mirrors

/** The picture at a quarter of its size, and three makes all smaller ones of it. A lit pane is far brighter than its white on the screen, and that is what a dark mirror gives back. */
const SMALL = /* glsl */ `
uniform sampler2D uColor;uniform vec4 uWetLight;
void main(){
  vec2 e=1./vec2(textureSize(uColor,0));vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec3 q=min(textureLod(uColor,vUv+e*(vec2(i&1,i>>1)*2.-1.),0.).rgb,vec3(16.));c+=q*(1.+uWetLight.x*smoothstep(uWetLight.y,uWetLight.z,dot(q,vec3(.2126,.7152,.0722))));}
  oColor=vec4(c*.25,1.);
}`;

const WET = (reversed) => /* glsl */ `
precision highp sampler2DArray;precision highp sampler2DArrayShadow;
${FRAME_GLSL}
${TAG_GLSL}
${SKY_TABLE_GLSL}
${SKY_RADIANCE_GLSL}
${WET_GROUND}
uniform sampler2DArray flyHeights;uniform sampler2DArrayShadow flySunMap;
uniform sampler2D uColor,uDepth,uTag,uSmall;uniform vec4 uProj,uZ,uWetLook,uWetLight;uniform float uWetDark;uniform mat4 uToScene,uToView;uniform vec2 uKnown;uniform ivec2 uLoops;
const vec3 LUM=vec3(.2126,.7152,.0722);
float zOf(float d){return uZ.y/(d+uZ.x);}
vec2 onScreen(vec3 q){return (q.xy/(uProj.xy*-q.z)-uProj.zw)*.5+.5;}
float depthAt(vec2 u){return zOf(texelFetch(uDepth,ivec2(clamp(u,.0005,.9995)*vec2(textureSize(uDepth,0))),0).r);}
// Height of all that stands over a scene place (heights.js); -1e5: not known.
float tall(vec2 p){for(int i=0;i<uLoops.y;i++){vec4 f=flyF.fieldAt[i];vec2 q=vec2(p.x-f.x,f.y-p.y)*f.z;if(f.w<0.||max(abs(q.x),abs(q.y))>.499)continue;float h=textureLod(flyHeights,vec3(q+.5,f.w),0.).r;return flyF.fieldUp[i].x+${reversed ? 'h' : '(1.-h)'}*flyF.fieldUp[i].y;}return -1e5;}
// Is this place in the sun? One compare in the finest map that holds it. p in view space.
float sunlit(vec3 p){
  for(int s=2,n=int(flyF.sunSize.x);s<n;s++){vec4 t=flyF.sunTile[s],v=vec4(p,1.);vec3 q=vec3(dot(flyF.sunAt[s*3],v),dot(flyF.sunAt[s*3+1],v),dot(flyF.sunAt[s*3+2],v));if(t.w<0.||q.z<=0.||max(abs(q.x)*t.x,abs(q.y)*t.y)>.49)continue;
    float z=clamp((q.z+2./(t.x*flyF.sunSize.y))/t.z,0.,1.);return mix(1.,textureGrad(flySunMap,vec4(q.xy*t.xy+.5,t.w,${reversed ? 'z' : '1.-z'}),vec2(0.),vec2(0.)),flyF.sunInfo.y);}
  return 1.;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(uDepth,0);oColor=texelFetch(uColor,p,0);
  float share=flyWetShare(texelFetch(uTag,p,0).a);if(share<0.)return;
  float k=uZ.z,z=zOf(texelFetch(uDepth,p,0).r);vec3 P=vec3((gl_FragCoord.xy/vec2(size)*2.-1.+uProj.zw)*uProj.xy*z,-z);
  vec4 S=uToScene*vec4(P,1.);vec3 V=(uToScene*vec4(P,0.)).xyz;V=normalize(vec3(V.x/k,V.y,V.z/k));float far=z/k,down=max(-V.y,.02);
  vec2 at=(S.xz+flyF.anchor.xy)/k;float wet=flyF.wet.y;vec3 G=wetGround(at,far/(uZ.w*down));
  float e=fract(52.9829189*fract(dot(gl_FragCoord.xy+flyF.dither.xy,vec2(.06711056,.00583715)))+flyF.time.y*.618034);
  vec3 N=normalize(vec3(G.x,1.,G.y)),R=reflect(V,N);R=normalize(vec3(R.x,max(R.y,.012),R.z));
  float c5=1.-clamp(-dot(V,N),0.,1.);c5*=c5*c5*c5*c5;float F=.022+.978*c5;
  // On until the ray is under something, then back and forth: the heights know what stands there, the picture what is small. The film draws every
  // light out up and down: a ray that passes close over a roof sees some of it too, so the nearest miss counts by how near it was.
  vec3 go=(uToView*vec4(R.x*k,R.y,R.z*k,0.)).xyz,upright=(uToView*vec4(0.,1.,0.,0.)).xyz;float grow=uWetLook.z,t=(1.+.004*far)*mix(1.,grow,e),out_=.2,lobe=2.*uWetLook.x,least=1e3,near_=0.;
  vec2 off=S.xz-flyF.eye.xz;float up=S.y+dot(off,off)*flyF.bend.z;bool hit=false,drawn=false;
  for(int i=0;i<uLoops.x;i++){
    vec3 q=P+go*t;if(q.z>-1.)break;vec2 u=onScreen(q);
    if(max(abs(u.x-.5),abs(u.y-.5))<.499){float over=-q.z-depthAt(u),deep=(1.3*(t-out_)+1.5)*k;if(over>.0012*z&&over<deep){hit=drawn=true;break;}}
    float room=(up+R.y*t-mix(-1e5,tall(S.xz+R.xz*k*t),uKnown.x))/t;if(room<0.){hit=true;break;}
    if(room<least){least=room;near_=t;}
    out_=t;t*=grow;
  }
  if(hit){
    float in_=t;for(int i=0;i<uLoops.y+4;i++){float m=.5*(out_+in_);vec3 q=P+go*m;if(drawn?-q.z-depthAt(onScreen(q))>.0012*z:up+R.y*m<tall(S.xz+R.xz*k*m))in_=m;else out_=m;}
    near_=in_;least=0.;
  }
  vec3 seen=skyRadiance(R,.12);float cover=1.-smoothstep(0.,1.6*lobe,least);
  if(cover>0.){
    vec3 q=P+go*near_,film_=vec3(0.),clear_=vec3(0.);float high=R.y*near_,n=float(uLoops.y*2+1),got=0.,px=uZ.w/max(-q.z/k,1.);
    // Sideways the film blurs less than up and down: that much is in the smaller pictures, the rest are looks up and down the wall.
    float level=max(0.,log2(lobe*down*near_*px*.5));
    for(int i=0;i<uLoops.y*2+2;i++){
      bool one=i==uLoops.y*2+1;float x=2.*(float(i)+e)/n-1.,rise=one?0.:max(lobe*near_*x*uWetLook.w/(1.12-x*x),.3-high);vec3 a=q+upright*rise;vec2 u=onScreen(a);
      float ok=a.z<-1.&&abs(u.x-.5)<.52&&u.y>-.02&&u.y<1.25&&depthAt(u)>.6*z?1.:0.; // something close before the lens, the aircraft for one, stands in no street
      vec3 c=textureLod(uSmall,clamp(u,.002,.998),one?0.:level).rgb;if(one){if(ok>0.)clear_=c;else clear_=vec3(-1.);}else{film_+=c*ok;got+=ok;}
    }
    // a wall the picture does not show: grey by day, by night with some of its windows lit
    vec3 unseen=.09*flyF.amb[4].rgb+uWetLight.w*vec3(1.,.72,.42);
    film_=mix(unseen,film_/max(got,1.),got/n);clear_=clear_.r<0.?unseen:clear_;
    seen=mix(seen,mix(film_,clear_,hit?G.z:0.),cover);
  }
  // Water in the pores swallows light: what is left of the ground's own is darker, and the mirror lies over it. No mirror is brighter than what stands before it.
  float film=wet*mix(.85,1.,G.z);vec3 back=seen*F*film;back*=uKnown.y/(uKnown.y+dot(back,LUM));
  // The sun, or the moon: a road of light toward it, where it reaches the street.
  if(flyF.sunInfo.y>0.&&flyF.sunDir.y>.01){
    vec3 H=normalize(flyF.sunDir.xyz-V);vec2 s=H.xz/H.y-G.xy;float h2=H.y*H.y,f=1.-clamp(-dot(V,H),0.,1.),D=0.;f=.022+.978*f*f*f*f*f;
    for(int i=0;i<2;i++){float r=i==0?uWetLook.x:uWetLook.y+.012,s2=r*r*1.6;D+=(i==0?1.-G.z:G.z)*exp(-dot(s,s)/(2.*s2))/(6.2831853*s2*h2*h2);}
    if(D>1e-3)back+=min(flyF.sunE.rgb*(f*D/(4.*max(-V.y,.05))),vec3(9./max(flyF.sunE.w,1e-3)))*sunlit(P)*film;
  }
  oColor.rgb=oColor.rgb*mix(1.,uWetDark,wet)*(1.-F*film)+back;
}`;

export function createWet(reversed) {
  const u = {
    ...SKY_TABLE_UNIFORMS, uSkyLand: SKY_UNIFORMS.uSkyLand,
    uColor: { value: null }, uDepth: { value: null }, uTag: { value: null }, uProj: { value: new Vector4() }, uZ: { value: new Vector4() }, uToScene: { value: new Matrix4() }, uToView: { value: new Matrix4() },
    uKnown: { value: new Vector2(0, 0) }, uLoops: { value: [20, 3] },
    uWetLook: { value: new Vector4(0.07, 0.01, 1.33, 0.9) }, // slopes of the film and of standing water, growth of a step, how far the film draws a light out
    uWetLight: { value: new Vector4(0, 0.1, 0.6, 0) }, // a lit pane over its white on the screen, from and to which brightness; light of the windows nobody sees
    uWetDark: { value: 0.36 }, ...WET_UNIFORMS, uSmall: { value: null },
  };
  const quad = new Quad('FlyWet', WET(reversed), u), less = new Quad('FlyWetSmall', SMALL, { uColor: u.uColor, uWetLight: u.uWetLight });
  const small = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  u.uSmall.value = small.texture;
  return {
    quad, less, small, uniforms: u,
    /** known: do the height maps show the town. lit: are its lamps and windows, 0..1. */
    render(gl, { color, depthTexture, tag, target, projection, known, lit }) {
      const v = flyView, p = projection.elements, [C, D] = reversed ? [p[10], p[14]] : [(p[10] - 1) / 2, p[14] / 2];
      u.uColor.value = color; u.uDepth.value = depthTexture; u.uTag.value = tag;
      u.uProj.value.set(1 / p[0], 1 / p[5], p[8], p[9]); u.uZ.value.set(C, D, getTrueScaleK(), (p[5] * v.renderH) / 2);
      u.uToView.value.copy(v.view); u.uToScene.value.copy(v.view).invert();
      u.uKnown.value.set(known ? 1 : 0, lit > 0 ? 0.55 / lit : 1e4); u.uWetLight.value.x = 9 * lit; u.uWetLight.value.w = 0.05 * lit;
      small.setSize(Math.max(4, v.renderW >> 2), Math.max(4, v.renderH >> 2)); less.render(gl, small);
      quad.render(gl, target);
    },
    dispose() { quad.dispose(); less.dispose(); small.dispose(); },
  };
}

/** ours(): the maps of the sun are for the world again, after a cabin was drawn (sun.js). wants: is the ground wet, so that the maps of the town are drawn (heights.js)? known: they show it (sun-rig.js says so). */
export function createWetRig(gl, runtime, ours) {
  const wet = createWet(gl.state.buffers.depth.getReversed()), { wet: ground } = frameData;
  let tag = null;
  /** Rain begins in the middle of a flight: a program links beside the frames, and nothing is drawn with it before. */
  function linked(quads, camera) {
    if (!quads.begun) { const was = gl.getRenderTarget(); gl.setRenderTarget(wet.small); for (const { scene } of quads) gl.compile(scene, camera); gl.setRenderTarget(was); quads.begun = true; }
    return quads.every(({ material }) => gl.properties.get(material).currentProgram?.isReady() === true);
  }
  const mirror = [wet.quad, wet.less].map(({ scene, fullscreenMaterial: material }) => ({ scene, material })), mirrored = () => linked(mirror, wet.quad.camera);
  /** The lamps of the streets, once somebody has some and it is dark. */
  const crowds = [{ from: () => runtime.streetLights, make: streetLamps }, { from: () => runtime.homes?.lamps, make: suburbLamps }];
  const streaks = (camera) => crowds.filter((c) => {
    const lights = c.from();
    if (lights !== c.lights) { c.lamps?.dispose(); c.lights = lights; c.lamps = lights && c.make(lights, wet.uniforms); }
    return c.lamps && linked(c.lamps.programs, camera);
  });
  const leave = [
    addStage({
      name: 'wet ground', order: 110, // before the world is drawn: its ground asks (wet-flag.js)
      run() {
        const { sky, cinemaGeography } = runtime;
        ground[0] = sky?.air.rain ?? 0;
        ground[1] = (sky?.wetness ?? 0) * (1 - MathUtils.smoothstep(cinemaGeography?.aglM ?? 0, ...HIGH_M));
        if (ground[1] > DRY) mirrored();
      },
    }),
    addStage({ name: 'wet tag', order: 320, run: ({ target }) => { tag = target.texture; } }),
    addStage({
      name: 'wet streets', order: 420,
      run(ctx) {
        if (!(ground[1] > DRY) || !mirrored()) return;
        const e = runtime.cinemaEnvironment, lit = e ? lampsLit(e) : 0, { target } = ctx;
        ours();
        wet.render(gl, { color: ctx.color, depthTexture: ctx.depth, tag, target, projection: ctx.camera.projectionMatrix, known: rig.known, lit });
        if (lit > 0.02) { gl.autoClear = false; gl.setRenderTarget(target); for (const { lamps } of streaks(ctx.camera)) lamps.render(gl, ctx.camera); gl.autoClear = true; }
        ctx.swap();
      },
    }),
    runtime.arrivals?.expect('wet streets', () => !(ground[1] > DRY) || mirrored(), { waitMs: 8000 }),
  ];
  const rig = { wet, known: false, crowds, get wants() { return ground[1] > DRY; }, dispose() { for (const off of leave) off?.(); ground.fill(0); wet.dispose(); for (const c of crowds) c.lamps?.dispose(); } };
  return rig;
}
