// One local material page. The red channel carries photographic contrast,
// green carries the fraction of ambient light blocked by nearby walls, blue
// carries pavement coverage and alpha carries its linear diffuse reflectance.
// None of these channels contains the sun or exposure at load time.
const SIZE = 256, WORLD = 2 * Math.PI * 6378137;
export const DETAIL_REVISION = 1;
const widths = { motorway: 11.6, trunk: 10.4, primary: 9.6, secondary: 8.2, tertiary: 7.1, minor: 5.8, service: 3.6 };
const clamp = x => Math.max(0, Math.min(1, x));
const byte = v => Math.round(clamp(v) * 255);

// Store buffered provider coordinates once, normalised within the z14 tile.
// A subpage can then reject most features without re-decoding any rings.
export function indexScenery(vt,streets=false) {
  const rows = [];
  let bytes = 0;
  for (const name of ['building', 'transportation', 'water', 'aeroway']) {
    const layer = vt?.layers?.[name];
    if (!layer) continue;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i), p = f.properties, road = name === 'transportation';
      const path=streets && road && (p.class==='pedestrian' || (p.class==='path' &&
        ['footway','cycleway','path','pedestrian','steps'].includes(p.subclass)));
      const rail=streets && road && p.class==='rail' && p.subclass!=='subway';
      if (road ? f.type !== 2 || (!Object.hasOwn(widths,p.class) && !path && !rail) || p.brunnel === 'tunnel' ||
          p.brunnel === 'bridge' || p.brunnel === 'ford' || Number(p.layer) < 0 || (streets && Number(p.layer)>0) : f.type !== 3) continue;
      if (name === 'building' && Number(p.render_min_height ?? p.min_height) > 2) continue;
      const lanes = Number(p.lanes);
      const width = !road ? 0 : path ? (p.class==='pedestrian'?4.4:2.1) : rail ? 3.7 :
        lanes >= 1 && lanes <= 6 ? lanes * 3.25 + .8 : widths[p.class];
      const row = { name, width, path, rail, streets, motorway:p.class==='motorway',
        marked: road && width >= 7 && p.ramp !== 1,
        lanes: Number.isInteger(lanes) && lanes >= 1 && lanes <= 6 ? lanes : width >= 10 ? 3 : 2,
        rings: [], x0:Infinity, y0:Infinity, x1:-Infinity, y1:-Infinity };
      for (const path of f.loadGeometry()) {
        if (path.length < (road ? 2 : 3)) continue;
        const a = new Float32Array(path.length * 2);
        for (let j = 0; j < path.length; j++) {
          const x = a[j*2] = path[j].x / layer.extent, y = a[j*2+1] = path[j].y / layer.extent;
          row.x0 = Math.min(x,row.x0); row.x1 = Math.max(x,row.x1);
          row.y0 = Math.min(y,row.y0); row.y1 = Math.max(y,row.y1);
        }
        row.rings.push(a); bytes += a.byteLength + 64;
      }
      if (row.rings.length) { rows.push(row); bytes += 160; }
    }
  }
  return { rows, bytes };
}

// Even/odd fill, including courtyards. Run on a padded grid so a building in
// the next page casts exactly the same contact field up to the shared edge.
function fill(rings, n, sx, sy, scale, target, code) {
  let lo = n, hi = 0;
  for (const ring of rings) for (let j = 1; j < ring.length; j += 2) {
    const y = sy + ring[j]*scale;
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  const xs = [];
  for (let y = Math.max(0, Math.floor(lo)); y < Math.min(n, Math.ceil(hi)); y++) {
    const v = (y+.5-sy)/scale;
    xs.length = 0;
    for (const a of rings) for (let j = 0, k = a.length-2; j < a.length; k=j, j+=2) {
      if ((a[j+1]>v) !== (a[k+1]>v)) {
        xs.push(sx + scale*(a[j]+(a[k]-a[j])*(v-a[j+1])/(a[k+1]-a[j+1])));
      }
    }
    xs.sort((a,b)=>a-b);
    for (let q = 0; q+1 < xs.length; q+=2) {
      const start = Math.max(0, Math.ceil(xs[q]-.5)), end = Math.min(n, Math.ceil(xs[q+1]-.5));
      if (start < end) target.fill(code, y*n+start, y*n+end);
    }
  }
}

// Two chamfer sweeps approximate distance to the union of all ground-floor
// walls. At 2.4 m/texel a single blurred pixel would swallow most side yards.
function distanceField(mask, n) {
  const d = new Float32Array(n*n);
  for (let i=0; i<d.length; i++) d[i] = mask[i]===1 ? 0 : 100;
  for (let y=1; y<n; y++) for (let x=1; x<n-1; x++) {
    const i = y*n+x;
    d[i] = Math.min(d[i], d[i-1]+1, d[i-n]+1, Math.min(d[i-n-1],d[i-n+1])+Math.SQRT2);
  }
  for (let y=n-2; y>=0; y--) for (let x=n-2; x>0; x--) {
    const i = y*n+x;
    d[i] = Math.min(d[i], d[i+1]+1, d[i+n]+1, Math.min(d[i+n-1],d[i+n+1])+Math.SQRT2);
  }
  return d;
}

// Integrate lanes in metres across a texel. The road is a material on the
// terrain, so it follows every DEM refinement, shadow, and runway deformation.
function street(row, sx, sy, scale, metres, pixels) {
  const half = row.width/2;
  const walk = row.path||row.rail ? 0 : row.streets && !row.motorway && row.width>5 ? 1.72 :
    row.width > 5 && row.width < 10 ? 1.18 : .48;
  const radius = (half+walk)/metres + 1;
  for (const path of row.rings) {
    let arc = 0;
    for (let j=2; j<path.length; j+=2) {
      const ax = sx+scale*path[j-2], ay = sy+scale*path[j-1];
      const bx = sx+scale*path[j], by = sy+scale*path[j+1];
      const dx = bx-ax, dy = by-ay, length = Math.hypot(dx,dy);
      if (length < .001) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax,bx)-radius));
      const x1 = Math.min(SIZE, Math.ceil(Math.max(ax,bx)+radius));
      const y0 = Math.max(0, Math.floor(Math.min(ay,by)-radius));
      const y1 = Math.min(SIZE, Math.ceil(Math.max(ay,by)+radius));
      // Clip to each scanline too. Long diagonal motorways should cost
      // proportional to their paved area, not the area of a whole tile.
      for (let y=y0; y<y1; y++) {
        const v = y+.5-ay;
        const mid = ax + dx*(dy ? v/dy : 0), spread = dy ? radius*length/Math.abs(dy) : Infinity;
        const left = Math.max(x0, Math.floor(mid-spread)), right = Math.min(x1, Math.ceil(mid+spread));
        for (let x=left; x<right; x++) {
          const u = x+.5-ax, t = clamp((u*dx+v*dy)/(length*length));
          const cross = Math.hypot(u-dx*t,v-dy*t)*metres;
          const edge = half-cross, coverage = clamp(.5+(edge+walk)/metres);
          if (!coverage) continue;
          const asphalt = clamp(.5+edge/metres);
          const lane = (row.width-.8)/row.lanes;
          const laneX = cross+half-.4, divisor = Math.round(laneX/lane);
          const seam = Math.abs(laneX-divisor*lane), dist = arc+t*length*metres;
          const painted = row.marked && divisor>=0 && divisor<=row.lanes;
          const solid = divisor===0 || divisor===row.lanes;
          const dash = solid ? 1 : clamp(.5+(1.65-Math.abs(dist%10-5))/metres);
          const paint = painted ? dash * Math.max(0, Math.min(.16, metres, (.16+metres)*.5-seam))/metres : 0;
          const track = Math.abs(seam-lane*.28);
          const wear = Math.max(0,1-track/Math.max(.45,metres)) * Math.min(1,.5/metres);
          let value = .205*(1-asphalt) + asphalt*(.094-wear*.016+paint*.47);
          if(row.streets){
            if(row.path) value=.263-.052*clamp(.55-edge/metres);
            else if(row.rail){
              const iron=clamp((.19+metres*.5-Math.abs(cross-.718))/metres);
              value=.087+iron*.23-.019*clamp(.66-Math.abs((dist%.72)-.36)/metres);
            } else {
              const curb=clamp((.21+metres*.5-Math.abs(edge+.12))/metres);
              const slab=clamp((.035+metres*.5-Math.abs(dist%2.8-1.4))/metres);
              const gutter=clamp((.32+metres*.5-Math.abs(edge-.26))/metres);
              const road=.067-wear*.014+paint*.69;
              value=(.255-.044*slab)*(1-asphalt)+road*asphalt+.137*curb-.035*gutter;
            }
          }
          const i = (y*SIZE+x)*4;
          // Union at intersections. Prefer a continuous carriageway over
          // a second road's shoulder. No accumulation at shared segment caps.
          const score = byte(coverage*(row.path?.61:row.rail?.7:.78+.22*asphalt));
          if (score>pixels[i+2] || (score===pixels[i+2] && byte(value)<pixels[i+3])) {
            pixels[i+2] = score; pixels[i+3] = byte(value);
          }
        }
      }
      arc += length*metres;
    }
  }
}

// A locally normalised luminance band. It cannot move a region's white
// balance or repaint it when the parent mosaic is from another season.
function contrastBand(image, out) {
  if (!image) return;
  const n = SIZE+1, sat = new Float32Array(n*n);
  for (let y=0; y<SIZE; y++) {
    let sum = 0;
    for (let x=0; x<SIZE; x++) {
      const k = (y*SIZE+x)*4;
      sum += (image[k]*.22+image[k+1]*.70+image[k+2]*.08)/255;
      sat[(y+1)*n+x+1] = sat[y*n+x+1]+sum;
    }
  }
  for (let y=0; y<SIZE; y++) for (let x=0; x<SIZE; x++) {
    const i=(y*SIZE+x)*4, x0=Math.max(0,x-4), x1=Math.min(SIZE,x+5);
    const y0=Math.max(0,y-4), y1=Math.min(SIZE,y+5);
    const mean=(sat[y1*n+x1]-sat[y1*n+x0]-sat[y0*n+x1]+sat[y0*n+x0])/((x1-x0)*(y1-y0));
    const luma=(image[i]*.22+image[i+1]*.70+image[i+2]*.08)/255;
    const contrast=(luma-mean)/(.16+mean);
    out[i]=Math.min(255,Math.max(1,Math.round(128+150*contrast)));
  }
}

export function bakePage(index, image, x, y, z) {
  const factor = 2 ** (z-14), scale = SIZE*factor;
  const sx = -(x%factor)*SIZE, sy = -(y%factor)*SIZE;
  const metres = WORLD / (2**z*SIZE*Math.cosh(Math.PI*(1-2*(y+.5)/2**z)));
  const pad = Math.ceil(10/metres)+2, n = SIZE+2*pad;
  const mask = new Uint8Array(n*n), pixels = new Uint8Array(SIZE*SIZE*4);
  const margin = pad+Math.ceil(14/metres);
  let roads = 0, buildings = 0;
  for (const row of index.rows) {
    if (sx+row.x1*scale < -margin || sy+row.y1*scale < -margin ||
        sx+row.x0*scale > SIZE+margin || sy+row.y0*scale > SIZE+margin) continue;
    if (row.width) { street(row,sx,sy,scale,metres,pixels); roads++; }
    else {
      const wall = row.name==='building';
      if (wall) buildings++;
      fill(row.rings,n,sx+pad,sy+pad,scale,mask,wall?1:2);
    }
  }
  const distance = buildings ? distanceField(mask,n) : null;
  for (let j=0; j<SIZE; j++) for (let i=0; i<SIZE; i++) {
    const k=(j*SIZE+i)*4, m=(j+pad)*n+i+pad;
    pixels[k]=128;
    if (mask[m]) pixels[k+2]=pixels[k+3]=0;
    if (distance && mask[m]!==2) {
      const metresAway=Math.max(0,distance[m]-.45)*metres;
      pixels[k+1]=byte(Math.max(0,1-metresAway/9)**3);
    }
  }
  contrastBand(image,pixels);
  return { revision:DETAIL_REVISION, pixels, roads, buildings, photo:!!image };
}

// The vector worker already owns the network semaphore and the tile cache.
// A bounded map of *promises* also joins simultaneous sibling-page decodes.
export function createPageBaker(readVector) {
  const parents = new Map();
  let bytes = 0;
  function parent(x,y,streets) {
    const key = x+'/'+y+'/'+Number(streets);
    if (parents.has(key)) {
      const entry = parents.get(key);
      parents.delete(key); parents.set(key,entry);
      return entry.job;
    }
    const entry = { bytes:0 };
    entry.job = readVector(x,y).then(vt=>indexScenery(vt,streets)).then(index=>{
      if (parents.get(key)===entry) {
        entry.bytes=index.bytes; bytes+=index.bytes;
        while (bytes>12*1024*1024 || parents.size>12) {
          const oldest = parents.keys().next().value;
          bytes-=parents.get(oldest).bytes; parents.delete(oldest);
        }
      }
      return index;
    }).catch(error=>{
      if (parents.get(key)===entry) parents.delete(key);
      throw error;
    });
    parents.set(key,entry);
    return entry.job;
  }
  let ctx;
  return async function page(x,y,z,blob,streets=false) {
    const divisor=2**(z-14);
    const index = await parent(Math.floor(x/divisor), Math.floor(y/divisor),streets);
    let image;
    if (blob && typeof OffscreenCanvas!=='undefined') {
      const bitmap = await createImageBitmap(blob);
      try {
        ctx ??= new OffscreenCanvas(SIZE,SIZE).getContext('2d',{willReadFrequently:true});
        if (ctx && bitmap.width===SIZE && bitmap.height===SIZE) {
          ctx.drawImage(bitmap,0,0);
          image=ctx.getImageData(0,0,SIZE,SIZE).data;
        }
      } finally { bitmap.close(); }
    }
    return bakePage(index,image,x,y,z);
  };
}
