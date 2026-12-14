import { FEATHER_RADIUS, painterlyMaskBlend } from './painterly-mask.js';

export const maskCounts = { writes: 0, pixels: 0 };
// A disposable review page can verify the exact input of each atlas write.
// Live flights never build a second mask or retain a reference to the tile.
export function writeUltraMask(mask, neighbors, x0, y0, w, h) {
  maskCounts.writes++;
  maskCounts.pixels += w*h;
  const check = typeof window !== 'undefined' && window.__flyUltraReview && window.__flyCheckMask;
  if (!check) return ultraMaskBlend(mask, neighbors, x0, y0, w, h);
  return check(painterlyMaskBlend, ultraMaskBlend, [mask, neighbors, x0, y0, w, h]);
}

// Exact radius-three specialization. The shortest boundary path starts
// with a half step and adds at most two steps before saturation. Rank its
// nine possible distances with integer keys, not approximate weights for
// shading. Their order is identical for 7/5 and sqrt(2). Use the original
// Float32 distance and smoothstep for the output byte at each key.
const weights = new Uint8Array(31);
function fillWeight(key, d) {
  d = Math.fround(d);
  if (d >= 3) return;
  const t = d / 3;
  weights[key] = Math.round(t*t*(3-2*t)*255);
  fillWeight(key+10, d+1);
  fillWeight(key+14, d+Math.SQRT2);
}
fillWeight(5, 0.5);
fillWeight(7, Math.SQRT2/2);
weights[30] = 255;
const natural = new Uint8Array(256);
for (const id of [1,2,3,4,5,6,9,14]) natural[id] = 1;

export function ultraMaskBlend(mask, neighbors={}, x0=0, y0=0, w=mask.size, h=mask.size) {
  const {size,classes,exclusion,blend} = mask;
  if (FEATHER_RADIUS !== 3 || size < 3)
    return painterlyMaskBlend(mask,neighbors,x0,y0,w,h);
  const stride = w+6, rows = h+6;
  const ids = new Uint8Array(stride*rows), d = new Uint8Array(ids.length).fill(30);
  // Each row crosses at most three source masks. Resolve each span once.
  // Missing neighbours extend the centre tile edge, including the corners.
  for (let y=y0-3, i=0;y<y0+h+3;y++) {
    const dy = y<0 ? -1 : y>=size ? 1 : 0;
    for (let x=x0-3;x<x0+w+3;) {
      const dx = x<0 ? -1 : x>=size ? 1 : 0;
      const end = Math.min(x0+w+3, dx<0 ? 0 : dx===0 ? size : size+3);
      const src = dx||dy ? neighbors[`${dx},${dy}`] : mask;
      const m = src ?? mask;
      const sy = src ? y-dy*size : Math.max(0,Math.min(size-1,y));
      const step = !src && dx ? 0 : 1;
      let j = sy*size + (src ? x-dx*size : Math.max(0,Math.min(size-1,x)));
      for (;x<end;x++,j+=step) ids[i++] = m.exclusion[j]===255 ? 0 : m.classes[j];
    }
  }
  // Same directional dependencies as the reference. Non-natural classes
  // cannot propagate distances to a different class. The outermost ring
  // is read for IDs only. Its own distance would cost at least 3 to reach
  // the output, so no edge conditions are needed in the hot loops.
  for (let y=1;y<rows-1;y++) {
    const end = (y+1)*stride-1;
    for (let i=y*stride+1;i<end;i++) {
      const id = ids[i], up = i-stride;
      if (!natural[id]) continue;
      if (id!==ids[i-1] || id!==ids[up]) d[i]=5;
      else d[i]=Math.min(30, d[i-1]+10, d[up]+10,
        id===ids[up-1] ? d[up-1]+14 : 7, id===ids[up+1] ? d[up+1]+14 : 7);
    }
  }
  for (let y=rows-2;y>0;y--) {
    const end = y*stride;
    for (let i=end+stride-2;i>end;i--) {
      const id = ids[i], down = i+stride;
      if (!natural[id] || d[i]===5) continue;
      if (id!==ids[i+1] || id!==ids[down]) d[i]=5;
      else d[i]=Math.min(d[i], d[i+1]+10, d[down]+10,
        id===ids[down-1] ? d[down-1]+14 : 7, id===ids[down+1] ? d[down+1]+14 : 7);
    }
  }
  const out = new Uint8Array(w*h);
  for (let y=0,k=0;y<h;y++) {
    let j=(y+y0)*size+x0, i=(y+3)*stride+3;
    for (let x=0;x<w;x++,i++,j++) out[k++]=Math.min(blend[j],weights[d[i]]);
  }
  return out;
}
