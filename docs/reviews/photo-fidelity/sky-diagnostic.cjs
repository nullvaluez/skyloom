// Isolated prism for the suspected horizontal plates. Only edit the existing
// three uniform components while submitting the real sky march, then restore.
function sampleFarLayers(){
 const q=window.__bayTake,renderer=q.renderer,c=q.cloud,comp=window.__flyComposer,march=c.r25.march,old=renderer.render,results={};
 const sites=[['uLivFar','z'],['uLookBank','w'],['uLivCirrus','y']];
 for(const [name,mask] of [['normal',0],['without-far-deck',1],['without-look-bank',2],['without-cirrus',4],['without-all-three',7]]){
  let draws=0,previous;renderer.render=function(scene,camera){if(scene!==c.scene||c.fullscreenMaterial!==march)return old.call(this,scene,camera);
   draws++;previous=sites.map(([n,k])=>march.uniforms[n]?.value?.[k]??null);
   sites.forEach(([n,k],i)=>{if(mask&(1<<i)&&previous[i]!=null)march.uniforms[n].value[k]=0;});
   try{return old.call(this,scene,camera);}finally{sites.forEach(([n,k],i)=>{if(previous[i]!=null)march.uniforms[n].value[k]=previous[i];});}};
  try{comp.render(0);if(draws!==1)throw Error('Expected exactly one actual marching draw, found '+draws);
   results[name]={png:renderer.domElement.toDataURL('image/png').split(',')[1],previous,overrides:sites.map(([n,k],i)=>mask&(1<<i)?n+'.'+k:null).filter(Boolean),draws};
  }finally{renderer.render=old;}
 }
 return results;
}
module.exports={sampleFarLayers};
