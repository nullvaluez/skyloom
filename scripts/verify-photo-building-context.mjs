// No network. Compare the actual near geometry with and without the optional
// horizon/roof attribute, through the worker's raw and compact packing paths.
import {register} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {VectorTile} from '@mapbox/vector-tile';import {PbfReader} from 'pbf';
import {BufferAttribute} from 'three';
import {nearbyPhotoFootprints} from '../lib/fly/toy-world/photo-reflection-footprints.js';
register('./_node-resolve.mjs',import.meta.url);
const {createTileCtx,WORLD_PASS_OFF}=await import('../lib/fly/toy-world/worker/tile-ctx.js'),{buildSatBuildings}=await import('../lib/fly/toy-world/worker/sat-buildings/index.js');
const root=fileURLToPath(new URL('../',import.meta.url)),inputs=path.join(root,'scripts/fixtures/horizon-fill'),rows=[],hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
for(const file of fs.readdirSync(inputs).filter(f=>f.endsWith('.pbf'))){
 const [z,x,y]=file.match(/\d+/g).map(Number),span=40075016.68557849/2**z,k=Math.cosh(Math.PI*(1-2*(y+.5)/2**z));
 const vt=new VectorTile(new PbfReader(fs.readFileSync(path.join(inputs,file)))),x0=-20037508.342789244+x*span,yt=20037508.342789244-y*span;
 for(const packing of ['raw','compact','quantized']){
  const prep=packing!=='raw',quant=packing==='quantized';
  const wp=structuredClone(WORLD_PASS_OFF);if(prep){wp.any=true;wp.arrival.on=true;wp.arrival.workerPrep=true;wp.arrival.drapeCap=true;wp.arrival.worker={quantize:quant};}
  const arms=[];for(const active of [0,1,2]){
   const options={worldPass:wp,...(active?{photoSurfaces:true,photoRoofPlant:active===2}:{})};const ctx=createTileCtx(vt,{visuals:true,trueAreas:true,tileSpan:span,mercX0:x0,mercYTop:yt,cx:x0+span/2,cz:-yt+span/2,k,t0:performance.now()},
    {z,x,y,detail:'sat-buildings',options,v:18});
   const start=performance.now(),g=buildSatBuildings(ctx).satBuilding;assert(g?.pos?.length);
   assert.equal(!!g.prep,prep);assert.equal(g.pos instanceof Int16Array,quant);assert.equal(g.prep?.posQ===16,quant);
   arms.push({g,ms:performance.now()-start});
  }
  const [{g:a,ms:offMs},{g:b,ms:onMs},{g:high}]=arms;
  for(const key of ['pos','col','idx','style','anchor','uv','normal']){assert.equal(hash(a[key]),hash(b[key]),file+' '+key);}
  assert(!a.photoContext);assert.equal(b.photoContext.length,4*b.style.length/3);
  let wall=0,blocked=0,roof=0,fit=0;
  for(let i=0;i<b.style.length/3;i++){
   if(b.style[i*3+2]>.5){wall++;if(b.photoContext.subarray(4*i,4*i+4).some(x=>x>0))blocked++;}
   else{roof++;if(b.photoContext[4*i+2]>0&&b.photoContext[4*i+3]>0)fit++;}
  }
  assert(!a.photoFootprints);assert.equal(b.photoFootprints.length%12,0);
  const runs=[];let ax=NaN,az=NaN,scale=b.prep?.posQ??1;
  for(let i=0;i<b.anchor.length;i+=2){const x=b.anchor[i]/scale,z=b.anchor[i+1]/scale;if(x!==ax||z!==az){ax=x;az=z;runs.push({ax,az,ground:17});}}
  assert.equal(b.photoFootprints.length,12*runs.length,'one row per final live drape/column run');
  const cx=x0+span/2,cz=-yt+span/2,ch={state:'ready',cx,cz,drapeRuns:runs,photoFootprints:b.photoFootprints,
    mesh:{geometry:{attributes:{color:new BufferAttribute(b.col,3,!!b.prep?.colNormalized)}}},
    columns:{count:runs.length,n:1,cell:span,minX:x0,minZ:-yt,maxX:x0+span,maxZ:-yt+span,buckets:[runs.map((_,i)=>i)]}};
  const chunks=new Map([['tile',ch]]),picked=nearbyPhotoFootprints(chunks,cx,cz,span,17);
  assert(picked.length<=17);assert.deepEqual(nearbyPhotoFootprints(chunks,cx+span*3,cz,span,17),[]);
  assert(picked.every(b=>b.baseY>=17&&b.topY>b.baseY&&b.hx>0&&b.hz>0&&Math.abs(b.ux*b.ux+b.uz*b.uz-1)<1e-6&&b.color?.every(v=>v>=0&&v<=1)));
  for(const r of runs)r.ground+=3;assert.deepEqual(nearbyPhotoFootprints(chunks,cx,cz,span,17).map(b=>b.topY),picked.map(b=>b.topY+3));
  ch.state='evicted';assert.deepEqual(nearbyPhotoFootprints(chunks,cx,cz,span,17),[]);
  // Recompute the same bounding columns used by collision from raw/compact
  // geometry. Plant cannot change any anchor, obstacle radius or highest Y.
  function cols(g){const sc=g.prep?.posQ??1,n=g.prep?.posComps??3,out=[];
   for(let i=0;i<g.anchor.length/2;i++){const x=g.anchor[i*2]/sc,z=g.anchor[i*2+1]/sc;let row=out.at(-1);
    if(!row||row[0]!==x||row[1]!==z){row=[x,z,-Infinity,0];out.push(row);}
    row[2]=Math.max(row[2],g.pos[n*i+1]/sc);row[3]=Math.max(row[3],Math.hypot(g.pos[n*i]/sc-x,g.pos[n*i+2]/sc-z));}
   return out;}
  assert.deepEqual(cols(b),cols(high),'unchanged obstacles, per building run');
  const stock=b.meta.photoRoofPlant,plant=high.meta.photoRoofPlant;assert(!stock);assert(plant.inferred&&plant.banks<=10&&plant.units<=20);
  assert.equal((high.idx.length-b.idx.length)/3,plant.triangles);assert(plant.triangles<=1800);
  rows.push({file,packing,vertexArray:b.pos.constructor.name,wall,blocked,roof,fit,attributeBytes:b.photoContext.length,reflectionShapes:picked.length,reflectionBytes:b.photoFootprints.byteLength,plant,extraDraws:0,offMs:+offMs.toFixed(2),onMs:+onMs.toFixed(2)});
 }
}
console.log(JSON.stringify(rows));for(const p of ['raw','compact','quantized']){const packed=rows.filter(r=>r.packing===p);assert(packed.some(r=>r.blocked>0)&&packed.some(r=>r.fit>0)&&packed.some(r=>r.plant.banks>0));}
const dir=path.resolve(root,process.env.FLY_PHOTO_CHECKS||'.graphics-review/photo-fidelity/checks');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'surface-worker.json'),JSON.stringify({method:'One pass per arm on each saved vector tile, with compact packing enabled and disabled. Timings include complete worker work and are not a benchmark.',rows},null,2)+'\n');console.log('PASS actual fixture geometry, colours, normals, anchors, indices and UVs equal in both arms; useful local occlusion and roof spans');
