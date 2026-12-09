function sampleRoadLayer(){
 const r=window.__bayTake.r,renderer=window.__bayTake.renderer,scene=window.__bayTake.root,road=r.satRoads?.object,composer=window.__flyComposer;
 if(!road||!road.parent)throw Error('No attached satellite road layer at the shutter');
 const bridgeGroups=[];scene.traverse(o=>{if(o.type==='Group'&&/bridge/i.test(o.name||''))bridgeGroups.push(o);});
 const list=[['normal',[]],['without-sat-roads',[road]]];if(bridgeGroups.length)list.push(['without-bridge-layers',bridgeGroups]);
 const rows={};for(const [name,items] of list){const old=items.map(m=>m.visible);try{items.forEach(m=>m.visible=false);composer.render(0);
   rows[name]={data:renderer.domElement.toDataURL('image/png').split(',')[1],hidden:items.map(m=>m.name),originalVisibility:old};}
  finally{items.forEach((m,i)=>m.visible=old[i]);}}
 return {rows,road:road.name,roadChildren:road.children.length,bridgeGroups:bridgeGroups.map(b=>({name:b.name,children:b.children.length,visible:b.visible}))};
}
module.exports={sampleRoadLayer};
