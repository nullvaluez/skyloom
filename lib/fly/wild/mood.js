import { Vector2, Vector4 } from 'three';
import { lookLightingAllowed } from '../look-tier.js';
import { FINISH_SKY_ON } from '../finish-line.js';
import { WILD_MOOD_CFG, WILD_MOOD_ON } from '../wild-earth.js';

/**
 * WILD EARTH, second round (WILD_MOOD): what hour it is, told by the air.
 *
 * One table by true sun elevation, a column for the rising sun and one for the
 * setting sun, drives three things together: how thick the haze is and where
 * it begins, the colour distance takes, and the light in the last degrees of
 * sky above the horizon. The haze takes its colour from that same sky, so the
 * land always melts into what is drawn behind it.
 *
 * Hues are light ratios at luminance 1 (normalised on load), so a hue never
 * changes how bright the air is. The gain beside it does.
 */
const K = {
  // el: sun elevation in degrees. beta per km at the ground, clear metres (plus `per` a metre of eye height), cap.
  // air: the hue of thin haze, its gain, its share. deep: how soon thick haze turns to the sky behind it.
  // broad, narrow: sunlit scatter round the sun. sun / away: hue and gain of the horizon toward and opposite the sun.
  // band: its height (ray.y), its weight, and how much deeper the blue sets in above it.
  // key: the sun's own hue and gain. shade: share of the sky's light left in the shade, less when shadows are long.
  // lift: exposure, up while the sun is low and most of the frame is in shade.
  // rich: share of the display finish (MOOD_GRADE_GLSL) and the grey it turns about.
  // belt: the rose band opposite a low sun. base, top: the sky's light on cloud bases and tops, hue and gain.
  pm: [
    { el: -14, rich: [0, 0.3], lift: 1, key: [1, 1, 1, 1], shade: 1, beta: 0.030, clear: 1200, per: 0.4, cap: 0.80, air: [0.55, 0.85, 1.9, 1, 0.5], deep: 1, broad: 0, narrow: 0, sun: [0.9, 0.9, 1.5, 1], away: [0.6, 0.85, 1.9, 1], band: [0.10, 0, 0], belt: 0, base: [1, 1, 1, 1], top: [1, 1, 1, 1] },
    { el: -8, rich: [0.15, 0.3], lift: 1, key: [1, 1, 1, 1], shade: 1, beta: 0.036, clear: 1000, per: 0.35, cap: 0.84, air: [0.52, 0.86, 1.85, 1, 0.75], deep: 0.8, broad: 0, narrow: 0, sun: [1.7, 0.82, 0.80, 1.9], away: [0.62, 0.88, 1.70, 1.15], band: [0.10, 0.75, 0.1], belt: 0.04, base: [1.04, 0.93, 1.10, 1.1], top: [0.96, 0.98, 1.06, 1] },
    { el: -3, rich: [0.25, 0.28], lift: 1.02, key: [1.12, 0.97, 0.86, 1], shade: 0.95, beta: 0.038, clear: 900, per: 0.35, cap: 0.86, air: [0.66, 0.89, 1.65, 1, 0.8], deep: 0.8, broad: 0, narrow: 0, sun: [2.1, 0.76, 0.30, 2.3], away: [0.90, 0.88, 1.50, 1.3], band: [0.095, 0.85, 0.15], belt: 0.28, base: [1.48, 0.82, 0.84, 1.55], top: [1.06, 0.94, 1.06, 1.12] },
    { el: 1, rich: [0.6, 0.26], lift: 1.12, key: [1.2, 0.96, 0.7, 1.12], shade: 0.8, beta: 0.036, clear: 900, per: 0.35, cap: 0.85, air: [0.80, 0.86, 1.65, 1, 0.75], deep: 0.8, broad: 0.10, narrow: 0.10, sun: [2.0, 0.80, 0.24, 2.0], away: [1.15, 0.85, 1.35, 1.35], band: [0.085, 0.85, 0.2], belt: 0.32, base: [1.60, 0.80, 0.66, 1.5], top: [1.12, 0.95, 0.92, 1.1] },
    { el: 7, rich: [0.8, 0.28], lift: 1.18, key: [1.12, 0.99, 0.76, 1.16], shade: 0.72, beta: 0.038, clear: 900, per: 0.35, cap: 0.84, air: [0.84, 0.92, 1.45, 1.05, 0.7], deep: 0.8, broad: 0.12, narrow: 0.12, sun: [1.65, 0.90, 0.36, 1.8], away: [1.22, 0.92, 0.98, 1.4], band: [0.075, 0.8, 0.25], belt: 0.14, base: [1.06, 0.95, 0.98, 1.05], top: [1.08, 0.98, 0.88, 1.08] },
    { el: 20, rich: [1, 0.38], lift: 1.04, key: [1.04, 1, 0.92, 1.05], shade: 0.92, beta: 0.048, clear: 900, per: 0.35, cap: 0.86, air: [0.50, 0.93, 1.60, 1, 0.85], deep: 0.95, broad: 0.05, narrow: 0.05, sun: [1.42, 0.97, 0.50, 1.18], away: [0.76, 1.00, 1.26, 0.95], band: [0.040, 0.85, 1.0], belt: 0, base: [1.08, 0.99, 0.92, 1], top: [1, 1, 1, 1] },
    { el: 40, rich: [1, 0.4], lift: 1, key: [1, 1, 1, 1], shade: 1, beta: 0.060, clear: 900, per: 0.35, cap: 0.86, air: [0.48, 0.92, 1.65, 1, 0.85], deep: 0.9, broad: 0.03, narrow: 0.03, sun: [1.14, 1.0, 0.80, 1.02], away: [0.82, 1.0, 1.18, 0.90], band: [0.026, 0.85, 1.4], belt: 0, base: [1, 1, 1, 1], top: [1, 1, 1, 1] },
  ],
  am: [
    { el: -14, rich: [0, 0.3], lift: 1, key: [1, 1, 1, 1], shade: 1, beta: 0.030, clear: 1200, per: 0.4, cap: 0.80, air: [0.55, 0.85, 1.9, 1, 0.5], deep: 1, broad: 0, narrow: 0, sun: [0.9, 0.9, 1.5, 1], away: [0.6, 0.85, 1.9, 1], band: [0.10, 0, 0], belt: 0, base: [1, 1, 1, 1], top: [1, 1, 1, 1] },
    { el: -5, rich: [0.45, 0.28], lift: 1.05, key: [1.08, 0.98, 0.9, 1], shade: 0.95, beta: 0.038, clear: 800, per: 0.35, cap: 0.86, air: [0.55, 0.84, 1.95, 1, 0.8], deep: 0.8, broad: 0, narrow: 0, sun: [1.75, 0.82, 0.62, 2.0], away: [0.80, 0.86, 1.65, 1.2], band: [0.09, 0.8, 0.15], belt: 0.25, base: [1.45, 0.80, 0.95, 1.4], top: [1.02, 0.94, 1.12, 1.05] },
    { el: 2, rich: [0.6, 0.26], lift: 1.16, key: [1.16, 0.97, 0.74, 1.12], shade: 0.8, beta: 0.038, clear: 800, per: 0.35, cap: 0.86, air: [0.68, 0.89, 1.65, 1, 0.8], deep: 0.8, broad: 0.10, narrow: 0.10, sun: [1.8, 0.86, 0.42, 1.9], away: [1.12, 0.90, 1.18, 1.3], band: [0.08, 0.8, 0.2], belt: 0.28, base: [1.48, 0.84, 0.78, 1.35], top: [1.08, 0.96, 0.98, 1.08] },
    { el: 7, rich: [0.8, 0.28], lift: 1.18, key: [1.1, 0.99, 0.8, 1.16], shade: 0.74, beta: 0.039, clear: 800, per: 0.35, cap: 0.86, air: [0.66, 0.91, 1.55, 1, 0.8], deep: 0.8, broad: 0.10, narrow: 0.10, sun: [1.45, 0.94, 0.55, 1.6], away: [1.04, 0.95, 1.12, 1.3], band: [0.07, 0.75, 0.3], belt: 0.10, base: [1.06, 0.97, 0.97, 1.06], top: [1.04, 0.99, 0.94, 1.05] },
    { el: 20, rich: [1, 0.38], lift: 1.04, key: [1.03, 1, 0.94, 1.05], shade: 0.92, beta: 0.050, clear: 850, per: 0.35, cap: 0.86, air: [0.50, 0.93, 1.62, 1, 0.85], deep: 0.95, broad: 0.05, narrow: 0.05, sun: [1.38, 0.98, 0.54, 1.16], away: [0.76, 1.00, 1.28, 0.95], band: [0.040, 0.85, 1.0], belt: 0, base: [1.05, 0.99, 0.95, 1], top: [1, 1, 1, 1] },
    { el: 40, rich: [1, 0.4], lift: 1, key: [1, 1, 1, 1], shade: 1, beta: 0.060, clear: 900, per: 0.35, cap: 0.86, air: [0.48, 0.92, 1.65, 1, 0.85], deep: 0.9, broad: 0.03, narrow: 0.03, sun: [1.14, 1.0, 0.80, 1.02], away: [0.82, 1.0, 1.18, 0.90], band: [0.026, 0.85, 1.4], belt: 0, base: [1, 1, 1, 1], top: [1, 1, 1, 1] },
  ],
  // From high up the slab is seen end on: the same air would be a white sheet.
  high: [1800, 7500, 0.45],
  // Haze is deepest on the ground: this much more of it, thinning over `lowM`.
  low: 0.7, lowM: 380,
  ...(WILD_MOOD_CFG.table ?? {}),
};
const HUES = ['key', 'air', 'sun', 'away', 'base', 'top'];
const FIELDS = Object.keys(K.pm[0]);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const num = (v, d) => (Number.isFinite(v) ? v : d);

/**
 * 0 = the rising sun's column, 1 = the setting sun's, from the hour angle. They
 * cross over in the hour either side of noon and of midnight: a winter noon is
 * low enough for the two to differ, and a flip there would show in one frame.
 */
export function eveningShare(sun) {
  const h = num(sun?.hourAngle ?? sun?.az, 0), a = Math.abs(h), hour = 0.26;
  if (a <= Math.PI / 2) return smooth(-hour, hour, h);
  const late = 0.5 * smooth(Math.PI - hour, Math.PI, a);
  return h > 0 ? 1 - late : late;
}

function rowAt(rows, el) {
  let i = 0;
  while (i < rows.length - 2 && el > rows[i + 1].el) i++;
  const a = rows[i], b = rows[i + 1];
  return blendRows(a, b, Math.min(1, Math.max(0, (el - a.el) / (b.el - a.el))));
}
function blendRows(a, b, t) {
  const out = {};
  for (const f of FIELDS) out[f] = Array.isArray(a[f]) ? a[f].map((v, j) => mix(v, b[f][j], t)) : mix(a[f], b[f], t);
  return out;
}

/** The table's row for a sun elevation; linear between rows, held past the ends. */
export function moodAt(el, evening, table = K) {
  const out = evening >= 1 ? rowAt(table.pm, el) : evening <= 0 ? rowAt(table.am, el) : blendRows(rowAt(table.am, el), rowAt(table.pm, el), evening);
  for (const h of HUES) {
    const l = Math.max(1e-4, 0.2126 * out[h][0] + 0.7152 * out[h][1] + 0.0722 * out[h][2]);
    for (let j = 0; j < 3; j++) out[h][j] /= l;
  }
  return out;
}

/** Riding with the cinema uniforms: every program that draws or reflects the sky reads them. */
export const WILD_MOOD_SKY_UNIFORMS = {
  uMoodSun: { value: new Vector4(1, 1, 1, 1) }, // hue toward the sun, gain
  uMoodAway: { value: new Vector4(1, 1, 1, 1) }, // hue opposite it, gain
  uMoodBand: { value: new Vector4(0.06, 0, 0, 0) }, // height, weight (0 = the plain sky), belt, blue above it
  uMoodDip: { value: 0 }, // how far below eye level the drawn planet ends (ray.y)
};
/** The haze's own, beside uWildAirA to C. */
export const WILD_MOOD_AIR_UNIFORMS = {
  uMoodAir: { value: new Vector4(1, 1, 1, 0) }, // hue x gain of thin haze, share
  uMoodPhase: { value: new Vector4(0, 0, 0.72, 0.8) }, // broad and narrow sunlit scatter, narrow lobe g, deep
  uMoodLow: { value: new Vector2(0, 380) }, // ground share, its e-fold (m)
};

const SKY_FROM = 'vec3 cinemaSky(vec3 ray){';
/** The sky with the hour's light along the horizon. */
export function moodSky(src) {
  if (!WILD_MOOD_ON || src == null) return src;
  if (src.split(SKY_FROM).length !== 2) throw new Error('wild-mood: sky anchor');
  return `${src.replace(SKY_FROM, 'vec3 cinemaSkyPlain(vec3 ray){')}
uniform vec4 uMoodSun,uMoodAway,uMoodBand;uniform float uMoodDip;
// Heights are taken from where the drawn planet ends. The plain sky stops at
// eye level, so all the sky below that was one flat strip.
vec3 cinemaSky(vec3 ray){
 vec3 sky=cinemaSkyPlain(ray);
 if(uMoodBand.y<=0.)return sky;
 vec2 h=ray.xz,s=uCinemaSun.xz;float hl=length(h),sl=length(s);
 float t=hl>1e-4&&sl>1e-4?.5+.5*dot(h/hl,s/sl):.5,toward=t*t*t,y=max(ray.y+uMoodDip,0.);
 float l=dot(sky,vec3(.2126,.7152,.0722));
 vec3 tint=mix(uMoodAway.rgb*uMoodAway.w,uMoodSun.rgb*uMoodSun.w,toward);
 float low=exp(-y/(uMoodBand.x*(1.+.9*toward)));
 // A pale strip of one tone reads as a gap. Blue sets in just above the light, so the light is an edge.
 sky*=pow(vec3(.50,.70,.92),vec3(uMoodBand.w*(1.-low)*exp(-y/.16)*(1.-toward*.6)));
 sky=mix(sky,tint*l,uMoodBand.y*low);
 float b=(y-.115)/.065;
 return sky+l*vec3(1.35,.42,.72)*uMoodBand.z*(1.-t)*(1.-t)*exp(-b*b);
}
`;
}

/** The haze (wild/air.js) with depth in it: red light carries further than blue, thin air has a hue, the ground is hazier than the tops. */
export const MOOD_AIR_GLSL = /* glsl */ `uniform vec4 uMoodAir,uMoodPhase;uniform vec2 uMoodLow;
vec3 wildAir(vec3 lit,vec3 metricRay,float trueY){
  float dM=length(metricRay);
  vec3 dir=metricRay/max(dM,1.);
  float he=uCamPos.y-uGroundY,hp=trueY-uGroundY,dh=hp-he;
  float dens=abs(dh)<1.?waD(he):(waF(hp)-waF(he))/dh;
  float a=max(hp,0.),b=max(he,0.),dl=b-a,H=uMoodLow.y;
  dens+=uMoodLow.x*(abs(dl)<1.?exp(-a/H):H*(exp(-a/H)-exp(-b/H))/dl);
  float clear=uWildAirB.x+uWildAirB.y*max(he,0.);
  float past=max(0.,dM-clear),path=past*past/(past+clear);
  float depth=uWildAirA.x*path*max(dens,0.);
  // The ceiling keeps ranges standing out; past them the land goes over into the sky whole, reddest light last.
  vec3 op=1.-(1.-uWildAirB.z*(1.-exp(-depth*vec3(.86,1.,1.18))))*exp(-max(0.,depth-1.1)*vec3(.34,.5,.75));
  vec3 row=cinemaSky(normalize(vec3(dir.x,.02-uMoodDip,dir.z)));
  float l=dot(row,vec3(.2126,.7152,.0722));
  vec2 s=normalize(uCinemaSun.xz+1e-5),v=normalize(dir.xz+1e-5);
  // Against the light thin haze is lit gold sooner than it is blue.
  float into=smoothstep(.1,1.,dot(s,v))*smoothstep(-.02,.10,uCinemaSun.y)*(1.-.75*smoothstep(.38,.66,uCinemaSun.y));
  vec3 col=mix(row,l*uMoodAir.rgb,uMoodAir.w*exp(-depth*uMoodPhase.w)*(1.-.62*into));
  // Toward a low sun the aureole row would white out the mid ground.
  float toward=uWildAirC.w*smoothstep(.2,1.,dot(s,v));
  col=mix(col,min(col,vec3(l)*vec3(1.12,.80,.50)),toward*.6);
  // Sunlit air: brighter all round the sun, brightest beside it, with half the hour's hue
  // (all of it is brown). Deep air has it already, in the sky's colour: more there bleached the horizon.
  float g=uMoodPhase.z,mu=dot(dir,uCinemaSun);
  float narrow=(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-4),1.5)*.0796,wide=(.5+.5*mu)*(.5+.5*mu);
  col+=uCinemaKeyColor*sqrt(uMoodSun.rgb)*uCinemaAir.w*(uMoodPhase.x*wide+narrow*uMoodPhase.y)*(1.-toward*.55)*exp(-depth*.7);
  return mix(lit,col,op*(1.-toward*.35));
}
`;

/** The display finish, over look-grade's curve. AgX leaves the middle flat and colour shy: this
 * deepens the shade, opens the lights and gives the shyest colour back most. */
export const WILD_MOOD_GRADE_UNIFORMS = { uMoodRich: { value: new Vector2(0, 0.4) } };
export const MOOD_GRADE_GLSL = /* glsl */ `
uniform vec2 uMoodRich;
vec3 moodGrade(vec3 c){
 float y=dot(c,vec3(.2126,.7152,.0722)),mx=max(c.r,max(c.g,c.b)),s=(mx-min(c.r,min(c.g,c.b)))/max(mx,1e-4);
 float y2=clamp(y+uMoodRich.x*(.55*(y-uMoodRich.y)*y*(1.-y)+.12*smoothstep(uMoodRich.y+.15,.95,y)*(1.-y)),0.,1.);
 c*=y2/max(y,1e-4);
 // Dark warm tones take less, or shaded stone goes to brown.
 float brown=smoothstep(.02,.12,c.r-c.b)*(1.-smoothstep(.30,.60,y2));
 return clamp(mix(vec3(y2),c,1.+uMoodRich.x*.36*(1.-.7*s)*(1.-.45*brown)*smoothstep(.02,.12,y2)),0.,1.);
}
`;

const state = { row: null, el: 0, evening: 0, clear: 1, high: 1 };
/** Per frame, from the cinema frame. `e` is its environment, `agl` the eye's height over the haze's own eased ground, `bendK` the planet's curve per true metre squared. */
export function updateWildMood(e, sun, agl, profile, bendK = 0) {
  if (!WILD_MOOD_ON) return;
  const U = WILD_MOOD_SKY_UNIFORMS;
  if (!e || !lookLightingAllowed(profile)) { U.uMoodBand.value.y = U.uMoodBand.value.z = 0; WILD_MOOD_GRADE_UNIFORMS.uMoodRich.value.x = 0; state.row = null; return; }
  const el = Math.asin(Math.min(1, Math.max(-1, num(e.sunDir?.[1], 1)))) * 180 / Math.PI;
  const evening = eveningShare(sun);
  // The sun crosses this step in half a second; between steps the row is the same one.
  if (!state.row || Math.abs(el - state.el) > 0.002 || Math.abs(evening - state.evening) > 0.0005) { state.row = moodAt(el, evening); state.el = el; state.evening = evening; }
  const row = state.row;
  const clear = (1 - Math.min(1, Math.max(0, num(e.overcast, 0)))) * (1 - Math.min(1, Math.max(0, num(e.fog, 0))));
  const open = FINISH_SKY_ON ? 1 - Math.min(1, Math.max(0, num(e.fog, 0))) : clear; // the sun between drawn clouds has the hour's own colour
  U.uMoodSun.value.set(...row.sun); U.uMoodAway.value.set(...row.away);
  U.uMoodBand.value.set(row.band[0], row.band[1] * clear, row.belt * clear, row.band[2] * clear);
  for (let i = 0; i < 3; i++) {
    if (e.keyColor) e.keyColor[i] *= mix(1, row.key[i] * row.key[3], open);
    if (e.cloudLower) e.cloudLower[i] *= mix(1, row.base[i] * row.base[3], clear);
    if (e.cloudUpper) e.cloudUpper[i] *= mix(1, row.top[i] * row.top[3], clear);
  }
  if (e.exposure) e.exposure *= mix(1, row.lift, clear);
  if (e.fill) e.fill *= mix(1, row.shade, clear);
  if (e.environment) e.environment *= mix(1, row.shade, clear);
  state.clear = clear;
  WILD_MOOD_GRADE_UNIFORMS.uMoodRich.value.set(row.rich[0] * (0.45 + 0.55 * clear), row.rich[1]);
  U.uMoodDip.value = 2 * Math.sqrt(Math.max(0, bendK * num(agl, 0)));
  state.high = mix(1, K.high[2], smooth(K.high[0], K.high[1], num(agl, 0)));
}

/** Over updateWildAir's values: this hour's haze. `lean` is the thicker haze Medium and Low need (they draw less land). */
export function applyMoodAir(A, B, weather, weight, lean) {
  const r = state.row;
  if (!WILD_MOOD_ON || !r) return;
  const M = WILD_MOOD_AIR_UNIFORMS;
  // The table's beta carries the hour. The lean one thins at night, or a lit city 10 km off would drown in it.
  A.x = (mix(lean.betaKm * mix(0.35, 1, smooth(-14, 0, state.el)), r.beta, weight) / 1000) * state.high * weather;
  B.set(mix(lean.clearM, r.clear, weight), r.per, r.cap, 0);
  M.uMoodAir.value.set(r.air[0] * r.air[3], r.air[1] * r.air[3], r.air[2] * r.air[3], r.air[4] * (0.35 + 0.65 * state.clear));
  M.uMoodPhase.value.set(r.broad, r.narrow, 0.72, r.deep);
  M.uMoodLow.value.set(K.low, K.lowM);
}

if (globalThis.window && WILD_MOOD_ON && new URLSearchParams(window.location?.search).has('graphicsReview')) window.__wildMood = { K, state };
