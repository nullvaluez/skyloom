// Exercise the same URL pin and solar clock used by the flight, with no network or GPU.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { installUrlFlags } from '../lib/fly/fly-pins.js';
import { CITY_NIGHT, SAT_ROADS, SUBURB_NIGHT } from '../lib/fly/fly-constants.js';
import { MeshBasicMaterial, ShaderLib } from 'three';

register('./_node-resolve.mjs',import.meta.url);

const shipped = await import('../lib/fly/city-night.js?default');
assert.equal(CITY_NIGHT.enabled,true);
assert.equal(shipped.CITY_NIGHT_ON,true,'Enhanced night lighting should work without a URL flag');
const win = {location:{search:'?flags=CITY_NIGHT'}};
installUrlFlags(win);
globalThis.window = win;
const { CITY_NIGHT_ON, CITY_NIGHT_KEY, cityBounce, applyCityNight, addCityAir, updateCityBearing } =
  await import('../lib/fly/city-night.js');
assert(CITY_NIGHT_ON && CITY_NIGHT_KEY);
globalThis.window = {location:{search:'?flags=-CITY_NIGHT'}};
installUrlFlags();
const disabled = await import('../lib/fly/city-night.js?disabled');
assert(!disabled.CITY_NIGHT_ON && !disabled.CITY_NIGHT_KEY);
delete globalThis.window;

const { createCinemaEnvironment, evaluateCinemaEnvironment } = await import('../lib/fly/cinema-environment.js');
const { skyglowAt } = await import('../lib/fly/night-sky.js');
const { CINEMA_GLSL } = await import('../lib/fly/cinema-sky.js');
const { buildingEmission } = await import('../lib/fly/night-lighting-policy.js');
const { satelliteRoadLighting } = await import('../lib/fly/night-city.js');
const { NIGHT_LIGHTS_GLSL } = await import('../lib/fly/night-lights-atlas.js');
const { useFlyStore } = await import('../stores/fly-store.js');
useFlyStore.setState({mapStyle:'satellite',visuals:'enhanced'});

const env = (el,overcastT=0,fogT=0)=>evaluateCinemaEnvironment(createCinemaEnvironment(),
  {sinEl:Math.sin(el*Math.PI/180)}, {overcastT,fogT,visM:fogT ? 1200 : 24000});
for (const el of [-2,0,8,50]) {
  const e = env(el,.4,.2), reference = structuredClone(e);
  applyCityNight(e,1);
  assert.deepEqual(e,reference,'daytime and sunset must stay unchanged');
}
let last = 0;
for (let i=0;i<=100;i++) {
  const e = env(-2-i*.1,.65,.5), before = structuredClone(e);
  applyCityNight(e,.8);
  const delta = before.exposureStops-e.exposureStops;
  assert(delta>=last && delta-last<.005,'continuous fade through twilight');
  last = delta;
  for (const key of ['day','night','moonW','sun','keyDir','fog','extinction','visibilityWeight','cloudCoverage','cloudBase']) {
    assert.deepEqual(e[key],before[key],key);
  }
  assert.equal(e.exposure,2**e.exposureStops);
}
const bearing = {};
const dubai = cityBounce(skyglowAt(25.2082,55.2709,bearing),802);
assert(dubai>.5 && Math.hypot(bearing.x,bearing.z)<=1);
assert.equal(cityBounce(0,400),0);
assert.equal(cityBounce(1,11000),0);
const rural=env(-30), city=env(-30), cloudy=env(-30,1);
applyCityNight(rural,0);
applyCityNight(city,dubai);
applyCityNight(cloudy,dubai);
assert(cloudy.cloudLower[0]>city.cloudLower[0] && city.cloudLower[0]>rural.cloudLower[0]);
assert(rural.cloudLower[0]<rural.cloudLower[2]);
const horizon=[0,0,0], zenith=[0,0,0];
addCityAir(horizon,0,dubai);
addCityAir(zenith,1,dubai);
assert(horizon[0]>horizon[1] && horizon[0]>100*zenith[0]);
assert.match(CINEMA_GLSL,/uniform vec3 uCityAir/);
assert.equal(CINEMA_GLSL.match(/\+cityAir\(ray\)/g)?.length,2);
assert.match(NIGHT_LIGHTS_GLSL,/0\.5500\*nrRing,1\.3500\*nrRing/);
const roads = satelliteRoadLighting();
assert.equal(roads.cityNight,true);
const colors = new Set(Array.from({length:48},(_,i)=>buildingEmission(i,.3).color.join(',')));
assert.equal(colors.size,3);

// Both arms must use the same road mesh, sampler budget and runway terms.
const { applyBendRoadSat } = await import('../lib/fly/toy-world/world-bend.js');
function roadShader(cityNight) {
  const material = new MeshBasicMaterial();
  applyBendRoadSat(material,SAT_ROADS,SUBURB_NIGHT,{...roads,cityNight});
  const shader = {...ShaderLib.basic, uniforms:{}};
  material.onBeforeCompile(shader);
  const key = material.customProgramCacheKey();
  material.dispose();
  return {key, ...shader};
}
const current = roadShader(false), updated = roadShader(true);
assert.notEqual(current.key,updated.key);
assert.equal(current.vertexShader,updated.vertexShader);
assert.deepEqual(Object.keys(current.uniforms),Object.keys(updated.uniforms));
assert.deepEqual(current.fragmentShader.match(/uniform sampler.+/g),updated.fragmentShader.match(/uniform sampler.+/g));
assert.match(updated.fragmentShader,/gain \+= mRwy \* uRoadNight \* uRwySat.x \* rab/);
assert.match(updated.fragmentShader,/fwidth\(vRoadSide\)/);
assert.match(updated.fragmentShader,/wbFilteredLamp\(sp,uRoadLamp.y/);
assert.match(updated.fragmentShader,/tph - uRoadT/);
assert.match(updated.fragmentShader,/tph \+ uRoadT/);
useFlyStore.setState({visuals:'classic'});
assert(!satelliteRoadLighting()?.cityNight);

// Fake a shoreline on the other side of the atlas wrap. Alpha zero means
// missing tiles. A moving eye should neither rescan every frame nor retain
// the old shore across a long-distance warp.
const size=64, data=new Uint8Array(size*size*4);
const atlas={size,tile:16,span:16000,texture:{image:{data}}};
const b={}, p=-20037508.342789245+500;
for (let i=0;i<size*size;i++) {
  data[4*i+3]=255;
  if (i%size<size/2) data[4*i]=data[4*i+1]=255;
}
updateCityBearing(b,atlas,p,p,1,0,16);
assert(b.east>.45 && Math.abs(b.south)<.1 && b.weight>.99);
data.fill(0);
updateCityBearing(b,atlas,p,p,1,.5,.5);
assert.equal(b.confidence,1);
updateCityBearing(b,atlas,p,p,1,1,16);
assert.equal(b.confidence,0);
assert(b.weight<.001);
updateCityBearing(b,atlas,p+25000,p,1,1.1,.01);
assert.equal(b.weight,0);
console.log('City night passed. URL, daylight, twilight, weather, regional glow, materials and atlas sampling verified.');
