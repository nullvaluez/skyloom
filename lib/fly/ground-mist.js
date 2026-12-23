/**
 * LIVING WORLD (GROUND) — GROUND_MIST: valley mist that lies in the landscape.
 *
 * WHAT A FLAT FOG CANNOT DO. The existing haze is a function of distance and
 * of height above ONE datum (the damped ground under the aircraft), so it can
 * thicken a whole plain but never fill one valley and leave the ridge beside
 * it clear. Mist from 1-3 km up is exactly that read: white pools in the
 * basins, ridges and treetops standing out of it, gold where the low sun
 * reaches it and blue-grey in the valley shade.
 *
 * THE FIELD (CPU, GroundField). A height grid around the aircraft (96² cells,
 * spanning AGL x 14 clamped to 36-120 km, ahead of the view, centre snapped to
 * the cell lattice so rebuilds agree cell for cell) sampled from the terrain
 * engine a slice per frame under a time budget. From it: the basin FLOOR (an
 * erosion over `floorM`, then smoothed), the local RELIEF (dilation minus
 * floor) that sets each pool's depth, and the smoothed TERRAIN for sun
 * shadowing. RGBA half textures, heights relative to a base so half precision
 * stays fine-grained. NIGHT_LIGHTS reads the same terrain to keep city light
 * on the ground (never on an aircraft or a far tower top).
 *
 * HOLDING STILL (the motion check of 2026-10-20). The grid is rebuilt when it
 * moves, rescales, or ages (finer terrain lands after an arrival: the first
 * grid is often built from zoom 9-11 tiles with a quarter of the samples
 * unanswered, the next from zoom 10-17). Two rules keep that invisible:
 *   - a new grid never replaces the old one in a frame: it goes into the
 *     other of two buffers and fades in over `blendSec` (coverage-weighted in
 *     the shader), no further build may land until the fade ends, and the
 *     slab top the march starts from is damped, since the march's sample
 *     positions follow it;
 *   - unanswered cells are unknown, not low: they carry no mist (coverage 0)
 *     and are filled from their answered neighbours for the filters, so a hole
 *     never invents a basin. (Filling wide holes with one fixed height did; the
 *     next grid moved the pools by up to 1.4 km and the mist popped.)
 *
 * THE MEDIUM (GLSL, in the Enhanced aerial pass). Density at a point is
 * exponential in its height above the local floor, capped at the pool's depth,
 * broken into drifting banks by periodic value noise that rides the surface
 * wind. Each ground pixel marches its ray where it is below the slab top (the
 * convex bent-world height along a straight scene ray is solved in closed
 * form, so a ray grazing over a misty valley toward a far ridge is marched
 * across the valley too), 4-10 steps by profile. Lighting is the key (sun or
 * moon) with a forward Henyey-Greenstein lobe, shadowed by the terrain grid
 * along the key's azimuth, plus the cloud ambient; the ground and its night
 * lights are seen through the result, and the whole is then hazed by the
 * existing atmosphere like the ground it lies on.
 *
 * WHEN. Strength = time of day x calm x humidity (groundMistStrength): the
 * night level rises to its peak just after sunrise, burns off by ~19 deg sun,
 * and returns after sunset; surface wind thins it; low visibility and rain
 * thicken it; a clear night favours it over an overcast one. The weather feed
 * carries no humidity, so visibility, rain and cloud stand in for it.
 */
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat, Vector4 } from 'three';
// LOOK PASS A (ATMOS): the mist's daytime and evening floor (desktop High/Ultra only).
import { LOOK_ATMOS_ON, LOOK_MIST_SHAPE, lookMistFloor } from './look-atmos';
// WILD EARTH (WILD_MIST): valleys, water and wet forest, in a second half of the grid.
import { WILD_MIST_ON } from './wild-earth.js';
import { EARTH_SURFACE } from './stylized-earth.js';
import { WILD_MIST, WILD_MIST_GLSL, WILD_MIST_UNIFORMS } from './wild/mist.js';

const WORLD = 40075016.68557849;
const R_EARTH = WORLD / (2 * Math.PI);
const RAD2DEG = 180 / Math.PI;
const mod = (n, d) => ((n % d) + d) % d;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
/** The coarsest DEM tile a grid sample may come from (~300 m per sample at z9). */
const MIN_DEM_Z = 9;
/** The drift/bank noise's phase period (scene units): its lattices divide it. */
export const GROUND_MIST_PERIOD = 16384;

/** The ground field's uniform holders (either GROUND block). */
export const GROUND_FIELD_UNIFORMS = {
  uGFMap: { value: null },
  uGFBounds: { value: new Vector4(0, 0, 1, 0) }, // rebased west, north edge; size (scene units); height base (m)
  // The grid being replaced, while the new one fades in over it.
  uGFMapPrev: { value: null },
  uGFBoundsPrev: { value: new Vector4(0, 0, 1, 0) },
  uGFBlend: { value: 1 }, // the live grid's weight (1 = no previous grid)
};
/** The mist's own uniform holders. */
export const GROUND_MIST_UNIFORMS = {
  uGMParams: { value: new Vector4(0, 0.0036, 0, -1e9) }, // strength (0 = off), floor extinction (1/m), steps, slab top (true m)
  uGMLight: { value: new Vector4(0.62, 0.7, 0.92, 0.9) }, // forward g, forward share, albedo, ambient gain
  uGMDrift: { value: new Vector4(0, 0, 0.65, 1) }, // noise phase x, z (scene units); patchiness; scene units per true metre
  uGMKey: { value: 0.2 }, // key gain
  // LOOK PASS A (ATMOS): the mist's shape (x pool scale-height factor, y bank edge softness); 1, 0 = the old law.
  ...(LOOK_ATMOS_ON ? { uGMLook: LOOK_MIST_SHAPE } : {}),
  ...(WILD_MIST_ON ? WILD_MIST_UNIFORMS : {}),
};

const FIELD_GLSL = /* glsl */ `
uniform sampler2D uGFMap;
uniform vec4 uGFBounds;
uniform sampler2D uGFMapPrev;
uniform vec4 uGFBoundsPrev;
uniform float uGFBlend;
// One grid: floor (m), terrain (m), pool depth (m), coverage (0 outside it).
vec4 gfGrid(sampler2D map,vec4 bounds,vec2 xz){
  vec2 uv=(xz-bounds.xy)/bounds.z;
  vec2 e=min(uv,1.-uv);
  vec4 f=textureLod(map,clamp(uv,0.,1.),0.);
  return vec4(f.xy+bounds.w,f.z,smoothstep(0.,.14,min(e.x,e.y))*smoothstep(.1,.9,f.w));
}
// The field: a new grid never replaces the old one in a frame; the two are
// blended (coverage-weighted) while the new one fades in, so a rebuild on
// finer terrain moves the pools gradually instead of popping them.
vec4 gfField(vec2 xz){
  vec4 a=gfGrid(uGFMap,uGFBounds,xz);
  if(uGFBlend>=1.)return a;
  vec4 b=gfGrid(uGFMapPrev,uGFBoundsPrev,xz);
  float wa=a.w*uGFBlend,wb=b.w*(1.-uGFBlend),ws=wa+wb;
  if(ws<=1e-5)return vec4(a.xyz,0.);
  return vec4((a.xyz*wa+b.xyz*wb)/ws,ws);
}
`;
// WILD_MIST: the grid holds two maps, heights over land, in one texture.
const swapHeights = (src) => {
  const from = 'textureLod(map,clamp(uv,0.,1.),0.)';
  if (src.split(from).length !== 2) throw new Error('ground-mist: height map anchor');
  return src.replace(from, 'textureLod(map,gfHalf(uv,textureSize(map,0),0.),0.)').replace('uniform sampler2D uGFMap;', `uniform sampler2D uGFMap;
vec2 gfHalf(vec2 uv,ivec2 size,float half1){float e=.5/float(size.x);vec2 p=clamp(uv,e,1.-e);return vec2(p.x,(p.y+half1)*.5);}`);
};
const LAND_GLSL = /* glsl */ `
vec4 gfLandOf(sampler2D map,vec4 bounds,vec2 xz){
  vec4 l=textureLod(map,gfHalf((xz-bounds.xy)/bounds.z,textureSize(map,0),1.),0.);
  return vec4(l.xy,l.z+bounds.w,l.w);
}
// The field, and what stands on it: water share, forest share, water level (m), valley.
vec4 gfFieldLand(vec2 xz,out vec4 land){
  vec4 a=gfGrid(uGFMap,uGFBounds,xz);
  land=gfLandOf(uGFMap,uGFBounds,xz);
  if(uGFBlend>=1.)return a;
  vec4 b=gfGrid(uGFMapPrev,uGFBoundsPrev,xz);
  float wa=a.w*uGFBlend,wb=b.w*(1.-uGFBlend),ws=wa+wb;
  if(ws<=1e-5)return vec4(a.xyz,0.);
  land=(land*wa+gfLandOf(uGFMapPrev,uGFBoundsPrev,xz)*wb)/ws;
  return vec4((a.xyz*wa+b.xyz*wb)/ws,ws);
}
`;
export const GROUND_FIELD_GLSL = WILD_MIST_ON ? swapHeights(FIELD_GLSL) + LAND_GLSL : FIELD_GLSL;

const MIST_GLSL = /* glsl */ `
uniform vec4 uGMParams;
uniform vec4 uGMLight;
uniform vec4 uGMDrift;
uniform float uGMKey;${LOOK_ATMOS_ON ? '\nuniform vec3 uGMLook;' : ''}
// The mean density over one march step whose true height runs ya..yb, with
// the field and the banks read at its middle (xz). The pool's exponential
// profile is integrated exactly along the step, so the thin dense layer on a
// valley floor needs no jitter to be found. Each bank octave gives way to its
// mean once a step is longer than its cells (step = the step's ground length,
// scene units): sampled under that, it only turns into dither noise.
float gmSegment(vec2 xz,float ya,float yb,float step){
  vec4 f=gfField(xz);
  float D=max(f.z,1.),H=.38*D${LOOK_ATMOS_ON ? '*uGMLook.x' : ''};
  float a=max(min(ya,yb)-f.x,0.),b=max(max(ya,yb)-f.x,0.);
  if(f.w<=0.||a>D)return 0.;
  float body=b-a>1.?H*(exp(-a/H)-exp(-b/H))/(b-a):exp(-a/H);
  body*=1.-smoothstep(.35*D,D,.5*(a+b));
  vec2 q=xz+uGMDrift.xy;
  float n=mix(lgNoise(q*(1./512.),32.),.5,smoothstep(256.,1024.,step))*.62
    +mix(lgNoise(q*(1./128.),128.),.5,smoothstep(64.,256.,step))*.38;
  // Open plains keep a thinner veil than an enclosed valley (a shallow pool
  // seen edge-on otherwise draws a bright contour wherever the ground rises).
  return body*mix(1.,${LOOK_ATMOS_ON ? 'smoothstep(.2-.2*uGMLook.y,.8+.2*uGMLook.y,n)' : 'smoothstep(.2,.8,n)'}*1.75,uGMDrift.z)*mix(.45,1.,smoothstep(70.,170.,D))*f.w;
}
// Mist between the eye and a ground pixel: the ground (and its emissive light)
// seen through it, plus the mist's own scattered light. city = the night
// lights' blurred radiance under it, already scaled, lighting it from below.
void gmApply(vec3 world,vec3 metricRay,vec3 city,inout vec3 ground,inout vec3 emit){
  if(uGMParams.x<=0.)return;
  // True height along the straight scene ray P(t) = eye + A t is a convex
  // parabola on the bent world; solve where it lies below the slab top.
  vec3 A=world-uCamPos;
  vec2 ce=uCamPos.xz-uBendCenter;
  float a=uBendK*dot(A.xz,A.xz),b=A.y+2.*uBendK*dot(ce,A.xz),c=uCamPos.y+uBendK*dot(ce,ce)-uGMParams.w;
  float t0=0.,t1=1.;
  if(a>1e-7){
    float disc=b*b-4.*a*c;
    if(disc<=0.)return;
    float q=-.5*(b+(b<0.?-1.:1.)*sqrt(disc));
    float r0=q/a,r1=c/q;
    t0=min(r0,r1);t1=max(r0,r1);
  } else if(abs(b)>1e-6){
    float tc=-c/b;
    if(b<0.)t0=tc;else t1=tc;
  } else if(c>0.)return;
  t0=max(t0,0.);t1=min(t1,1.);
  if(t1<=t0)return;
  float n=uGMParams.z;
  float dt=(t1-t0)/n;
  float tau=0.,step=length(A.xz)*dt;
  vec3 pa=uCamPos+A*t0;
  vec2 da=pa.xz-uBendCenter;
  float ya=pa.y+dot(da,da)*uBendK;
  for(int i=0;i<12;i++){
    if(float(i)>=n)break;
    vec3 pb=uCamPos+A*(t0+float(i+1)*dt);
    vec2 db=pb.xz-uBendCenter;
    float yb=pb.y+dot(db,db)*uBendK;
    tau+=gmSegment(.5*(pa.xz+pb.xz),ya,yb,step);
    pa=pb;ya=yb;
  }
  tau*=uGMParams.x*uGMParams.y*dt*length(metricRay);
  if(tau<=1e-4)return;
  float T=exp(-tau);
  // Key visibility at the middle of the misty stretch: the terrain grid along
  // the key's azimuth, against the key's rise (the valley shade at dawn).
  vec3 pm=uCamPos+A*(.5*(t0+t1));
  vec2 dm=pm.xz-uBendCenter;
  float ym=pm.y+dot(dm,dm)*uBendK;
  vec3 key=uCinemaKey;
  float kh=length(key.xz),vis=1.;
  if(kh>1e-4){
    vec2 dir=key.xz/kh*uGMDrift.w;
    float rise=key.y/kh;
    vis*=smoothstep(-50.,50.,ym+rise*700.-gfField(pm.xz+dir*700.).y);
    vis*=smoothstep(-70.,70.,ym+rise*1900.-gfField(pm.xz+dir*1900.).y);
    vis*=smoothstep(-90.,90.,ym+rise*4200.-gfField(pm.xz+dir*4200.).y);
  }
  float mu=dot(normalize(metricRay),key),g=uGMLight.x;
  float hg=(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-4),1.5);
  vec3 source=uGMLight.z*(mix(uCinemaCloudLower,uCinemaCloudUpper,.5)*uGMLight.w
    +uCinemaKeyColor*uCinemaAir.w*vis*mix(1.,hg,uGMLight.y${LOOK_ATMOS_ON ? '*uGMLook.z' : ''})*uGMKey)+city;
  ground=ground*T+source*(1.-T);
  emit*=T;
}
`;
/** Everything before the march is shared: the uniforms both versions read. */
export const GROUND_MIST_GLSL = WILD_MIST_ON ? MIST_GLSL.slice(0, MIST_GLSL.indexOf('// The mean density over one march step')) + WILD_MIST_GLSL : MIST_GLSL;

/**
 * How much mist the conditions allow, 0..~1.5. Pure (the gate calls it).
 * sun: { sinEl, hourAngle | az } (az is the hour angle in the legacy model;
 * negative = morning in both); wx: the damped weather state or null.
 */
export function groundMistStrength(sun, wx, block) {
  const T = block.time;
  const el = Math.asin(Math.max(-1, Math.min(1, sun?.sinEl ?? 1))) * RAD2DEG;
  const morning = (sun?.hourAngle ?? sun?.az ?? 0) < 0;
  let tod = morning
    ? mix(T.night, 1, smooth(T.dawnFrom, T.dawnFull, el)) * (1 - smooth(T.peakEl, T.burnOffEl, el))
    : T.night * smooth(T.duskFrom, T.duskFull, el);
  const wind = Math.hypot(wx?.windX ?? 5, wx?.windZ ?? 0);
  const calm = 1 - smooth(block.calmMps[0], block.calmMps[1], wind);
  const h = block.humid;
  const fogT = wx?.fogT ?? 0, precipT = wx?.precipT ?? 0, overcastT = wx?.overcastT ?? 0;
  const humid = Math.max(0, Math.min(1.5, h.base + h.fog * fogT + h.precip * precipT + h.overcast * overcastT * (1 - precipT)));
  // Humid air keeps a little mist in the valleys through the day.
  tod = Math.max(tod, T.humidDay * clamp01(fogT + precipT));
  tod = Math.max(tod, lookMistFloor(el, morning));
  return { strength: tod * calm * humid, tod, calm, humid, el, morning };
}

/** Absolute scene x/z -> lon/lat (Web-Mercator metres, z = -northing). */
function sceneToGeo(x, z, out) {
  out.lon = (x / R_EARTH) * RAD2DEG;
  out.lat = (2 * Math.atan(Math.exp(-z / R_EARTH)) - Math.PI / 2) * RAD2DEG;
  return out;
}

/** Separable square min/max filter of radius r (cells) in place via a scratch. */
function morph(src, dst, n, r, op, scratch) {
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = op === 'min' ? Infinity : -Infinity;
      for (let i = Math.max(0, x - r); i <= Math.min(n - 1, x + r); i++) {
        const s = src[y * n + i];
        v = op === 'min' ? (s < v ? s : v) : s > v ? s : v;
      }
      scratch[y * n + x] = v;
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = op === 'min' ? Infinity : -Infinity;
      for (let j = Math.max(0, y - r); j <= Math.min(n - 1, y + r); j++) {
        const s = scratch[j * n + x];
        v = op === 'min' ? (s < v ? s : v) : s > v ? s : v;
      }
      dst[y * n + x] = v;
    }
}
function boxBlur(src, dst, n, r, scratch) {
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0, c = 0;
      for (let i = Math.max(0, x - r); i <= Math.min(n - 1, x + r); i++) { s += src[y * n + i]; c++; }
      scratch[y * n + x] = s / c;
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0, c = 0;
      for (let j = Math.max(0, y - r); j <= Math.min(n - 1, y + r); j++) { s += scratch[j * n + x]; c++; }
      dst[y * n + x] = s / c;
    }
}

function fieldBuffer(n, i) {
  const rows = WILD_MIST_ON ? 2 * n : n;
  const data = new Uint16Array(n * rows * 4);
  const t = new DataTexture(data, n, rows, RGBAFormat, HalfFloatType);
  t.name = `ground-field-${i}`;
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.colorSpace = NoColorSpace;
  t.flipY = false;
  t.needsUpdate = true;
  return { data, texture: t };
}

/**
 * The terrain-derived field (CPU grid + two textures). `step()` advances a
 * build under a time budget; a finished grid goes live in the buffer the
 * screen is not reading and fades in over the previous one (`blend`). No
 * build finishes while a fade is still running, so a buffer on screen is
 * never overwritten.
 */
export class GroundField {
  constructor(block) {
    this.block = block;
    const n = (this.n = Math.max(16, block.map?.cells ?? 96));
    this.bufs = [fieldBuffer(n, 0), fieldBuffer(n, 1)];
    this.cur = 0; // the live grid's buffer
    this.prev = null; // the grid fading out: { ...live, buf }
    this.heights = new Float32Array(n * n);
    this.work = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
    this.build = null;
    this.live = null; // { x0, z0, size, base, top, born, buf }
    this.disposed = false;
    this.stats = { builds: 0, lastBuildMs: 0, samples: 0, misses: 0, cellM: 0 };
    this._geo = { lon: 0, lat: 0 };
  }

  /** The live grid's texture and data (the prev grid's are bufs[prev.buf]). */
  get texture() {
    return this.bufs[this.cur].texture;
  }
  get data() {
    return this.bufs[this.cur].data;
  }

  /** The live grid's weight at `now` (seconds); retires the previous grid once it is 1. */
  blend(now) {
    if (!this.live || !this.prev) return 1;
    const b = clamp01((now - this.live.born) / Math.max(0.1, this.block.map.blendSec ?? 5));
    if (b >= 1) this.prev = null;
    return b;
  }

  /** The grid this aircraft wants: size from AGL, centre ahead of it, snapped to the cell lattice. */
  want(px, pz, fx, fz, agl, k) {
    const m = this.block.map;
    const sizeM = Math.min(m.maxKm, Math.max(m.minKm, (Math.max(0, agl) * m.aglK) / 1000)) * 1000;
    // Quantise the cell to a power-of-two ladder so small AGL changes reuse the grid.
    const cellM = 2 ** Math.round(Math.log2(sizeM / this.n));
    const cell = cellM * k, size = cell * this.n;
    const cx = Math.round((px + fx * 0.3 * size) / cell) * cell;
    const cz = Math.round((pz + fz * 0.3 * size) / cell) * cell;
    return { x0: cx - size / 2, z0: cz - size / 2, size, cell, cellM };
  }

  /**
   * True when grid `g` no longer serves the wanted `w`: moved by a sixth of
   * its size, or a different rung of the cell ladder (the Mercator scale
   * drifts a little every frame on a north-south flight; that is not a change).
   */
  static differs(g, w, moveFrac = 0.16) {
    if (!g) return true;
    if (Math.abs(g.size - w.size) > 0.2 * w.size) return true;
    return Math.hypot(g.x0 - w.x0, g.z0 - w.z0) > moveFrac * w.size;
  }

  /** True when the live grid should be rebuilt (moved, rescaled, old enough that finer DEM has landed, or built before the map had: `mapIn`). */
  stale(w, now, mapIn = false) {
    const L = this.live;
    return mapIn || GroundField.differs(L, w) || now - L.born > (this.block.map.maxAgeSec ?? 30);
  }

  /**
   * Advance (or start) a build. `engine.getGroundAt(lon, lat)` answers
   * { elev, tileZ } or null; `base` is the aircraft's ground (the half-float
   * reference). A build keeps its own target unless the wanted grid moves
   * well away from it. Returns true on the frame the new grid goes live.
   */
  step(engine, w, base, now, budgetMs, land = null, waterAt = null) {
    if (this.disposed || !engine?.getGroundAt) return false;
    // Both buffers are on screen until the fade ends.
    if (this.blend(now) < 1) return false;
    let b = this.build;
    if (GroundField.differs(b, w, 0.3)) {
      b = this.build = { ...w, base, i: 0, misses: 0, waits: 0, far: 0, commits: land?.commits ?? 0, zMin: 99, zMax: 0, t0: performance.now() };
    }
    const n = this.n, H = this.heights, g = this._geo;
    const end = performance.now() + budgetMs;
    while (b.i < n * n) {
      const ix = b.i % n, iz = (b.i / n) | 0;
      const x=b.x0+(ix+.5)*b.cell, z=b.z0+(iz+.5)*b.cell;
      if(waterAt){
        this.water ??= new Uint8Array(n*n);
        this.water[b.i]=waterAt(x,z)===true ? 1 : 0;
      }
      sceneToGeo(x, z, g);
      const s = engine.getGroundAt(g.lon, g.lat);
      // A coarse fallback tile answers with plateau-level heights (the toy
      // drape lesson): no pool may be built on it, so it counts as a miss.
      const e = s && Number.isFinite(s.elev) && (s.tileZ ?? 99) >= MIN_DEM_Z ? s.elev : NaN;
      if (!(e === e)) b.misses++;
      else { b.zMin = Math.min(b.zMin, s.tileZ ?? 99); b.zMax = Math.max(b.zMax, s.tileZ ?? 0); }
      if (land) this._class(b, ix, iz, land);
      H[b.i++] = e;
      if ((b.i & 31) === 0 && performance.now() > end) return false;
    }
    this.stats.samples = n * n;
    this.stats.misses = b.misses;
    // A grid that is mostly unanswered (just after a warp) waits for the DEM.
    if (b.misses > 0.35 * n * n) {
      this.build = null;
      return false;
    }
    // The mist's extra maps would make the last frame a long one: a frame each.
    if (WILD_MIST_ON) {
      if (!this._valleys(b, end)) return false;
      if (!b.filled) { this._fill(b); this._floors(b); b.filled = true; return false; }
      if (!b.landed) { this._writeLand(b); b.landed = true; return false; }
    }
    this._finish(b, now, waterAt ? this.water : null);
    this.build = null;
    return true;
  }

  /**
   * WILD_MIST: the share of water, forest and built-up ground in one cell, from sixteen points of the map.
   * land: { at(x, z): mappedGround in earth-surface-engine.js; x, z: the aircraft; commits: tiles landed so far; cities(grid): the listed cities in reach }.
   * Ground whose tile is still on its way counts as built up, which keeps the mist off it: it may be a city. The grid is then worth
   * building again: `waits` counts such ground near the aircraft, `far` beyond. Where the map does not reach, a listed city does the same.
   */
  _class(b, ix, iz, land) {
    const L = (this.land ??= new Float32Array(this.n * this.n * 4)), i = (iz * this.n + ix) * 4;
    const near = Math.hypot(b.x0 + (ix + 0.5) * b.cell - land.x, b.z0 + (iz + 0.5) * b.cell - land.z) * b.cellM < WILD_MIST.holdM * b.cell;
    let water = 0, wood = 0, town = 0, listed = null;
    for (let k = 0; k < 16; k++) {
      const c = land.at(b.x0 + (ix + ((k & 3) + 0.5) / 4) * b.cell, b.z0 + (iz + ((k >> 2) + 0.5) / 4) * b.cell);
      if (c === EARTH_SURFACE.water) water++; else if (c === EARTH_SURFACE.wood) wood++;
      else if (c === EARTH_SURFACE.developed || c === EARTH_SURFACE.asphalt || c === EARTH_SURFACE.concrete) town++;
      else if (c === -1) { town++; if (near) b.waits++; else b.far++; }
      else if (c < -1 && (listed ??= (b.cities ??= land.cities?.(b) ?? []).some(([x, z]) => Math.hypot(b.x0 + (ix + 0.5) * b.cell - x, b.z0 + (iz + 0.5) * b.cell - z) * b.cellM < WILD_MIST.listedM * b.cell))) town++;
    }
    L[i] = water / 16; L[i + 1] = wood / 16; L[i + 2] = town / 16;
  }

  /**
   * WILD_MIST: is this cell between two walls? For each of four axes, the lower
   * of the rises on its two sides; the best axis wins. A canyon and a fjord have
   * one, a plain, a ridge and a coast have none. Sliced like the sampling;
   * true when the whole grid is done.
   */
  _valleys(b, end) {
    const n = this.n, H = this.heights, L = (this.land ??= new Float32Array(n * n * 4));
    const reach = Math.max(2, Math.min(9, Math.round(WILD_MIST.wallsM / b.cellM))), [w0, w1] = WILD_MIST.walls;
    for (b.v ??= 0; b.v < n * n;) {
      const x = b.v % n, y = (b.v / n) | 0, h = H[b.v];
      let best = 0;
      if (h === h) for (let axis = 0; axis < 4; axis++) {
        const dx = axis === 1 ? 0 : 1, dy = axis === 0 ? 0 : axis === 3 ? -1 : 1, far = axis > 1 ? Math.ceil(reach * 0.71) : reach;
        let up = 0, down = 0;
        for (let s = 1; s <= far; s++) {
          const x1 = x + dx * s, y1 = y + dy * s, x2 = x - dx * s, y2 = y - dy * s;
          if (x1 < n && y1 >= 0 && y1 < n) { const v = H[y1 * n + x1] - h; if (v > up) up = v; }
          if (x2 >= 0 && y2 >= 0 && y2 < n) { const v = H[y2 * n + x2] - h; if (v > down) down = v; }
        }
        best = Math.max(best, Math.min(up, down));
      }
      L[b.v * 4 + 3] = smooth(w0, w1, best);
      if ((++b.v & 63) === 0 && performance.now() > end) return false;
    }
    return true;
  }

  /** WILD_MIST: the second half of the texture. The level of water spreads two cells ashore, so a bank meets it flat. */
  _writeLand(b) {
    const n = this.n, L = this.land, H = this.heights, m = n * n, scratch = this.work[3], floor = this.work[0];
    const out = this.bufs[this.live ? 1 - this.cur : this.cur].data; // the one the screen is not reading
    const A = (this._landWork ??= [new Float32Array(m), new Float32Array(m), new Float32Array(m)]), [level, valley, wood] = A, wild = this._wild(b);
    for (let i = 0; i < m; i++) { level[i] = L[i * 4] >= 0.5 ? H[i] : NaN; valley[i] = L[i * 4 + 3]; wood[i] = L[i * 4 + 1]; }
    for (let pass = 0; pass < 3; pass++) {
      scratch.set(level);
      for (let i = 0; i < m; i++) {
        if (scratch[i] === scratch[i]) continue;
        const x = i % n; let s = 0, c = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < m && scratch[j] === scratch[j]) { s += scratch[j]; c++; }
        if (c) level[i] = s / c;
      }
    }
    boxBlur(valley, valley, n, 1, scratch); boxBlur(wood, wood, n, 1, scratch);
    for (let i = 0, o = m * 4; i < m; i++, o += 4) {
      out[o] = DataUtils.toHalfFloat(L[i * 4] * wild[i]);
      out[o + 1] = DataUtils.toHalfFloat(wood[i] * wild[i]);
      out[o + 2] = DataUtils.toHalfFloat((level[i] === level[i] ? level[i] : floor[i]) - b.base);
      out[o + 3] = DataUtils.toHalfFloat(valley[i] * wild[i]);
    }
  }

  /** WILD_MIST: 1 in open country, 0 in and around a city, by the built-up share of the land within `cityM`. A village is no city. */
  _wild(b) {
    const n = this.n, L = this.land, r = Math.max(1, Math.round(WILD_MIST.cityM / b.cellM)), w = n + 1;
    const [c0, c1] = WILD_MIST.city, out = (this._wildWork ??= new Float32Array(n * n)), sum = (this._wildSum ??= new Float32Array(w * w));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) sum[(y + 1) * w + x + 1] = L[(y * n + x) * 4 + 2] + sum[y * w + x + 1] + sum[(y + 1) * w + x] - sum[y * w + x];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(n, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(n, y + r + 1);
      const share = (sum[y1 * w + x1] - sum[y0 * w + x1] - sum[y1 * w + x0] + sum[y0 * w + x0]) / ((x1 - x0) * (y1 - y0));
      out[y * n + x] = 1 - smooth(c0, c1, share);
    }
    this.stats.town = +(sum[w * w - 1] / (n * n)).toFixed(3);
    return out;
  }

  /** Fill the unanswered cells of the raw heights. */
  _fill(b) {
    const n = this.n, H = this.heights;
    // Unanswered cells (terrain not resident yet) are unknown: they carry no
    // mist (coverage 0), and for the filters they take the mean of their
    // answered neighbours, layer by layer inward, so a hole never invents a
    // basin. (Filling a wide hole with one fixed height did: the erosion read
    // it as a floor hundreds of metres low, and the next grid, built once the
    // terrain had landed, moved the pools by up to 1.4 km.)
    const known = (this._known ??= new Uint8Array(n * n));
    for (let i = 0; i < n * n; i++) known[i] = H[i] === H[i] ? 1 : 0;
    for (let pass = 0, left = b.misses; left > 0 && pass < 2 * n; pass++) {
      const filled = [];
      for (let i = 0; i < n * n; i++) {
        if (H[i] === H[i]) continue;
        const x = i % n, y = (i / n) | 0;
        let s = 0, c = 0;
        if (x > 0 && H[i - 1] === H[i - 1]) { s += H[i - 1]; c++; }
        if (x < n - 1 && H[i + 1] === H[i + 1]) { s += H[i + 1]; c++; }
        if (y > 0 && H[i - n] === H[i - n]) { s += H[i - n]; c++; }
        if (y < n - 1 && H[i + n] === H[i + n]) { s += H[i + n]; c++; }
        if (c) filled.push(i, s / c);
      }
      if (!filled.length) break;
      for (let k = 0; k < filled.length; k += 2) H[filled[k]] = filled[k + 1];
      left -= filled.length / 2;
    }
    for (let i = 0; i < n * n; i++) if (!(H[i] === H[i])) H[i] = b.base;
  }

  /** The basin floors. */
  _floors(b) {
    const n = this.n, [E, , , S] = this.work, r = Math.max(1, Math.round(this.block.floorM / b.cellM));
    morph(this.heights, E, n, r, 'min', S);
    // On a valley that falls away the lowest point near by lies downstream, well
    // under this stretch of floor. Growing the minima back restores the slope.
    // One cell of floor is then kept under the walls: averaged with the rim above,
    // a canyon's floor rises hundreds of metres and the mist fills it.
    if (WILD_MIST_ON) { morph(E.slice(), E, n, r, 'max', S); morph(E.slice(), E, n, 1, 'min', S); }
  }

  _finish(b, now, water) {
    const n = this.n, H = this.heights, [E, D, T, S] = this.work, M = this.block;
    if (!b.filled) { this._fill(b); this._floors(b); }
    const known = this._known, r = Math.max(1, Math.round(M.floorM / b.cellM));
    morph(H, D, n, r, 'max', S); // the rim around it
    if (!WILD_MIST_ON) boxBlur(E, E, n, Math.max(1, r >> 1), S);
    boxBlur(D, D, n, Math.max(1, r >> 1), S);
    boxBlur(H, T, n, 1, S); // terrain for the key shadow
    const [dMin, dMax] = M.depthM;
    let top = -Infinity;
    // The buffer the screen is not reading (the live one becomes the fading one).
    const into = this.live ? 1 - this.cur : this.cur;
    const out = this.bufs[into].data;
    // Diagnostics: how far this grid moved from the one it replaces, cell for cell.
    const P = this._prevFloor ??= { floor: new Float32Array(n * n), depth: new Float32Array(n * n), b: null };
    const pb = P.b, sameCell = pb && Math.abs(pb.cell - b.cell) < 1e-6 * b.cell;
    const ox = sameCell ? Math.round((b.x0 - pb.x0) / b.cell) : 0, oz = sameCell ? Math.round((b.z0 - pb.z0) / b.cell) : 0;
    let dfMax = 0, dfSum = 0, ddMax = 0, dfN = 0, dfBig = 0;
    for (let i = 0; i < n * n; i++) {
      const depth = Math.min(dMax, Math.max(dMin, dMin + M.reliefK * (D[i] - E[i])));
      if (known[i] && E[i] + depth > top) top = E[i] + depth;
      if (sameCell) {
        const x = (i % n) + ox, y = ((i / n) | 0) + oz;
        if (x >= 0 && y >= 0 && x < n && y < n) {
          const j = y * n + x, df = Math.abs(E[i] - P.floor[j]), dd = Math.abs(depth - P.depth[j]);
          dfMax = Math.max(dfMax, df); ddMax = Math.max(ddMax, dd); dfSum += df; dfN++; if (df > 20) dfBig++;
        }
      }
      out[i * 4] = DataUtils.toHalfFloat(E[i] - b.base);
      out[i * 4 + 1] = DataUtils.toHalfFloat(T[i] - b.base);
      // Cliff relief must not build a valley-depth pool over mapped sea.
      // A fractional depth can produce discrete bands in the ray march.
      // Keep the sampled ground and separate weather fog unchanged.
      out[i * 4 + 2] = DataUtils.toHalfFloat(water?.[i] ? 0 : depth);
      out[i * 4 + 3] = DataUtils.toHalfFloat(water?.[i] ? 0 : known[i]);
    }
    for (let i = 0; i < n * n; i++) {
      P.floor[i] = E[i];
      P.depth[i] = Math.min(dMax, Math.max(dMin, dMin + M.reliefK * (D[i] - E[i])));
    }
    P.b = { x0: b.x0, z0: b.z0, cell: b.cell };
    this.stats.lastDiff = sameCell
      ? { shift: [ox, oz], overlap: dfN, floorMax: Math.round(dfMax), floorMean: +(dfSum / Math.max(1, dfN)).toFixed(1), floorBig: dfBig, depthMax: Math.round(ddMax), zMin: b.zMin, zMax: b.zMax, misses: b.misses }
      : { rescaled: true, zMin: b.zMin, zMax: b.zMax, misses: b.misses };
    this.bufs[into].texture.needsUpdate = true;
    this.prev = this.live;
    this.cur = into;
    this.live = { x0: b.x0, z0: b.z0, size: b.size, base: b.base, top: (Number.isFinite(top) ? top : b.base) + 10, born: now, cellM: b.cellM, buf: into, waits: b.waits, far: b.far, commits: b.commits };
    this.stats.builds++;
    this.stats.cellM = b.cellM;
    this.stats.lastBuildMs = Math.round(performance.now() - b.t0);
  }

  /** Drop the live grid (a warp): the mist fades out until the next one lands. */
  invalidate() {
    this.live = null;
    this.prev = null;
    this.build = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const b of this.bufs) b.texture.dispose();
  }
}

/** Wrap an absolute coordinate into the noise phase period (float64 on the CPU). */
export function groundMistPhase(v) {
  return Number.isFinite(v) ? mod(v, GROUND_MIST_PERIOD) : 0;
}
