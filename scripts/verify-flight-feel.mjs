/** Reproducible F-35A flight manoeuvres. Run with node scripts/verify-flight-feel.mjs. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

register('./_node-resolve.mjs', import.meta.url);
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { FlightOperations } = await import('../lib/fly/flight-operations.js');
const { InputController } = await import('../lib/fly/input-controller.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { renderView } = await import('../lib/fly/render-view.js');
const { wrapAngle, mercatorScale, DEG2RAD: rad } = await import('../lib/fly/coords.js');
const { CrashSystem, respawnPose } = await import('../lib/fly/crash-system.js');
const { projectAirportPoint, airportById, airportPoint, airportFrame, airportLocal } =
  await import('../lib/fly/operations-airports.js');
const { sampleElevation } = await import('../lib/fly/showcase-elevation-core.js');
const pack = new URL('../public/regions/yosemite-v1/',import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json',pack)));
const variant = manifest.variants['2048'];
const data = readFileSync(new URL(variant.file, pack));
const field = { ...variant, bounds:manifest.bounds, data:new Uint16Array(data.buffer,data.byteOffset,data.length/2) };
const ground = (x,z) => sampleElevation(field,x,-z);
const neutral = { turn:0, roll:0, pitch:0, speedPreset:'cruise' };
const rates = [20,30,60,120,144];

function jet(id='f35') {
  const f = new FlightModel(resolveAircraft(id).cfg);
  f.pos.y = 4500;
  return f;
}
const { cockpitRebuild } = await import('../lib/fly/pilot-seat.js');
globalThis.window = {};
assert.ok(jet().dynamics, 'F-35A flight dynamics ship on');
assert.equal(cockpitRebuild(), true, 'Cockpit rebuild ships on');
window.__flyFlightFeelOverride = { enabled:false };
assert.equal(jet().dynamics, null, 'The old flight model remains available');
assert.equal(cockpitRebuild(), true);
delete window.__flyFlightFeelOverride;
window.__flyCockpitRebuildOverride = { enabled:false };
assert.equal(cockpitRebuild(), false);
assert.ok(jet().dynamics);
delete window.__flyCockpitRebuildOverride;
assert.equal(jet('fighter').dynamics,null);
assert.equal(jet('prop').dynamics,null);

function pass(hz,sign,pull,impact=false) {
  const f=jet(), crash=new CrashSystem(), input=new InputController();
  const start=projectAirportPoint(impact?-119.636:-119.646,37.722);
  const heading=impact?0:88*rad;
  f.pos.set(start.x,impact?1530:1300,start.z);
  f.heading=heading;
  f.latDeg=37.722;
  const k=mercatorScale(f.latDeg), size={length:15.7,height:4.4,width:10.7};
  crash.update(5,{enabled:false});
  assert.ok(crash.armed);
  input.setTouchSteer(sign*Math.SQRT1_2,-Math.SQRT1_2,true);
  const cmd=pull==='touch'?input.read(true):{...neutral,roll:sign,pitch:pull};
  if (pull==='touch') {
    assert.ok(Math.abs(cmd.roll)>.99 && cmd.pitch>.45 && cmd.turn===0);
    assert.ok(Math.abs(input.read().roll)<.6,'Other aircraft keep their original touch shaping');
  }
  let travel=0, release=0, min=Infinity, cross=0, peak=0, maxHeading=0, speed=200;
  for (let i=0;i<10*hz;i++) {
    const t=i/hz, b=f.bank;
    f.groundElev=ground(f.pos.x,f.pos.z);
    assert.ok(Number.isFinite(f.groundElev));
    crash.beginStep(f,k,size);
    const steer = !sign && !impact && t>=2 && t<4;
    f.step(1/hz,steer?{...neutral,turn:t<3 ? .25 : -.25}:t>=2&&!release&&sign?cmd:neutral,false);
    travel+=sign*wrapAngle(f.bank-b);
    const hit=crash.update(1/hz,{enabled:true,flight:f,sampleGround:ground,mercK:k,size,satellite:true});
    if (impact && hit) {
      assert.equal(hit.kind,'terrain');
      const next=respawnPose({...f.pos,heading:f.heading,topY:hit.topY,cruise:200},f.groundElev,k,ground);
      assert.ok(next.y>=ground(next.x,next.z)+399);
      return;
    }
    assert.equal(hit,null,'Low pass must clear the terrain');
    if (!release && travel>=Math.PI*2) {
      release=(i+1)/hz;
      cross=((f.pos.x-start.x)*Math.cos(heading)+(f.pos.z-start.z)*Math.sin(heading))/k;
      speed=f.speed;
    }
    for (const p of crash.to) min=Math.min(min,p.y-ground(p.x,p.z));
    peak=Math.max(peak,f.pos.y-1300);
    maxHeading=Math.max(maxHeading,Math.abs(wrapAngle(f.heading-heading)));
  }
  assert.ok(!impact,'Deliberate flight into El Capitan should make contact');
  assert.ok(min>50 && Math.abs(f.bank)<.02 && Math.abs(f.dynamics.vy)<.15);
  if (sign) {
    assert.ok(release>=4.5 && release<=5 && f.pos.y>1275);
    if (!pull) assert.ok(Math.abs(cross)<15 && maxHeading<5*rad);
    else assert.ok(peak>15 && cross*sign>45 && speed<196 && maxHeading>12*rad);
  }
  assert.equal(f.dynamics.clock.stats().dropped,0);
  return min;
}

function manoeuvre(hz,cmd,seconds) {
  const f=jet();
  for(let i=0;i<seconds*hz;i++) f.step(1/hz,{...neutral,...cmd},false);
  assert.equal(f.dynamics.clock.stats().steps,seconds*120);
  return f;
}
function landing(hz,distance=7000) {
  const ops=new FlightOperations(),f=jet(),airport=airportById('KCMH');
  Object.assign(ops,{phase:'airborne',profile:null,lowSpeed:false,freeAircraftId:'f35',freeRoam:false});
  const p=airportPoint(airport,-distance);
  f.pos.set(p.x,p.y+250,p.z);
  f.latDeg=airport.a.lat;
  f.groundElev=p.y;
  f.heading=airportFrame(airport).heading;
  let captured=false;
  for(let i=0;i<hz*135;i++) {
    // The test pilot follows a shallow descent, then flares at the runway.
    const along=airportLocal(airport,f.pos.x,f.pos.z).along;
    const target=-Math.min(.054,Math.max(.012,(f.pos.y-p.y-1.8)/Math.max(80,350-along)));
    const cmd={...neutral,pitch:captured?Math.min(1,Math.max(-1,8*(target-f.pitch))):0,
      speedPreset:'slow',powerPreset:i===0?0:undefined};
    if (!ops.advance(1/hz,f,cmd)) f.step(1/hz,cmd,false);
    if (ops.lowSpeed && !captured) {
      assert.equal(ops.throttle,.325);
      assert.equal(f.dynamics.active,false);
      captured=true;
      if (distance===4000) {
        ops.advance(1/hz,f,{...cmd,powerPreset:0});
        assert.equal(ops.throttle,0,'A second Idle edge must still work');
        return;
      }
    }
    if (i===40*hz) assert.ok(captured && Math.abs(f.speed-65)<1);
    if (ops.grounded) {
      assert.equal(ops.phase,'landingRoll');
      assert.ok(along>300 && along<370);
      return;
    }
  }
  assert.fail('Did not reach runway rollout');
}

let reference;
for (const hz of rates) {
  const clearance=[pass(hz,0,0)];
  for (const sign of [-1,1]) for (const pull of [0,.6,1,'touch']) clearance.push(pass(hz,sign,pull));
  pass(hz,0,0,true);
  const turn=manoeuvre(hz,{turn:1},6), loaded=manoeuvre(hz,{turn:1,pitch:.6},6);
  assert.ok(turn.turnRate/rad>22 && turn.turnRate/rad<30 && turn.pos.y<4500);
  assert.ok(loaded.turnRate>turn.turnRate && loaded.speed<turn.speed);
  const climb=manoeuvre(hz,{pitch:.5},2), dive=manoeuvre(hz,{pitch:-.5},2);
  assert.ok(climb.speed<195 && dive.speed>205);
  const repeat=[turn,loaded,climb,dive,manoeuvre(hz,{roll:1,pitch:.6},3)];
  reference??=repeat;
  repeat.forEach((f,i)=>{
    assert.ok(f.pos.distanceTo(reference[i].pos)<2);
    assert.ok(Math.abs(wrapAngle(f.heading-reference[i].heading))<.5*rad);
    assert.ok(Math.abs(f.speed-reference[i].speed)<.5);
  });
  landing(hz);
  landing(hz,4000);
  console.log(hz+' Hz passed. Minimum swept hull sample '+Math.min(...clearance).toFixed(1)+' m');
}

// At knife edge a pull should turn, not climb. Stopping inverted should
// restore the full sink. Neutral release always takes the short way upright.
for (const bank of [0,90,-90,180]) {
  const aircraft=jet();
  aircraft.bank=bank*rad;
  aircraft.manualBank=true;
  for (let i=0;i<30;i++) aircraft.step(1/60,{...neutral,pitch:.5},false);
  if (bank===0) assert.ok(aircraft.dynamics.vy>20);
  else if (bank===180) assert.ok(aircraft.dynamics.vy < -20);
  else {
    assert.ok(Math.sign(bank)*aircraft.heading>6*rad);
    assert.ok(Math.abs(aircraft.dynamics.vy)<6);
  }
  for (let i=0;i<300;i++) aircraft.step(1/60,neutral,false);
  assert.ok(Math.abs(aircraft.bank)<.01 && Math.abs(aircraft.dynamics.vy)<.1);
}
const [slow,cruise,fast]=[65,200,450].map(speed=>{
  const aircraft=jet();
  aircraft.speed=speed;
  for (let i=0;i<20;i++) aircraft.step(1/60,{...neutral,pitch:.45,roll:1},false);
  return aircraft;
});
assert.ok(slow.rollRate<cruise.rollRate && fast.rollRate<cruise.rollRate);
assert.ok(slow.dynamics.path<cruise.dynamics.path && fast.dynamics.path<cruise.dynamics.path);

const forgiving=jet();
forgiving.pos.y=51;
forgiving.pitch=-.4;
for(let i=0;i<180;i++) forgiving.step(1/60,{...neutral,pitch:-1},true);
assert.ok(forgiving.pos.y>=forgiving.cfg.floorClearance);
assert.ok(forgiving.dynamics.vy>-.1);
assert.ok(Math.abs(renderView(forgiving).path)<.01);

const { PilotCamera } = await import('../lib/fly/pilot-camera.js');
const { PerspectiveCamera } = await import('three');
const pilot = new PilotCamera(), camera = new PerspectiveCamera(60,16/9,8,600000);
const controls = { keys:new Set(), freeLook:{active:false,dx:0,dy:0} };
pilot.update(1/60,cruise,camera,controls,1);
assert.ok(pilot.eyeShift.length()>0 && pilot.eyeShift.length()<.02);
const orientation = camera.quaternion.clone();
const win=window;
globalThis.window={...win,matchMedia:()=>({matches:true})};
pilot.update(1/60,cruise,camera,controls,1);
assert.equal(pilot.eyeShift.length(),0);
assert.ok(camera.quaternion.angleTo(orientation)<1e-6);
globalThis.window=win;
console.log('Body axes, recovery, speed authority, forgiving floor and reduced motion passed.');

const f=jet();
f.armWarpTrim(f.pos.y);
f.step(.05,{...neutral,pitch:-.45},false);
assert.equal(f.pos.y,4500);
f.step(.05,{...neutral,pitch:.2,pitchIntent:true},false);
assert.ok(f.pos.y>4500 && !f._trimT);
f.step(.5,neutral,false);
assert.ok(f.dynamics.clock.stats().dropped>0);
assert.notEqual(renderView(f),f);
f.step(.05,{...neutral,speedOverride:120},false);
assert.equal(renderView(f),f);
f.boostBlocked=true;
f.step(.05,{...neutral,boost:true,speedPreset:'boost'},false);
assert.equal(f.boosting,false);
assert.equal(InputController.powerLabel(f,null,{boost:true}),'CRUISE');
f.resetRoll();
assert.equal(renderView(f),f);
f.setConfig(resolveAircraft('prop').cfg);
assert.equal(f.dynamics,null);
console.log('Trim, clock, handback, boost and aircraft swap passed.');
