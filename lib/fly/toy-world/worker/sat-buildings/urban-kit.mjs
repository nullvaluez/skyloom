// Static Blender shells, emitted into the mapped building's own tile buffer.
// Blender XY is horizontal, Z is up. The tile's second axis points south.
// Bake the normalized coordinates once, outside the tile/building loops.
import * as meshes from './urban-meshes.mjs';

function template([name, { points, faces }]) {
  const width = 2 * Math.max(...points.map(p => p[0]));
  const depth = 2 * Math.max(...points.map(p => p[1]));
  const height = Math.max(...points.map(p => p[2]));
  return [name, { name, width, depth, height, faces,
    points: points.map(([x,y,z]) => [x / width, y / depth, z / height]) }];
}
const kit = Object.fromEntries(Object.entries(meshes).map(template));
const length = (a,b) => Math.hypot(b.x-a.x, b.y-a.y);

// No simplified outlines: a narrow courtyard, border cut or attached wing
// must never become the base of a freestanding inferred tower.
export function fitPlate(item, extent, metres) {
  if (item.elevated || item.truthFragment || item.polys.length !== 1) return null;
  const {outer:r, holes} = item.polys[0];
  if (holes.length || !(r.length === 4 || (r.length === 5 && !length(r[0],r[4])))) return null;
  let winding = 0, longest = 0, start = 0;
  for (let i = 0; i < 4; i++) {
    const a = r[i], b = r[(i+1)%4], c = r[(i+2)%4];
    if (a.x <= 0 || a.y <= 0 || a.x >= extent || a.y >= extent) return null;
    const x = b.x-a.x, y = b.y-a.y, u = c.x-b.x, v = c.y-b.y;
    const cross = x*v-y*u, d = x*x+y*y;
    // Bound skew to about 14 degrees and require strict convexity.
    if (!cross || cross*winding < 0 || Math.abs(x*u+y*v) > .25*Math.abs(cross)) return null;
    winding = cross;
    if (d > longest) { longest = d; start = i; }
  }
  const at = n => r[(start+n)%4];
  const [a,b,c,d] = winding < 0 ? [at(0),at(1),at(2),at(3)] : [at(1),at(0),at(3),at(2)];
  const width = (length(a,b)+length(c,d)) * metres * .5;
  const depth = (length(a,d)+length(b,c)) * metres * .5;
  return depth >= 5 && width/depth < 5 ? {a,b,c,d,width,depth,metres} : null;
}

// Bilinear fit preserves all four surveyed corners, including on a trapezoid.
// An accessory uses only the interior of the same plate. The fit is computed
// once per source point; independent face vertices preserve hard normals.
function stamp(mesh, push, plan, model, colors, bottom, top, w=1, d=1, dx=0, dy=0, facade=null) {
  const {a,b,c,d:far,metres} = plan;
  const points = model.points.map(([x,y,z]) => {
    const u = .5+dx+x*w, v = .5+dy+y*d;
    const left = (1-u)*(1-v), right = u*(1-v), back = u*v, last = (1-u)*v;
    const h = facade ? (z === 0 ? bottom : z*top) : bottom+z*(top-bottom);
    return {x:a.x*left+b.x*right+c.x*back+far.x*last,
            y:a.y*left+b.y*right+c.y*back+far.y*last, h};
  });
  for (const face of model.faces) {
    const role = face[0], wall = role === 'wall' || role === 'glazing';
    const half = wall ? length(points[face[1]],points[face[2]])*metres/(2*facade.uPeriod) : 0;
    let first, prev;
    for (let i = 1; i < face.length; i++) {
      const p = points[face[i]];
      const id = wall
        ? push(p.x,p.y,p.h,p.h === bottom ? facade.wallBase : colors[role],
               .5 + (i === 1 || i === 4 ? -half : half),p.h/facade.vPeriod)
        : push(p.x,p.y,p.h,colors[role]);
      if (i === 1) first = id;
      if (i >= 3) mesh.idx.push(first,prev,id);
      prev = id;
    }
  }
  const counts = mesh.urbanKit ??= {};
  counts[model.name] = (counts[model.name] || 0) + 1;
}

const shade = (color, scale) => color.map(v => Math.min(1,v*scale));

// Replace the existing stepped shell, never stack a second body on top.
export function emitUrbanBody(mesh, push, plate, style, b) {
  const {roofY, wallBottomY, wallTop, roofCol} = b;
  const model = roofY < 45 || plate.depth < 14 || style.family === 1
    ? kit.court : style.family === 4 || (style.family === 3 && style.seed % 2)
      ? kit.harbor : kit.exchange;
  const colors = {wall:wallTop, roof:roofCol, glazing:shade(wallTop,.84),
    shadow:shade(roofCol,.51), zinc:shade(wallTop,1.14), trim:shade(roofCol,1.24)};
  const flip = style.seed & 2 ? -1 : 1;
  stamp(mesh,push,plate,model,colors,wallBottomY,roofY,flip,flip,0,0,b);
}

export function roofSkin(plate, item, style) {
  if (!plate || item.h < 5 || item.h >= 16 || /\b(flat|dome|pyramidal|shed|gabled?)\b/i.test(item.archTags)) return null;
  if (style.family === 5 && plate.depth >= 16 && plate.depth < 55 && style.seed % 3 === 0)
    return {model:kit.works, rise:Math.min(2.8,item.h*.23,plate.depth*.09)};
  if (style.family !== 0 || !style.roofRise || item.areaM2 >= 600 || item.hash < .4) return null;
  return {model:style.seed % 4 ? kit.hip : kit.jerkinhead,
    rise:Math.min(3.6,item.h*.37,plate.depth*.33)*style.roofRise};
}

export function emitUrbanRoof(mesh, push, plate, skin, eave, roofCol, wallTop) {
  const colors = {tile:roofCol, trim:wallTop, zinc:roofCol, shadow:shade(roofCol,.38)};
  stamp(mesh,push,plate,skin.model,colors,eave,eave+skin.rise);
}

// One coherent mechanical installation in place of randomly oriented boxes.
// Keep at least 15% of each edge free for the coping and maintenance access.
export function emitEquipment(mesh, push, plate, y, name, tones, seed) {
  const model = kit[name];
  const size = .85 + .27*seed;
  const scale = Math.min(size, .62*plate.width/model.width, .62*plate.depth/model.depth);
  const w = model.width*scale/plate.width, d = model.depth*scale/plate.depth;
  const metal = name === 'lift' ? tones.penthouseCol : tones.hvacCol;
  const colors = {zinc:metal, timber:tones.tankCol, trim:shade(metal,1.24),
    vent:shade(metal,.14), shadow:shade(metal,.36)};
  stamp(mesh,push,plate,model,colors,y,y+model.height*scale,w,d,
    (.7-w)*(seed-.5),(.7-d)*(.5-seed));
}
