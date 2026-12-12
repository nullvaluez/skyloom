/**
 * Offline, first-party exterior pass for both LODs. Regenerate with
 * node scripts/build-fleet-fidelity.mjs [slug ...]. No network inputs.
 * The eight shared lofts are rebuilt with their new cuts. For the five
 * bespoke ships the current, fully rigged GLB is the source of truth.
 */
import fs from 'node:fs';
import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { FLEET_PRESENTATION } from '../lib/fly/fleet-aircraft.mjs';
import { buildFleetGear } from '../lib/fly/fleet-gear.mjs';
import { operationsProfile } from '../lib/fly/operations-profiles.js';
import { build } from './build-adventure-fleet.mjs';
import { bake } from './build-bay-airframe-occlusion.mjs';

const directory = new URL('../public/models/', import.meta.url);
const fleet = [{ slug:'vector', custom:true, length:20, span:17.8 }, ...Object.values(FLEET_PRESENTATION)];
const sides = [-1, 1];
const tau = Math.PI * 2;

async function source(def, low) {
  if (!def.custom) return build(def, low, true).root;
  const version = def.slug === 'vector' ? 4 : 3;
  const file = new URL(`player-${def.slug}-${low?'mobile':'hero'}-v${version}.glb`, directory);
  const b = fs.readFileSync(file);
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset+b.byteLength), '');
  return gltf.scene.children[0];
}

// Extract only the original swept blades from the fixed metal batch. One
// shared rotor, positioned once per nacelle, keeps even the four-engine
// transports to one moving draw. The intake lips and spinners stay fixed.
function fitFans(root,def,low){
  const c17=def.slug==='c17', biz=def.slug==='meridian';
  const length=def.length*(biz?.195:.15), radius=def.length*(biz?.039:.036);
  const axes=def.engines.map(([x,y,z])=>new Vector3(x,y,z-(c17?5.88:length*.755)));
  const mesh=root.getObjectByName('metal'),g=mesh.geometry,position=g.attributes.position;
  const fixed=[],faces=axes.map(()=>[]),v=new Vector3();
  for(let i=0;i<g.index.count;i+=3){
    const face=[0,1,2].map(j=>g.index.getX(i+j));
    const fan=axes.findIndex(axis=>face.every(j=>{
      v.fromBufferAttribute(position,j).sub(axis);
      if(Math.abs(v.z)>(c17?.18:radius*.045))return false;
      const r=Math.hypot(v.x,v.y);
      return c17 ? Math.abs(r-.27)<.001||Math.abs(r-1.27)<.001 :
        [.20,.23,.75].some(fraction=>Math.abs(r/radius-fraction)<.001);
    }));
    (fan<0?fixed:faces[fan]).push(...face);
  }
  const expected=c17?(low?20:120):(low?20:56);
  if(faces.some(face=>face.length!==expected*3))throw Error(def.slug+' fan extraction '+faces.map(f=>f.length/3));
  function subset(indices){
    const geo=new BufferGeometry();
    for(const [key,a] of Object.entries(g.attributes)){
      const values=new Float32Array(indices.length*a.itemSize);
      for(let i=0;i<indices.length;i++)for(let j=0;j<a.itemSize;j++)values[i*a.itemSize+j]=a.getComponent(indices[i],j);
      geo.setAttribute(key,new Float32BufferAttribute(values,a.itemSize));
    }
    return mergeVertices(geo,1e-6);
  }
  mesh.geometry=subset(fixed);
  const rotor=subset(faces[0]);
  rotor.translate(-axes[0].x,-axes[0].y,-axes[0].z);
  const fans=new InstancedMesh(rotor,mesh.material,axes.length);
  fans.name='fan-rotors';
  axes.forEach((axis,i)=>fans.setMatrixAt(i,new Matrix4().makeTranslation(axis)));
  root.add(fans);
}

// Clip a convex projected outline to each actual skin triangle. Interpolate
// its normals as well as its positions, including on the coarse phone lofts.
// This keeps inset coatings on curved skins and leaves openings untouched.
function finish(root, def, low) {
  const { slug, length:L, span } = def;
  const marks = root.getObjectByName('service-markings');
  const p = [], n = [], color = [];
  const tint = new Color();
  function triangle(a,b,c,ink,normals) {
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.lengthSq() < 1e-12) return;
    normal.normalize();
    tint.set(ink);
    for (const [i,q] of [a,b,c].entries()) {
      p.push(...q.toArray());
      n.push(...(normals?.[i] ?? normal).toArray());
      color.push(tint.r,tint.g,tint.b);
    }
  }
  function patch(side, outline, ink, axis='top', mesh='hull', lift=.00068) {
    const g = root.getObjectByName(mesh).geometry;
    const pos = g.attributes.position, norm = g.attributes.normal;
    const bounds = [0,1].map(k=>[Math.min(...outline.map(q=>q[k])),Math.max(...outline.map(q=>q[k]))]);
    const uv = v => [axis==='top'?v.x*side:v.y,v.z];
    const det = (a,b,q) => (b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);
    const winding = Math.sign(det(...outline.slice(0,3)));
    for(let i=0;i<g.index.count;i+=3){
      const ids = [0,1,2].map(j=>g.index.getX(i+j));
      if(ids.every(j=>side*pos.getX(j)<0))continue;
      if(ids.every(j=>pos.getZ(j)<bounds[1][0])||ids.every(j=>pos.getZ(j)>bounds[1][1]))continue;
      const P = ids.map(j=>new Vector3().fromBufferAttribute(pos,j));
      const face = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize();
      if ((axis==='top'?face.y:face.x*side)<.12)continue;
      if(P.every(v=>uv(v)[0]<bounds[0][0])||P.every(v=>uv(v)[0]>bounds[0][1]))continue;
      let vertices = P.map((v,j)=>({v,normal:new Vector3().fromBufferAttribute(norm,ids[j])}));
      for(const [k,a] of outline.entries()){
        const b=outline[(k+1)%outline.length],out=[];
        for(const [j,A] of vertices.entries()){
          const B=vertices[(j+1)%vertices.length];
          const u=winding*det(a,b,uv(A.v)),v=winding*det(a,b,uv(B.v));
          if(u>=0)out.push(A);
          if((u<0)!==(v<0)){
            const t=u/(u-v);
            out.push({v:A.v.clone().lerp(B.v,t),normal:A.normal.clone().lerp(B.normal,t)});
          }
        }
        vertices=out;
      }
      for(const q of vertices){
        if(q.normal.lengthSq()<.01)q.normal.copy(face);
        q.normal.normalize();
        q.v.addScaledVector(q.normal,L*lift);
      }
      for(let k=2;k<vertices.length;k++){
        const group=[vertices[0],vertices[k-1],vertices[k]];
        triangle(...group.map(x=>x.v),ink,group.map(x=>x.normal));
      }
    }
  }
  function stripe(side,a,b,w,ink,axis,mesh) {
    const x=b[0]-a[0], y=b[1]-a[1], s=w/(2*Math.hypot(x,y));
    const edge=(q,t)=>[q[0]+t*y*s,q[1]-t*x*s];
    patch(side,[edge(a,-1),edge(a,1),edge(b,1),edge(b,-1)],ink,axis,mesh);
  }
  function fairing(center,dimensions,ink) {
    const g=new SphereGeometry(1, low?6:12,low?4:7);
    g.scale(...dimensions).translate(...center);
    for(let j=0;j<g.index.count;j+=3){
      const ids=[0,1,2].map(k=>g.index.getX(j+k));
      const points=attr=>ids.map(i=>new Vector3().fromBufferAttribute(g.attributes[attr],i));
      triangle(...points('position'), ink, points('normal'));
    }
    g.dispose();
  }
  // Stepped annular lips and heat-stained segments on the exposed metal.
  function collar(x,y,z,radius,width,segments,inks,flare=0) {
    const point=(a,t)=>new Vector3(x+Math.cos(a)*(radius+t*flare),y+Math.sin(a)*(radius+t*flare),z+t*width);
    for(let i=0;i<segments;i++){
      const a=i*tau/segments,b=(i+1)*tau/segments;
      const ink=inks[i%inks.length];
      triangle(point(a,0),point(b,0),point(b,1),ink);
      triangle(point(a,0),point(b,1),point(a,1),ink);
    }
  }
  const titanium=['#746a66','#626366','#8b7d71','#555e67'];
  const steel=['#b8c4c6','#adbabe','#ccd2d0'];
  const dark='#36474f';
  const ink=def.colors?.accent??'#d48952';
  const transport=['meridian','stratoliner','leviathan'].includes(slug);
  const prop=['mustang','skylark'].includes(slug);
  // Surface response stays independent of livery. Differentiate the lower
  // shell, canopy tint and thin wing edges with baked, continuous gradients.
  root.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry, v=g.attributes.position, normal=g.attributes.normal;
    const glass=/glass|canopy|cabin/i.test(o.material.name);
    if(!glass && o.name!=='hull')return;
    if(glass)g.setAttribute('color',new Float32BufferAttribute(new Float32Array(v.count*3).fill(1),3));
    const c=g.attributes.color;
    if(!c)return;
    o.material.vertexColors=true;
    for(let i=0;i<v.count;i++){
      const y=normal.getY(i), belly=Math.max(0,-y);
      const k=glass?.46+.53*Math.max(0,y):1-(transport?.31:.2)*belly**1.4;
      c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k*(glass&&slug!=='f35'?1.18:1));
    }
  });

  for(const s of sides){
    if(slug==='vector'){
      // Sculpted inlet shoulders, toe fillets on the fins, inset fin flashes.
      fairing([s*1.68,-.325,-1.06],[.88,.69,1.09],'#647887');
      fairing([s*1.81,.23,5.88],[.39,.32,1.98],'#71818a');
      stripe(s,[1.05,5.05],[3.19,6.55],.24,ink,'side','trim');
      stripe(s,[1.0,5.47],[3.18,7.02],.065,'#c7d8db','side','trim');
      collar(s*1.65,-.35,7.42,.709,.77,low?12:32,titanium,-.048);
    }else if(slug==='f35'){
      // Broad angular paint breaks echo the swept planform. Preserve both
      // the existing gold glazing and the exact external nozzle envelope.
      patch(s,[[1.75,-.65],[4.98,2.2],[4.56,2.34],[1.91,.09]],'#58656c');
      stripe(s,[1.42,2.97],[2.52,4.58],.15,'#4b565c','side');
      if(!low){
        for(const d of [0,.17])stripe(s,[2.23,1.09+d],[3.63,2.32+d],.046,'#a7b0b1');
        fairing([s*1.21,.47,3.39],[.22,.16,1.02],'#667178');
        if(s>0)collar(0,-.08,7.105,.725,.11,32,titanium,-.004);
      }
    }else if(slug==='umbra'){
      // Glare shield, heat deck and panel joints follow the flying wing's
      // double sweep. Nothing protrudes above the original centre body.
      patch(s,[[.13,-6.41],[1.43,-6.08],[1.28,-5.82],[.17,-5.99]],'#202b34');
      patch(s,[[3.89,4.98],[6.21,3.48],[6.24,4.14],[3.89,5.66]],'#282f34');
      stripe(s,[7.3,-3.82],[20.2,4.56],.20,'#59646d');
      if(!low)for(let j=0;j<5;j++)stripe(s,[3.96+j*.43,5.05-j*.28],[4.11+j*.43,5.45-j*.28],.055,'#70777b');
    }else if(slug==='talon'){
      // Blend the square inlet into the twin rear nacelles.
      fairing([s*1.1,-.22,.59],[.60,.52,2.56],'#596e79');
      fairing([s*1.02,.31,4.81],[.38,.33,1.95],'#596b76');
      stripe(s,[1.46,4.57],[3.24,6.26],.28,'#283f4e','side');
      collar(s*1.02,-.17,6.94,.551,.46,low?12:28,titanium,-.065);
    }else if(slug==='dart'){
      // A short tailpipe, paired swept fences and broad high-visibility tips.
      if(s>0)collar(0,0,4.95,.39,.20,low?14:28,titanium,-.04);
      fairing([s*2.66,-.02,1.63],[.032,.21,1.05],'#697983');
      stripe(s,[3.4,1.54],[4.64,2.77],.33,ink);
      stripe(s,[1.6,4.3],[2.35,4.6],.18,dark,'side');
    }else if(slug==='mustang'){
      // Raised cam covers, polished spinner band and paired racing stripes.
      fairing([s*.286,.33,-2.84],[.115,.144,.82],'#394a46');
      stripe(s,[3.72,-1],[3.72,.92],.34,'#314944');
      stripe(s,[4.06,-1],[4.06,.92],.14,ink);
      if(!low)stripe(s,[.58,3.33],[1.84,3.86],.24,'#314944','side');
    }else if(slug==='skylark'){
      // Fuel caps, high-wing saddle and a rising pinstripe along the cowl.
      fairing([s*1.49,.982,-.65],[.094,.036,.094],'#9a8560');
      stripe(s,[-.08,-3.84],[-.14,.16],.099,'#32576a','side');
      stripe(s,[-.14,.16],[.073,3.21],.095,'#32576a','side');
      stripe(s,[4.53,-1.34],[4.64,.1],.23,ink);
    }else if(slug==='whisper'){
      // Flush wing spoilers, inspection hatches and sailplane tip bands.
      stripe(s,[3.34,-.28],[5.17,-.24],.099,'#4d626c');
      stripe(s,[7.92,-.63],[8.04,-.15],.17,'#375967');
      stripe(s,[8.23,-.63],[8.35,-.15],.30,ink);
      stripe(s,[.026,-2.68],[-.021,2.39],.025,'#476976','side');
      fairing([s*.73,.139,-.28],[.065,.034,.065],'#9ca6a5');
    }else if(transport){
      const biz=slug==='meridian', cargo=slug==='leviathan';
      // Swept metallic leading edges, flush anti-ice boot and engine lips.
      stripe(s,[span*.122,-L*.075],[span*.46,L*.137],L*.012,biz?'#77868d':'#a0adb3');
      stripe(s,[L*.11,L*.325],[L*.17,L*.387],L*.009,ink,'side','trim');
      for(const [x,y,z] of def.engines.filter(e=>e[0]*s>0)){
        const r=(biz?.039:.036)*L, front=z-L*(biz?.195:.15);
        collar(x,y,front,r*.916,r*.32,low?12:28,steel,r*.065);
        if(!low)collar(x,y,z-r*.48,r*.787,r*.38,24,titanium,-r*.079);
      }
      if(!low&&cargo){
        // Large aft cargo door clearly visible above the belt line.
        for(const z of [8.5,13.2])stripe(s,[-.29,z],[2.23,z],.068,dark,'side');
        stripe(s,[2.23,8.5],[2.23,13.2],.068,dark,'side');
      }
    }else if(slug==='c17'){
      stripe(s,[4.7,14.98],[9.54,20.39],.51,'#53626b','side');
      stripe(s,[5.5,-6.28],[20.2,.6],.39,'#697a81');
      // Contrast around the aft loading hatch and sponson access covers.
      if(!low)for(const z of [3.9,5.05,6.2])stripe(s,[-2.39,z],[-1.74,z],.18,'#535f64','side');
    }else if(slug==='concorde'){
      // Follow the double delta rather than a single straight spar.
      stripe(s,[3.65,-.58],[6.92,7.1],.31,'#79939c');
      stripe(s,[6.92,7.1],[11.99,17.82],.31,'#79939c');
      stripe(s,[-.42,-17.25],[-.42,11.9],.144,'#2d4b5e','side');
      if(!low)for(const x of [3.65,5.75])collar(s*x,-1.76,19.09,.883,.45,24,titanium,-.031);
    }
  }
  if(slug==='skylark')fairing([0,.797,-.69],[.57,.157,.72],'#dfdbc9');
  if(slug==='mustang')collar(0,0,-4.36,.293,.058,low?14:32,steel,.011);
  if(slug==='meridian')fairing([0,.90,1.85],[.42,.214,.92],'#c3cacb');
  if(slug==='c17'&&!low)fairing([0,3.36,-12.7],[.67,.41,1.52],'#8a999f');
  if(slug==='stratoliner')fairing([0,2.89,-4.3],[.86,.42,1.63],'#d5d9d7');
  if(!p.length)throw Error(`${slug} missing detail`);

  const g=new BufferGeometry();
  for(const [key,data] of Object.entries({position:p,normal:n,color}))g.setAttribute(key,new Float32BufferAttribute(data,3));
  const batches=[marks.geometry,mergeVertices(g,1e-6)];
  // Consolidate tiny fixed fittings into the existing vertex-coloured draw.
  // Moving blades and livery slots keep their materials and original axes.
  for(const role of prop?['dark','metal']:transport?['glass','dark']:[]){
    const m=root.getObjectByName(role),geo=m.geometry,a=geo.attributes.position;
    const c=new Float32Array(a.count*3);
    for(let j=0;j<a.count;j++)m.material.color.toArray(c,j*3);
    geo.setAttribute('color',new Float32BufferAttribute(c,3));
    batches.push(geo);
    m.removeFromParent();
  }
  marks.geometry=mergeGeometries(batches);
  if(transport||slug==='c17')fitFans(root,def,low);
  root.userData.revision=5;
}

const exporter=new GLTFExporter();
const receiptUrl=new URL('adventure-fleet-v5.json',directory);
const receipt=process.argv.length>2 && fs.existsSync(receiptUrl)
  ? JSON.parse(fs.readFileSync(receiptUrl,'utf8')) : [];
for(const def of fleet){
  if(process.argv.length>2&&!process.argv.slice(2).includes(def.slug))continue;
  const id=def.id??'fighter';
  const gear=buildFleetGear(id,operationsProfile(id));
  const gearTriangles=gear.triangles;
  gear.dispose();
  for(const low of [false,true]){
    const root=await source(def,low);
    finish(root,def,low);
    let triangles=0,draws=0;
    root.traverse(m=>{if(m.isMesh){draws++;triangles+=m.geometry.index.count/3*(m.isInstancedMesh?m.count:1);}});
    const file=`player-${def.slug}-${low?'mobile':'hero'}-v5.glb`;
    const data=await exporter.parseAsync(root,{binary:true});
    console.log(file,triangles,draws,data.byteLength);
    if(triangles>(low?4800:18000)||triangles+gearTriangles>(low?6000:20000)||draws>14||data.byteLength>=650000)throw Error('Over budget: '+file);
    fs.writeFileSync(new URL(file,directory),Buffer.from(data));
    if(['skylark','stratoliner'].includes(def.slug))bake(file,file);
    const row={id,lod:low?'mobile':'hero',url:'/models/'+file,triangles,draws,
      bytes:fs.statSync(new URL(file,directory)).size};
    const previous=receipt.findIndex(r=>r.id===row.id&&r.lod===row.lod);
    if(previous===-1)receipt.push(row);
    else receipt[previous]=row;
  }
}
fs.writeFileSync(receiptUrl,JSON.stringify(receipt,null,2)+'\n');
