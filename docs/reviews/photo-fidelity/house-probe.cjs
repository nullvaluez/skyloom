// Same frozen native shutter. Each diagnostic hides only previously identified
// scene objects, then restores their original visibility before the next draw.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
async function saveHouseProbe({page,out}){
 const result=await page.evaluate(()=>{
  const q=window.__bayTake,r=q.r,root=q.root,can=q.renderer.domElement,comp=window.__flyComposer;
  const sets={house:[],canopy:[],streetClutter:[],parcels:[],roads:[],buildings:[]};
  root.traverse(o=>{
   if(o.userData.__houseInit)sets.house.push(o);
   if(o.userData.__satVegInit||/^wp-canopy/.test(o.name))sets.canopy.push(o);
   if(o.userData.__clutterParkedInit||o.userData.__clutterMoverInit||o.userData.__clutterPoleInit)sets.streetClutter.push(o);
   if(o.userData.__parcelInit)sets.parcels.push(o);
  });
  for(const [key,names] of [['roads',['satRoads']],['buildings',['satBuildings','satSkyline']]])for(const n of names){const o=r[n]?.object;if(o)sets[key].push(o);}
  const readM=m=>({type:m.type,name:m.name,uuid:m.uuid,visible:m.visible,count:m.count,geometry:m.geometry?.type,material:m.material?.type,
   opacity:m.material?.opacity,colour:m.material?.color?.toArray(),blend:m.material?.blending,instances:Array.from({length:Math.min(m.count||0,5)},(_,i)=>{
    const a=m.instanceMatrix?.array;if(!a)return null;const j=i*16;return {scale:[Math.hypot(a[j],a[j+1],a[j+2]),Math.hypot(a[j+4],a[j+5],a[j+6]),Math.hypot(a[j+8],a[j+9],a[j+10])],translation:[a[j+12],a[j+13],a[j+14]]};})});
  const info=Object.fromEntries(Object.entries(sets).map(([k,l])=>[k,l.map(readM)]));
  const rows={};const snap=(key)=>{comp.render(0);rows[key]=can.toDataURL('image/png').split(',')[1];};
  snap('normal');
  for(const [key,items] of Object.entries(sets)){
   if(!items.length)continue;const vis=items.map(o=>o.visible);
   try{items.forEach(o=>o.visible=false);snap('without-'+key);}finally{items.forEach((o,i)=>o.visible=vis[i]);}
  }
  snap('restored');
  return {sun:r.sun,canvas:[can.width,can.height],groups:info,rows};
 });
 const dest=path.join(out,'house-study');fs.mkdirSync(dest,{recursive:true});
 for(const [k,s] of Object.entries(result.rows)){
  const b=Buffer.from(s,'base64'),file=k+'.png';fs.writeFileSync(path.join(dest,file),b);result.rows[k]={file,sha256:crypto.createHash('sha256').update(b).digest('hex')};
 }
 fs.writeFileSync(path.join(dest,'observation.json'),JSON.stringify(result,null,2)+'\n');return result;
}
module.exports={saveHouseProbe};
