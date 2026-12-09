// Actual same-frame cloud sampling comparisons. Restore every uniform after
// the draw. These are diagnostic images only and never replace native game frames.
function sampleCloudSettings(){
 const q=window.__bayTake,renderer=q.renderer,c=q.cloud,comp=window.__flyComposer,old=renderer.render,rows={};
 const recipes=[['normal',null,null],['steps-96',96,null],['range-22km',null,22000],['steps-96-range-22km',96,22000]];
 for(const [name,steps,range] of recipes){
  const draws=[];
  renderer.render=function(scene,camera){if(scene!==c.scene)return old.call(this,scene,camera);
   const m=c.fullscreenMaterial,u=m?.uniforms;if(!u)return old.call(this,scene,camera);
   const originals={steps:u.steps?.value,range:u.rangeM?.value,fade:u.uR25Fade?.value?.toArray()};
   try{if(steps&&u.steps)u.steps.value=steps;if(range&&u.rangeM)u.rangeM.value=range;if(range&&u.uR25Fade)u.uR25Fade.value.set(16000,22000);
    draws.push({name:m===c.r25.march?'march':m===c.r25.composite?'composite':m.name,originals,applied:{steps:u.steps?.value,range:u.rangeM?.value,fade:u.uR25Fade?.value?.toArray()}});
    return old.call(this,scene,camera);
   }finally{if(originals.steps!=null)u.steps.value=originals.steps;if(originals.range!=null)u.rangeM.value=originals.range;if(originals.fade)u.uR25Fade.value.fromArray(originals.fade);}
  };
  try{comp.render(0);if(draws.filter(d=>d.name==='march').length!==1)throw Error('The diagnostic did not see the stock march');
   rows[name]={png:renderer.domElement.toDataURL('image/png').split(',')[1],draws};
  }finally{renderer.render=old;}
 }
 return {clock:q.times??null,world:q.r.flight.pos.toArray(),quaternion:q.r.camera.quaternion.toArray(),source:'Camera and game state held. Stock GPU march, real cloud filter, original AA and tone. 22 km variant alters only range and the 16–22 km fade. No offline image operations.',rows};
}
module.exports={sampleCloudSettings};
