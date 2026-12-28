import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, UnsignedByteType, WebGLRenderTarget } from 'three';
import { Quad } from '../../image/quad.js';
import { linked } from '../../pace/when-linked.js';

/** The grain of what is bare (near-light.js): a tile that repeats, made once on the card. rg: how it leans, b: patches of a hand's width and more, a: specks. */
export const TILE = 2.4; // scene units a side
const SIZE = 512;
const BAKE = /* glsl */ `
float cell(vec2 p,float n,float s){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+s*.0137);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 u,float n,float s){vec2 p=u*n,i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(cell(i,n,s),cell(i+vec2(1,0),n,s),f.x),mix(cell(i+vec2(0,1),n,s),cell(i+1.,n,s),f.x),f.y);}
// Trowel and roller (wide), sand and pits (fine).
float high(vec2 u){float pit=noise(u,170.,5.);return .9*noise(u,9.,1.)+.5*noise(u,23.,2.)+.3*noise(u,61.,3.)+.16*noise(u,140.,4.)-.2*smoothstep(.8,1.,pit);}
void main(){
  float e=1./${SIZE}.;vec2 u=vUv;float x=high(u+vec2(e,0.))-high(u-vec2(e,0.)),y=high(u+vec2(0.,e))-high(u-vec2(0.,e));
  float wide=.5*noise(u,3.,6.)+.3*noise(u,7.,7.)+.2*noise(u,17.,8.),fine=.55*noise(u,200.,9.)+.45*noise(u,97.,10.);
  oColor=vec4(clamp(.5+vec2(x,y)*3.4,0.,1.),clamp(.5+(wide-.5)*1.7,0.,1.),clamp(.5+(fine-.5)*1.5,0.,1.));
}`;

export function createGrain() {
  const target = new WebGLRenderTarget(SIZE, SIZE, { type: UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
  target.texture.name = 'fly-foot-grain';
  const quad = new Quad('FlyFootGrain', BAKE, {});
  let made = false;
  return {
    texture: target.texture,
    /** Its program alone, nothing is drawn. */
    ahead: (gl) => linked(gl, quad.scene, quad.camera, target),
    /** True once it is there. */
    bake(gl) { if (!made && quad.render(gl, target)) made = true; return made; },
    lost() { made = false; },
    dispose() { target.dispose(); quad.dispose(); },
  };
}
