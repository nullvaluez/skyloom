import { Vector4, Matrix3 } from 'three';
import { Quad } from '../image/quad.js';
import { picture } from '../image/skylight.js';
import { addStage } from '../image/stages.js';

/**
 * What a long lens sees of a hillside and no satellite: tufts, stones, the shade between them. The imagery ends at half a
 * metre, a pixel of the print is two centimetres of the far slope; without this the open shutter has nothing to draw its
 * streaks with, and the land behind the aircraft is a smooth cloth. Laid on the ground itself, in true metres from his
 * eye, for as long as a print is being exposed and never else.
 */
const GRIT = /* glsl */ `
uniform sampler2D uColor;uniform highp sampler2D uDepth;uniform vec4 uProj,uZ;uniform mat3 uTurn;uniform float uHow; // projection: scale and shift; depth to distance, metres of a pixel at one metre, scene units of a metre
float hash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float field(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec4 c=texelFetch(uColor,p,0);float d=texelFetch(uDepth,p,0).r,near=(d+uZ.x)/uZ.y;
  oColor=c;
  if(near<2e-5||(c.a>=1.5&&c.a<16.)||(c.a>=.99&&c.a<1.5&&uHow<0.))return;
  float z=1./near;vec3 P=uTurn*vec3((vUv*2.-1.+uProj.zw)*z/uProj.xy,-z);P.xz/=uZ.w;
  float px=z*uZ.z,sum=0.,L=2.6,a=.34;
  // Four sizes, each while a pixel can still hold it; the fine ones stand out most where the ground is lit.
  for(int i=0;i<4;i++){sum+=a*smoothstep(.7,2.6,L/px)*(field(P/L+float(i)*17.3)*2.-1.);L*=.36;a*=.95;}
  float stone=smoothstep(.80,.93,field(P/.55+71.))*smoothstep(.7,2.6,.55/px),shade=smoothstep(.78,.92,field(P/.8+133.))*smoothstep(.7,2.6,.8/px);
  float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
  c.rgb*=exp(uHow*(sum*1.15-shade*.85));c.rgb+=uHow*stone*lum*vec3(1.15,1.1,1.0);
  oColor=c;
}`;

export function createGrit(runtime) {
  const u = { uColor: { value: null }, uDepth: { value: null }, uProj: { value: new Vector4() }, uZ: { value: new Vector4() }, uTurn: { value: new Matrix3() }, uHow: { value: 0 } };
  const quad = new Quad('FlySpottersGrit', GRIT, u);
  const grit = {
    how: 0, // 0: not now
    stop: 1, // of the light the game's own eye would let in
    dispose: () => {},
  };
  const leave = addStage({
    name: 'spotters-grit', order: 420,
    run(ctx) {
      if (!(grit.how > 0)) return;
      if (grit.how > 0.01) picture.exposure *= grit.stop; // set anew for every picture, read at its end
      const { gl, camera, view } = ctx, p = camera.projectionMatrix.elements;
      u.uColor.value = ctx.color; u.uDepth.value = ctx.depth; u.uHow.value = grit.how;
      u.uProj.value.set(p[0], p[5], p[8], p[9]); u.uZ.value.set(p[10], p[14], 2 / p[5] / view.renderH, runtime.flightState?.k || 1); u.uTurn.value.setFromMatrix4(camera.matrixWorld);
      if (quad.render(gl, ctx.target)) ctx.swap();
    },
  });
  grit.dispose = () => { leave(); quad.dispose(); };
  return grit;
}
