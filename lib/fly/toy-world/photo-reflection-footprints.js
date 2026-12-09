// One opted-in worker record per actual resident building anchor run.
// Indices 8 and 9 point into the mesh colour attribute (including late
// ortho updates). No additional GPU buffer or spatial index is needed.
const STRIDE=12;
function pigment(attr,i){
  if(!attr||i<0||i>=attr.count)return undefined;
  let r=attr.getX(i);
  // WORLD_LOOK packs the curtain/opaque material code in R on some paths.
  if(r>7.5)r-=8;else if(r>3.5)r-=4;
  return [r,attr.getY(i),attr.getZ(i)].map(v=>Math.min(1,Math.max(0,v)));
}
export function nearbyPhotoFootprints(chunks,x,z,radius,limit=96){
  if(![x,z,radius,limit].every(Number.isFinite)||radius<=0||limit<1)return [];
  const cap=Math.min(192,Math.floor(limit)),kept=[];
  const cell=(v,n)=>Math.min(n-1,Math.max(0,Math.floor(v)));
  for(const ch of chunks.values()){
    const rows=ch.photoFootprints,g=ch.columns;
    if(!rows||!g||rows.length!==g.count*STRIDE||ch.state!=='ready'||!ch.mesh||!ch.drapeRuns)continue;
    if(x+radius<g.minX||x-radius>g.maxX||z+radius<g.minZ||z-radius>g.maxZ)continue;
    const xi=cell((x-radius-g.minX)/g.cell,g.n),xa=cell((x+radius-g.minX)/g.cell,g.n);
    const zi=cell((z-radius-g.minZ)/g.cell,g.n),za=cell((z+radius-g.minZ)/g.cell,g.n);
    const seen=new Set();
    for(let j=zi;j<=za;j++)for(let k=xi;k<=xa;k++){
      for(const id of g.buckets[j*g.n+k]??[]){
        if(seen.has(id))continue;seen.add(id);
        const o=STRIDE*id,hx=rows[o+2],hz=rows[o+3],run=ch.drapeRuns[id];
        if(hx<.1||hz<.1||!run||Math.abs(run.ax-rows[o+10])>.09||Math.abs(run.az-rows[o+11])>.09)continue;
        const dx=x-(ch.cx+rows[o]),dz=z-(ch.cz+rows[o+1]),ux=rows[o+4],uz=rows[o+5];
        const du=Math.max(0,Math.abs(dx*ux+dz*uz)-hx),dv=Math.max(0,Math.abs(-dx*uz+dz*ux)-hz),d2=du*du+dv*dv;
        if(d2>radius*radius)continue;
        // Rank by the approximate projected wall area and top footprint.
        // This keeps banks of tiny low dwellings from displacing close towers.
        const score=(Math.max(hx,hz)*(rows[o+7]-rows[o+6])+hx*hz)/(16+d2+hx*hz);
        if(kept.length===cap&&score<=kept[cap-1].score)continue;
        let lo=0,hi=kept.length;while(lo<hi){const m=(lo+hi)>>1;if(kept[m].score<score)hi=m;else lo=m+1;}
        kept.splice(lo,0,{ch,rows,run,o,score});if(kept.length>cap)kept.pop();
      }
    }
  }
  return kept.map(({ch,rows,run,o})=>{
    const a=ch.mesh.geometry.attributes.color,g=run.ground;
    return {x:ch.cx+rows[o],z:ch.cz+rows[o+1],hx:rows[o+2],hz:rows[o+3],ux:rows[o+4],uz:rows[o+5],
      baseY:g+rows[o+6],topY:g+rows[o+7],color:pigment(a,rows[o+8]),roofColor:pigment(a,rows[o+9])};
  });
}
