// Playwright-serializable, read-only observation of the *last upload to the
// live PMREM sky program*. The framebuffer can have a different material
// bound when this is called. getUniform(program,location) is program-local.
function inspectCloudIBL(){
 const r=window.__fly,comp=window.__flyComposer,R=comp?.getRenderer?.(),gl=R?.getContext();
 const cloud=comp?.passes?.find(p=>p.r25&&p.uniforms?.phase&&typeof p.driftX==='number');
 if(!gl||!cloud)return{ready:false,reason:'Waiting for the scene and cloud march'};
 const sceneEnv=r.cinemaIBL||{},rows=[];
 for(const item of R.info.programs){
   const p=item.program;if(!p||!gl.getProgramParameter(p,gl.LINK_STATUS))continue;
   const layer=gl.getUniformLocation(p,'uPhotoEnvLayer');if(!layer)continue;
   const get=n=>{const l=gl.getUniformLocation(p,n);if(!l)return null;const v=gl.getUniform(p,l);return ArrayBuffer.isView(v)?Array.from(v):v;};
   rows.push({observer:get('uPhotoEnvObserver'),layer:Array.from(gl.getUniform(p,layer)),weatherUnit:get('uPhotoEnvWeather'),noiseUnit:get('uPhotoEnvNoise'),
     cumulusUnit:get('uPhotoEnvCumulus'),neighboursUnit:get('uPhotoEnvNeighbours'),bankUnit:get('uPhotoEnvBanks')});
 }
 const t=cloud.r25.uniforms.uPhotoWeather?.value,n=cloud.uniforms.cinemaNoiseVolume?.value;
 const texture=v=>{if(!v)return null;const h=R.properties.get(v).__webglTexture;return{width:v.image?.width||0,height:v.image?.height||0,depth:v.image?.depth||1,bytes:v.image?.data?.byteLength||0,uploaded:!!h&&gl.isTexture(h)};};
 const weather=texture(t),noise=texture(n),cumulus=texture(cloud.photoCumulus),neighbours=texture(cloud.photoNeighbours),banks=texture(cloud.banks);
 const usesVolume=!!cloud.r25.uniforms.uPhotoCumulus;
 const fullVolume=!usesVolume||(cumulus?.uploaded&&cumulus?.bytes===3145728&&neighbours?.uploaded&&neighbours?.bytes===524288&&banks?.uploaded&&banks?.bytes===4096);
 const proof={profile:r.cinemaProfile?.name,deviceCubeFaceSize:sceneEnv.size,width:sceneEnv.width,height:sceneEnv.height,liveReadiness:sceneEnv.cloudField??0,
   shaderUpload:rows,weather,noise,cumulus,neighbours,banks,usesVolume,drawn:!!cloud.stats?.r25&&cloud.needsSwap};
 const ready=!!(proof.drawn&&sceneEnv.cloudField>.98&&sceneEnv.size>0&&weather?.uploaded&&weather?.bytes===1048576&&noise?.uploaded&&noise?.bytes===524288&&fullVolume&&
   rows.some(v=>{const units=usesVolume?[v.weatherUnit,v.noiseUnit,v.cumulusUnit,v.neighboursUnit,v.bankUnit]:[v.weatherUnit,v.noiseUnit];return v.layer[3]>.98&&v.layer[1]>0&&v.layer[2]>0&&v.observer?.[3]>0&&units.every(Number.isInteger)&&new Set(units).size===units.length;}));
 return{ready,...proof};
}
module.exports={inspectCloudIBL};
