import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Vector3 } from 'three';
import { FlightOperations } from '../lib/fly/flight-operations.js';
import { airportById, airportFrame, airportPoint, airportPavements, RUNWAY_MINIMA } from '../lib/fly/operations-airports.js';
import { flightGround, runwayGrade, runwayLift, runwayFlightOn } from '../lib/fly/runway-flight.js';
import { AirfieldHeightField } from '../lib/fly/airfield/airfield-height.js';
register('./_node-resolve.mjs', import.meta.url);
const { loadAirfieldFeatures, availableAirfieldFeatures, peekAirfieldFeatures } = await import('../lib/fly/airfield/airfield-data.js');
const { AIRFIELD_TILE_REVISION } = await import('../lib/fly/airfield/airfield-tile.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { InputController } = await import('../lib/fly/input-controller.js');
const input = new InputController();
input.mouseActive = true;
input.syncRunwayPhase('takeoffRoll');
assert.equal(input.mouseActive, false);
input.mouseActive = true;
input.setSpeedPreset('boost');
input.syncRunwayPhase('takeoffRoll');
assert.equal(input.mouseActive, true);
assert.equal(input.read().speedPreset, 'cruise');
input.syncRunwayPhase(null);
assert.equal(input.mouseActive, false);
input.setSpeedPreset('boost');
input.syncRunwayPhase(null);
assert.equal(input.read().speedPreset, 'boost');
for (const phase of ['takeoffRoll', 'approach']) {
  input.setRunwayPull(phase);
  for (let frame=0;frame<20;frame++) {
    input.syncRunwayPhase(phase);
    assert.equal(input.read().pitch, 1);
    input.read(); // Independent HUD telemetry poll.
  }
  input.syncRunwayPhase(phase === 'approach' ? 'landingRoll' : 'airborne');
  assert.equal(input.read().pitch, 0);
  input.syncRunwayPhase(phase);
  assert.equal(input.read().pitch, 0);
  for (const release of ['neutralize','reset']) {
    input.setRunwayPull(phase);
    input.setBrake(true);
    input[release]();
    const { pitch, brake } = input.read();
    assert.equal(pitch, 0);
    assert.equal(brake, 0);
  }
}
assert.equal(runwayFlightOn(),false);
globalThis.window={__flyRunwayFlightOverride:{enabled:true}};
const make=(id,airport='KLCK',reverse=false)=>{
  const o=new FlightOperations(), f={pos:new Vector3(),cfg:resolveAircraft(id).cfg};
  o.ground=flightGround(o,()=>null);
  assert.ok(o.begin(f,id,airport));
  o.reverse=reverse;
  assert.ok(o.lineUp(f));
  return {o,f};
};
let profiles=0, flights=0;
for (const code of ['KOSU','KCMH','KLCK']) {
  const a=airportById(code), frame=airportFrame(a);
  const site={...airportPoint(a,frame.length/2),k:frame.k};
  for (const step of [16,25,47]) {
    const half=Math.ceil(2400/step);
    const grid={x0:-half*step,z0:-half*step,step,nx:2*half+1,nz:2*half+1};
    const heights=new AirfieldHeightField(grid);
    const grade=runwayGrade(a,site,grid);
    for(const base of [0,200,500]) {
      heights.data.fill(base);
      grade(heights.data,heights.zoom);
      for (const rect of airportPavements(a)) for(let n=0;n<=100;n++) for(const c of [rect.c0,0.5*(rect.c0+rect.c1),rect.c1]) {
        const pt=airportPoint(a,rect.s0+(rect.s1-rect.s0)*n/100,c);
        const h=heights.heightAt((pt.x-site.x)/site.k,(pt.z-site.z)/site.k);
        assert.ok(Math.abs(h-pt.y-.02)<.00003,code+' grade '+(h-pt.y));
        profiles++;
      }
    }
  }
}
for(const id of Object.keys(RUNWAY_MINIMA)) for(const rev of [false,true]) {
  const {o,f}=make(id,'KLCK',rev);
  const advance=(cmd={})=>o.advance(1/60,f,cmd);
  for(let i=0;i<60;i++) advance({pitch:1});
  assert.equal(f.speed,0);
  assert.equal(f.pitch,0);
  assert.ok(o.startTakeoff(f));
  for(let i=0;i<3000&&o.grounded;i++) {
    advance({pitch:f.speed>=o.profile.rotate?1:0});
    if(o.grounded) assert.ok(Math.abs(f.agl-o.profile.clearance)<1e-6);
  }
  assert.equal(o.phase,'airborne',id+' '+o.reason);
  assert.equal(o.takeoffs,1);
  const roll=o.runway.rollM;
  for(let i=0;i<360;i++) advance();
  assert.ok(f.agl>o.profile.clearance+6);
  assert.ok(o.retry(f));
  assert.ok(Math.abs(o.approachGuidance(f).vertical)<1e-6);
  for(let i=0;i<100;i++) advance();
  o.goAround(f);
  for(let i=0;i<100;i++) advance();
  assert.ok(o.vy>0 && o.contactCount===0);
  o.retry(f);
  let flare=false;
  for(let i=0;i<9500&&!o.grounded&&o.phase!=='crashed';i++) {
    const path=o.approachGuidance(f);
    if (!flare && path.height<7 && path.distance<100) {flare=true;o.setPowerPreset(0);}
    advance({pitch:flare?1:0});
  }
  assert.ok(o.grounded,id+' '+o.reason);
  assert.equal(o.contactCount,1);
  assert.equal(o.events.filter(e=>e.type==='touchdown').length,1);
  const detail=o.runway.score;
  assert.ok(detail.sink<2.5 && Math.abs(detail.crossM)<.1,id+' unstable contact');
  for(let i=0;i<1800&&f.speed>0;i++) advance({brake:1});
  assert.equal(f.speed,0,id+' '+o.reason);
  assert.equal(o.phase,'taxiIn');
  assert.equal(o.contactCount,1);
  assert.ok(o.telemetry.rollout.remainingM>100);
  console.log(id,rev?'23R':'05L','roll',roll.toFixed(0),'sink',detail.sink.toFixed(2),'touch',detail.alongM.toFixed(0),'remaining',o.telemetry.rollout.remainingM.toFixed(0));
  flights++;
}
const {o,f}=make('bizjet','KCMH');
o.startTakeoff(f);
for(let i=0;i<580;i++) o.advance(1/60,f,{turn:i<80?.4:0});
for(let i=0;i<900;i++) o.advance(1/60,f,{brake:1});
assert.equal(f.speed,0);assert.equal(o.takeoffs,0);
assert.equal(o.throttle,0);
assert.equal(o.phase,'taxiOut');
assert.ok(o.retry(f));
const before=f.pos.clone();
o.advance(3,f,{pitch:1},true);
assert.equal(f.pos.distanceTo(before),0);
assert.ok(Math.abs(o.ground.surfaceAt(...['x','z'].map(k=>airportPoint(o.airport,300)[k])).height-airportPoint(o.airport,300).y-runwayLift)<1e-6);
// A slow surrounding tile must not erase the centre of a shared airport.
// Detaching a flight consumer must leave the hangar's warm load alive.
let unblock;
const slow = new Promise(resolve=>{unblock=resolve;});
let calls=0;
const api={async buildTile() {
  if (calls++>0) await slow;
  return {airfield:{revision:AIRFIELD_TILE_REVISION,lines:[],polys:[],gates:[],labels:[],buildings:[],roads:[]}};
}};
const controller=new AbortController(), target={ident:'KCMH'};
const warm=loadAirfieldFeatures(target,{api});
const flight=loadAirfieldFeatures(target,{api,signal:controller.signal});
await new Promise(resolve=>setImmediate(resolve));
controller.abort();
await assert.rejects(flight,{name:'AbortError'});
assert.equal(peekAirfieldFeatures(target.ident),null);
const partial=availableAirfieldFeatures(target.ident);
assert.equal(partial.tiles.loaded,1);
unblock();
const full=await warm;
assert.equal(full.tiles.loaded,full.tiles.requested);
assert.equal(partial.tiles.loaded,1);
assert.equal(availableAirfieldFeatures(target.ident),full);

// Miss the threshold, then try a hard arrival and a recoverable bounce.
for (const outcome of ['short','hard','bounce']) {
  const {o,f}=make('bizjet');
  o.retry(f);
  const a=o.airport, p=airportPoint(a,outcome==='short'?(a.thresholdA||0)-10:520,0);
  f.pos.set(p.x,p.y+runwayLift+o.profile.clearance+.01,p.z);
  o.vy=outcome==='hard'?-10:-3.6;
  for (let n=0;n<300&&o.phase==='approach';n++) o.advance(1/60,f,{});
  if (outcome==='bounce') {
    assert.equal(o.bounced,true);
    assert.equal(o.contactCount,1);
    assert.equal(o.lastTouchdown.quality,'Recovered bounce');
  } else {
    assert.equal(o.phase,'crashed',outcome);
    assert.equal(o.contactCount,0);
    assert.ok(o.retry(f));
    assert.equal(o.phase,'approach');
    assert.equal(o.runway.score,null);
  }
}
console.log('PASS',profiles,'grade samples,',flights,'reciprocal circuits, rejected takeoff, hold, cold field, short, hard, bounce');
