import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindSwell, seaExposure, swellState } from '../lib/fly/ocean-swell.js';
import { WaterGrid, GRID_SIZE as N, WATER_STEP as dt } from '../lib/fly/water-grid.js';
import { advanceOcean, sampleOcean, oceanUniforms, waterShelter } from '../lib/fly/ocean-waves.js';
import { WaterSpray, SPRAY_POINTS } from '../lib/fly/water-spray.js';

const allWet=()=>true;
const heightSum=a=>a.reduce((s,v)=>s+v,0);
const rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
const read=(g,x,z)=>{const out={height:0,dx:0,dz:0,velocity:0};g.sample(x,z,out);return out;};
const grid=new WaterGrid();
grid.move(0,0,1.25,1,allWet);
grid.strike({x:0,z:0,length:24,heading:.3,speed:170});
assert.ok(Math.abs(heightSum(grid.height))<1e-5);
assert.ok(read(grid,0,0).height<-.4);
const before=rms(grid.height);
assert.equal(read(grid,16,0).height,0);
for(let i=0;i<120;i++)grid.step();
assert.ok(Math.abs(read(grid,16,0).height)>.0001,'impact travels beyond the initial footprint');
assert.ok(rms(grid.height)<before);
const value=read(grid,5,0);
grid.move(10,-10,1.25,1,allWet);
assert.deepEqual(read(grid,5,0),value);
for(let i=0;i<600;i++)grid.step();
assert.ok(rms(grid.height)<before*.04,'wave energy dissipates');
grid.move(500,500,1.25,1,allWet);
assert.equal(rms(grid.height),0);
grid.move(0,0,1.25,1,(x)=>x<0);
grid.strike({x:-2,z:0,length:15,heading:0,speed:180});
for(let i=0;i<45;i++)grid.step();
for(let i=0;i<grid.height.length;i++)if(!grid.wet[i])assert.equal(Math.abs(grid.height[i]),0);
console.log('PASS volume-balanced impact, free propagation, damping, moving window, dry boundary');

function pass(hz,turn=0,speed=180) {
  const g=new WaterGrid();
  const head={x:0,z:0,width:5,span:12,arm:6,tilt:0,load:206000,left:20,right:20,clearance:5,breaking:1};
  const wake={head,wet:true,time:0,scale:1,level:0};
  const runtime={waterAt:allWet,waterDelta:1/hz,origin:{anchor:{x:0,z:0}},
    waterSurfaceAt(x,z,out){out.height=0;out.velocity=0;return out;},
    flight:{speed,agl:5,cfg:{lengthM:18}}};
  const spray=new WaterSpray();
  const pos=new Float32Array(SPRAY_POINTS*3),col=new Float32Array(SPRAY_POINTS*4).fill(1);
  let packedX,packedZ;
  for(let i=0;i<=hz*2;i++) {
    const t=i/hz;
    wake.time=t;
    head.x=turn?speed*(1-Math.cos(turn*t))/turn:0;
    head.z=turn?-speed*Math.sin(turn*t)/turn:-t*speed;
    if(g.update(runtime,wake,1,true)){packedX=g.x; packedZ=g.z;}
    assert.ok(packedX===g.x && packedZ===g.z,'move and upload share a frame');
    spray.update(runtime,wake,pos,col,true);
  }
  assert.ok(rms(g.height)>1e-6);
  const count=spray.update(runtime,wake,pos,col,true);
  assert.ok(count>0 && count<=SPRAY_POINTS && pos.every(Number.isFinite));
  const x=pos[0];
  runtime.origin.anchor.x+=256;
  spray.update(runtime,wake,pos,col,true);
  assert.ok(Math.abs(x-pos[0]-256)<.001,'spray remains at its launch point');
  runtime.waterDelta=0;
  const snapshot=g.height.slice();
  g.update(runtime,wake,1,true);
  assert.deepEqual(g.height,snapshot);
  const heights=[];
  for(let z=-14;z<=14;z++)for(let x=-14;x<=14;x++)
    heights.push(read(g,head.x+x*1.25,head.z+z*1.25).height);
  g.update(runtime,wake,1,false);
  assert.ok(!g.active);
  return {heights,peak:Math.max(...heights)};
}
for(const turn of [0,9*9.81/180]){
  const reference=pass(60,turn);
  for(const hz of [20,30,120,144]){
    const result=pass(hz,turn);
    assert.ok(Math.abs(result.peak-reference.peak)<.0002);
    assert.ok(rms(result.heights.map((v,i)=>v-reference.heights[i]))<.0001);
  }
}
pass(60,0,750);
console.log('PASS 20/30/60/120/144 Hz pressure response, fixed steps, boost, spray, pause, tier release');

for (const speed of [2,5,10,15]) {
  const wind={x:1,y:0,z:speed};
  advanceOcean(dt,wind);
  const out={},wrapped={};
  let variance=0;
  for(let i=0;i<8192;i++){
    const x=(i*109.348)%4096,z=(i*27.824)%4096;
    sampleOcean(x,z,out);
    variance+=out.dx**2+out.dz**2;
    if(i%256===0) {
      sampleOcean(x+4096,z-4096,wrapped);
      for(const k in out)assert.ok(Math.abs(out[k]-wrapped[k])<1e-9);
    }
  }
  const expected=(.003+.00512*speed)*(.022+.05);
  assert.ok(Math.abs(variance/8192/expected-1)<.1);
  const a=sampleOcean(52,108,{});
  advanceOcean(.00001,wind);
  const b=sampleOcean(52,108,{});
  assert.ok(Math.abs((b.height-a.height)/.00001-a.velocity)<.0001);
  const phase=oceanUniforms.uWavePhase0.value.clone();
  advanceOcean(0,{x:0,y:1,z:speed});
  assert.ok(phase.equals(oceanUniforms.uWavePhase0.value));
}
console.log('PASS 4096 m periodic surface, directional energy at four wind speeds, phase and vertical velocity');

const wind={x:1,y:0,z:5};
const sheltered=waterShelter(0,0,1,wind,x=>x>-600,0);
assert.ok(sheltered>.7);
assert.equal(waterShelter(0,0,1,wind,x=>x===0?true:null,sheltered),sheltered);
assert.equal(waterShelter(0,0,1,wind,allWet,sheltered),0);
advanceOcean(dt,wind);
const open=oceanUniforms.uWaveAmplitude0.value.clone();
for(let n=0;n<600;n++)advanceOcean(dt,wind,sheltered);
assert.ok(Math.abs(oceanUniforms.uWaveAmplitude0.value.x)<Math.abs(open.x)*.4);
const held=sampleOcean(32,19,{});
advanceOcean(0,wind,sheltered);
assert.deepEqual(held,sampleOcean(32,19,{}));
console.log('PASS mapped shelter, unknown coverage, wave attenuation and frozen phase');

// Broad enclosed water can still have a long upwind reach. Only a
// sufficiently open horizon admits swell from the ocean.
const harbour=(x,z)=>Math.hypot(x,z)<7400 || (x>0 && Math.abs(z)<800);
const coast=(x,z)=>x<1000;
assert.equal(seaExposure(0,0,1,harbour,1),0);
assert.equal(seaExposure(0,0,1,coast,0),1);
assert.equal(seaExposure(0,0,1.42,x=>x>400?null:true,.24),1,'seven known open rays settle the answer');
assert.equal(seaExposure(0,0,1.42,(x,z)=>Math.hypot(x,z)>400?null:true,.24),.24);
const fields=readFileSync(new URL('../public/materials/water/wave-fields-v1.rgba',import.meta.url));
bindSwell(fields);
oceanUniforms.uWaveBands.value.z=1;
for(let i=0;i<1500;i++)advanceOcean(dt,wind,0);
const offshore=sampleOcean(214,62,{});
const repeat=sampleOcean(214+4096,62-4096,{});
for(const k in offshore)assert.ok(Math.abs(offshore[k]-repeat[k])<1e-8);
assert.ok(Math.abs(offshore.currentX-.1)<.001 && Math.abs(offshore.currentZ)<.001);
advanceOcean(.00001,wind,0);
assert.ok(Math.abs((sampleOcean(214,62,{}).height-offshore.height)/.00001-offshore.velocity)<.002);
function waveHeight() {
  const sample={};
  let sum=0;
  for(let n=0;n<4096;n++)sum+=sampleOcean(n*73.064,n*11.971,sample).height**2;
  return 4*Math.sqrt(sum/4096);
}
const openHeight=waveHeight();
const frozen=sampleOcean(22,105,{});
advanceOcean(0,wind,0);
assert.deepEqual(sampleOcean(22,105,{}),frozen);
const enclosed=seaExposure(0,0,1,harbour,1);
for(let i=0;i<1200;i++)advanceOcean(dt,wind,.9,enclosed);
const shelteredHeight=waveHeight();
console.log('Offshore and sheltered significant heights (m)',openHeight,shelteredHeight);
assert.ok(openHeight>1.1 && openHeight<2.1 && shelteredHeight<.25);
assert.ok(swellState.x<.03);
console.log('PASS moving Blender swell, exposed and sheltered water, drift, wrap and vertical velocity');
