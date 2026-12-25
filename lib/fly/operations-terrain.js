import { Box3, Vector3, Matrix4 } from 'three';
import { airportFrame, airportPavements, indexedSurfaces, nearestOperationsAirport, terrainAirportsInBounds, airportRegistryRevision, subscribeAirports } from './operations-airports.js';

// Airport records and their pavement rectangles are immutable. Project a
// vertex once per candidate, even for overlapping runways and taxiways.
const profiles = new WeakMap();
function covers(r, along, cross, margin) {
  return along>=r.s0-margin && along<=r.s1+margin && cross>=r.c0-margin && cross<=r.c1+margin;
}

// Stable authored runway profile, with a 160 m shoulder blend. Surface geometry
// sits 2.5 cm above this result. Applies before streamed actors sample terrain.
export function airportTerrainHeight(x,z,height,airports=indexedSurfaces(x,z,160)) {
  let outer, hi=160;
  for(const airport of airports){
    let f=profiles.get(airport);
    if(!f){
      f=airportFrame(airport);
      f.rectangles=airportPavements(airport);
      profiles.set(airport,f);
    }
    const dx=(x-f.x)/f.k,dz=(z-f.z)/f.k;
    const along=dx*f.ux+dz*f.uz,cross=-dx*f.uz+dz*f.ux;
    for(const r of f.rectangles){
      if(!covers(r,along,cross,hi))continue;
      const y=airport.a.elevation+(airport.b.elevation-airport.a.elevation)*Math.max(0,Math.min(1,along/f.length));
      if(outer===undefined){
        // A runway already within 650 m proves the nearest must be too.
        const beyond=Math.max(0,-along,along-f.length);
        if(cross*cross+beyond*beyond>650*650 && nearestOperationsAirport(x,z).distance>650)return height;
        outer=y;
      }
      if(covers(r,along,cross,4))return y;
      // Quantize the rectangular distance to the same upper endpoint as
      // eight bisections. Check inclusivity at floating-point boundaries.
      const gap=Math.max(r.s0-along,along-r.s1,r.c0-cross,cross-r.c1);
      const step=156/256;
      let edge=4+Math.ceil((gap-4)/step)*step;
      if(covers(r,along,cross,edge-step))edge-=step;
      else if(!covers(r,along,cross,edge))edge+=step;
      hi=Math.min(hi,edge);
    }
  }
  if(outer===undefined)return height;
  const t=1-(hi-4)/156,smooth=t*t*(3-2*t);
  return height+(outer-height)*smooth;
}

// Dense runway tiles use plain indexed Float32 buffers. Accumulate in
// Three's face order and normalize once, without per-face attribute calls.
function updateNormals(g) {
  const {position,normal}=g.attributes;
  const plain=a=>a?.itemSize===3 && !a.normalized && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array;
  if(!g.index || !plain(position) || !plain(normal) || position.count!==normal.count){
    g.computeVertexNormals();
    return;
  }
  const v=position.array,n=normal.array,ids=g.index.array;
  n.fill(0);
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
    const cx=v[c]-v[b],cy=v[c+1]-v[b+1],cz=v[c+2]-v[b+2];
    const ax=v[a]-v[b],ay=v[a+1]-v[b+1],az=v[a+2]-v[b+2];
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax;
    n[a]+=x;n[a+1]+=y;n[a+2]+=z;
    n[b]+=x;n[b+1]+=y;n[b+2]+=z;
    n[c]+=x;n[c+1]+=y;n[c+2]+=z;
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2];
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale;
  }
  normal.needsUpdate=true;
}

/** Deform loaded terrain once, in the actual mesh coordinate frame. Geometry
 * belongs to its tile; no disposal or material ownership is transferred. */
export function installOperationsTerrain(engine) {
  const world=new Vector3(),local=new Vector3(),bounds=new Box3(),inverse=new Matrix4();
  const candidatesByGeometry = new WeakMap();
  let points=new Float64Array(0),columnOf=new Uint32Array(0),topIndex=new Uint32Array(0),deltas=new Float64Array(0);
  const patch=root=>{
    const revision=airportRegistryRevision();
    root?.traverse?.(mesh=>{
      if(!mesh.isMesh||!mesh.geometry?.attributes?.position||mesh.geometry.userData.operationsRevision===revision)return;
      if(mesh.geometry.userData.airports)return; // stands on a whole field already (finish/airports/terrain.js)
      mesh.updateWorldMatrix(true,false);
      const g=mesh.geometry,p=g.attributes.position;
      if(!g.boundingBox)g.computeBoundingBox();
      // Tile XY is normalized, while height and skirts are already metres.
      // Scaling a local sphere by the widest axis inflated its height term
      // by an entire tile width and admitted runways far outside the mesh.
      bounds.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld).translate(engine._anchor);
      const airports=terrainAirportsInBounds(bounds);
      const previous=candidatesByGeometry.get(g);
      candidatesByGeometry.set(g,airports);
      g.userData.operationsRevision=revision;
      if(previous && previous.length===airports.length && airports.every((a,i)=>a===previous[i]))return;
      const restored=!!g.userData.operationsOriginal;
      if(!restored&&!airports.length)return;
      if(restored){p.array.set(g.userData.operationsOriginal);p.needsUpdate=true;}
      // A skirt repeats the surface XZ at a lower Y. Moving both vertices to
      // the pavement height flattens its vertical faces into zero-area
      // triangles. Translate each complete column by the surface delta instead.
      if(columnOf.length<p.count){
        points=new Float64Array(3*p.count);
        columnOf=new Uint32Array(p.count);
        topIndex=new Uint32Array(p.count);
        deltas=new Float64Array(p.count);
      }
      const columns=new Map();
      // Pack millimetre coordinates relative to the tile, with the original
      // key for coarse tiles too wide for an exact integer pair.
      const x0=Math.floor(bounds.min.x*1000),z0=Math.floor(bounds.min.z*1000);
      const stride=Math.ceil(bounds.max.x*1000)-x0+1;
      const packed=Number.isSafeInteger(stride*(Math.ceil(bounds.max.z*1000)-z0+1));
      for(let i=0;i<p.count;i++){
        world.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).add(engine._anchor);
        world.toArray(points,i*3);
        const x=Math.round(world.x*1000),z=Math.round(world.z*1000);
        const key=packed?(z-z0)*stride+(x-x0):`${x}/${z}`;
        const first=columns.get(key);
        if(first===undefined){columns.set(key,i);topIndex[i]=i;}
        else if(world.y>points[topIndex[first]*3+1])topIndex[first]=i;
        columnOf[i]=first??i;
      }
      for(const first of columns.values()){
        const top=topIndex[first]*3;
        deltas[first]=airportTerrainHeight(points[top],points[top+2],points[top+1],airports)-points[top+1];
      }
      let changed=restored;
      inverse.copy(mesh.matrixWorld).invert();
      for(let i=0;i<p.count;i++){
        const delta=deltas[columnOf[i]];if(Math.abs(delta)<.001)continue;
        g.userData.operationsOriginal??=p.array.slice();
        world.fromArray(points,i*3);world.y+=delta;
        local.copy(world).sub(engine._anchor).applyMatrix4(inverse);p.setXYZ(i,local.x,local.y,local.z);changed=true;
      }
      if(!changed)return;
      g.userData.operationsSurface=true;
      if(!airports.length)delete g.userData.operationsOriginal;
      p.needsUpdate=true;updateNormals(g);g.computeBoundingBox();g.computeBoundingSphere();
      if(g.type==='TileGeometry'){
        let minZ=0;for(const first of columns.values())minZ=Math.min(minZ,p.getZ(topIndex[first]));
        g.userData.surfaceMinZ=minZ;
        for(let tile=mesh.parent;tile?.isTile;tile=tile.parent)tile._maxZ=Math.max(tile._maxZ,g.boundingBox.max.z);
      }
      // Rebuilding the sphere must retain the terrain engine's bend margin.
      if(g.boundingSphere.userData?.r24Bent)g.boundingSphere.userData.r24Bent=false;
      engine._bendSphereHandler?.({tile:mesh});
    });
  };
  patch(engine.object);
  const handler=e=>patch(e.tile?.model??e.tile);
  engine.map.addEventListener('tile-loaded',handler);
  const unsubscribe=subscribeAirports(()=>patch(engine.object));
  return()=>{unsubscribe();engine.map.removeEventListener('tile-loaded',handler);};
}
