// Daytime counterparts to the glows. All hard parts use one instanced box,
// including the numerals on the remaining-distance signs. Local metres,
// draped on the same published field version as the light sources.
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { runwayCoords, runwayPoint } from './airfield-model.js';
import { patchAirfieldMaterial } from './airfield-materials.js';

const numerals = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
const spans = {
  a:[0,.38,.48,.092], b:[.2,.19,.09,.38], c:[.2,-.19,.09,.38], d:[0,-.38,.48,.092],
  e:[-.2,-.19,.09,.38], f:[-.2,.19,.09,.38], g:[0,0,.48,.09],
};

export function runwayFixtures(field) {
  const r=field.activeRunway, parts=[];
  const metal=0x5e6970, cream=0xeee9d6, amber=0xdb8f21, black=0x161b20;
  // Local +z points towards the approaching pilot, +x towards their right.
  const box=(x,z,y,w,h,d,colour,dir=1)=>parts.push({x,z,y,w,h,d,colour,dir});
  for (const l of field.lights) {
    if (!['edge','threshold','papi','approach','rabbit'].includes(l.group) || l.h<.25) continue;
    const {s,c}=runwayCoords(r,l.x,l.z);
    if (Math.abs(c)>r.halfW+65 || s < -1000 || s > r.length+1000) continue;
    const papi=!!l.papi, edge=l.group==='edge';
    if (field.compact && !papi && !edge) continue;
    const cap=papi?.38:.16;
    box(l.x,l.z,(l.h-cap*.5)*.5-.04,papi?.13:.075,l.h-cap*.5+.08,papi?.17:.075,edge?amber:metal);
    box(l.x,l.z,l.h,papi?.98:.2,cap,papi?.64:.2,cream);
    if (papi) box(l.x,l.z,l.h,.78,.17,.66,black);
  }
  // On either side a board faces the corresponding approach. Omit one
  // where the sign would obstruct an exit or a crossing.
  if (r.length>1150) for (const dir of [1,-1]) {
    for (let n=1; n*304.8<r.length-120; n++) {
      const [x,z]=runwayPoint(r,dir===1?r.length-n*304.8:n*304.8,dir*(r.halfW+r.shoulder+9));
      if (field.coverage.paved(x,z,-1,2)) continue;
      const width=n>=10?1.58:1.22;
      box(x,z,.83,width,1.18,.22,black,dir);
      for (const side of [-1,1]) box(x+side*r.uz*.39,z-side*r.ux*.39,.12,.07,.42,.08,metal);
      const digits=String(n);
      for (let i=0;i<digits.length;i++) for (const stroke of numerals[digits[i]]) {
        const [dx,dy,w,h]=spans[stroke], a=(dx+(i-(digits.length-1)*.5)*.64)*dir;
        box(x-r.uz*a-r.ux*.119*dir,z+r.ux*a-r.uz*.119*dir,.83+dy,w,h,.022,cream,dir);
      }
    }
  }
  if (!parts.length) return null;
  const geometry=new BoxGeometry(), material=new MeshStandardMaterial({roughness:.79,metalness:.08});
  patchAirfieldMaterial(material,'fixtures');
  const mesh=new InstancedMesh(geometry,material,parts.length);
  mesh.name='airfield:runway-fixtures';
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  const mat=new Matrix4(), dimensions=new Vector3(), color=new Color(), yaw=Math.atan2(-r.ux,-r.uz);
  parts.forEach((p,i)=>mesh.setColorAt(i,color.setHex(p.colour)));
  const update=()=>{
    for (let i=0;i<parts.length;i++) {
      const p=parts[i], ground=field.heights.heightAt(p.x,p.z);
      mat.makeRotationY(yaw+(p.dir===1?0:Math.PI)).scale(dimensions.set(p.w,p.h,p.d));
      mat.setPosition(p.x,(ground??-10000)+.05+p.y,p.z);
      mesh.setMatrixAt(i,mat);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
  field.group.add(mesh);
  field.disposables.push(geometry,material,mesh);
  field.stats.fixtures=parts.length;
  return {mesh,update};
}
