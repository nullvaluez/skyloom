// Numerically exercise the derivative-plane kernel on actual orthographic
// directional shadow projections. Includes grazing fallback, both depth
// conventions, horizontal, slanted and vertical receiver triangles.
import assert from 'node:assert/strict';
import {DirectionalLight,Matrix4,Vector3} from 'three';
const vec=(x,y,z)=>new Vector3(x,y,z);
let cases=0,guard=0,tests=0,oldSelf=0,missedCaster=0,self=0,worst=0;
for(const elev of [1,7,23,50,82])for(const az of [.0,1.33,2.1])for(const extent of [185,5650])
for(const size of [512,1536])for(const angle of [0,.31,1.67])for(const tilt of [0,.39,Math.PI/2])
for(const reversed of [false,true]){
 const key=new DirectionalLight();key.shadow.camera.left=key.shadow.camera.bottom=-extent*.5;
 key.shadow.camera.right=key.shadow.camera.top=extent*.5;key.shadow.camera.near=1;key.shadow.camera.far=14000;
 key.shadow.camera.updateProjectionMatrix();
 const e=elev*Math.PI/180;key.position.set(Math.cos(e)*Math.sin(az),Math.sin(e),Math.cos(e)*Math.cos(az)).multiplyScalar(4500);
 key.updateMatrixWorld();key.target.updateMatrixWorld();key.shadow.updateMatrices(key);
 const mat=new Matrix4().copy(key.shadow.matrix);
 const P=(v)=>{const a=v.clone().applyMatrix4(mat);if(reversed)a.z=1-a.z;return a;};
 const along=vec(Math.cos(angle),0,Math.sin(angle)),up=vec(-Math.sin(angle)*Math.sin(tilt),Math.cos(tilt),Math.cos(angle)*Math.sin(tilt));
 const X=vec(4,17,1),p=P(X);
 const du=P(X.clone().addScaledVector(along,1.6).addScaledVector(up,.3)).sub(p);
 const dv=P(X.clone().addScaledVector(along,-.4).addScaledVector(up,1.2)).sub(p);
 const plane=du.clone().cross(dv);
 const dz=[-plane.x/(plane.z*size),-plane.y/(plane.z*size)];
 cases++;if(Math.abs(plane.z)<1e-15||Math.max(...dz.map(Math.abs))>.003){guard++;continue;}
 // A fourth point on the same physical triangle projects to the predicted depth.
 const q=P(X.clone().addScaledVector(along,3.6).addScaledVector(up,-2.26));
 const pred=p.z+(q.x-p.x)*size*dz[0]+(q.y-p.y)*size*dz[1];worst=Math.max(worst,Math.abs(pred-q.z));
 for(let i=0;i<5;i++)for(const px of [.07,.31,.89])for(const py of [.05,.56,.91]){
  const radius=Math.sqrt((i+.5)/5)*1.4,angle=i*2.399963,offset=[Math.cos(angle)*radius,Math.sin(angle)*radius],sign=reversed?1:-1;
  const refX=dz[0]*sign>=0?1:0,refY=dz[1]*sign>=0?1:0;
  const depth=(x,y)=>p.z+dz[0]*(offset[0]+x-px)+dz[1]*(offset[1]+y-py);
  const bias=sign*1e-6,candidate=depth(refX,refY)+bias;
  const clearance=Math.abs(dz[0])+Math.abs(dz[1])+2e-6;
  for(const cx of [0,1])for(const cy of [0,1]){
   tests++;const stored=depth(cx,cy);self+=Number(sign*(candidate-stored)<0);
   oldSelf+=Number(sign*(p.z+bias-stored)<0);
   missedCaster+=Number(sign*(candidate-(stored+sign*clearance))>=0);
  }
 }
}
assert(guard>0&&guard<cases/3);assert(tests>100000&&oldSelf>tests*.2&&self===0&&missedCaster===0&&worst<1e-10);
console.log(JSON.stringify({planes:cases,grazingFallback:guard,testedComparisons:tests,stockSelfFailures:oldSelf,correctedSelfFailures:self,missedDistinctCasters:missedCaster,worstPlaneDepthError:worst}));
