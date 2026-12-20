import assert from 'node:assert/strict';
import { register } from 'node:module';
import { PerspectiveCamera, Quaternion } from 'three';

register('./_node-resolve.mjs', import.meta.url);
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { registerCameraModel } = await import('../lib/fly/camera-framing.js');
const { ChaseCamera } = await import('../lib/fly/chase-camera.js');
const { CrashSystem } = await import('../lib/fly/crash-system.js');
const { InputController } = await import('../lib/fly/input-controller.js');
const { PLAYER_AIRCRAFT, resolveAircraft } = await import('../lib/fly/player-aircraft.js');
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
