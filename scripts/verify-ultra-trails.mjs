// Run two independent instances of the actual SpotTracers callback without
// React or a GPU. Compare the exact prefix on every frame eligible to draw.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { compileFunction } from 'node:vm';
import { PerspectiveCamera, Vector2, Vector3 } from 'three';
register('./_node-resolve.mjs',import.meta.url);
const spot=await import('../lib/fly/tracer-spot.js');
const constants=await import('../lib/fly/fly-constants.js');
const {getBend}=await import('../lib/fly/toy-world/world-bend.js');
const {mercatorScale}=await import('../lib/fly/coords.js');
const {ribbonSideInto}=await import('../lib/fly/true-scale.js');
const {escortedHex,honestTrail}=await import('../lib/fly/encounter-feel.js');
const source=fs.readFileSync(new URL('../components/fly/TrafficTracers.jsx',import.meta.url),'utf8');
function section(first,last) {
  const i=source.indexOf(first), j=source.indexOf(last,i);
  assert.ok(i>=0&&j>i,'SpotTracers fixture needs updating');
  return source.slice(i,j);
}
const body=section('function displayAlphaFor','function headBrightFor')+
  section('const CAND =','return <primitive object={mesh}')+
  'return {mesh,pos,col,state}; } return SpotTracers;';
const controls={spotting:false,inspectHex:null};
const camera=new PerspectiveCamera(58,1.6,.5,300000);
const flight={latDeg:48},origin={anchor:new Vector3()};
const items=Array.from({length:160},(_,i)=>({
  hex:i.toString(16),rx:i*50,ry:6000+20*i,rz:-3000-i*130,opacity:1,scaleK:1,stale:0,
  fix1:{vE:133,vN:120,vUp:5,latRad:.8},
}));
const runtime={traffic:{items,tracks:new Map(items.map(t=>[t.hex,t]))},airportWatch:{},sun:{sinEl:.72,az:.3}};
function mount(on) {
  let tick;
  const env={...spot,Vector2,Vector3,...constants,mercatorScale,getBend,ribbonSideInto,escortedHex,honestTrail,
    FEEL_TRAILS:true,document:{hidden:false},useMemo:fn=>fn(),useEffect:()=>{},
    useFrame:fn=>{tick=fn;},useFlyStore:{getState:()=>controls},cinemaOn:()=>true,
    ultraLive:on,ultraActive:{trails:true},_camFwd:new Vector3(),_tan:new Vector3(),_view:new Vector3(),_side:new Vector3()};
  const component=compileFunction(body,Object.keys(env))(...Object.values(env));
  const buffers=component({runtime,flight,origin});
  const stats={trailFrames:0,trailSlots:0};
  const gl={getDrawingBufferSize:v=>v.set(2160,1350),__flyUltraCPU:{stats}};
  return {...buffers,stats,step:()=>tick({camera,gl},1/60)};
}
const a=mount(false), b=mount(true);
let compared=0;
for(let i=0;i<240;i++){
  // Include stale, revived, re-ranked and teleported tracks, dawn, origin
  // changes, inspection pins, and a visible/hidden/visible cycle.
  for(const [j,t] of items.entries()){
    t.rx+=32;t.rz-=44;
    if(i===90&&j%4===1)t.rx+=60000;
    t.stale=i>20&&i<64&&j%3===0?2:0;
    t.fix1.vE=t.fix1.vN=i>118&&i<153&&j%5===0?0:181;
  }
  camera.rotation.y=i*.005;
  runtime.sun.sinEl=.15-i*.0015;
  if(i===72)origin.anchor.set(7500,0,-3320);
  controls.spotting=(i>=98&&i<125)||i>=200;
  controls.inspectHex=i>=56&&i<68?'7':null;
  runtime.airportWatch.binocular=i>=103&&i<119;
  a.step();b.step();
  assert.equal(a.mesh.visible,b.mesh.visible);
  assert.deepEqual(a.mesh.geometry.drawRange,b.mesh.geometry.drawRange);
  if(a.mesh.visible){
    const n=a.pos.updateRanges[0].count/a.pos.itemSize;
    for(const attr of ['pos','col']){
      const x=a[attr],y=b[attr], bytes=n*x.itemSize*4;
      assert.deepEqual(x.updateRanges,[{start:0,count:n*x.itemSize}]);
      assert.deepEqual(x.updateRanges,y.updateRanges);
      assert.ok(bytes>0);
      assert.equal(Buffer.compare(Buffer.from(x.array.buffer,0,bytes),Buffer.from(y.array.buffer,0,bytes)),0);
    }
    compared++;
  }
}
assert.ok(b.stats.trailSlots>0&&b.stats.trailFrames===240-compared&&compared>0);
assert.deepEqual(a.state.recs,b.state.recs);
assert.deepEqual(a.state.gates,b.state.gates);
console.log('PASS  trail history, ranks, positions and color bytes on',compared,'visible frames after',b.stats.trailFrames,'hidden frames');
if(process.argv.includes('--bench')){
  // Separate CPU-only diagnostic. Use identical moving histories in both
  // arms, alternating first position to reduce JIT and ordering bias.
  controls.spotting=false;
  const times=[[],[]];
  const arms=[a,b];
  for(let i=0;i<1200;i++){
    for(const t of items){t.rx+=2;t.rz-=3;}
    for(const k of [i%2,1-(i%2)]){
      const begin=performance.now();
      arms[k].step();
      const elapsed=performance.now()-begin;
      if(i>=200)times[k].push(elapsed);
      assert.equal(arms[k].mesh.visible,false);
    }
  }
  assert.deepEqual(a.state.recs,b.state.recs);
  for(const [k,v] of times.entries()){
    v.sort((x,y)=>x-y);
    console.log(k?'candidate':'control',{samples:v.length,medianMs:+v[499].toFixed(4),p95Ms:+v[949].toFixed(4)});
  }
}
