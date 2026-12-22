import assert from 'node:assert/strict';
import { register } from 'node:module';
import { PerspectiveCamera } from 'three';

register('./_node-resolve.mjs', import.meta.url);
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { ChaseCamera } = await import('../lib/fly/chase-camera.js');
const { registerCameraModel } = await import('../lib/fly/camera-framing.js');
const { useFlyStore } = await import('../stores/fly-store.js');
useFlyStore.setState({ mapStyle:'satellite', visuals:'enhanced', screen:'flight', chaseFraming:'world' });

const jets = ['fighter','military','warbird-jet','f35'];
const level = { turn:0, roll:0, pitch:0, speedPreset:'cruise' };
function plane(id, preset = 'cruise') {
  const f = new FlightModel(resolveAircraft(id).cfg);
  f.pos.y = 4500;
  f.speed = f.cfg.speeds[preset];
  return f;
}

for (const id of jets) {
  for (const pitch of [-1, 1]) for (const turn of [0, 1]) {
    let reference;
    for (const hz of [20, 30, 60, 120, 144]) {
      const f = plane(id, 'boost');
      const cmd = { ...level, speedPreset:'boost', pitch, turn };
      let peak = 0;
      for (let i=0; i<2*hz; i++) {
        f.step(1/hz,cmd,false);
        peak = Math.max(peak,f.dynamics.load);
      }
      assert.ok(peak <= 12.01, id+' peak '+peak+' g');
      if (!turn) assert.ok(peak > 8 && f.pitch*pitch > .2, id+' still responds at boost');
      reference ??= f;
      assert.ok(f.pos.distanceTo(reference.pos)<.001);
      assert.equal(f.dynamics.clock.stats().dropped,0);
    }
  }
  const climb = plane(id);
  climb.pitch = Math.PI/4;
  for (let i=0; i<600; i++) {
    const pitch = Math.max(0, Math.min(.2, .1 + Math.PI/4 - climb.pitch));
    climb.step(1/60,{ ...level, pitch },false);
  }
  assert.ok(climb.speed < .85*climb.cfg.speeds.cruise && !climb.dynamics.stalled, id+' pays for altitude');
  const loaded = plane(id);
  for(let i=0;i<1800;i++) {
    loaded.step(1/60,{ ...level, turn:1, pitch:1 },false);
    assert.ok(!loaded.dynamics.stalled, id+' sustained turn');
  }
}
console.log('PASS jet acceleration envelope, climb and sustained turns at cruise');

// The release path must be continuous even when the player changes camera
// control or starts an axial roll during a loaded turn.
function chase(id, hz, aspect, action) {
  const f = plane(id);
  const camera = new PerspectiveCamera(60,aspect,.1,100000), rig = new ChaseCamera();
  const length = f.cfg.lengthM;
  registerCameraModel(f,{length,width:.7*length,height:.22*length});
  const step = (cmd, orbit=false, held=false) => {
    if (!held) f.step(1/hz,cmd,false);
    const v = f.dynamics.view;
    rig.update(1/hz,v,camera,{active:orbit,dx:0,dy:0},1.32,null,held);
    camera.updateMatrixWorld();
    return v.pos.clone().project(camera);
  };
  let centre;
  for(let i=0;i<2*hz;i++) centre=step({ ...level, turn:1 });
  assert.ok(centre.x>.025 && centre.x<.08, id+' visible turn '+centre.x);
  const next=step({ ...level, roll:action==='roll'?1:0 },action==='orbit',action==='pause');
  assert.ok(Math.abs(next.x-centre.x)<.025, id+' abrupt '+action);
  for (let i=0;i<3*hz;i++) centre=step(level);
  assert.ok(Math.abs(centre.x)<.005, id+' recentred');
  rig.snap();
  assert.equal(rig._slide.lengthSq(),0);
}
for(const id of jets) for (const hz of [30,60,144]) {
  chase(id,hz,16/9,'roll');
  chase(id,hz,16/9,'pause');
  chase(id,hz,390/844,'orbit');
}
console.log('PASS landscape and portrait chase, orbit, roll, pause and reset');

const { FlightOperations } = await import('../lib/fly/flight-operations.js');
for (const runway of [false,true]) for (const hz of [30,60,144]) {
  globalThis.window = { location:{search:''}, __flyRunwayFlightOverride:{ enabled:runway } };
  const f = plane('f35'), ops = new FlightOperations();
  assert.ok(ops.begin(f,'f35','KCMH') && ops.lineUp(f) && ops.startTakeoff(f));
  const cmd = { ...level, throttle:1, pitch:.3 };
  let released = false;
  for (let i=0;i<90*hz;i++) {
    cmd.pitch = ops.grounded ? .7 : .3;
    const last = f.pos.clone(), vy=ops.vy;
    if (ops.advance(1/hz,f,cmd)) continue;
    f.step(1/hz,cmd,false);
    const dy = f.dynamics.view.pos.y-last.y;
    assert.ok(Math.abs(dy*hz-vy)<2,'runway handoff at '+hz+' Hz: '+vy+' to '+dy*hz);
    released = true;
    break;
  }
  assert.ok(released);
}
console.log('PASS continuous vertical travel on runway handoff');

// Compare the same flight through both rigs. A motion preference, close
// framing or a piston fighter must leave the jet-only offset out entirely.
for (const mode of ['reduced','close','piston']) {
  globalThis.window = { location:{search:''}, matchMedia:()=>({matches:mode==='reduced'}) };
  useFlyStore.setState({ chaseFraming: mode==='close'?'close':'world' });
  const f = plane(mode==='piston'?'warbird-prop':'f35');
  const current = new ChaseCamera();
  window.__flyJetChaseOverride = { enabled:false };
  const previous = new ChaseCamera();
  const a = new PerspectiveCamera(), b = new PerspectiveCamera();
  for (let i=0;i<120;i++) {
    f.step(1/60,{ ...level, turn:1, pitch:.3 },false);
    current.update(1/60,f.dynamics.view,a,{active:false},1);
    previous.update(1/60,f.dynamics.view,b,{active:false},1);
    assert.ok(a.position.equals(b.position) && a.quaternion.equals(b.quaternion),mode);
    assert.equal(a.fov,b.fov);
  }
}
globalThis.window = { location:{search:''}, __flyJetEnvelopeOverride:{enabled:false} };
const original = plane('f35','boost');
for (let i=0;i<60;i++) original.step(1/60,{...level, pitch:1, speedPreset:'boost'},false);
assert.ok(original.dynamics.load>25,'one-load envelope rollback');
console.log('PASS reduced motion, close camera, piston fighter and rollback');
