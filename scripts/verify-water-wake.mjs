// Node regression for low flight, independent of imagery, GPU and wall time.
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./_node-resolve.mjs',import.meta.url);
const { WaterGrid, GRID_SIZE } = await import('../lib/fly/water-grid.js');
const { WaterWake, waterSource } = await import('../lib/fly/water-wake.js');
const { washUniforms, WASH_SAMPLES } = await import('../lib/fly/water-wake-shader.js');
const { registerCameraModel } = await import('../lib/fly/camera-framing.js');
const { FlightModel } = await import('../lib/fly/flight-model.js');
const { resolveAircraft } = await import('../lib/fly/player-aircraft.js');
const { advanceSea, updateSeaState, COASTAL_WATER_UNIFORMS:u, foamCapThreshold, whitecapCoverage } =
  await import('../lib/fly/coastal-water.js');
const { Vector4 } = await import('three');

const spans={f35:10.7,c17:51.7,glider:19.2,prop:11.8};
function aircraft(id) {
  const f = new FlightModel(resolveAircraft(id).cfg);
  registerCameraModel(f,{width:spans[id]});
  f.pos.y=f.agl=10;
  return f;
}
function sample(id,speed,h,bank=0,load=1) {
  const f=aircraft(id);
  f.speed=speed; f.bank=bank; f.dynamics={active:true,load};
  return waterSource({},f,f,spans[id],h,1.225);
}
const wind=(v,h)=>sample('f35',v,h).left;
const cruise=wind(200,10);
assert.ok(sample('c17',68,10).left>2*cruise);
assert.ok(wind(65,10)>=.6*cruise && wind(545,10)>2*cruise);
assert.ok(wind(200,5)>4*wind(200,20));
assert.equal(sample('glider',38,5).left,0);
assert.equal(sample('prop',95,1).breaking,0);
assert.equal(sample('f35',545,10).breaking,1);
for (const angle of [60,70,80]) {
  const turn=sample('f35',150,12,angle*Math.PI/180,5);
  assert.ok(turn.width>=.35*spans.f35 && turn.band>=4.8 && turn.right>turn.left && turn.breaking>0);
}
for(const id of Object.keys(spans)){
  let previous=Infinity;
  for(let h=0;h<=70;h++){
    const w=sample(id,180,h);
    assert.ok(w.left<=previous && w.left<=30 && w.left>=0);
    previous=w.left;
  }
  assert.equal(previous,0);
}
const bank=sample('f35',200,10,Math.PI/4),reverse=sample('f35',200,10,-Math.PI/4);
assert.ok(bank.right>bank.left);
assert.equal(bank.right,reverse.left);
assert.equal(bank.left,reverse.right);
assert.ok(sample('f35',200,10,0,4).left>cruise);
assert.equal(wind(0,1),0);
console.log('PASS load, clearance, bank, engine wash and aircraft size',{cruise,slow:wind(65,10),boost:wind(545,10),heavy:sample('c17',68,10).left});

// Hold altitude and sample a point fixed to the water after passage.
// Depth falls with transit time even when the faster jet stirs more spray.
function section(clearance,speed,bank=0,hz=60,id='f35') {
  const grid=new WaterGrid();
  const head=sample(id,speed,clearance,bank,1/Math.cos(bank));
  const runtime={waterAt:()=>true,waterDelta:1/hz};
  const wake={head,wet:true,time:0};
  head.x=0;
  for(let i=0;i<=hz*2;i++) {
    wake.time=i/hz;
    head.z=-speed*wake.time;
    grid.update(runtime,wake,1,true);
  }
  function depth(x,t=.4) {
    const out={height:0,dx:0,dz:0,velocity:0};
    grid.sample(x,head.z+speed*t,out);
    return -out.height*1000;
  }
  const image={width:GRID_SIZE,data:new Uint8Array(GRID_SIZE*GRID_SIZE*4)};
  grid.pack(image,0);
  const mid=Math.round(-grid.x/grid.scale);
  const aft=Math.round((head.z+.4*speed-grid.z)/grid.scale);
  if(aft<GRID_SIZE-1) {
    const n=(aft*GRID_SIZE+mid)*4;
    const level=image.data[n+2]*256+image.data[n+3]-32768;
    assert.ok(Math.abs(level/32767*1000+depth(0))<.016,'preserve signed millimetres in the GPU atlas');
  }
  return {depth,load:head.load};
}
const near=section(2,200),normal=section(6,200),high=section(25,200);
assert.ok(Math.abs(near.depth(0)/5.6-1)<.15 && Math.abs(normal.depth(0)/2.2-1)<.15);
assert.ok(high.depth(0)>0 && high.depth(0)<.5);
for(const [h,pass] of [[2,near],[6,normal]]) {
  assert.ok(pass.depth(-7.5)<0 && pass.depth(7.5)<0,'displaced water rises on both sides');
  const slow=section(h,65),fast=section(h,545);
  assert.ok(Math.abs(slow.depth(0)/pass.depth(0)-200/65)<.3);
  assert.ok(Math.abs(fast.depth(0,.1)/pass.depth(0,.1)-200/545)<.06);
}
// A single connected trough must extend across the inner wing. The
// original two- and three-source approximations left raised islands.
const cargo=section(8,90,0,60,'c17');
for(const [pass,dx] of [[near,1.25],[cargo,4]]){
  const peak=pass.depth(0);
  for(let i=0;i<=6;i++){
    const d=pass.depth(dx*i);
    assert.ok(Math.abs(d-pass.depth(-dx*i))<.02,'symmetric section in level flight');
    if(i<4)assert.ok(d>peak*.3 && d<peak*1.1,'continuous depression under span');
    if(i===6)assert.ok(d<0,'outer rim rises');
  }
}
assert.ok(near.depth(2.5)>3.5 && near.depth(2.5)<5.7);
assert.ok(cargo.depth(8)>4 && cargo.depth(8)<9);
function pierPass(offset) {
  const grid=new WaterGrid(),head=sample('c17',90,8);
  const runtime={waterAt:(x,z)=>x<offset || x>=offset+12 || z< -100 || z> -40,waterDelta:1/60};
  const wake={head,wet:true,time:0};
  head.x=0;
  let trough=0;
  for(let i=0;i<=120;i++) {
    wake.time=i/60;
    head.z=-90*wake.time;
    grid.update(runtime,wake,1,true);
    for(let j=0;j<GRID_SIZE;j++){
      const z=grid.z+j*grid.scale;
      if(z> -35 || z< -110)continue;
      for(let k=0;k<GRID_SIZE;k++){
        const n=j*GRID_SIZE+k;
        if(!grid.wet[n])assert.ok(grid.height[n]===0 && grid.phi[n]===0);
        trough=Math.max(trough,-grid.height[n]);
      }
    }
  }
  return trough;
}
const free=pierPass(Infinity),pier=pierPass(10);
assert.ok(free>0 && pier>0 && pier<free*1.25,'a dry wall must not pull a false trough beside a pier');
console.log('PASS no flux through the pier, deepest water in metres',{free,pier});
for(const sign of [-1,1]){
  const turn=section(6,200,sign*Math.PI/4);
  assert.equal(turn.load,normal.load);
  assert.ok(turn.depth(sign*2.5)>normal.depth(0)*1.45);
  assert.ok(turn.depth(sign*2.5)>turn.depth(0) && turn.depth(sign*2.5)>turn.depth(-sign*2.5));
}
for(const hz of [30,120,144])assert.ok(Math.abs(section(6,200,0,hz).depth(0)/normal.depth(0)-1)<.02);
console.log('PASS centre trough, displaced rims, signed atlas height, speed, vertical load and bank',
  [near,normal,high].map(p=>p.depth(0).toFixed(3)+' mm'));

function fixture(hz,id='f35') {
  const uniforms=washUniforms();
  const wake=new WaterWake(uniforms,WASH_SAMPLES);
  const f=aircraft(id);
  const runtime={flight:f,origin:{anchor:{x:1e7,z:-8e6}},waterDelta:1/hz,waterLevel:0,crash:{state:'idle'}};
  const state={qualityTier:'high',screen:'flight',mapStyle:'satellite',warpEpoch:0,crashEpoch:0};
  const tick=(wet=true)=>wake.update(runtime,state,wet,1.3);
  return {f,runtime,state,uniforms,wake,tick};
}
const rates=[20,30,60,120,144];
const neutral={turn:0,roll:0,pitch:0,speedPreset:'cruise'};
for(const id of ['f35','prop','c17']) for(const hz of rates){
  const {f,tick}=fixture(hz,id), control=aircraft(id);
  for(let i=0;i<hz*60;i++){
    control.step(1/hz,neutral,false);
    f.step(1/hz,neutral,false);
    tick();
    assert.ok(f.pos.equals(control.pos) && f.speed===control.speed && f.bank===control.bank &&
      f.pitch===control.pitch && f.heading===control.heading);
  }
}
console.log('PASS unchanged flight over 60 s at 20/30/60/120/144 Hz for F-35, prop and C-17');

// A 9 g arc at 180 m/s. The fixed stations should not follow the current heading.
for(const hz of rates){
  const {f,runtime,state,uniforms,wake,tick}=fixture(hz);
  const rate=9*9.81/180,r=180/rate*1.3;
  const x=t=>1e7+r*(1-Math.cos(rate*t)),z=t=>-8e6-r*Math.sin(rate*t);
  f.speed=180;
  for(let i=0;i<=hz*3;i++){
    f.pos.set(x(i/hz),10,z(i/hz));
    tick();
  }
  assert.equal(wake.count,8);
  for(let i=0;i<8;i++){
    const p=wake.points[i];
    const t=3-i*.25;
    assert.ok(Math.hypot(p.x-x(t),p.z-z(t))<.5);
    assert.ok(Math.abs(p.left-wind(180,10))<.05*wind(180,10));
    if(i>0){
      const prev=wake.points[i-1];
      assert.ok(Math.hypot((p.x+prev.x)*.5-x(t+.125),(p.z+prev.z)*.5-z(t+.125))/1.3<1);
    }
  }
  const power=uniforms.uWashPower3.value.clone();
  const origin=uniforms.uWashBounds.value.clone();
  runtime.waterDelta=0;
  runtime.origin.anchor.x+=4000;
  for(let i=0;i<10*hz;i++) tick();
  assert.ok(power.equals(uniforms.uWashPower3.value));
  assert.ok(Math.abs(uniforms.uWashBounds.value.x-origin.x+4000)<.01);
  runtime.waterDelta=1/hz;
  f.pos.x+=2000;
  assert.ok(!tick(false));
  tick(); state.warpEpoch++;
  assert.ok(!tick(false));
  tick(); state.crashEpoch++;
  assert.ok(!tick(false));
}
console.log('PASS curved track, cadence, held time, floating origin, jump, warp and respawn');

{
  const {f,runtime,state,uniforms,wake,tick}=fixture(60);
  f.operations={phase:'approach',grounded:false,lowSpeed:true};
  for(let i=0;i<60;i++){f.pos.z-=3;tick();}
  assert.ok(uniforms.uWashPower0.value.x>0);
  for(let i=0;i<8;i++){f.pos.z-=3;tick(null);}
  assert.ok(wake.count>0);
  f.pos.z-=60;
  tick();
  assert.equal(wake.points[0].left+wake.points[1].left,0);
  f.operations.grounded=true;
  for(let i=0;i<150;i++) tick();
  assert.equal(uniforms.uWashBounds.value.w,0);
  f.operations.grounded=false;
  f.pos.y=70; f.agl=70;
  assert.equal(tick(),false);
  runtime.waterStrike={epoch:0,x:0,z:0,heading:0,length:20,speed:180};
  runtime.crash={state:'tumbling',kind:'water',t:.25};
  assert.ok(tick());
  assert.ok(uniforms.uWashImpact.value.w>0);
  state.crashEpoch++; runtime.crash.state='recovering';
  assert.ok(!tick());
  assert.equal(uniforms.uWashImpact.value.w,0);
}
console.log('PASS coastal approach, dry gap, unknown mask, grounded, high flight and water strike');
for(let phase=0;phase<15;phase++){
  const {f,runtime,wake,tick}=fixture(60);
  f.pos.y=60; f.groundElev=50; runtime.waterLevel=undefined;
  tick(false);
  assert.equal(tick(),false);
  assert.equal(tick(),false);
  runtime.waterLevel=0;
  for(let i=0;i<60;i++) assert.equal(tick(),false);
  f.pos.y=10;
  for(let i=0;i<130+phase;i++){f.pos.z-=4;tick();}
  const peak=wake.head.left;
  for(let i=0;i<8;i++){f.pos.z-=4;tick(i%2===1?true:null);}
  assert.ok(wake.points[3].left>.9*peak,'shoreline flicker must not flush the trail');
  for(let i=0;i<50;i++){f.pos.z-=4;tick(false);}
  assert.ok(wake.count>1 && wake.points[1].left>.9*peak,'retain the last full wet station after 150 m');
  assert.equal(wake.points[0].left,0);
  assert.equal(Math.abs(wake.points[1].z-wake.points[0].z),4);
}
console.log('PASS fresh wet elevation after a cliff and trail retention at all 15 stop phases');
const sea={uSeaTime:{value:0},uSeaState:u.uSeaState,uSeaDriftB:{value:new Vector4(0,0,0,0)}};
advanceSea(.05,sea);
const phase=sea.uSeaDriftB.value.clone();
updateSeaState({windX:-8,windZ:3});
advanceSea(0,sea);
assert.ok(phase.equals(sea.uSeaDriftB.value));
advanceSea(.05,sea);
assert.ok(!phase.equals(sea.uSeaDriftB.value));
for(const [speed,threshold] of [[0,5.114182075],[4,3.23550554],[8,2.45841022],[16,1.42646253],[26,.29458433]])
  assert.ok(Math.abs(foamCapThreshold(whitecapCoverage(speed))-threshold)<1e-6);
console.log('PASS continuous wind phase and original whitecap calibration');
