// Actual emitted roof triangles on a three-level convex setback tower.
// Exercise both projected scale and arbitrary footprint rotations.
import assert from 'node:assert/strict';
import {emitSteppedBuilding} from '../lib/fly/living-architecture.js';
import {addPhotoRoofPlant} from '../lib/fly/toy-world/worker/photo-roof-plant.js';
const c=[.4,.4,.4];let units=0,unsupported=0,over=0,verts=0,samples=0,wide=0;
for(const angle of [0,.31,1.1])for(const k of [1,1.7])for(let seed=0;seed<96;seed++){
  const C=Math.cos(angle),S=Math.sin(angle),w=27,d=23;
  const ring=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>({x:C*u-S*v,y:S*u+C*v}));
  const poly={outer:ring,holes:[]},item={polys:[poly],h:71,rawH:71},style={family:3,seed},levels=[{top:50,scale:1},{top:62,scale:.65},{top:71,scale:.34}];
  const mesh={idx:[],pos:[]},vertex=(x,z,y)=>{mesh.pos.push(x*k,y,z*k);return mesh.pos.length/3-1;};
  emitSteppedBuilding(mesh,vertex,poly,levels,0,c,c,c,1,26.4,27.2);
  const v0=mesh.pos.length,st={banks:0,units:0,triangles:0};
  addPhotoRoofPlant(mesh,vertex,item,style,levels,1,k,(x,z)=>[x*k,z*k],0,st);
  assert.equal(st.banks,1);assert(st.units>0);units+=st.units;samples++;
  for(let i=v0;i<mesh.pos.length;i+=3){const x=mesh.pos[i]/k,y=mesh.pos[i+1],z=mesh.pos[i+2]/k,u=x*C+z*S,v=-x*S+z*C;
    const s=y>62?.65:1;
    if(y>62)wide++;
    if(Math.abs(u)>w*s+1e-6||Math.abs(v)>d*s+1e-6)unsupported++;
    if(y>71+1e-6)over++;verts++;
  }
}
console.log(JSON.stringify({seedsRotationsAndScales:samples,units,verts,upperTerraceVertices:wide,unsupported,outsideStockHeight:over}));
assert(verts>0&&wide>0);assert.equal(over,0);assert.equal(unsupported,0,'All inferred plant vertices project onto the real supporting deck.');
