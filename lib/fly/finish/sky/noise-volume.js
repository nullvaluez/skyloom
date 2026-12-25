import { GLSL3, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, ShaderMaterial, UnsignedByteType, WebGL3DRenderTarget } from 'three';

/**
 * The billows, 128 cubed, tiling, drawn once a page. Integer hashes: every card gets the same clouds.
 *   R  heads on 4 and 8 cells a tile, the small ones riding the large: round crowns, sharp creases
 *   G  the same on 16 and 32 cells
 *   B  wisps: ridged noise on a bent domain
 *   A  smooth noise: ragged bases
 * Each channel is stretched to its 1st..99.5th percentile, counted on the processor.
 */
const SIZE = 128;
const FRAGMENT = /* glsl */ `
precision highp float; precision highp int;
uniform float uLayer;
layout(location=0) out vec4 o;
uvec3 mixBits(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 hash(ivec3 c,int n,int seed){c=(c%n+n)%n;return vec3(mixBits(uvec3(c)+uvec3(seed*131,seed*173,seed*197))&0xffffffu)/16777215.;}
// Balls of every size from half a cell to a whole one, seen from outside: the one that stands out farthest counts. Of one size they were plaster.
float heads(vec3 p,int n,int seed){
  p*=float(n);ivec3 i=ivec3(floor(p));float far=-1.;
  for(int k=0;k<27;k++){ivec3 c=i+ivec3(k%3,(k/3)%3,k/9)-1;vec3 h=hash(c,n,seed),e=vec3(c)+h-p;far=max(far,mix(.25,1.,fract(dot(h,vec3(41.3,17.9,29.7))))-dot(e,e));}
  return sqrt(clamp((far+.3)/1.3,0.,1.));
}
float perlin(vec3 p,int n,int seed){
  p*=float(n);ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;
  for(int k=0;k<8;k++){
    ivec3 c=ivec3(k&1,(k>>1)&1,k>>2);vec3 h=hash(i+c,n,seed);float y=h.x*2.-1.,t=h.y*6.2831853,r=sqrt(max(0.,1.-y*y));
    vec3 w=mix(1.-u,u,vec3(c));s+=dot(vec3(r*cos(t),y,r*sin(t)),f-vec3(c))*w.x*w.y*w.z;
  }
  return s;
}
void main(){
  vec3 p=vec3(gl_FragCoord.xy,uLayer+.5)/${SIZE}.;
  vec3 q=p;for(int i=0;i<3;i++)q[i]+=.028*perlin(p,7,51+i); // none of them is a perfect ball
  float b[4];for(int i=0;i<4;i++)b[i]=heads(q,4<<i,11+i);
  float r=b[0]*.62+b[1]*(.35+.65*b[0])*.38,g=b[2]*.62+b[3]*(.35+.65*b[2])*.38;
  vec3 bend;for(int i=0;i<3;i++)bend[i]=perlin(p,4,31+i);
  float w=0.,a=.42;for(int i=0;i<4;i++){w+=(1.-abs(perlin(p+bend*.11,4<<i,21+i))*2.2)*a;a=i==0?.30:i==1?.18:.10;}
  float s=perlin(p,4,41)*.8+perlin(p,8,43)*.35;
  o=clamp((vec4(r,g,w,s)-vec4(.3204,.3230,.3485,-.3484))/vec4(.5997,.5814,.5786,.7422),0.,1.);
}`;

export class NoiseVolume {
  constructor(vertexShader) {
    this.target = new WebGL3DRenderTarget(SIZE, SIZE, SIZE, {
      format: RGBAFormat, type: UnsignedByteType, colorSpace: NoColorSpace, depthBuffer: false, generateMipmaps: false,
      minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    });
    this.texture = this.target.texture;
    this.texture.wrapR = RepeatWrapping;
    this.texture.name = 'sky-noise';
    this.material = new ShaderMaterial({ name: 'sky-noise', glslVersion: GLSL3, vertexShader, fragmentShader: FRAGMENT, uniforms: { uLayer: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
  }

  /** draw(material, target, layer) renders a full-screen pass. */
  render(draw) {
    for (let i = 0; i < SIZE; i++) {
      this.material.uniforms.uLayer.value = i;
      // three builds the mips after a draw into a target that wants them: once, after the last layer.
      this.texture.generateMipmaps = i === SIZE - 1;
      draw(this.material, this.target, i);
    }
    this.material.dispose();
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
