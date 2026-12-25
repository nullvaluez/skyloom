// The raw footprint census still owns the cell. In the opt-in worker mask,
// values 128..227 describe one fallback body in a supported but unrepresented
// cell. 0 is ordinary procedural terrain, 1..127 remain mapped, 255 is held.
// Data is local to one z14 tile, including during cache eviction and warps.
const GRID=16;
export const GAP=128;
export const GAP_END=228;
/** FINISH_HOMES: 120 to 126, a cell whose houses HOMES draws itself out to eight kilometres, by how many stand there; the fill takes them over from there on (fill-gen.js). */
export const HOMED=120;
export const isHomed=(code)=>code>=HOMED&&code<=HOMED+6;
/** homes: how many stand in each cell (finish/homes/far-rows.js). */
export function homedMask(mask,homes){
  if(homes)for(let i=0;i<256;i++)if(homes[i]>1)mask[i]=HOMED+Math.min(6,homes[i]>>1);
  return mask;
}

// Anchor to the longest roof edge in this cell and quantize its direction
// and centroid to fit the existing one-byte-per-cell worker transfer.
export function rememberRoof(layout, cell, ring, centroid, scale) {
  let longest=0,dx=0,dy=0;
  for(let i=1;i<ring.length;i++){
    const x=ring[i].x-ring[i-1].x, y=ring[i].y-ring[i-1].y;
    const length=x*x+y*y;
    if(length>longest){longest=length;dx=x;dy=y;}
  }
  if(longest<=layout.edge[cell])return;
  layout.edge[cell]=longest;
  const bin=v=>Math.max(0,Math.min(4,Math.round((v*scale%1-.2)/.15)));
  const angle=Math.round(Math.atan2(dy,dx)*4/Math.PI)&3;
  layout.anchor[cell]=GAP+25*angle+5*bin(centroid.y)+bin(centroid.x);
}

function coverRect(mask,x0,y0,x1,y1){
  for(let j=Math.max(0,y0|0);j<=Math.min(15,Math.floor(y1));j++)
    mask.fill(1,16*j+Math.max(0,Math.min(16,Math.floor(x0))),16*j+Math.max(0,Math.min(16,Math.floor(x1)+1)));
}

// Test the conservative bounding circle of each proposed low-rise against
// feature edges and polygon interiors. A lake's bounds can cover a whole
// neighbourhood on the opposite bank, so a bounding box alone is insufficient.
function intersects(lines,x,y,r,polygon){
  let inside=false;
  for(const line of lines){
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
      if(polygon && (a.y>y)!==(b.y>y) && x<a.x+dx*(y-a.y)/dy)inside=!inside;
      if(x<Math.min(a.x,b.x)-r||x>Math.max(a.x,b.x)+r||y<Math.min(a.y,b.y)-r||y>Math.max(a.y,b.y)+r)continue;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
      if((x-a.x-t*dx)**2+(y-a.y-t*dy)**2<=r*r)return true;
    }
  }
  return inside;
}

function excludeLand(vt,candidates,mask,streets){
  for(const name of ['water','waterway','aeroway','park','landuse','landcover','transportation']){
    const layer=vt.layers[name];
    if(!layer)continue;
    const cell=layer.extent/GRID;
    for(let n=0;n<layer.length;n++){
      const f=layer.feature(n);
      const kind=f.properties.class;
      if(name==='landuse'&&!/^(airport|aerodrome|runway|park|grass|wood|forest|cemetery|pitch|stadium|golf_course|recreation_ground|military|farmland|orchard|vineyard|nature_reserve)$/.test(kind))continue;
      if(name==='landcover'&&!/^(wood|grass|wetland|farmland|ice|sand|rock)$/.test(kind))continue;
      if(name==='transportation'&&f.properties.brunnel==='tunnel')continue;
      if(streets&&name==='transportation'&&/^(motorway|trunk|primary|secondary|tertiary|minor)$/.test(kind)&&f.type===2)continue;
      const lines=f.loadGeometry();
      for(let j=candidates.length-1;j>=0;j--){
        const p=candidates[j];
        if(!intersects(lines,p.x*cell,p.y*cell,cell*(name==='transportation' ? .195 : .18),f.type===3))continue;
        mask[p.index]=1;
        candidates.splice(j,1);
        if(!candidates.length)return;
      }
    }
  }
}

function streetAt(anchor,i,j,streets){
  if(!streets)return false;
  const width=streets.G/GRID;
  const x=(i+.2+((anchor-GAP)%5)*.15)*width;
  const y=(j+.2+(Math.floor((anchor-GAP)/5)%5)*.15)*width;
  const pad=.17*width+1;
  for(let row=Math.floor(y-pad);row<=Math.ceil(y+pad);row++){
    for(let col=Math.floor(x-pad);col<=Math.ceil(x+pad);col++){
      if(streets.grid[row*streets.G+col])return true;
    }
  }
  return false;
}

export function districtMask(cells,layout,instances,tile,streets){
  const mask=cells.slice();
  for(let n=0;n<256;n++)if(mask[n]>=GAP)mask[n]=127;
  const blocked=new Uint8Array(256);
  const {pos,dim,n}=instances;
  const k=GRID/tile.tileSpan;
  for(let p=0;p<n;p++){
    const x=8+pos[2*p]*k,y=8+pos[2*p+1]*k;
    // Enclosing circle includes every yaw and every piece of a split plate.
    const r=(dim[p*4]+dim[p*4+1])*k;
    coverRect(blocked,x-r,y-r,x+r,y+r);
  }
  const candidates=[];
  // Keep boundary cells mapped, including neighbours whose tile is not here.
  for(let j=1;j<15;j++)for(let i=1;i<15;i++){
    const c=j*16+i;
    if(blocked[c]||cells[c]<2||!layout.anchor[c])continue;
    let occupied=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
      if((dx||dy)&&cells[c+16*dy+dx])occupied++;
    if(occupied<4||streetAt(layout.anchor[c],i,j,streets))continue;
    mask[c]=layout.anchor[c];
    const slot=mask[c]-GAP;
    candidates.push({index:c,x:i+.2+(slot%5)*.15,y:j+.2+(Math.floor(slot/5)%5)*.15});
  }
  if(candidates.length)excludeLand(tile.vt,candidates,mask,streets);
  return mask;
}
