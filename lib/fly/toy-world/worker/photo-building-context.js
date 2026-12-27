// A coarse local horizon derived from the buildings that are actually drawn.
// Four bytes per vertex serve either a wall (four horizontal sectors) or a
// roof (coordinates on its dominant footprint axes and the two real spans).
const cap=(n,a,b)=>Math.max(a,Math.min(b,n));
const G=96,R=185; // horizontal distances in true metres
const azimuths=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
const key=(x,z)=>Math.round(x*16)+','+Math.round(z*16);

export function photoBuildingRecord(item,toLocal,k,ax,az){
  const ring=item.polys[0].outer;if(ring.length<3)return null;
  const p=ring.map(v=>toLocal(v.x,v.y).map(x=>x/k));
  let ux=1,uz=0,long=0,area=0;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length],x=b[0]-a[0],z=b[1]-a[1],l=x*x+z*z;
    area+=a[0]*b[1]-a[1]*b[0];
    if(l>long){long=l;const s=1/Math.sqrt(l);ux=x*s;uz=z*s;}
  }
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for(const [x,z] of p){const u=x*ux+z*uz,v=-x*uz+z*ux;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}
  const w=Math.max(.1,u1-u0),d=Math.max(.1,v1-v0),u=(u0+u1)*.5,v=(v0+v1)*.5;
  return {key:key(ax,az),id:item.sid??item.id,x:u*ux-v*uz,z:u*uz+v*ux,ux,uz,w,d,u0,v0,h:item.h,base:item.elevated?item.minY:0,
    // Narrow concave arms and courtyards cannot use the rectangle edge estimate.
    fits:Math.abs(area)*.5/(w*d)>.79&&item.polys.length===1&&!item.polys[0].holes?.length};
}
const cell=(i,j)=>(i+512)*1024+j+512; // of the grid of G metres round the tile's middle
const low=new Float32Array(12),high=new Float32Array(12);
const least=p=>{let m=p[0];for(let i=1;i<12;i++)if(p[i]<m)m=p[i];return m;};
const NEAREST=[];for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)NEAREST.push([i,j]);NEAREST.sort((a,b)=>a[0]*a[0]+a[1]*a[1]-b[0]*b[0]-b[1]*b[1]);
/** The houses cell by cell in plain columns of numbers: x, z, h, ux, uz, w, d, who. */
function columns(records){
  const byCell=new Map(),who=new Map(),rows=new Map();let n=0;
  for(const r of records){if(!r)continue;n++;const c=cell(Math.floor(r.x/G),Math.floor(r.z/G));if(!byCell.has(c))byCell.set(c,[]);byCell.get(c).push(r);}
  const at=new Float64Array(8*n);let i=0;
  for(const [c,list] of byCell){const from=i;for(const r of list){if(!who.has(r.id))who.set(r.id,who.size);r.who=who.get(r.id);r.at=i;at.set([r.x,r.z,r.h,r.ux,r.uz,r.w,r.d,r.who],8*i++);}rows.set(c,[from,i]);}
  return {at,rows};
}
/**
 * The horizon round a house, as seen from its foot and from its roof: what stands in one direction is measured once for both.
 * The nearest cells first: a house that cannot rise above what already stands in all twelve directions changes nothing and costs no angle.
 */
function horizons(a,{at,rows}){
  low.fill(0);high.fill(0);let leastLow=0,leastHigh=0;
  const foot=1.6,roof=Math.max(foot,a.h),i0=Math.floor(a.x/G),j0=Math.floor(a.z/G);
  for(const [di,dj] of NEAREST){
    const near=rows.get(cell(i0+di,j0+dj));if(!near)continue;
    for(let q=8*near[0],end=8*near[1];q<end;q+=8){
      const h=at[q+2];if(h<=foot+1||at[q+7]===a.who)continue;
      const dx=at[q]-a.x,dz=at[q+1]-a.z,far=dx*dx+dz*dz;if(far<=.01||far>R*R)continue;
      const ux=at[q+3],uz=at[q+4],w=at[q+5],d=at[q+6];
      const dist=Math.sqrt(far),nx=dx/dist,nz=dz/dist,bRad=.5*(Math.abs(nx*ux+nz*uz)*w+Math.abs(-nx*uz+nz*ux)*d);
      const aRad=.5*(Math.abs(nx*a.ux+nz*a.uz)*a.w+Math.abs(-nx*a.uz+nz*a.ux)*a.d);
      // Intersecting mapped parts of the same building or podium must not be
      // mistaken for a building on the other side of a street.
      const gap=dist-bRad-aRad;if(gap<1.5)continue;
      const fall=1-cap((dist-R*.72)/(R*.28),0,1);
      const up=h-foot,over=h-roof,fromFoot=up/Math.sqrt(up*up+gap*gap),fromRoof=over>1?over/Math.sqrt(over*over+gap*gap):0;
      if(fromFoot*fall<=leastLow&&fromRoof*fall<=leastHigh)continue;
      const half=.5*(Math.abs(-nz*ux+nx*uz)*w+Math.abs(nz*uz+nx*ux)*d);
      const wide=Math.atan2(half,Math.max(gap,dist-bRad))+.26,edge=Math.cos(wide);
      for(let i=0;i<12;i++){
        const dot=azimuths[i][0]*nx+azimuths[i][1]*nz;
        if(dot<edge)continue;
        const part=cap((wide-Math.acos(cap(dot,-1,1)))/.52,0,1);
        low[i]=Math.max(low[i],fromFoot*part*fall);
        if(fromRoof)high[i]=Math.max(high[i],fromRoof*part*fall);
      }
      leastLow=least(low);if(fromRoof)leastHigh=least(high);
    }
  }
  // Means of the three overlapping angular samples around +X, +Z, -X, -Z.
  const mean=p=>[0,3,6,9].map(i=>(p[(i+11)%12]+p[i]*2+p[(i+1)%12])*.25);
  return [mean(low),mean(high)];
}

export function photoBuildingBytes(records,k,positions,anchors,style,reflectionRows){
  const cells=columns(records),byAnchor=new Map();
  for(const r of records)if(r)byAnchor.set(r.key,r);
  let previous='',record=null,prevAx=NaN,prevAz=NaN,row=-1,highestWall=-Infinity;const dim=v=>Math.round(255*Math.sqrt(Math.min(v,640)/640));
  const out=new Uint8Array(positions.length/3*4);
  for(let i=0;i<out.length/4;i++){
    const ax=anchors[2*i],az=anchors[2*i+1];
    if(!record||ax!==record.ax||az!==record.az){const id=key(ax,az);if(id!==previous){record=byAnchor.get(id);previous=id;}if(record){record.ax=ax;record.az=az;}}
    if(reflectionRows&&(ax!==prevAx||az!==prevAz)){
      // One record in the same anchor-run order as the live collision grid
      // and DEM drape, after any compaction or position quantization. No
      // rectangular mirror proxy may bridge a courtyard or deep concavity.
      prevAx=ax;prevAz=az;row=reflectionRows.length;highestWall=-Infinity;
      const rr=record?.fits?record:null;
      reflectionRows.push(rr?rr.x*k:0,rr?rr.z*k:0,rr?rr.w*k*.5:0,rr?rr.d*k*.5:0,rr?.ux??0,rr?.uz??0,
        rr?.base??0,rr?.h??0,-1,-1,ax,az);
    }
    const r=record;if(!r)continue;const at=4*i;
    if(reflectionRows&&r.fits){
      // The upper wall and flat roof indices read their current linear worker
      // colours, including when late ortho samples update the resident buffer.
      const y=positions[3*i+1];
      if(style[3*i+2]>.5&&y>highestWall){highestWall=y;reflectionRows[row+8]=i;}
      else if(style[3*i+2]<.5&&reflectionRows[row+9]<0&&Math.abs(y-r.h)<.08)reflectionRows[row+9]=i;
    }
    if(style[3*i+2]>.5){
      r.horizons??=horizons(r,cells);
      const t=cap((positions[i*3+1]-1.6)/Math.max(1,r.h-1.6),0,1);
      for(let j=0;j<4;j++)out[at+j]=Math.round(255*(r.horizons[0][j]*(1-t)+r.horizons[1][j]*t));
    }else if(r.fits){
      const x=positions[3*i]/k,z=positions[3*i+2]/k;
      out[at]=Math.round(255*cap((x*r.ux+z*r.uz-r.u0)/r.w,0,1));out[at+1]=Math.round(255*cap((-x*r.uz+z*r.ux-r.v0)/r.d,0,1));
      out[at+2]=dim(r.w);out[at+3]=dim(r.d);
    }
  }
  return out;
}
