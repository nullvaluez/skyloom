// Bake diffuse sky visibility on the existing Skylark and Stratoliner meshes.
// Run without arguments to write opt-in GLBs, or --check to reproduce and
// compare every byte. All original geometry, livery and animation data is
// copied verbatim. The only addition is one normalized byte per paint vertex.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {Matrix3, Matrix4, Quaternion, Vector3} from 'three';
import {buildTriBvh} from './_tri-bvh.mjs';

const dir=fileURLToPath(new URL('../public/models/',import.meta.url));
const check=process.argv.includes('--check'),rays=64,pi=Math.PI;
const dirs=Array.from({length:rays},(_,i)=>{
  const v=(i+.5)/rays, angle=i*pi*(3-Math.sqrt(5));
  return [Math.sqrt(v)*Math.cos(angle),Math.sqrt(v)*Math.sin(angle),Math.sqrt(1-v)];
});
const padded=(b,fill=0)=>Buffer.concat([b,Buffer.alloc((-b.length)&3,fill)]);
const buf32=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return b};
const paint=name=>/^(hull|trim|accent)$/.test(name);
const rot=new Matrix3(),vec=new Vector3();
export function bake(file, output=file.replace('.glb','-bay.glb')) {
  const original=fs.readFileSync(path.join(dir,file)),n=original.readUInt32LE(12);
  const gltf=JSON.parse(original.subarray(20,20+n)),bin=original.subarray(28+n),chunks=[bin];
  assert.equal(gltf.buffers.length,1);assert.equal(gltf.buffers[0].byteLength,bin.length);
  const data=(i,dim)=>{
    const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView],at=(v.byteOffset??0)+(a.byteOffset??0);
    const T=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    assert.ok(T&&(!v.byteStride||v.byteStride===T.BYTES_PER_ELEMENT*dim)&&!a.sparse&&v.buffer===0);
    return new T(bin.buffer,bin.byteOffset+at,a.count*dim);
  };
  const parts=[],occluders={};
  function visit(i,parent,label=''){
    const o=gltf.nodes[i],local=o.matrix?new Matrix4().fromArray(o.matrix):new Matrix4().compose(
      new Vector3(...(o.translation??[0,0,0])),new Quaternion(...(o.rotation??[0,0,0,1])),new Vector3(...(o.scale??[1,1,1])));
    const M=new Matrix4().multiplyMatrices(parent,local), name=label+' '+(o.name??'');
    if(o.mesh!==undefined)for(const primitive of gltf.meshes[o.mesh].primitives){
      assert.equal(primitive.mode??4,4);
      const mat=gltf.materials[primitive.material].name;
      const P=data(primitive.attributes.POSITION,3),N=data(primitive.attributes.NORMAL,3),I=data(primitive.indices,1);
      const positions=new Float32Array(P.length),normals=new Float32Array(N.length);
      rot.getNormalMatrix(M);
      for(let k=0;k<P.length;k+=3){
        vec.fromArray(P,k).applyMatrix4(M).toArray(positions,k);
        vec.fromArray(N,k).applyNormalMatrix(rot).toArray(normals,k);
      }
      const id=parts.length;
      parts.push({primitive,positions,normals,mat});
      // Decals and glazing transmit the sky. A spinning propeller does not
      // leave its blade-shaped shadow permanently baked onto the nose.
      if(!/glass|marking|cabin/i.test(mat)&&!/propeller|rotor/i.test(name)){
        occluders[id]={attributes:{position:{array:positions}},index:{array:I,count:I.length}};
      }
    }
    for(const c of o.children??[])visit(c,M,name);
  }
  for(const i of gltf.scenes[gltf.scene??0].nodes)visit(i,new Matrix4());
  const {cast,triCount}=buildTriBvh(occluders),rk=file.includes('skylark')?1.8:6.0;
  const A=new Vector3(),B=new Vector3(),N=new Vector3(),D=new Vector3(),axis=new Vector3();
  let offset=bin.length,vertices=0,occluded=0,open=0,lowest=255;
  for(const {primitive,positions:P,normals:n,mat} of parts){
    if(!paint(mat))continue;
    assert.equal(primitive.attributes._BAY_ACCESS,undefined,'Instanced paint needs a per-instance bake');
    const out=Buffer.alloc(P.length/3);
    for(let i=0;i<out.length;i++){
      N.fromArray(n,3*i);
      axis.set(...(Math.abs(N.y)<.94?[0,1,0]:[1,0,0]));
      A.crossVectors(axis,N).normalize(); B.crossVectors(N,A);
      const eps=rk*.004, x=P[3*i]+eps*N.x,y=P[3*i+1]+eps*N.y,z=P[3*i+2]+eps*N.z;
      let blocked=0;
      for(const [a,b,c] of dirs){
        D.copy(N).multiplyScalar(c).addScaledVector(A,a).addScaledVector(B,b);
        const t=cast(x,y,z,D.x,D.y,D.z,rk);
        if(Number.isFinite(t))blocked+=Math.max(0,1-t/rk);
      }
      out[i]=Math.round(255*(1-blocked/rays));lowest=Math.min(lowest,out[i]);
      if(out[i]<204)occluded++;if(out[i]>248)open++;
    }
    const view=gltf.bufferViews.length,access=gltf.accessors.length;
    gltf.bufferViews.push({buffer:0,byteOffset:offset,byteLength:out.length,target:34962});
    gltf.accessors.push({bufferView:view,componentType:5121,count:out.length,type:'SCALAR',normalized:true});
    primitive.attributes._BAY_ACCESS=access;
    const bytes=padded(out);chunks.push(bytes);offset+=bytes.length;vertices+=out.length;
  }
  assert.ok(open>vertices*.1&&occluded>vertices*.005&&lowest<140);
  gltf.buffers[0].byteLength=offset;
  const header=padded(Buffer.from(JSON.stringify(gltf)),32);
  const out=Buffer.concat([original.subarray(0,8),buf32(28+header.length+offset),buf32(header.length),Buffer.from('JSON'),header,
    buf32(offset),Buffer.from('BIN\0'),...chunks]);
  const outPath=path.join(dir,output);
  if(check)assert.ok(fs.readFileSync(outPath).equals(out),file+' differs');else fs.writeFileSync(outPath,out);
  console.log(file,{vertices,triCount,open,occluded,lowest,addedBytes:out.length-original.length});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const aircraft of ['skylark','stratoliner'])for(const lod of ['hero','mobile'])bake('player-'+aircraft+'-'+lod+'-v3.glb');
