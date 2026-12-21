import assert from 'node:assert/strict';
import { register } from 'node:module';
import { PerspectiveCamera, Quaternion } from 'three';

register('./_node-resolve.mjs', import.meta.url);
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { registerCameraModel } = await import('../lib/fly/camera-framing.js');
const { ChaseCamera } = await import('../lib/fly/chase-camera.js');
const { createCameraDirector } = await import('../lib/fly/camera-director.js');
const { cameraOwner } = await import('../lib/fly/camera-mode.js');
const { CrashSystem } = await import('../lib/fly/crash-system.js');
const { InputController } = await import('../lib/fly/input-controller.js');
const { PLAYER_AIRCRAFT, resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { useFlyStore } = await import('../stores/fly-store.js');
const { airflow, boostResponse } = await import('../lib/fly/scenic-motion.js');
const { reheatLevel } = await import('../lib/fly/flight-character.js');
const { skyTrailWind, livingContrailStrength } = await import('../lib/fly/sky-trails.js');
const { WakeBatch, WakeHistory } = await import('../lib/fly/aircraft-wake.js');
const { SKY_VIEW } = await import('../lib/fly/observation-config.js');
const { SkyTrails } = await import('../lib/fly/fleet-trails.js');
useFlyStore.setState({ mapStyle:'satellite', visuals:'enhanced', screen:'flight', chaseFraming:'world' });
const fighters = ['fighter','military','warbird-jet','warbird-prop','f35'];
const neutral = { turn:0, pitch:0, roll:0, speedPreset:'cruise' };
const make = id => {
  const f = new FlightModel(resolveAircraft(id).cfg);
  f.pos.y = 5000;
  return f;
};
function run(f, hz, seconds, cmd = neutral) {
  for (let i=0; i<hz*seconds; i++) f.step(1/hz, cmd, false);
}

assert.equal(PLAYER_AIRCRAFT.length,13);
for (const {id} of PLAYER_AIRCRAFT) {
  const director = createCameraDirector();
  const state = {screen:'flight',cameraMode:'chase',aircraftId:id,f35PilotSeat:false};
  director.arrival();
  assert.equal(cameraOwner({director},state),'director');
  state.f35PilotSeat=true;
  assert.equal(cameraOwner({director},state),'pilot');
  state.f35PilotSeat=false;
  assert.equal(cameraOwner({director},state),'chase');
  const aerobatic = fighters.includes(id);
  for (const hz of [20,30,60,120,144]) {
    const f = make(id);
    assert.equal(!!f.dynamics, aerobatic);
    f.pos.y = 2500;
    run(f,hz,1,{...neutral,turn:1});
    assert.ok(f.bank > 0 && f.heading > 0);
    run(f,hz,1,{...neutral,turn:-1});
    assert.ok(f.bank < 0);
    run(f,hz,2,{...neutral,boost:true});
    assert.equal(f.boosting,!f.cfg.unpowered);
    run(f,hz,3);
    assert.ok(!f.boosting && Number.isFinite(f.speed));
    if (!aerobatic) {
      run(f,hz,6,{...neutral,pitch:1,roll:1});
      assert.ok(Math.abs(f.bank)<.2 && f.pitch<Math.PI/2);
      continue;
    }
    const loop = make(id), camera = new PerspectiveCamera(60,16/9,.1,100000);
    const size = { length:loop.cfg.lengthM, width:loop.cfg.lengthM*.7, height:loop.cfg.lengthM*.22 };
    const release = registerCameraModel(loop,size);
    const chase = new ChaseCamera(), previous = new Quaternion(), view = new Quaternion();
    let up=false, inverted=false, down=false, complete=false, peak=0, minSpeed=loop.speed;
    for (let i=0; i<hz*24; i++) {
      loop.step(1/hz,{...neutral,pitch:1},false);
      const d = loop.dynamics;
      assert.ok(!d.stalled && previous.angleTo(d.orientation)<.15, id+' pose continuity');
      previous.copy(d.orientation);
      chase.update(1/hz,d.view,camera,{ active:false, dx:0, dy:0 },1);
      if (!i) assert.equal(chase.modelSize,size, 'interpolated camera retains aircraft framing');
      if (i) assert.ok(view.angleTo(camera.quaternion)<.28,id+' camera continuity');
      view.copy(camera.quaternion);
      peak=Math.max(peak,loop.pos.y);
      minSpeed=Math.min(minSpeed,loop.speed);
      if (loop.pitch>1.54) up=true;
      if (up && Math.cos(loop.bank)<-.99) inverted=true;
      if (inverted && loop.pitch < -1.54) down=true;
      if (down && loop.pitch>=0) { complete=true; break; }
    }
    release();
    assert.ok(complete && minSpeed < loop.cfg.speeds.cruise && loop.speed>minSpeed && peak>5200, id+' cruise loop');
    const hold = make(id);
    for (let i=0;i<hz*4 && Math.abs(hold.bank)<3.05;i++) hold.step(1/hz,{...neutral,roll:1},false);
    run(hold,hz,60);
    assert.ok(Math.cos(hold.bank)<-.9999 && Math.abs(hold.pos.y-5000)<.01,id+' inverted hold');
    hold.step(1/hz,{...neutral,recover:true},false);
    run(hold,hz,5);
    assert.ok(!hold.dynamics.recovering && Math.abs(hold.bank)<.01 && hold.pos.y>=4999.99);
    const slow = make(id);
    slow.speed = slow.cfg.speeds.slow;
    run(slow,hz,2,{...neutral,speedPreset:'slow'});
    assert.ok(!slow.dynamics.stalled);
    run(slow,hz,2,{...neutral,speedPreset:'slow',pitch:1});
    assert.ok(slow.dynamics.stalled && slow.pos.y<5000,id+' stall');
    run(slow,hz,5);
    assert.ok(!slow.dynamics.stalled && slow.speed>slow.cfg.speeds.slow);
    const hitch = make(id);
    hitch.step(.1,neutral,false);
    assert.ok(hitch.dynamics.clock.stats().dropped>0);
  }
  console.log('PASS',id, aerobatic ? 'five rates, loop, camera, 60 s inverted, recovery and stall' : 'five rates, normal envelope');
}

for (const id of fighters) for (const sign of [-1,1]) {
  const stick=new InputController(), keys=new InputController();
  stick.setTouchSteer(sign*Math.SQRT1_2,-Math.SQRT1_2,true);
  keys.keys.add(sign===1?'e':'q');
  keys.keys.add('s');
  const keyboard=make(id), touch=make(id), axial=make(id);
  run(keyboard,60,2,keys.read(true));
  run(touch,60,2,stick.read(true));
  run(axial,60,2,{...neutral,roll:sign});
  assert.ok(Math.abs(axial.pos.x)<.01);
  assert.ok(sign*keyboard.pos.x>15 && sign*touch.pos.x>5);
  assert.ok(keyboard.pos.y>5000 && touch.pos.y>5000);
  touch.step(.05,{...neutral,recover:true},false);
  assert.ok(touch.dynamics.recovering);
  touch.step(.05,{...neutral,turn:1},false);
  assert.ok(!touch.dynamics.recovering);
}

function descent(altitude) {
  const f=make('fighter'), crash=new CrashSystem();
  f.pitch=-.8;
  f.pos.y=altitude;
  crash.update(5,{enabled:false});
  const size={length:20,width:12,height:5};
  for(let i=0;i<360;i++){
    crash.beginStep(f,1,size);
    f.step(1/60,{...neutral,recover:i===0},false);
    const hit=crash.update(1/60,{enabled:true,flight:f,size,mercK:1,sampleGround:()=>0,satellite:true});
    if(hit) return hit.kind;
  }
  return null;
}
assert.equal(descent(600),null);
assert.equal(descent(40),'terrain');
console.log('PASS axial and barrel roll, keyboard and touch, interruptible recovery and late impact');

for (const id of fighters) {
  for (const inverted of [false,true]) {
    const f = make(id);
    for(let i=0;i<1200;i++){
      f.step(1/120,{...neutral,pitch:1},false);
      if(f.pitch>1.46 && (Math.cos(f.bank)<0)===inverted)break;
    }
    assert.ok(f.pitch>1.46 && (Math.cos(f.bank)<0)===inverted);
    f.step(1/60,{...neutral,recover:true},false);
    run(f,60,9);
    assert.ok(!f.dynamics.recovering && Math.abs(f.bank)<.01 && Math.abs(f.pitch)<.01,id+' vertical recovery');
  }
  const f=make(id), crash=new CrashSystem(), size={length:20,width:12,height:5};
  f.bank=Math.PI;
  f.pos.y=50;
  crash.update(5,{enabled:false});
  crash.beginStep(f,1,size);
  f.step(1/30,{...neutral,recover:true},false);
  const wing=crash.from[3];
  const column={x:wing.x,z:f.pos.z*.5,r:.45,topY:52,bottomY:0};
  const hit=crash.update(1/30,{enabled:true,flight:f,size,mercK:1,satellite:true,
    sampleGround:()=>0,satBuildings:{queryColumns:()=>[column]}});
  assert.equal(hit?.kind,'building',id+' outer wing must collide during Recover');
}
console.log('PASS five fighters, interrupted verticals and swept wing collisions during recovery');

const impulses = new Map();
for (const {id} of PLAYER_AIRCRAFT) {
  const peaks=[];
  for (const hz of [30,60,144]) {
    const f=make(id), rig=new ChaseCamera(), camera=new PerspectiveCamera(60,1.6,.1,100000);
    f.pos.y=2500;
    const frame=(boost,held=false)=>{
      if(!held)f.step(1/hz,{...neutral,boost},false);
      rig.update(1/hz,f.dynamics?.view??f,camera,{active:false},1,null,held);
    };
    for(let i=0;i<hz;i++)frame(false);
    assert.equal(airflow(f.cfg.speeds.cruise,f.cfg.speeds),.56);
    let peak=0;
    for(let i=0;i<2*hz;i++){frame(true);peak=Math.max(peak,rig._punchDeg);}
    assert.ok(f.cfg.unpowered ? peak===0 : peak>1 && peak<=4,id+' boost peak '+peak);
    assert.ok(rig._punchDeg<.02,id+' pulse settles under sustained boost');
    frame(true,true);
    frame(true);
    assert.equal(rig._punchDeg,0);
    f.boostBlocked=true;
    for(let i=0;i<hz;i++)frame(true);
    assert.equal(rig._punchDeg,0);
    assert.equal(reheatLevel(f.engineSpool,f.boosting),0);
    peaks.push(peak);
  }
  assert.ok(Math.max(...peaks)-Math.min(...peaks)<.45,id+' frame-rate spread '+peaks);
  impulses.set(id,peaks[1]);
}
assert.ok(impulses.get('f35')>impulses.get('c17'));
assert.ok(impulses.get('fighter')>impulses.get('cargo'));
const blocked={wasPowered:false,surge:-.4};
assert.equal(boostResponse(blocked,{boosting:true},.05,true,.5),0);
assert.equal(reheatLevel(.71,true),0);
assert.equal(reheatLevel(1,true),1);
console.log('PASS all 13 cruise baselines, acceleration, release, hold and charge cut at 30/60/144 Hz');

const weather={tempC:15,windZ:5}, wind=skyTrailWind(weather,1.3,{});
const near=new WakeHistory(), ribbon=new WakeBatch(1), sky=new SkyTrails({maxTrails:1,points:64,flight:true});
const density=livingContrailStrength(9000,180,false,weather);
assert.ok(density>.5);
assert.equal(livingContrailStrength(16,180,false,weather),0);
for(let i=0;i<=10;i++){
  const p={x:i*234,y:9000,z:0};
  near.record(p.x,p.y,p.z,i,density,0,wind.x,wind.z);
  sky.feed('test',p,{x:234,y:0,z:0},density,i,wind,{engine:2,life:90});
}
ribbon.begin(new PerspectiveCamera());
ribbon.add(near,10,{x:0,z:0});
assert.ok(Math.abs(ribbon.centers[0].z/1.3-50*SKY_VIEW.windK)<1e-5);
assert.ok(Math.abs(sky.data[11]*10-ribbon.centers[0].z)<1e-4);
near.shift(0,0,400);
ribbon.begin(new PerspectiveCamera());
ribbon.add(near,10,{x:0,z:0});
assert.ok(Math.abs(ribbon.centers[0].z-400-50*SKY_VIEW.windK*1.3)<1e-5);
sky.feed('test',{x:8000,y:9000,z:0},{x:234,y:0,z:0},density,18,wind);
sky.end(18);
const last=sky.slots[0].head-1;
assert.ok(!sky.index.array.includes(last*2),'no triangle should bridge the missing eight seconds');
sky.feed('test',{x:8702,y:9000,z:0},{x:234,y:0,z:0},density,20.5,wind);
sky.end(20.5);
assert.ok(sky.index.array.includes(last*2),'new samples must still connect after the gap');
sky.dispose();
ribbon.dispose();
console.log('PASS 9,000 m wake drift at 5 m/s surface crosswind and no persistent harbour plume');
