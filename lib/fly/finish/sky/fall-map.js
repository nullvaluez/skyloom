import { GLSL3, LinearFilter, NoColorSpace, RedFormat, ShaderMaterial, UnsignedByteType, WebGLRenderTarget } from 'three';
import { CLOUD_FIELD_GLSL } from './cloud-glsl.js';
import { TILE_M } from './cloud-map.js';

const SIZE = 512, MOST = 2.8;
export const FALL_M = 100000;

/** Where a place lies in the map of what falls (metres from the eye, at the height of the bases): finest round the eye, out to 100 km: a thunderstorm stands in its rain as far off as one sees it. */
export const FALL_GLSL = /* glsl */ `
uniform sampler2D uSkyFall;
float skyFall(vec2 rel){rel/=${FALL_M.toFixed(1)};return ${MOST.toFixed(1)}*textureLod(uSkyFall,.5+.5*sign(rel)*sqrt(min(abs(rel),1.)),0.).r;}
`;

const FRAGMENT = /* glsl */ `
precision highp float;precision highp int;precision highp sampler3D;
${CLOUD_FIELD_GLSL}
uniform vec4 uSkyRain; // how much falls out of heaps, out of the deck
layout(location=0) out vec4 o;
void main(){
  vec2 rel=gl_FragCoord.xy/${(SIZE / 2).toFixed(1)}-1.;rel*=abs(rel)*${FALL_M.toFixed(1)};
  vec2 q=uSkyAir.xy+rel;vec4 m=textureLod(uSkyMap,q/${TILE_M.toFixed(1)},1.);
  float wet=max(smoothstep(.12,.42,m.z)*smoothstep(-20.,260.,m.x+uSkyLayer.y)*uSkyRain.x,(.5+.5*smoothstep(-60.,320.,m.y+uSkyLayer.z))*uSkyRain.y);
  if(uSkyAnvil.w>0.)for(int i=0;i<3;i++)if(uSkyCell[i].w>5000.)wet=max(wet,1.8*(1.-smoothstep(.45*uSkyCell[i].z,.95*uSkyCell[i].z,length(q-uSkyCell[i].xy))));
  // It comes down in shafts with clear air between: an even veil would drown the far half of a city.
  float n=textureLod(uSkyNoise,vec3(q.x,0.,q.y)/3400.+vec3(.2,.6,.4),clamp(log2(length(rel)*.001),0.,3.)).r;
  o=vec4(wet*(.07+1.6*smoothstep(.64,.87,n))/${MOST.toFixed(1)},0.,0.,1.);
}`;

/** What falls out of the dark bases round the eye, asked once a frame here instead of at every step of every ray. */
export class FallMap {
  constructor(vertexShader, uniforms) {
    this.target = new WebGLRenderTarget(SIZE, SIZE, { format: RedFormat, type: UnsignedByteType, colorSpace: NoColorSpace, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    this.texture = this.target.texture;
    this.texture.name = 'sky-fall';
    this.material = new ShaderMaterial({ name: 'sky-fall', glslVersion: GLSL3, vertexShader, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  }

  render(draw, { uSkyRain: { value: rain }, uSkyAnvil: { value: anvil } }) {
    if (rain.x + rain.y + anvil.w > 0.005) draw(this.material, this.target);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
