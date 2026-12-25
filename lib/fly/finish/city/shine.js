import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector4 } from 'three';
import { placesAt } from './signs.js';
import { CITY_UNIFORMS } from './uniforms.js';

/**
 * The light that the signs and screens of a place send into its streets. A small map round the
 * place says how bright and in which colour the walls shine there and how high up; LIGHT's probes
 * (../light/field.js) ask it for every wall they see, so street, cars, neighbours and an aircraft
 * between the houses are lit by the show, and its colour wanders with the pictures.
 */
const SIDE = 128, CELL_M = 8, WALL_M = 45; // texels, metres of one, height over which a wall's light is spread
const FROM_M = 9000; // so far away the place is got ready
const POWER = 4.4; // from the mean picture to what a wall sends out, a little more than the truth

const map = new DataTexture(new Uint16Array(SIDE * SIDE * 4), SIDE, SIDE, RGBAFormat, HalfFloatType);
map.minFilter = map.magFilter = LinearFilter;
map.needsUpdate = true;
export const SHINE = {
  uniforms: { uCityShine: { value: map }, uCityShineAt: { value: new Vector4() }, uCityShow: CITY_UNIFORMS.uCityShow }, // middle (as the picture counts), 1 / width, how far it is on
  glsl: /* glsl */ `
uniform highp sampler2D uCityShine,uCityShow;uniform vec4 uCityShineAt;
/** What the wall at a scene place sends out by its signs, \`over\` metres above the street. */
vec3 flyShine(vec2 p,float over){
  vec2 q=(p-uCityShineAt.xy)*uCityShineAt.z;if(uCityShineAt.w<=0.||max(abs(q.x),abs(q.y))>.49)return vec3(0.);
  vec4 s=textureLod(uCityShine,q+.5,0.);
  return s.rgb*(.35+2.4*textureLod(uCityShow,fract(q*vec2(7.,11.)),8.).rgb)*(uCityShineAt.w*smoothstep(s.a+9.,s.a-3.,over));
}
`,
};

/** Answers a function for every frame. k: scene units a true metre; on: how far the show is (0..1). */
export function createShine(runtime) {
  const at = SHINE.uniforms.uCityShineAt.value, sum = new Float32Array(SIDE * SIDE * 4);
  let lamps = null, place = null, drawn = -Infinity, cx = 0, cz = 0;
  const draw = (k) => {
    sum.fill(0);
    for (const l of lamps) {
      const u = (l.x - cx) / (CELL_M * k) + SIDE / 2 - 0.5, v = (l.z - cz) / (CELL_M * k) + SIDE / 2 - 0.5, x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 1 || y0 < 1 || x0 > SIDE - 3 || y0 > SIDE - 3) continue;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const w = (x ? u - x0 : 1 - u + x0) * (y ? v - y0 : 1 - v + y0) * l.strength, i = ((y0 + y) * SIDE + x0 + x) * 4;
        for (let c = 0; c < 3; c++) sum[i + c] += (w * l.color[c] * POWER) / (CELL_M * WALL_M);
        sum[i + 3] = Math.max(sum[i + 3], (l.over ?? 20) + 10);
      }
    }
    const data = map.image.data;
    for (let i = 0; i < data.length; i++) data[i] = DataUtils.toHalfFloat(sum[i]);
    map.needsUpdate = true;
  };
  return function update(k, on) {
    const now = performance.now() / 1000, list = runtime.city.lamps, anchor = runtime.origin?.anchor, geo = runtime.geo, f = runtime.flight;
    if (!list?.length || !anchor || !geo || !f?.pos || on <= 0) { at.w = 0; return; }
    if (now - drawn > 1 && (list !== lamps || !place)) {
      drawn = now;
      const near = placesAt(geo.y, geo.x, FROM_M).map((p) => ({ p, x: f.pos.x + (p.lon - geo.x) * 111320 * Math.cos((geo.y * Math.PI) / 180) * k, z: f.pos.z - (p.lat - geo.y) * 111320 * k })).sort((a, b) => Math.hypot(a.x - f.pos.x, a.z - f.pos.z) - Math.hypot(b.x - f.pos.x, b.z - f.pos.z))[0];
      place = near ?? null; lamps = list;
      if (place) { cx = place.x; cz = place.z; draw(k); }
    }
    at.set(cx - anchor.x, cz - anchor.z, 1 / (SIDE * CELL_M * k), place ? on : 0);
  };
}
