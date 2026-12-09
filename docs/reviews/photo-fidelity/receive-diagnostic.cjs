function sampleCityReception(){
 const q=window.__bayTake,r=q.r,comp=window.__flyComposer,meshes=[],counts={};
 for(const name of ['satBuildings','satSkyline']){let count=0;r[name]?.object?.traverse(m=>{if(m.isMesh&&m.receiveShadow){meshes.push(m);count++;}});counts[name]=count;}
 if(!meshes.length)throw Error('No city receiving meshes at the shutter');
 const sample=()=>{comp.render(0);return q.renderer.domElement.toDataURL('image/png').split(',')[1];};
 const normal=sample();let off;try{meshes.forEach(m=>m.receiveShadow=false);off=sample();}finally{meshes.forEach(m=>m.receiveShadow=true);}
 return {counts,normal,withoutCityReception:off,restored:sample()};
}
module.exports={sampleCityReception};
