// One per-load choice for Enhanced Satellite. All transitions use the
// existing solar clock. No shader changes when crossing the terminator.
import { CITY_NIGHT } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { PHOTO_LIGHT_ON } from './photo-flags.js';

export const CITY_NIGHT_ON = pinned(CITY_NIGHT, '__flyCityNightOverride').enabled === true && !PHOTO_LIGHT_ON;
export const CITY_NIGHT_KEY = CITY_NIGHT_ON ? '|city-night-1' : '';
const mix = (a,b,t) => a+(b-a)*t;
const smooth = (a,b,v) => {
  const t = Math.min(1,Math.max(0,(v-a)/(b-a)));
  return t*t*(3-2*t);
};

// Relative sky brightness in the vicinity of cities, independent of whether
// a device draws VIIRS. Retire the low-altitude glow above the weather layer.
export function cityBounce(glow, altitudeM) {
  return smooth(.02,.66,glow)*(1-smooth(1500,10500,altitudeM));
}

// Environment is rebuilt each frame. Keep the ephemeris key, cloud coverage,
// fog extinction and visibility exactly as reported. The moon still sets.
export function applyCityNight(e, city) {
  const n = e.night;
  if (n <= 0) return;
  const cover = e.overcast;
  const haze = cover+(1-cover)*e.fog;
  const bounce = city*(1+.55*haze);
  // Suppress the grey fill on pale satellite imagery, especially underneath
  // a deck. Keep blue skylight in open shade, warmer bounce facing the ground.
  e.fill *= mix(1,.78-.20*cover,n);
  e.fillColor[0] *= 1-.20*n;
  e.fillColor[2] *= 1+.12*n;
  e.groundColor[0] += .070*bounce*n;
  e.groundColor[1] += .025*bounce*n;
  e.groundColor[2] += .008*bounce*n;
  // Warm light reaches the base of a cloud. Its upper surface is lit by
  // the sky, even above a city. Reuse the volume's existing height gradient.
  e.cloudLower[0] = mix(e.cloudLower[0],.003+.040*bounce,n);
  e.cloudLower[1] = mix(e.cloudLower[1],.006+.017*bounce,n);
  e.cloudLower[2] = mix(e.cloudLower[2],.015+.003*bounce,n);
  e.cloudUpper[0] *= 1-.68*n;
  e.cloudUpper[1] *= 1-.62*n;
  e.cloudUpper[2] *= 1-.48*n;
  // Leave room for the lights. Use bloom only where the preset already runs it.
  e.exposureStops -= n*(.14+.12*cover);
  e.exposure = 2**e.exposureStops;
  e.bloomThreshold = mix(e.bloomThreshold,.68,n);
  e.bloomIntensity = mix(e.bloomIntensity,.43,n);
}

// Radiance in linear space. A narrow band of scattered amber light sits
// below the blue sky. Use the same floor for sky, aerial perspective and IBL.
export const NIGHT_HORIZON = [.0032,.009,.022];
export const NIGHT_ZENITH = [.00075,.0016,.0078];
export const NIGHT_VEIL_H = [.009,.014,.029];
export const NIGHT_VEIL_Z = [.003,.005,.015];

// First horizontal moment of the existing skyglow samples. x is east and
// z is south. At the centre of a city its glow surrounds the viewer.
export const citySky = { strength:0, x:0, z:0 };

// Desktop already has the VIIRS atlas in CPU memory. Estimate the direction of
// the built-up shore from 64 existing texels once per second. No GPU readback,
// tile requests or extra samplers. On Low, phones and missing tiles the city
// list still supplies the sky. The atlas is a torus in absolute Mercator space.
export function updateCityBearing(b, atlas, x, z, scale, now, dt) {
  if (!Number.isFinite(b.at) || Math.hypot(x-b.x,z-b.z)>20000) {
    b.at = -1; b.weight = 0; b.east = b.south = 0;
  }
  if (now >= b.at) {
    b.x = x; b.z = z; b.at = now+1;
    const {size,tile,span} = atlas;
    const data = atlas.texture.image.data;
    const px = (x+20037508.342789245)*tile/span;
    const pz = (z+20037508.342789245)*tile/span;
    let samples=0, total=0, east=0, south=0;
    for (let i=0;i<16;i++) {
      const dx=Math.cos(i*Math.PI/8), dz=Math.sin(i*Math.PI/8);
      for (let r=1;r<=4;r++) {
        const distance=r*4900*scale*tile/span;
        const col=((Math.floor(px+dx*distance)%size)+size)%size;
        const row=((Math.floor(pz+dz*distance)%size)+size)%size;
        const p=(row*size+col)*4;
        if (!data[p+3]) continue;
        const y=(data[p]+data[p+1])/(2*255);
        samples++; total+=y*y; east+=dx*y*y; south+=dz*y*y;
      }
    }
    b.confidence=smooth(48,64,samples);
    // Normalise with a floor to avoid chasing one isolated lamp.
    const strength=1/Math.max(4,total);
    b.dx=east*strength; b.dz=south*strength;
  }
  const k=1-Math.exp(-dt/1.8);
  b.weight+=k*(b.confidence-b.weight);
  b.east+=k*(b.dx-b.east);
  b.south+=k*(b.dz-b.south);
}

// Shared by the shader and the CPU mean used for sky reflections.
const airColor = [.023,.009,.0015];
const linear = 37, quadratic = 185;
export function addCityAir(rgb, sinEl, strength) {
  const k = strength/(1+sinEl*(linear+quadratic*sinEl));
  for(let i=0;i<3;i++) rgb[i]+=airColor[i]*k;
}
export const CITY_AIR_GLSL = `
uniform vec3 uCityAir;
vec3 cityAir(vec3 ray){
 // Lower sky and the air between distant buildings share the very same lobe.
 // The horizon colour also reaches water through its existing reflected ray.
 float h=max(0.,ray.y);
 float falloff=1./(1.+h*(${linear}.+${quadratic}.*h));
 float local=uCityAir.z+dot(ray.xz,uCityAir.xy);
 return vec3(${airColor.join(',')})*local*falloff;
}
`;
