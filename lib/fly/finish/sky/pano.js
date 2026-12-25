import { ClampToEdgeWrapping, GLSL3, HalfFloatType, LinearFilter, ShaderMaterial, WebGLRenderTarget } from 'three';
import { CINEMA_GLSL } from '../../cinema-frame.js';
import { PSKY_AERIAL_LOOKUP_GLSL } from '../../sky-lite.js';
import { SKY_AIR_GLSL, SKY_TABLE_SIZE } from './air-glsl.js';
import { CLOUD_FIELD_GLSL, CLOUD_LIGHT_GLSL, CLOUD_SHADE_GLSL } from './cloud-glsl.js';
import { HIGH_CLOUD_GLSL } from './high-glsl.js';
import { SKY_UNIFORMS } from './uniforms.js';

/** What the sky table copies. */
export const skyPano = { texture: null };
const PARTS = 12; // of the picture, one a frame: all of it five times a second
const FRAGMENT = /* glsl */ `
precision highp float;precision highp int;precision highp sampler3D;
layout(location=0) out vec4 o;
uniform vec4 uSkyCurve;uniform vec4 uSkyAir;
${CLOUD_FIELD_GLSL}
${CLOUD_SHADE_GLSL}
${CLOUD_LIGHT_GLSL}
${CINEMA_GLSL}${PSKY_AERIAL_LOOKUP_GLSL}${SKY_AIR_GLSL}
${HIGH_CLOUD_GLSL}
void lay(inout vec4 sum,vec3 dir,vec3 path,float s,vec4 layer){
  if(s<=0.||layer.a>.997)return;
  vec3 S,A;skyAir(dir,min(s,.5*uSkyFar.x),(path.x*s+path.y)*s+path.z,S,A);
  float shown=(1.-layer.a)*smoothstep(0.,.07,dir.y);sum.rgb+=sum.a*(layer.rgb*A+S)*shown;sum.a*=1.-shown;
}
void main(){
  vec3 dir=skyTableRay(gl_FragCoord.xy);dir.y=max(dir.y,.004);dir=normalize(dir);
  vec3 path=vec3(uSkyCurve.z*dot(dir.xz,dir.xz),dir.y,uSkyCurve.w);
  vec4 sum=vec4(0.,0.,0.,1.);
  // From the bases to the highest top, in forty strides that grow; without the billows' own shadows, which nobody sees in water.
  float a=skyMeet(path,-60.),b=skyMeet(path,uSkyLean.z),from=path.z>-60.&&path.z<uSkyLean.z?0.:min(a>0.?a:1e9,b>0.?b:1e9),to=min(max(a,b),60000.);
  if(to>from){
    float s=from,near=0.,mass=0.;vec3 light=vec3(0.);skyLook(dot(dir,uSkyKey));
    for(int i=0;i<44;i++){
      if(s>=to||sum.a<.03)break;
      vec3 rel=vec3(dir.x*s,(path.x*s+path.y)*s+path.z,dir.z*s);
      float foot=max(40.,s*.008),rho=skyDensity(vec3(uSkyAir.x+rel.x,rel.y,uSkyAir.y+rel.z),foot,1);
      if(rho<=0.){s+=max(.9*foot,-cInside*.8);continue;}
      vec2 shade=skyShade(rel+uSkyKey*60.);vec3 lit=skyLight(shade.x,shade.y,rel.y)+skyCityLight(rel.xz,rel.y);
      float t=exp(-rho*SIGMA*foot),w=sum.a*(1.-t);light+=w*lit;near+=w*s;mass+=w;sum.a*=t;s+=foot;
    }
    if(mass>0.){float m=near/mass;vec3 S,A;skyAir(dir,m,(path.x*m+path.y)*m+uSkyHaze.z,S,A);sum.rgb=(light/mass*A+S)*mass;}
  }
  if(uSkyHigh.w>.01){float s=skyMeet(path,uSkyHigh.y);lay(sum,dir,path,s,skyMackerel(dir,s,.01));}
  if(uSkyHigh.z>.01){float s=skyMeet(path,uSkyHigh.x);lay(sum,dir,path,s,skyIce(dir,s,.01));}
  o=vec4(sum.rgb+sum.a*cinemaSky(dir),1.);
}`;

/**
 * The sky with its clouds as it stands over the player, for whatever shines: skyRadiance (uniforms.js) reads it.
 * It lies in the coordinates of the sky table, so the horizon and the light round the sun have the finest texels, and
 * it is copied into the table's upper half (sky-table.js): the ground's shader has no room for one more texture.
 */
export class SkyPano {
  constructor(vertexShader, uniforms) {
    const [w, h] = SKY_TABLE_SIZE;
    this.target = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping });
    this.target.texture.name = 'sky-pano';
    this.material = new ShaderMaterial({ name: 'sky-pano', glslVersion: GLSL3, vertexShader, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.part = 0;
  }

  /** all: the player stands somewhere else. */
  update(draw, all, ground) {
    const [w, h] = SKY_TABLE_SIZE, step = w / PARTS;
    this.target.scissorTest = !all;
    this.target.scissor.set(all ? 0 : this.part * step, 0, all ? w : step, h);
    draw(this.material, this.target);
    this.part = (this.part + 5) % PARTS; // not from left to right: a turn would show it
    skyPano.texture = this.target.texture;
    SKY_UNIFORMS.uSkyLand.value.set(ground[0], ground[1], ground[2], 1);
  }

  dispose() {
    if (skyPano.texture === this.target.texture) {
      skyPano.texture = null;
      SKY_UNIFORMS.uSkyLand.value.w = 0;
    }
    this.target.dispose();
    this.material.dispose();
  }
}
