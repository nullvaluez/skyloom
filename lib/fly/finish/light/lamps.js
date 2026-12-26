import { LAND_UNIFORMS, LEVELS, WINDOW } from '../land/canvas.js';
import { LAMP_WAVE_GLSL } from '../land/lamp-wave.js';

const { uLandCanvas, uLandWin, uLandRect, uLandPage, uLandMix, uLandLamp, uLampWave } = LAND_UNIFORMS;

/** The street lamps, from LAND's ground canvas: irradiance of their light on the ground at a scene place, from the level whose texels are about `size` metres. */
export const STREET_LAMPS = {
  glsl: /* glsl */ `
uniform highp sampler2DArray uLandCanvas;
uniform vec4 uLandWin[${LEVELS}],uLandRect[${LEVELS}],uLandPage[${(LEVELS * WINDOW * WINDOW) / 4}],uLandMix;uniform vec3 uLandLamp;
${LAMP_WAVE_GLSL}
vec3 flyLamps(vec2 p,float size){
  if(uLandMix.x<=0.||uLandLamp.r<=0.)return vec3(0.);
  for(int i=0;i<${LEVELS};i++){
    if(i<${LEVELS - 1}&&uLandWin[i].w<.6*size*flyF.eye.w)continue;
    vec2 q=abs(p-uLandRect[i].xy)/uLandRect[i].z;if(max(q.x,q.y)>.97)continue;
    vec2 uv=p*uLandWin[i].z+uLandWin[i].xy;ivec2 g=ivec2(fract(uv)*${WINDOW}.);int n=i*${WINDOW * WINDOW}+g.y*${WINDOW}+g.x;if(uLandPage[n>>2][n&3]<0.)continue;
    float r=textureLod(uLandCanvas,vec3(uv,uLandRect[i].w+${LEVELS}.),0.).r;return uLandLamp*(12.566*r*r*lampWave(p));
  }
  return vec3(0.);
}
`,
  uniforms: { uLandCanvas, uLandWin, uLandRect, uLandPage, uLandMix, uLandLamp, uLampWave },
};
