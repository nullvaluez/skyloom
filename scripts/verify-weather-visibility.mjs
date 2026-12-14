// Exercise the live weather model, Enhanced physical air and fallback art.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

register('./_node-resolve.mjs', import.meta.url);
const mode = process.argv[2] ?? 'default';
const flag = {default:'', on:'WEATHER_VISIBILITY', off:'-WEATHER_VISIBILITY', photo:'PHOTO_LIGHT'}[mode];
assert.equal(typeof flag,'string');
globalThis.window = {location:{search:flag ? '?flags='+flag : ''}};
const { installUrlFlags } = await import('../lib/fly/fly-pins.js');
installUrlFlags();
const { WEATHER } = await import('../lib/fly/fly-constants.js');
const { createWeatherState, computeTargets, stepWeather, snapWeather } = await import('../lib/fly/weather-model.js');
const { createCinemaEnvironment, evaluateCinemaEnvironment } = await import('../lib/fly/cinema-environment.js');
const { applyCinemaArt } = await import('../lib/fly/cinema-art.js');
const { applyPhysicalSky, physWeatherExtinction, PSKY_UNIFORMS } = await import('../lib/fly/atmosphere/runtime.js');
const { updateLookAtmos, LOOK_ATMOS_UNIFORMS } = await import('../lib/fly/look-atmos.js');
const { aerialClarityK } = await import('../lib/fly/aerial-clarity.js');

const good = {cloudCoverPct:100,visM:23900};
function sample(report, degrees = 25) {
  const wx = createWeatherState(WEATHER);
  snapWeather(wx, computeTargets(report, WEATHER));
  const sun = {sinEl: Math.sin(degrees*Math.PI/180), az:1.2};
  const e = applyCinemaArt(evaluateCinemaEnvironment(createCinemaEnvironment(), sun, wx));
  applyPhysicalSky(e,{camera:{position:{y:728.472}}, weather:{wx}});
  updateLookAtmos(e,true);
  return { e, wx, veil:PSKY_UNIFORMS.uPskyGrade.value.y, extra:physWeatherExtinction(e),
    layer:LOOK_ATMOS_UNIFORMS.uLookAtmosA.value.x, clarity:aerialClarityK(2200,e,true) };
}

const deck = sample(good);
const unknown = sample({cloudCoverPct:100});
const fog = sample({cloudCoverPct:100,visM:800});
if (mode==='photo') {
  assert.equal(deck.e.visibilityWeight,0);
  assert.equal(deck.extra,0);
  assert.ok(fog.extra>=3.912/800-.000034);
} else if (mode==='off') {
  assert.equal(deck.e.visibilityWeight,0);
  assert.equal(deck.extra,.000051);
  assert.equal(deck.layer,.0001);
  assert.equal(deck.clarity,0);
  assert.deepEqual(deck.e,unknown.e);
} else {
  assert.equal(deck.e.visibilityWeight,1);
  assert.equal(deck.extra,0);
  assert.equal(deck.veil,unknown.veil);
  assert.equal(deck.veil,.85);
  assert.equal(deck.e.sun,unknown.e.sun);
  assert.deepEqual(deck.e.horizon,unknown.e.horizon);
  assert.equal(deck.wx.presenceFrac,unknown.wx.presenceFrac);
  assert.equal(deck.wx.opacityMul,unknown.wx.opacityMul);
  assert.ok(deck.layer>0 && deck.layer<unknown.layer/2);
  assert.equal(unknown.extra,.000051);
  assert.equal(unknown.layer,.0001);
  assert.equal(fog.e.fog,1);
  assert.equal(fog.extra,.000051+.00024);
  assert.equal(fog.layer,unknown.layer);
  assert.equal(fog.clarity,0);
  assert.equal(sample({cloudCoverPct:100,visM:9999,visPlus:true}).extra,0);
  for (const missing of [null, {found:false,visM:500}, {visM:null}, {visM:NaN}]) {
    assert.equal(sample(missing).e.visibilityWeight,0);
  }
  for (const visM of [0,800,1200,8000,15000,23900]) {
    const clear = sample({cloudCoverPct:0,visM});
    for (const cloudCoverPct of [30,55,80,100]) {
      const cloud = sample({cloudCoverPct,visM});
      for (const key of ['layer','extra','clarity']) assert.equal(cloud[key],clear[key]);
      assert.equal(cloud.e.extinction,clear.e.extinction);
      assert.equal(cloud.e.heightM,clear.e.heightM);
    }
  }
  for (const elevation of [-18,2,55]) {
    const e = sample(good,elevation);
    assert.equal(e.extra,0);
    assert.equal(e.e.sun,sample({cloudCoverPct:100},elevation).e.sun);
  }
  const wx = deck.wx;
  const lost = computeTargets(null,WEATHER);
  stepWeather(wx,lost,.016);
  assert.ok(wx.visibilityT<1 && wx.visibilityT>.99);
  const fading = wx.visibilityT;
  stepWeather(wx,computeTargets(good,WEATHER),.016);
  assert.ok(wx.visibilityT>fading && wx.visibilityT<1);
  for (const leg of ['off','photo']) {
    execFileSync(process.execPath,[fileURLToPath(import.meta.url),leg],{stdio:'inherit'});
  }
}
console.log('PASS weather visibility',mode,{weatherPerKm:deck.extra*1000,layerPerKm:deck.layer*1000,veil:deck.veil});
