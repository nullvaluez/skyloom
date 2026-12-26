/** The classic/phone player reads ordinary metre-scale glTF, with separate pivot nodes. */
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier as simplify } from 'meshoptimizer';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3, Color } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { readMeshes } from '../../../../lib/fly/finish/aircraft/hero.js';
import sharp from 'sharp';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((v) => { this.result = v; this.onloadend?.(); }); }
};
await Promise.all([MeshoptDecoder.ready,simplify.ready]);
const root = path.resolve(import.meta.dirname,'../../../..');
const models = path.join(root,'public/models');
const receipts = [];
const exporter = new GLTFExporter();
const clamp = v => Math.min(1,Math.max(0,v));
for(const id of ['bane','shrike']) {
  const dir = path.join(root,'public/finish/aircraft',id);
  const file = fs.readFileSync(path.join(dir,id+'.glb'));
  const model = JSON.parse(fs.readFileSync(path.join(dir,id+'.json')));
  const meshes = readMeshes(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),model.unit);
  const src = process.env.SKYLOOM_STUDY ?? path.join(root,'.graphics-review/design-2060');
  const map = await sharp(path.join(src,'game',id,'half-col.png')).raw().toBuffer();
  const { parts, house, palette } = model;
  for (const lod of ['hero','mobile']) {
    const low = lod==='mobile';
    const group = new Group();
    group.name = id;
    group.userData.revision = 5;
    let triangles = 0, draws = 0;
    for(const [kind,{geometry,levels}] of Object.entries(meshes)) {
      const {position:p,normal:n,uv,_rig:rig} = geometry.attributes;
      const [start,count]=levels[1];
      const buckets = new Map();
      const points=new Float32Array(3*p.count);
      const v=new Vector3();
      for(let i=0;i<p.count;i++) v.fromBufferAttribute(p,i).multiplyScalar(model.unit).toArray(points,3*i);
      for(let i=start;i<start+count;i+=3) {
        const ix=geometry.index.array.subarray(i,i+3);
        const part=parts[Math.round(255*rig.getX(ix[0]))];
        if(part.hide==='folded') continue;
        const moving=/^(aileron|stab|rudder|elevon)/.test(part.name);
        const key=moving && kind==='skin' ? part.name : kind;
        if(!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(...ix);
      }
      for(const [name,list] of buckets) {
        const movable=name!==kind;
        const goal = kind==='glass' ? (low?105:348) : kind==='hard' ? (low?720:3300) :
          movable ? (low?93:290) : (low?2390:9360);
        const original=Uint32Array.from(list);
        let ix=simplify.simplify(original,points,3,Math.min(original.length,goal*3),.22,['Prune','Permissive','Sparse'])[0];
        if(ix.length>goal*3.12) ix=simplify.simplifySloppy(original,points,3,null,goal*3,.6)[0];
        const vec = [],norm=[],color=[],indices=[],seen=new Map();
        const pivot=movable ? parts.find(p=>p.name===name).pivot : [0,0,0];
        const a=new Vector3(),b=new Vector3(),c=new Vector3();
        for(let j=0;j<ix.length;j+=3) {
          a.fromArray(points,3*ix[j]); b.fromArray(points,3*ix[j+1]); c.fromArray(points,3*ix[j+2]);
          if(b.sub(a).cross(c.sub(a)).lengthSq()<=1e-15) continue;
          for(const i of ix.subarray(j,j+3)) {
            if(!seen.has(i)) {
              seen.set(i,seen.size);
              for(let k=0;k<3;k++) vec.push(points[i*3+k]-pivot[k]);
              v.fromBufferAttribute(n,i).normalize();
              if(!v.lengthSq())v.set(0,1,0);
              norm.push(v.x,v.y,v.z);
              if(kind==='skin') {
                const at=(Math.floor(uv.getY(i)*2047)*2048+Math.floor(uv.getX(i)*2047))*4;
                const t=map[at+3]/255;
                const base=Math.max(...house[0]);
                for(let k=0;k<3;k++)color.push(clamp(2*(map[at+k]/255)**2.2*(house[0][k]*(1-t)+house[1][k]*t)/base));
              } else if(kind==='hard') color.push(...palette[Math.round(255*rig.getY(i))].slice(0,3));
            }
            indices.push(seen.get(i));
          }
        }
        if(!indices.length) throw Error('Empty surface '+name);
        const g=new BufferGeometry();
        g.setAttribute('position',new Float32BufferAttribute(vec,3));
        g.setAttribute('normal',new Float32BufferAttribute(norm,3));
        if(color.length)g.setAttribute('color',new Float32BufferAttribute(color,3));
        g.setIndex(indices);
        const glass=kind==='glass';
        const m=new MeshStandardMaterial({vertexColors:!!color.length,color:glass?new Color(.075,.12,.17):new Color().setScalar(kind==='skin'? Math.max(...house[0]):1),
          metalness:glass?.62:kind==='hard'?.53:.19,roughness:glass?.13:kind==='hard'?.37:.42});
        m.name=glass?'glass':kind==='skin'?'hull':'metal';
        m.userData.aircraftSurface=2;
        const mesh=new Mesh(g,m);
        mesh.name=kind==='hard'?'service-markings':name==='skin'?'hull':name;
        mesh.position.fromArray(pivot);
        group.add(mesh);
        triangles+=indices.length/3;
        draws++;
      }
    }
    const url='/models/player-'+id+'-'+lod+'-v5.glb';
    const buffer=Buffer.from(await exporter.parseAsync(group,{binary:true,trs:true}));
    if(buffer.length>=650000 || triangles>(low?4800:18000) || draws>14) throw Error([id,lod,buffer.length,triangles,draws].join(' '));
    fs.writeFileSync(path.join(root,'public',url),buffer);
    receipts.push({id,lod,url,triangles,draws,bytes:buffer.length});
    console.log(receipts.at(-1));
  }
}
for(const v of [1,5]) {
  const file=path.join(models,'adventure-fleet-v'+v+'.json');
  const prior=JSON.parse(fs.readFileSync(file)).filter(r=>!receipts.some(p=>p.id===r.id));
  fs.writeFileSync(file,JSON.stringify([...prior,...receipts],null,2)+'\n');
}
