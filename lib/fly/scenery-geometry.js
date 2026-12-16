import { BufferAttribute, BufferGeometry, InstancedBufferAttribute } from 'three';
import { home, sedan, streetlight, tree, bush, outcrop } from './scenery-meshes.mjs';

// One BufferGeometry per existing pool. Face roles reuse the illumination
// atlases that are already bound to the instances. No per-placement work.
function geometry(p, idx, color, uv) {
  const g = new BufferGeometry();
  g.setAttribute('position',new BufferAttribute(new Float32Array(p),3));
  if (color) g.setAttribute('color',new BufferAttribute(new Float32Array(color),3));
  if (uv) g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const dark = [.75,.75], lights = {front:[.25,.75],rear:[.75,.25],lamp:[.25,.25]};
const paint = [1,1,1], glass = [.55,.64,.71], lamp = [.9,.9,.9];
export function streetGeometry(kind, moving=false) {
  const model = {home,sedan,streetlight}[kind];
  const pos=[], col=[], uv=[], idx=[];
  for (const [role,...face] of model.faces) {
    const start=pos.length/3;
    for (let i=0;i<face.length;i++) {
      const p=model.points[face[i]], height=p[1];
      pos.push(...p);
      if (role==='wall') {
        const ao=height===0?.8:1;
        col.push(1.42*ao,1.58*ao,1.76*ao);
        uv.push(i===1||i===2?.48:.02,Math.min(.98,.02+height*1.6));
      } else if (role==='roof') {
        const ridge=height===1?1.14:1;
        col.push(ridge,ridge,ridge);
        uv.push(.75,.1);
      } else {
        col.push(...(role==='glass'?glass:role==='lamp'?lamp:paint));
        uv.push(...((moving||role==='lamp') && lights[role] || dark));
      }
      if (i>1) idx.push(start,start+i-1,start+i);
    }
  }
  return geometry(pos,idx,col,uv);
}

// Use the original root at y=0, four azimuths and the same atlas quadrants.
// The two bent views supply the overhead footprint. Straight infills keep
// the trunk readable edge-on. Each view has its own UV seam.
export function nearTreeGeometry(capacity) {
  const positions=tree.points.flat(), indices=[], uv=[], normals=[];
  for (const [,a,b,c,d] of tree.faces) {
    const bottom=tree.points[a], side=tree.points[b];
    const dx=(side[0]-bottom[0])/2, dz=(side[2]-bottom[2])/2;
    const view=Math.round(Math.atan2(-dz,dx)*4/Math.PI);
    for (const [i,sign] of [[a,-1],[b,1],[c,1],[d,-1]]) {
      uv[2*i]=(view+(sign===1?.996:.004))*.25;
      uv[2*i+1]=(.996-tree.points[i][1]*.992)*.5;
      normals[3*i]=dx*sign*.32;
      normals[3*i+1]=.86;
      normals[3*i+2]=dz*sign*.32;
    }
    indices.push(a,b,c,a,c,d);
  }
  const g=geometry(positions,indices,null,uv);
  g.setAttribute('normal',new BufferAttribute(new Float32Array(normals),3));
  g.setAttribute('aFaceCamera',new BufferAttribute(new Float32Array(tree.points.length),1));
  g.setAttribute('aCanopyPhase',new InstancedBufferAttribute(new Float32Array(capacity),1));
  return g;
}

export function groundGeometry(stone) {
  const {points,faces}=stone?outcrop:bush;
  const colors=[], indices=[];
  for(const [,height] of points){
    const tone=stone?.71+.31*height:.55+.48*height;
    colors.push(tone,tone,tone);
  }
  for(const [,a,...rest] of faces)
    for(let i=1;i<rest.length;i++) indices.push(a,rest[i-1],rest[i]);
  return geometry(points.flat(),indices,colors);
}
