import { Vector2 } from 'three';

/**
 * How wet paving lies, for everything that is mirrored in it: the town (wet.js),
 * the lamps of a street (wet-lamps.js) and of an airfield (AIRPORTS), so that all
 * of them break in the same places. Needs the block flyF (image/frame-block.js),
 * which every shader of the main canvas has.
 */
export const WET_UNIFORMS = { uWetWave: { value: new Vector2(0.05, 0.07) } }; // the steepness of its long waves and of its short ones
export const WET_GROUND = /* glsl */ `
uniform vec2 uWetWave;
float wetHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float wetNoise(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(wetHash(i),wetHash(i+vec2(1.,0.)),f.x),mix(wetHash(i+vec2(0.,1.)),wetHash(i+1.),f.x),f.y);}
// At a place in metres (east, south; flyF.anchor.xy added, over the scene units of a metre), seen in steps of so many metres: its slope east and south, and how much of it is under standing water.
vec3 wetGround(vec2 at,float foot){
  float a=1.-smoothstep(.5,1.6,foot),b=1.-smoothstep(.15,.5,foot),pool=mix(.2,smoothstep(.52,.86,.6*wetNoise(at*.17+3.)+.4*wetNoise(at*.9+11.)),a);
  vec2 s=uWetWave.x*a*(vec2(wetNoise(at*.43),wetNoise(at*.43+31.7))-.5)+uWetWave.y*b*(vec2(wetNoise(at*1.9+7.),wetNoise(at*1.9+53.))-.5);
  return vec3(s*(1.-.8*pool)*mix(.4,1.,smoothstep(0.,.3,flyF.wet.x)),flyF.wet.y*pool); // what stands is flat, and after the shower everything is calmer
}
// What a lamp sends to the eye off such ground, for each candela it has toward it (a square metre's worth of radiance): lamp and eye as true metres from the place, how large the lamp is, ground: wetGround() there.
float wetLamp(vec3 lamp,vec3 eye,float size,vec3 ground){
  float r2=dot(lamp,lamp),r=sqrt(r2);vec3 l=lamp/r,v=normalize(eye),h=normalize(l+v);if(min(l.y,v.y)<=0.)return 0.;
  vec2 s=h.xz/h.y-ground.xy;float d2=dot(s,s),wide=.25*size*size/r2,film=.0049+.0004*flyF.wet.x+wide,pool=.00012+.0004*flyF.wet.x+wide,f=1.-dot(v,h),h4=h.y*h.y*h.y*h.y;
  float d=(1.-ground.z)/(film*(1.+d2/film)*(1.+d2/film))+ground.z/(pool*(1.+d2/pool)*(1.+d2/pool));
  return flyF.wet.y*(.022+.978*f*f*f*f*f)*d/(12.566*h4*max(v.y,.03)*r2);
}
`;
