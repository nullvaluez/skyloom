// Verify the physically integrated angular change and the exact source mesh
// behind the two review aircraft at both geometry levels. No browser required.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bayAtmosphereGrade,baySkySaturation,bayBoundaryVisibility } from '../lib/fly/bay-atmosphere.js';
import * as M from '../lib/fly/atmosphere/model.js';

const grade={saturation:1.2,mieG:.8,ozone:1,turbidity:1};
assert.equal(bayAtmosphereGrade(grade,false),grade);
const rad=Math.PI/180, sun=Math.sin(7*rad);
const value=(a,az,y=sun)=>{
  const c=a.c;const rgb=M.skyRadiance(c.p,c.trans,c.ms,.44,y,Math.cos(az*rad),sun);
  return 4.96*(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722);
};
const atmos=[false,true].map(enable=>({c:M.createAtmosphereCpu(M.atmosphereParams(bayAtmosphereGrade(grade,enable)))}));
const readings=atmos.map(a=>({sun:value(a,0),near:value(a,5),shoulder:value(a,30),horizonShoulder:value(a,30,0)}));
assert.ok(readings[1].sun>4*readings[0].sun);
assert.ok(readings[1].near<readings[1].sun&&readings[1].near>readings[1].shoulder);
assert.ok(readings[1].shoulder<readings[0].shoulder&&readings[1].horizonShoulder<readings[0].horizonShoulder);
assert.equal(baySkySaturation(1.2,-.4,0,0),1.2);
assert.equal(baySkySaturation(1.2,.5,1,0),1.2);
assert.ok(bayBoundaryVisibility({sunDir:[0,.77,0],overcast:0,fog:0})<.3);
assert.equal(bayBoundaryVisibility({sunDir:[0,.77,0],overcast:0,fog:1}),1);
console.log('Low-sun sky radiance, original and candidate',readings);
const glb=(f)=>{const b=fs.readFileSync(new URL('../public/models/'+f,import.meta.url)),n=b.readUInt32LE(12);
  assert.equal(b.readUInt32LE(8),b.length);return {j:JSON.parse(b.subarray(20,20+n)),bin:b.subarray(28+n)}};
for(const id of ['skylark','stratoliner'])for(const lod of ['hero','mobile']){
  const path='player-'+id+'-'+lod+'-v3',a=glb(path+'.glb'),b=glb(path+'-bay.glb');
  assert.ok(a.bin.equals(b.bin.subarray(0,a.bin.length)));
  for(const m of b.j.meshes)for(const p of m.primitives){
    if(p.attributes._BAY_ACCESS===undefined)continue;
    const data=b.j.accessors[p.attributes._BAY_ACCESS];
    assert.equal(data.type,'SCALAR');assert.equal(data.componentType,5121);assert.equal(data.normalized,true);
    assert.equal(data.count,b.j.accessors[p.attributes.POSITION].count);delete p.attributes._BAY_ACCESS;
  }
  b.j.bufferViews.length=a.j.bufferViews.length;b.j.accessors.length=a.j.accessors.length;b.j.buffers[0].byteLength=a.bin.length;
  assert.deepEqual(b.j,a.j);
}
console.log('PASS original model bytes, materials, nodes, animations and draw primitives agree on both airframes and geometry levels.');
