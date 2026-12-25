/**
 * What the load leaves of the pilot's sight, for the last step of the picture (../image/display.js): first the rim loses
 * its colour, then its light, and a wide round window stays. Let go of the stick and it opens within a second.
 */
export const pilotSight = { dark: 0 }; // 0..1

export const SIGHT_GLSL = /* glsl */ `
uniform vec2 uSight; // how far gone; width by height of the screen
vec3 sight(vec3 c,vec2 uv){
  float d=uSight.x,r=length((uv-.5)*2.*vec2(.9+.17*uSight.y,1.)),k=min(1.,3.*d)*smoothstep(mix(1.3,.35,d),mix(2.7,1.9,d),r);
  return mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),sqrt(k)*.85)*(1.-mix(.4,.86,d)*k*k);
}`;
