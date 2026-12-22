import assert from 'node:assert/strict';
import {MeshStandardMaterial, Texture, Vector4} from 'three';
import {terrainBindings} from '../lib/fly/terrain-draw-batch.js';

const binds=[], values=[], refresh=[], properties=new WeakMap();
const type=0x8b5e, slot=(id,n)=>({id,type,cache:[n]});
const uniforms=[slot('map',0),slot('uR25Relief',1),slot('uLodFadeMap',5),
  {id:'uLodFadeUV',type:0x8b52,setValue:(gl,v)=>values.push(v.x)}];
const renderer={
  getContext:()=>({TEXTURE0:100,TEXTURE_2D:0x0de1}),
  state:{useProgram:value=>refresh.push(value),bindTexture:(type,handle,slot)=>binds.push([slot,handle])},
  properties,info:{render:{frame:2}},getRenderTarget:()=>null
};
const program={getUniforms:()=>({map:{map:uniforms[0]}})};
function resident(id) {
  const texture=new Texture();
  properties.set(texture,{__webglTexture:id,__version:texture.version});
  return texture;
}
function material(n) {
  const m=new MeshStandardMaterial({map:resident(n)});
  properties.set(m,{__version:m.version,currentProgram:program,uniformsList:[...uniforms],
    uniforms:{uLodFadeUV:{value:new Vector4(n,0,0,1)},uR25Relief:{value:resident(n+10)},uLodFadeMap:{value:resident(80)}}});
  return m;
}
const a=material(1), b=material(2), c=material(3), stats={batched:0,shared:0};
const batch=terrainBindings(renderer,stats);
const pick=m=>batch.select(1,2,m);
assert.equal(pick(a),a);
assert.equal(pick(b),a);
assert.equal(pick(c),a);
assert.deepEqual(binds,[[100,2],[101,12],[105,80],[100,3],[101,13],[105,80]]);
assert.deepEqual(values,[2,3]);
assert.equal(pick(a),a);
assert.deepEqual(refresh,[null],'repeated first material must refresh its map after a borrowed draw');
assert.equal(batch.select(2,2,b),b);
assert.equal(batch.select(2,3,c),c);
assert.equal(pick(a),a);
renderer.info.render.frame++;
assert.equal(pick(b),b);
a.map.needsUpdate=true;
assert.equal(pick(a),a);
batch.reset();
assert.equal(pick(b),b);
properties.get(c).uniforms.uR25Relief.value.needsUpdate=true;
assert.equal(pick(c),c);
c.needsUpdate=true;
assert.equal(pick(b),b);
assert.equal(pick(c),c);
assert.equal(pick(b),b);
a.opacity=.5;
assert.equal(pick(a),a);
assert.equal(stats.batched,2);
const d=material(4), e=material(5);
properties.get(e).uniforms.uR25Relief.value=null;
properties.get(e).uniforms.uR25HasRelief={value:0};
assert.equal(pick(d),d);
assert.equal(pick(e),d);
batch.reset();
assert.equal(pick(d),d);
assert.deepEqual(refresh,[null,null]);
properties.get(e).uniforms.uR25HasRelief.value=1;
assert.equal(pick(e),e,'a required nonresident relief takes the native path');
console.log('PASS adjacent texture units, per-tile UVs, version, surface, frame, camera and pass boundaries');
