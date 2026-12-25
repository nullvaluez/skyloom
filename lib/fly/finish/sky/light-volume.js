import { ClampToEdgeWrapping, GLSL3, LinearFilter, NoColorSpace, RGFormat, RepeatWrapping, ShaderMaterial, UnsignedByteType, WebGL3DRenderTarget } from 'three';
import { CLOUD_FIELD_GLSL, SHADE } from './cloud-glsl.js';

/**
 * How much cloud lies between a point and the key light (R), and straight above it (G).
 * 40 km round the eye, fixed to the air: a texel keeps its place while the aircraft flies,
 * and wraps round to the far side when it falls behind. Four layers a frame, top to bottom,
 * so all of it is new after eight frames. The march, the ground and the aircraft all read it.
 */
const PER_FRAME = 4;
const FRAGMENT = /* glsl */ `
precision highp float; precision highp int; precision highp sampler3D;
${CLOUD_FIELD_GLSL}
uniform vec3 uSkyKey;
uniform vec4 uSkyAir;     // the eye in the air frame (x, z), and in this volume's own lattice (x, z), metres
uniform vec4 uSkyShadeAt; // -, -, floor above the base (m), 1 / height
uniform float uLayer;
layout(location=0) out vec4 o;
void main(){
  vec2 cell=gl_FragCoord.xy*(${SHADE.spanM.toFixed(1)}/${SHADE.size}.),rel=mod(cell-uSkyAir.zw+${(SHADE.spanM / 2).toFixed(1)},${SHADE.spanM.toFixed(1)})-${(SHADE.spanM / 2).toFixed(1)};
  vec3 p=vec3(uSkyAir.x+rel.x,(uLayer+.5)/${SHADE.layers}./uSkyShadeAt.w+uSkyShadeAt.z,uSkyAir.y+rel.y);
  float toward=0.,above=0.,s=70.,d=35.;
  for(int i=0;i<14;i++){
    vec3 q=p+uSkyKey*d;if(q.y>uSkyLean.z||q.y<-70.)break;
    // A low sun shines through every gap between here and the horizon: what stands far off softens the light and draws no lines.
    toward+=skyDensity(q,s*.8,1)*s*mix(exp(-d/2600.),1.,smoothstep(.12,.5,uSkyKey.y));d+=s*.5;s*=1.36;d+=s*.5;
  }
  d=60.;s=120.;
  for(int i=0;i<4;i++){if(p.y+d>uSkyLean.z)break;above+=skyDensity(p+vec3(0.,d,0.),s*.7,1)*s;d+=s*1.33;s*=2.02;}
  vec2 t=vec2(toward,above)*SIGMA;o=vec4(sqrt(t/(t+30.)),0.,1.); // eight bits, about 3 % a step from 1 to 100 (read back in skyShade)
}`;

export class LightVolume {
  constructor(vertexShader, uniforms) {
    this.target = new WebGL3DRenderTarget(SHADE.size, SHADE.size, SHADE.layers, {
      format: RGFormat, type: UnsignedByteType, colorSpace: NoColorSpace, depthBuffer: false, generateMipmaps: false,
      minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    });
    this.texture = this.target.texture;
    this.texture.wrapR = ClampToEdgeWrapping;
    this.texture.name = 'sky-shade';
    this.layer = SHADE.layers;
    this.uLayer = { value: 0 };
    this.material = new ShaderMaterial({ name: 'sky-shade', glslVersion: GLSL3, vertexShader, fragmentShader: FRAGMENT, uniforms: { ...uniforms, uLayer: this.uLayer }, depthTest: false, depthWrite: false, toneMapped: false });
  }

  update(draw, all) {
    for (let i = 0; i < (all ? SHADE.layers : PER_FRAME); i++) {
      this.layer = (this.layer + SHADE.layers - 1) % SHADE.layers;
      this.uLayer.value = this.layer;
      draw(this.material, this.target, this.layer);
    }
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}
