import {BufferGeometry,BufferAttribute,Group,Matrix4,Mesh,Vector3} from 'three';
import {authoredAircraftSurface} from './aircraft-surface.js';
import {LIVERIES} from './adventures.mjs';
import {presetLivery} from './aircraft-liveries.mjs';
import {applyLiveryPaint,disposeLiveryPaint,liveryMaterialRole} from './livery-paint.js';

// Vector's source GLBs stay byte-for-byte intact. Partition the existing skins
// into hinges on the per-mount clone; the neutral pose has identical triangles.
export function attachVectorControls(root){
  if(root.userData.vectorControls)return;
  root.userData={...root.userData,vectorControls:true};
  const sources=[];root.traverse(o=>{if(o.isMesh)sources.push(o);});
  for(const o of sources){
    if(!['hull','trim','accent'].includes(o.name))continue;
    const temporary=!!o.geometry.index;
    const source=temporary?o.geometry.toNonIndexed():o.geometry;
    const p=source.attributes.position,lists={fixed:[],al:[],ar:[],el:[],er:[]};
    for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3,y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
      const kind=Math.abs(x)>3.2&&z>4.35&&z<5.4&&Math.abs(y)<.3?(x<0?'al':'ar'):Math.abs(x)>2&&z>7.75&&y<.5?(x<0?'el':'er'):'fixed';lists[kind].push(i,i+1,i+2);
    }
    for(const [key,indices] of Object.entries(lists)){if(!indices.length)continue;
      const geo=new BufferGeometry();
      for(const [name,a] of Object.entries(source.attributes)){const data=new Float32Array(indices.length*a.itemSize);indices.forEach((index,j)=>{for(let k=0;k<a.itemSize;k++)data[j*a.itemSize+k]=a.array[index*a.itemSize+k];});geo.setAttribute(name,new BufferAttribute(data,a.itemSize));}
      geo.userData.fleetOwned=true;
      if(key==='fixed')o.geometry=geo;
      else{const group=new Group(),z=key.startsWith('a')?4.35:7.75;group.name=`vector-${key.startsWith('a')?'aileron':'elevator'}-${key.endsWith('l')?'left':'right'}`;group.position.z=z;geo.translate(0,0,-z);group.add(new Mesh(geo,o.material));o.parent.add(group);}
    }
    if(o.geometry===source)o.visible=false;
    if(temporary)source.dispose();
  }
}
export function fleetAnimator(root,parts={}){
  const fidelity=root.getObjectByName('service-markings')?.parent?.userData.revision===5;
  const find=name=>Array.isArray(name)?name.flatMap(find):name?root.getObjectsByProperty('name',name):[];
  const a=(parts.ailerons||[]).map(find),e=(parts.elevators||[]).flatMap(find),rudder=find(parts.rudder),props=find(parts.propeller);
  const hinges=new Map(Object.entries(parts.hinges||{}).map(([name,axis])=>[name,new Vector3(...axis).normalize()]));
  const turn=(o,angle)=>{const axis=hinges.get(o.name);if(axis)o.quaternion.setFromAxisAngle(axis,angle);else o.rotation.x=angle;};
  const flaps=find(['flap-left','flap-right']).map(node=>({node,axis:new Vector3(...node.userData.hinge)}));
  const fans=root.getObjectByName('fan-rotors');
  const matrix=fans?new Matrix4():null;
  const axes=fans?Array.from({length:fans.count},(_,i)=>{
    fans.getMatrixAt(i,matrix);
    return new Vector3().setFromMatrixPosition(matrix);
  }):null;
  let deployment=0,rotation=0;
  return (flight,dt,preview=false,reduced=false)=>{
    const controls = flight?.dynamics;
    const bank = controls?.active ? controls.lateral * .38 : Math.max(-.38, Math.min(.38, flight?.bank || 0));
    const pitch = controls?.active ? controls.pull * .3 : Math.max(-.3, Math.min(.3, flight?.pitch || 0));
    const roll=fidelity&&!controls?.active&&flight?.manualBank?Math.max(-.4,Math.min(.4,flight.rollRate*.18)):bank;
    a.forEach((list,i)=>list.forEach(o=>turn(o,(i?1:-1)*roll*.7)));e.forEach(o=>turn(o,-pitch));rudder.forEach(o=>{o.rotation.y=bank*.3;});
    if(preview||reduced)return;
    const ops=flight?.operations;
    if(flaps.length){
      const landing=ops?.phase==='approach'||ops?.phase==='landingRoll';
      const target=ops?.flaps && (landing||ops.phase==='takeoffRoll'||ops.phase==='airborne') ? (landing ? .49 : .24) : 0;
      deployment+=(target-deployment)*(1-Math.exp(-Math.min(dt,.1)*2));
      for(const {node,axis} of flaps)node.quaternion.setFromAxisAngle(axis,deployment);
    }
    const spin=fidelity ? 13+44*(flight?.engineSpool??0) : 28+Math.min(flight?.speed||0,120)*.24;
    for(const p of props)p.rotation.z=(p.rotation.z+Math.min(dt,.1)*spin)%(Math.PI*2);
    if(fans){
      // Advance at a display rate that keeps the dense blade pattern from
      // appearing to spin backwards as the engine accelerates.
      rotation=(rotation+Math.min(.09,dt*(.8+5.8*(flight?.engineSpool??0))))%(Math.PI*2);
      matrix.makeRotationZ(rotation);
      for(let i=0;i<axes.length;i++)fans.setMatrixAt(i,matrix.setPosition(axes[i]));
      fans.instanceMatrix.needsUpdate=true;
    }
  };
}
export function applyFleetLivery(root,id,choice){
  const colors=choice===true||choice==='earned'?LIVERIES[id]:null;
  root.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m?.color)continue;m.userData.fleetBaseColor??=m.color.clone();
    const name=(m.name||o.name).toLowerCase();const role=liveryMaterialRole(m,o);
    // Both hangar and flight use privately cloned materials. Distinguish paint,
    // glazing and metal without adding geometry, textures, or shader variants.
    if(!authoredAircraftSurface(m)&&!m.userData.photoFinish){
    if(role){m.roughness=role==='hull'?.34:role==='trim'?.46:.29;m.metalness=role==='accent'?.22:.12;}
    else if(/glass|canopy/.test(name)){m.roughness=.13;m.metalness=.25;m.envMapIntensity=1.15;}
    // Concorde's tiny apertures need a diffuse dark finish to remain readable
    // at hangar distance; a glossy row turns into white pinpricks in the key.
    else if(name==='cabin'){m.roughness=id==='concorde'?.78:.24;m.metalness=id==='concorde'?0:.12;}
    else if(name==='metal'){m.roughness=.3;m.metalness=.72;}
    }
    if(role&&colors)m.color.set(colors[role]);else m.color.copy(m.userData.fleetBaseColor);
  }});
  applyLiveryPaint(root,id,presetLivery(id,choice));
}
export function disposeFleetGeometry(root){
  disposeLiveryPaint(root);
  root.traverse(o=>{
    if(o.geometry?.userData.fleetOwned)o.geometry.dispose();
    if(o.name==='fan-rotors'&&o.isInstancedMesh)o.dispose();
  });
}
