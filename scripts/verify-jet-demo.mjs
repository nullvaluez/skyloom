import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);

const { jetDemoLink, launchJetDemo, installJetWeather } = await import('../lib/fly/jet-demo.js');
const { createSimHold } = await import('../lib/fly/sim-hold.js');
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const location = { hostname:'127.0.0.1', search:'?review=jet-demo' };
assert.equal(jetDemoLink(location,'production'),null);
assert.equal(jetDemoLink({...location, hostname:'example.org'},'development'),null);
assert.equal(jetDemoLink({...location, search:'?weather=baseline'},'development'),null);

const win = {location};
installJetWeather(win);
assert.equal(win.__flySunOverride,Date.UTC(2026,11,14,17,30));
assert.equal(win.__flyWeatherOverride.cloudCoverPct,12);
assert.equal(win.__flyWeatherOverride.visM,35000);
const link = jetDemoLink(location,'development');
assert.equal(link.aircraftId,'f35');
assert.equal(link.dest.headingDeg,200);
const flight = new FlightModel(resolveAircraft('f35').cfg);
const runtime = {
  flight, simHold:createSimHold(), chaseRig:{zoom:1},
  launchFreeFlight(id, dest) {
    assert.equal(id,'f35');
    flight.heading = dest.headingDeg*Math.PI/180;
    flight.groundElev = 15;
    flight.pos.y = 465;
    flight.armWarpTrim(465);
    return true;
  },
};
assert.ok(launchJetDemo(runtime,link));
assert.equal(runtime.chaseRig.zoom,1.15);
assert.ok(runtime.simHold.has('jet-demo'));
assert.equal(flight.pos.y,435);
assert.equal(flight.agl,420);
runtime.simHold.remove('jet-demo');
for (let i=0;i<30;i++) flight.step(1/60,{turn:0,pitch:0,roll:0,speedPreset:'cruise'},false);
assert.equal(flight.pos.y,435);
assert.equal(flight.speed,200);
assert.equal(flight.dynamics.load,1);
assert.equal(flight.dynamics.clock.stats().dropped,0);
console.log('PASS local-only demo, recorded pose, trim and release');
