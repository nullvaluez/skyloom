// Read the real triangle mesh and the terrain height that seated its building.
// This is an optional single-shutter diagnostic. It issues no render or input.
async function inspectAirlinerGeometry(){
  const q=window.__bayTake,{r,store}=q,st=store.getState(),groups=[r.satBuildings,r.satSkyline];
  const digest=async a=>a?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(a.buffer,a.byteOffset,a.byteLength))),n=>n.toString(16).padStart(2,'0')).join(''):null;
  const rays=new st.raycaster.constructor(),geom=new Map();
  const round=x=>Math.round(x*1e6)/1e6,vec=x=>x.toArray().map(round),xyz=(a,k)=>[a.getX(k),a.getY(k),a.getZ(k)].map(round);
  for(let gi=0;gi<groups.length;gi++){
    const layer=groups[gi];
    for(const [key,chunk] of layer?.chunks||[]){
      if(!chunk.mesh?.geometry)continue;
      const ge=chunk.mesh.geometry,pa=ge.getAttribute('position'),uv=ge.getAttribute('uv'),idx=ge.index;
      const hashes=await Promise.all([digest(pa.array),digest(uv?.array),digest(idx?.array)]);
      geom.set(chunk.mesh,{layer:gi?'skyline':'near',key,chunk,hashes,vertexCount:pa.count,shape:ge.type});
    }
  }
  const pts=q.s.id==='overhead'?{upperTowerWall:[1298,295],wallLeft:[1262,272],wallLower:[1325,318],longRoof:[1074,595],adjacentRoof:[1027,484],smallRoof:[705,289]}:
    {lit:[825,712],shade:[932,706],sameWallUpper:[831,684],engineBackground:[745,648],crown:[1039,259],edgeTower:[1450,750],leftTower:[234,560],lowRoof:[711,750],street:[174,804],leftRoof:[181,439]};
  const hits={};
  const V=r.flight.pos.constructor,mat=r.camera.matrixWorld;
  for(const [name,[x,y]] of Object.entries(pts)){
    rays.setFromCamera({x:(x+.5)/1600*2-1,y:1-(y+.5)/900*2},r.camera);
    const all=rays.intersectObjects(groups.map(g=>g.object),true);
    const hit=all.find(h=>geom.has(h.object));if(!hit){hits[name]=null;continue;}
    const {object:m,face,faceIndex,point}=hit,g=geom.get(m),pa=m.geometry.getAttribute('position'),uv=m.geometry.getAttribute('uv'),verts=[face.a,face.b,face.c];
    const rec=g.chunk.drapeRuns?.find(t=>face.a>=t.start&&face.a<t.end);
    const world=p=>p.clone().applyMatrix4(m.matrixWorld).add(r.origin.anchor);
    const ndc=point.clone().project(r.camera),up=point.clone();up.y+=1;up.project(r.camera);
    let sample=null;
    if(rec){
      const gp=world(new V(rec.ax,0,rec.az)),ll=r.engine.worldToGeo(gp),val=r.satBuildings.groundAt(ll.x,ll.y);
      sample=val?{elev:val.elev,tileZ:val.tileZ}:null;
    }
    hits[name]={pixel:[x,y],layer:g.layer,chunkKey:g.key,triangle:faceIndex,vertexIndices:verts,pointWorld:vec(point.clone().add(r.origin.anchor)),distance:hit.distance,
      localVertices:verts.map(i=>xyz(pa,i)),worldVertices:verts.map(i=>vec(world(new V().fromBufferAttribute(pa,i)))),
      projectedShiftPerMetreUpPx:[round((up.x-ndc.x)*800),round((ndc.y-up.y)*450)],
      uv:verts.map(i=>[uv.getX(i),uv.getY(i)]),visible:m.visible,receives:m.receiveShadow,casts:m.castShadow,
      terrainSeat:rec?Object.fromEntries(['ground','zoom','valid','fb','ax','az','column','footZoom','footDelta'].map(k=>[k,rec[k]])):null,currentTerrainAtAnchor:sample};
  }
  const stats=g=>Object.fromEntries(Object.entries(g.stats||{}).filter(([k,v])=>typeof v==='number'&&/ready|queue|ground|drap|heal|coarse|contact|fallback|z|column|foot|settle/i.test(k)));
  return{method:'CPU rays through the actual production camera and the resident near/skyline Triangle meshes. Vertex Y includes the stored network terrain seat; projected shader curvature is not reapplied to these near-field rays. All coordinates are native pixels or absolute scene units.',
    cameraMatrix:mat.toArray(),matrixProjection:r.camera.projectionMatrix.toArray(),sceneOrigin:vec(r.origin.anchor),hits,
    meshes:[...geom.entries()].map(([mesh,o])=>({layer:o.layer,key:o.key,vertexCount:o.vertexCount,positionSHA:o.hashes[0],uvSHA:o.hashes[1],indexSHA:o.hashes[2],meshPosition:vec(mesh.position),receives:mesh.receiveShadow,casts:mesh.castShadow})),
    nearStats:stats(r.satBuildings),skylineStats:stats(r.satSkyline),shadowRig:r.cinemaShadows?{...r.cinemaShadows}:null};
}
module.exports={inspectAirlinerGeometry};
