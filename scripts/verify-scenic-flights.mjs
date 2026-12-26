// Control-driven flight-model rehearsal. No teleports after each authored
// approach, no manual progress writes, no speed or handling overrides.
// This proves steering feasibility, not live DEM clearance or player enjoyment.
import assert from 'node:assert/strict';
import {register} from 'node:module';
register('./_node-resolve.mjs',import.meta.url);
globalThis.window={location:{search:''},__flyFinishFlightOverride:{enabled:false}}; // the game before the finish-line pass; scripts/finish/verify-flight.mjs holds the new one
const {installUrlFlags}=await import('../lib/fly/fly-pins.js');
installUrlFlags();
const {SCENIC_FLIGHTS_ON}=await import('../lib/fly/scenic-flags.js');
assert.equal(SCENIC_FLIGHTS_ON,true);
const {FlightModel}=await import('../lib/fly/flight-model.js');
const {resolveAircraft}=await import('../lib/fly/player-aircraft.js');
const {ADVENTURES}=await import('../lib/fly/adventures.mjs');
const {ADVENTURE_AIRCRAFT_IDS,bearingDeg,distanceM}=await import('../lib/fly/adventure-geometry.mjs');
const rad=Math.PI/180,clamp=v=>Math.max(-1,Math.min(1,v));
function flightAt(p,id){
  const f=new FlightModel(resolveAircraft(id).cfg);
  f.pos.set(0,p.altM,0);f.heading=p.headingDeg*rad;f.latDeg=p.lat;
  return f;
}
function geo(f,start){return {lat:start.lat-f.pos.z*Math.cos(start.lat*rad)/111320,lon:start.lon+f.pos.x/111320,altM:f.pos.y};}
function steer(f,p,target){
  const error=((bearingDeg(p,target)*rad-f.heading+3*Math.PI)%(2*Math.PI))-Math.PI;
  const maxTurn=f.cfg.maxYawRateDeg*2.2*rad*(f.speed>f.cfg.highSpeedTurnCutover?.5:1);
  const desiredPitch=Math.atan2(target.altM-p.altM,Math.max(250,distanceM(p,target)));
  return {turn:clamp(error*.8/maxTurn),pitch:clamp((desiredPitch-f.pitch)*1.5/(f.cfg.maxPitchRateDeg*rad)),speedPreset:'cruise',boost:false};
}


const {scenicPlan,ScenicRun}=await import('../lib/fly/scenic-flights.mjs');
let runs=0;
for(const hz of [30,60])for(const route of ADVENTURES)for(const id of ADVENTURE_AIRCRAFT_IDS){
  for(const a of route.activities.filter(a=>a.kind!=='photo')){
    const plan=scenicPlan(route.id,a.id,id);
    assert.ok(plan.dest.id.startsWith('poi:scenic:'));
    const run=new ScenicRun(plan,3);
    const f=flightAt(plan.dest,id);
    const dt=1/hz;
    for(let n=0;!run.result&&n<hz*(plan.seconds+30);n++){
      const p=geo(f,plan.dest),target=plan.course.points[run.passed];
      f.step(dt,steer(f,p,target));
      run.tick(dt,geo(f,plan.dest),{speed:f.speed,epoch:3});
    }
    const label=hz+' '+id+' '+a.id;
    if(run.result?.kind!=='complete')console.log('failed',label,run.passed,run.result);
    else { assert.ok(run.result.score>=0&&run.result.score<=100);runs++; }
  }
}
console.log('scenic routes completed',runs);
assert.equal(runs,24*ADVENTURE_AIRCRAFT_IDS.length);
const {parseBackup}=await import('../lib/fly/save-backup.mjs');
const {useFlyStore}=await import('../stores/fly-store.js');
const {useAdventureStore}=await import('../stores/adventure-store.js');
const {connectAdventures}=await import('../lib/fly/adventure-runtime.js');
const {validateSetup,defaultDestination}=await import('../lib/fly/flight-plan.js');
const {offsetPoint}=await import('../lib/fly/adventure-geometry.mjs');
const memory=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)
},configurable:true});
const route=ADVENTURES.find(a=>a.destinationId==='manhattan');
const runtime={launchSetup(input){
  assert.ok(validateSetup({...input,v:1}));
  useFlyStore.getState().setScreen('flight');
  useFlyStore.getState().bumpWarpEpoch('far');
  return true;
}};
const release=connectAdventures(runtime);
const a=runtime.adventures;
assert.ok(a.start('canyon-discovery',{aircraftId:'prop'}));
a.suspend();
const saved=memory.get('fly-adventures-v1');
const retry=()=>a.flyScenic(route.id,route.activities[0].id,'prop');
assert.ok(retry());
const run=runtime.scenicRun,course=run.plan.course,entry=course.points[0],direction=course.headings[0];
assert.equal(run.plan.aircraftId,'prop');
const staged=run.plan.dest;
assert.equal(defaultDestination({geo:{x:staged.lon,y:staged.lat},staging:{dest:staged},flightPlanDest:staged}).id,'manhattan');
assert.equal(run.plan.dest.id,validateSetup({v:1,flightMode:'free',aircraftId:'prop',dest:run.plan.dest}).dest.id);
assert.ok(!a.flyScenic(route.id,'unknown','prop'));
assert.equal(runtime.scenicRun,run);
const {scenicCue}=await import('../lib/fly/scenic-flights.mjs');
assert.match(scenicCue(course,0,course.approach,course.speed),/Bank right in 2\d s/);
assert.match(scenicCue(course,0,offsetPoint(course.approach,direction+90,500),course.speed),/Steer left/);
assert.match(scenicCue(course,0,{...course.approach,altM:entry.altM+500},course.speed),/Descend/);
// On an arc, a jet that has just passed one gate and points at the next is never told to steer off it.
for(let i=1;i<course.points.length;i++){
  const from=course.points[i-1],to=bearingDeg(from,course.points[i]);
  assert.match(scenicCue(course,i,from,course.speed,to),/Next gate|Final gate/);
  assert.match(scenicCue(course,i,from,course.speed,to-50),/Bank right|Steer right/);
  assert.match(scenicCue(course,i,from,course.speed,to+50),/Steer left to center/);
}
const epoch=run.epoch;
useFlyStore.getState().setHangarOpen(true);
assert.ok(runtime.scenicRun===run,'opening the hangar confirmation preserves the run');
useFlyStore.getState().setHangarOpen(false);
assert.ok(runtime.scenicRun===run,'Continue flight resumes the same run');
run.tick(.2,entry,{epoch,held:true});
assert.equal(run.progress.active.elapsed,0);
for(let i=0;i<35;i++)run.tick(.1,offsetPoint(entry,direction,500),{epoch,speed:60});
assert.equal(run.result.kind,'missed');
assert.ok(run.result.tip);
assert.ok(retry());
const wide=runtime.scenicRun;
const offAxis=offsetPoint(entry,direction+90,course.gateRadiusM*1.6);
for(let i=-1;i<=32;i++)wide.tick(.1,offsetPoint(offAxis,direction,i*5),{epoch:wide.epoch,speed:60});
assert.equal(wide.result.kind,'missed');
assert.match(wide.result.tip,/Steer left before gate 1/);
assert.ok(retry());
const next=runtime.scenicRun;
assert.equal(next.passed,0);
assert.equal(next.result,null);
for(let i=0;i<course.points.length;i++){
  for(const d of [-1,1])next.tick(.05,offsetPoint(course.points[i],course.headings[i],d),{epoch:next.epoch,speed:60});
}
assert.equal(next.result.kind,'complete');
assert.equal(next.result.score,100);
assert.equal(next.result.tip,undefined);
const best='fly-scenic-bests-v1';
const scores=JSON.parse(memory.get(best));
assert.equal(scores[course.id+'/prop'],100);
const backup=values=>JSON.stringify({format:'skyloom-guest-backup',version:1,data:{[best]:values}});
assert.deepEqual(parseBackup(backup(scores)).data[best],scores);
assert.deepEqual(parseBackup(backup({...scores,'other:line/prop':101})).data[best],scores);
assert.ok(retry());
assert.equal(runtime.scenicRun.best,100);
const {encounterContext}=await import('../lib/fly/encounter-runtime.js');
const state={screen:'flight',flightMode:'free',phase:'flying'};
assert.equal(encounterContext(runtime,state).exclusive,true);
const repeat=runtime.scenicRun;
for(let i=0;i<course.points.length;i++){
  for(const d of [-1,1]){
    const p=offsetPoint(course.points[i],course.headings[i],d);
    a.tick(.05,{x:p.lon,y:p.lat,z:p.altM+(i===1?25:0)},{epoch:repeat.epoch,speed:60});
  }
  assert.equal(useAdventureStore.getState().scenic.passed,i+1);
}
assert.equal(repeat.result.kind,'complete');
assert.match(repeat.result.tip,/lower at gate 2/);
assert.equal(repeat.result.improved,false);
assert.equal(encounterContext(runtime,state).exclusive,false);
assert.equal(JSON.parse(memory.get(best))[course.id+'/prop'],100);
console.log('PASS exact HUD crossings, weakest gate, best retention and restored Nearby access');
useFlyStore.getState().bumpWarpEpoch('far');
assert.equal(runtime.scenicRun,null);
assert.equal(useAdventureStore.getState().scenic,null);
assert.equal(memory.get('fly-adventures-v1'),saved);
assert.ok(a.resume());
assert.equal(a.controller.progress.active.id,'canyon-discovery');
release();
console.log('PASS queued approach, missed first gate, retry, score, backup, warp and suspended save');
