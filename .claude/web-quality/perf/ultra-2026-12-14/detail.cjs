// Diagnostic only. Count submissions without changing what reaches Three or GL.
module.exports=function(){
 const c=window.__flyComposer,r=window.__fly,s=window.audit,renderer=c.renderer,gl=renderer.getContext();
 let world=r.engine.object;while(world.parent)world=world.parent;
 const layers=new Map();
 for(const key of ['satBuildings','satSkyline','satRoads','satVeg','satClutter','satParcelHomes','playerPlane','liveFleet','engine']){
   if(r[key]?.object)layers.set(r[key].object,key);
 }
 const index=new WeakMap(),sampleDirect=s.layerTimers===true;
 function groupOf(obj){
   if(index.has(obj))return index.get(obj);
   let name=obj.material?.name||obj.material?.type||'other';
   for(let o=obj;o&&o!==world;o=o.parent){
    if(layers.has(o)){name=layers.get(o);break}
    if(o.isTile){name='terrain';break}
    if(o.name)name=o.name.replace(/[\d_./:,-]+$/,'').slice(0,50);
   }
   index.set(obj,name);return name;
 }
 const detail=s.detail={multi:gl.getSupportedExtensions().includes('WEBGL_multi_draw'),passes:{},park:{},flight:{},windows:[],probes:{},counts:{}};
 const supported=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const pending=[];let active=false;
 function poll(){
    if(!supported||!pending.length)return;
    if(gl.getParameter(supported.GPU_DISJOINT_EXT))s.disjoint++;
    while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
      const {q,bucket}=pending.shift();
      bucket.gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);s.results++;
    }
 }
 function time(obj,key,where,gpu=false){
  if(!obj?.[key])return;
  const orig=obj[key];
  obj[key]=function(...args){
   if(!detail[s.phase]){poll();return orig.apply(this,args)}
   const bucket=detail.passes[s.phase+' '+where]??={wall:[],gpu:[],calls:[],tris:[]};
   const calls=renderer.info.render.calls,tri=renderer.info.render.triangles;
   let q;
   if(gpu&&supported&&!active&&frames%7===3&&pending.length<30&&!gl.getQuery(supported.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
     q=gl.createQuery();gl.beginQuery(supported.TIME_ELAPSED_EXT,q);active=true;s.queryCount++;
   }
   const t=performance.now();
   try{return orig.apply(this,args)}finally{
     bucket.wall.push(performance.now()-t);bucket.calls.push(renderer.info.render.calls-calls);bucket.tris.push(renderer.info.render.triangles-tri);
     if(q){gl.endQuery(supported.TIME_ELAPSED_EXT);pending.push({q,bucket});active=false}
   }
  };
 }
 let frames=0;
 // Track transform and membership churn as an opportunity measure. Scratch
 // copies live only in this instrument, never in a real flight.
 const prev=new WeakMap();
 const churn=detail.churn={park:[],flight:[]};
 function changed(){
  let seen=0,created=0,transformed=0,layout=0,blocked=0;
  world.traverse(o=>{
   if(!o.isMesh&&!o.isLine&&!o.isSprite&&!o.isPoints)return;
   seen++;
   let was=prev.get(o);
   if(!was){created++;prev.set(o,was={matrix:o.matrixWorld.clone()})}
   else{
     if(!was.matrix.equals(o.matrixWorld)){transformed++;was.matrix.copy(o.matrixWorld)}
     if(was.g!==o.geometry||was.m!==o.material||was.v!==o.material?.version||was.cast!==o.castShadow||
        was.receive!==o.receiveShadow||was.visible!==o.visible||was.layers!==o.layers.mask)layout++;
   }
   if(!o.visible)blocked++;
   was.g=o.geometry;was.m=o.material;was.v=o.material?.version;was.cast=o.castShadow;was.receive=o.receiveShadow;
   was.visible=o.visible;was.layers=o.layers.mask;
  });
  churn[s.phase].push({seen,created,transformed,layout,blocked});
 }
 for(const [i,p] of c.passes.entries())time(p,'render',i+' '+p.name+(p.effects?.map(e=>e.name)?.join('/')||''),true);
 time(renderer.shadowMap,'render','shadow (nested)');
 for(const k of ['satBuildings','satSkyline','satRoads','satVeg','engine'])time(r[k],'update',k);
 const origDirect=renderer.renderBufferDirect;
 let lastObject,lastMaterial,lastCamera,scope='';
 const visible=new Set();
 renderer.renderBufferDirect=function(cam,scene,g,m,obj,group){
   const by=detail[s.phase];if(!by)return origDirect.apply(this,arguments);
   const pass=scene===null?'shadow':(scene===world?(cam===r.camera?'main':'mirror'):'post');
   const kind=pass==='post'?'screen':groupOf(obj);
   const box=by[pass+' '+kind]??={n:0,tris:0,zero:0,adjacent:0,sameMat:0,calls:0,emptyInstances:0,objects:0};
   box.n++;
   if(lastMaterial===m&&lastCamera===cam&&scope===pass){
    box.sameMat++;
    if(lastObject===obj)box.adjacent++;
   }
   if(!visible.has(obj)){box.objects++;visible.add(obj)}
   lastObject=obj;lastMaterial=m;lastCamera=cam;scope=pass;
   if(g.drawRange.count===0)box.zero++;
   if(obj.isInstancedMesh&&obj.count===0)box.emptyInstances++;
   const before=renderer.info.render.calls,tri=renderer.info.render.triangles;
   const tick=sampleDirect?performance.now():0;
   const ret=origDirect.apply(this,arguments);
   if(sampleDirect)box.wallMs=(box.wallMs||0)+performance.now()-tick;
   box.calls+=renderer.info.render.calls-before;box.tris+=renderer.info.render.triangles-tri;
   return ret;
 };
 const origDraw=c.render;
 c.render=function(){
   if(!detail[s.phase]){poll();return origDraw.apply(this,arguments)}
   frames++;
   detail.counts[s.phase]=(detail.counts[s.phase]||0)+1;
   poll();
   const ret=origDraw.apply(this,arguments);
   if(frames%35===4||frames%35===5)changed();
   if(frames%60===1){
     let nodes=0,meshes=0,eligible=0;const mats=new Set(),geos=new Set(),matSet=new Set();
     world.traverse(o=>{nodes++;if(o.isMesh||o.isSprite||o.isPoints||o.isLine){meshes++;mats.add(o.material);geos.add(o.geometry)}});
     world.traverseVisible(o=>{if((o.isMesh||o.isSprite||o.isPoints||o.isLine)&&o.layers.test(r.camera.layers)){eligible++;matSet.add(o.material)}});
     const sh=r.cinemaShadows, warm=window.__flyStats.composerWarm,ref=r.coastalReflection;
     detail.windows.push({phase:s.phase,frames,nodes,meshes,mats:mats.size,geos:geos.size,eligible,materials:matSet.size,visible:visible.size,
        scans:sh?.scanObjects,scanMs:sh?.scanMs,mirrorCalls:ref?.draws,captures:ref?.captures,skipped:ref?.reused,
        compiles:warm?.sceneDispatches,links:warm?.pending,holds:warm?.skippedFrames,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
   }
   visible.clear();lastCamera=lastObject=lastMaterial=null;
   return ret;
 };
};
