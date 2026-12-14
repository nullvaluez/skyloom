import * as T from 'three';

// Close-up replacement for the low-sided tyres only. Preserve the original
// gear mounts and oleo travel. Pivot each main bogie about its centre so the
// two axles share the pavement through nose-down rotation.
export function wheelDetail(gear,profile) {
  const r=profile.wheelRadius;
  const rubber=new T.MeshStandardMaterial({color:0x20222a,roughness:.7});
  const metal=new T.MeshStandardMaterial({color:0x9c9e9f,metalness:.72,roughness:.32});
  const hub=new T.MeshStandardMaterial({color:0x434653,metalness:.45,roughness:.49});
  function turn(section){
    return new T.LatheGeometry(section.map(([x,y])=>new T.Vector2(x*r,y*r)),48).rotateZ(Math.PI/2);
  }
  const tyre=turn([[.45,-.26],[.53,-.29],[.58,-.3],[.66,-.32],[.74,-.325],[.87,-.29],
    [.95,-.24],[.988,-.19],[1,-.14],[1,-.088],[.983,-.08],[.983,-.065],[1,-.06],
    [1,.06],[.983,.065],[.983,.08],[1,.088],[1,.14],[.988,.19],[.95,.24],[.87,.29],
    [.74,.325],[.66,.32],[.58,.3],[.53,.29],[.45,.26]]);
  const rim=turn([[.49,-.28],[.49,.28],[.474,.30],[.44,.30],[.43,.276],[.41,.26],[.32,.26],
    [.28,.28],[.24,.3],[.18,.30],[.15,.34],[.11,.35],[.09,.35],[.08,.32],[0,.32]]);
  const hole=new T.CylinderGeometry(.043,.043,.011,12).rotateZ(Math.PI/2);
  const bogies=[];
  const bolts=[];
  gear.legs.forEach((leg,i)=>{
    const [x,y,z]=profile.gearPoints[i];
    const carrier=new T.Group();
    carrier.position.set(x,y,z);
    gear.root.add(carrier);
    bogies.push(carrier);
    for(const child of leg.children) {
      if(child.material.color.getHex()===0x172026) child.visible=false;
    }
    for(const row of i<2?[-1,1]:[0]) for(const side of [-1,1]) {
      const pivot=new T.Group();
      pivot.position.set(side*r*.48,0,row*r*.825);
      carrier.add(pivot);
      const tyreMesh=new T.Mesh(tyre,rubber);
      tyreMesh.castShadow=true;
      const face=new T.Mesh(rim,metal);
      if(side>0) face.rotation.y=Math.PI;
      pivot.add(tyreMesh,face);
      const apertures=new T.InstancedMesh(hole,hub,10);
      for(let k=0;k<10;k++) {
        const a=k*Math.PI/5;
        apertures.setMatrixAt(k,new T.Matrix4().makeTranslation(side*.265*r,.37*r*Math.cos(a),.37*r*Math.sin(a)));
      }
      pivot.add(apertures);
      bolts.push({pivot,nose:i===2});
    }
  });
  return (pose,contact)=>{
    for (const [i,bogie] of bogies.entries()){
      bogie.position.y=profile.gearPoints[i][1]+pose.oleo;
      bogie.rotation.x=i===2 ? 0 : -pose.pitch;
    }
    for(const {pivot,nose} of bolts){
      const distance=contact==null ? 0 : pose.along-contact;
      pivot.rotation.x=-Math.max(0,distance-(nose?67:0))/r;
    }
  };
}
