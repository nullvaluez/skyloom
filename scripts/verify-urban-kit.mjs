import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fitPlate, emitUrbanBody, emitEquipment } from '../lib/fly/toy-world/worker/sat-buildings/urban-kit.mjs';
import * as meshes from '../lib/fly/toy-world/worker/sat-buildings/urban-meshes.mjs';

register('./_node-resolve.mjs',import.meta.url);
const { buildSatBuildings } = await import('../lib/fly/toy-world/worker/sat-buildings/index.js');
const { createTileCtx, WORLD_PASS_OFF } = await import('../lib/fly/toy-world/worker/tile-ctx.js');
const { clutterTones } = await import('../lib/fly/toy-world/worker/sat-buildings/colour.js');

function rectangle(w,d,x=100,y=100) {
  return [[0,0],[w,0],[w,d],[0,d],[0,0]].map(([u,v]) => ({x:x+.8*u-.6*v,y:y+.6*u+.8*v}));
}
const item = outer => ({polys:[{outer,holes:[]}]});
const plate = fitPlate(item(rectangle(36,26)),4096,1);

test('Blender export and worker templates agree on all triangle budgets and bounds',()=>{
  const glb = readFileSync(new URL('../art/urban-kit/export/urban-kit.glb',import.meta.url));
  const doc = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(doc.animations?.length ?? 0,0);
  assert.equal(doc.meshes.length,9);
  let total=0;
  for (const {name,primitives} of doc.meshes) {
    const {points,faces}=meshes[name];
    const count=faces.reduce((n,f)=>n+f.length-3,0);
    assert.equal(primitives.reduce((n,p)=>n+doc.accessors[p.indices].count/3,0),count);
    assert.ok(count<=58);
    const world=points.map(([x,y,z])=>[x,z,-y]); // glTF Y up
    for (const [i,k] of [0,1,2].entries()) {
      const acc=primitives.map(p=>doc.accessors[p.attributes.POSITION]);
      for (const op of ['min','max']) {
        const expected = Math[op](...world.map(p=>p[i]));
        assert.ok(Math.abs(Math[op](...acc.map(a=>a[op][k]))-expected)<1e-4,name);
      }
    }
    assert.ok(primitives.every(p=>p.attributes.TEXCOORD_0 != null));
    total+=count;
  }
  assert.equal(total,238);
});

test('fit rotated plates only, with border, multipart and courtyard exclusions',()=>{
  assert.ok(Math.abs(plate.width-36)<1e-6 && Math.abs(plate.depth-26)<1e-6);
  const base=item(rectangle(30,18));
  const hole={...base.polys[0],holes:[rectangle(4,4)]};
  for(const invalid of [item(rectangle(30,18,0)), item(rectangle(22,2)), {polys:[hole]},
      {polys:[...base.polys,...base.polys]}, {...base,truthFragment:true}, {...base,elevated:true},
      item([{x:1,y:1},{x:20,y:1},{x:5,y:5},{x:1,y:20}])]) {
    assert.equal(fitPlate(invalid,4096,1),null);
  }
});

test('fitted shells keep the survey, base sink, height, and window-free equipment',()=>{
  const wall=[.5,.4,.3];
  const b={wallBase:wall,wallTop:wall,roofCol:wall,uPeriod:8,vPeriod:8,wallBottomY:-5,roofY:92};
  for(const family of [1,2,4]) {
    const mesh={idx:[]}, points=[];
    const push=(...args)=>points.push(args)-1;
    emitUrbanBody(mesh,push,plate,{family,seed:2},b);
    assert.equal(Math.min(...points.map(p=>p[2])),-5);
    assert.equal(Math.max(...points.map(p=>p[2])),92);
    for (const p of rectangle(36,26))
      assert.ok(points.some(([x,y,z])=>z===-5 && Math.hypot(x-p.x,y-p.y)<1e-6));
    assert.ok(points.some(p=>p.length===6));
    assert.ok(points.some(p=>p.length===4));
    for(const name of ['plant','cistern','lift']) {
      const start=points.length;
      emitEquipment(mesh,push,plate,92,name,clutterTones(),.93);
      for(const p of points.slice(start)){
        assert.equal(p.length,4);
        const [x,y,z]=p;
        const u=.8*(x-100)+.6*(y-100), v=.8*(y-100)-.6*(x-100);
        assert.ok(u>=5.39 && u<=30.61 && v>=3.89 && v<=22.11 && z>=92 && z<=98.075);
      }
    }
    assert.ok(mesh.idx.every(i=>i>=0&&i<points.length));
  }
});

function tile(sceneryForms,packed=true) {
  const types = [['glass',94],['brick',74],['apartments',32],['house',8],['warehouse',12],['commercial',20],['office',156]];
  const building={extent:2048,length:350,feature(i){
    const [building,h]=types[i%types.length];
    const small=building==='house';
    const ring=rectangle(small?16:38,small?10:24,50+(i%20)*80,40+Math.floor(i/20)*80);
    return {id:i+1,type:3,properties:{building,height:h},loadGeometry:()=>[ring]};
  }};
  const options={worldPass:{...WORLD_PASS_OFF,any:true,arrival:{on:packed,workerPrep:packed,drapeCap:true,worker:{quantize:true}}}};
  const frame={visuals:true,sceneryForms,showcaseEarth:true,k:1,tileSpan:2048,cx:1024,cz:1024,mercX0:0,mercYTop:0,t0:performance.now()};
  return buildSatBuildings(createTileCtx({layers:{building}},frame,{options,z:14,x:8192,y:8192,detail:'sat-buildings'})).satBuilding;
}
test('worker packs every asset in one deterministic chunk with no increase in mixed-tile triangles',()=>{
  const control=tile(false), next=tile(true), repeat=tile(true), raw=tile(true,false);
  assert.equal(control.meta.urbanKit,undefined);
  assert.equal(next.meta.kept,control.meta.kept);
  assert.deepEqual(next.meta.urbanKit,raw.meta.urbanKit);
  assert.deepEqual(Object.keys(next.meta.urbanKit).sort(),Object.keys(meshes).sort());
  assert.deepEqual(next.idx,repeat.idx);
  assert.deepEqual(next.pos,repeat.pos);
  assert.ok(next.pos instanceof Int16Array);
  assert.ok(next.idx.length<=control.idx.length);
  assert.ok(next.meta.auxiliaryIndexCount>0 && next.meta.auxiliaryIndexCount<next.idx.length);
  assert.ok(raw.pos.every(Number.isFinite) && raw.col.every(Number.isFinite) && raw.uv.every(Number.isFinite));
  console.log({assets:next.meta.urbanKit,triangles:[control.idx.length/3,next.idx.length/3]});
});
