// Local production game captures. No fixture routes or post-processing.
// node scripts/review-landscape.cjs http://127.0.0.1:3861 before
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const [origin, arm = 'after', selection = 'ridge,grove,midtown,downtown'] = process.argv.slice(2);
const out = path.resolve('.graphics-review/landscape', arm);
fs.mkdirSync(out, { recursive: true });
const poses = {
  ridge: ['yosemite', 37.756, -119.650, 2780, 118, -.14],
  grove: ['yosemite', 37.722, -119.646, 1510, 88, -.045],
  granite: ['yosemite', 37.727, -119.643, 2100, 42, -.05],
  midtown: ['manhattan', 40.7511, -73.9975, 395, 64, -.12],
  downtown: ['manhattan', 40.7149, -74.0228, 310, 104, -.07],
  park: ['manhattan', 40.7735, -73.975, 220, 148, -.095],
};
const preset = process.env.TIER || 'high';
const flags = process.env.FLAGS ?? (arm === 'before' ? '-TERRAIN_FOREST' :
  arm === 'default' ? '' : 'RIDGE_FLOW,WOODLAND,CITY_CHARACTER');
const url = new URL(origin);
const save = (name, data) => fs.writeFileSync(path.join(out, name+'.json'), JSON.stringify(data, null, 2));

async function open(browser, spot) {
  const p = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const errors = [];
  p.on('pageerror', e => { errors.push(e.message); console.warn(e.message); });
  p.on('console', m => {
    if (/shader error|validate_status|context lost|INVALID_OPERATION/i.test(m.text()) || (m.type()==='error' && /webglprogram:/i.test(m.text()))) {
      errors.push(m.text().slice(0, 1100)); console.warn(errors.at(-1));
    }
  });
  await p.addInitScript(tier => {
    localStorage.setItem('fly-quality-tier',tier);
    localStorage.setItem('fly-f35-view','outside');
    localStorage.setItem('fly-sound-on','0');
    localStorage.setItem('fly-controls-seen','1');
    localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done',steeringInput:'keyboard'}}));
    window.__flyGovPin='hold';
    window.__flyCloudFreeze=true;
  },preset);
  url.search = new URLSearchParams({fly:spot, aircraft:'f35', sunUtc:spot==='manhattan'?'2026-09-22T20:15:00Z':'2026-07-26T19:00:00Z',weather:'few',graphicsReview:'1',flags});
  await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000});
  try {
    await p.waitForFunction(()=>window.__flyStore?.getState().screen==='flight' && window.__fly?.camera,null,{timeout:135000});
  } catch(e) {
    await p.screenshot({path:path.join(out,spot+'-error.png')}); throw e;
  }
  await p.evaluate(()=>{
    const f=window.__fly.flight, step=f.step.bind(f);
    f.step=(dt,cmd)=>{
      step(dt,cmd);
      const h=window.landscapePose;
      if(!h)return;
      const d=h.start ? Math.min(12,(performance.now()-h.start)/1000)*h.speed*h.k : 0;
      f.pos.set(h.x+Math.sin(h.heading)*d,h.y,h.z-Math.cos(h.heading)*d);
      f.heading=h.heading; f.pitch=h.pitch; f.bank=f.turnRate=f.pitchRate=0;
      f.speed=h.speed; f.agl=f.pos.y-f.groundElev;
    };
  });
  return {p,errors,spot};
}

function scene() {
  const r=window.__fly, w=window.__wpCanopy, s=window.__flyStore.getState(), f=r.flight;
  const renderer=window.__flyComposer?.renderer, gl=renderer?.getContext(), info=gl?.getExtension('WEBGL_debug_renderer_info');
  const terrain={}, trees={count:0,samples:0,cliff:0,air:0,buried:0};
  let geometry;
  r.engine.map.rootTile.traverse(o=>{
    const g=o.model?.geometry;
    if(!o.isTile||!g||!o.visible||!o.model.visible)return;
    terrain[o.z]=(terrain[o.z]||0)+1;
    if(o.z>=13 && !geometry)geometry={z:o.z,attributes:Object.keys(g.attributes),pos:Array.from(g.attributes.position.array.slice(0,18)),count:g.attributes.position.count,index:g.index.count,bounds:g.boundingBox};
  });
  if(w)for(const mesh of [w.meshes.near,w.meshes.far]){
    const a=mesh.instanceMatrix.array; trees.count+=mesh.count;
    for(let i=0;i<mesh.count;i+=Math.max(1,Math.ceil(mesh.count/650))){
      if(mesh.geometry.attributes.aWpDens?.itemSize===3 && !mesh.geometry.attributes.aWpDens.array[i*3+2])continue;
      const q=i*16,x=mesh.position.x+a[q+12],z=mesh.position.z+a[q+14],y=a[q+13],reach=12*Math.cosh(z/6378137);
      const height=(xx,zz)=>r.engine.getElevationAt(xx/6378137*180/Math.PI,Math.atan(Math.sinh(-zz/6378137))*180/Math.PI);
      const g=height(x,z),xp=height(x+reach,z),xm=height(x-reach,z),zp=height(x,z+reach),zm=height(x,z-reach);
      if(![g,xp,xm,zp,zm].every(Number.isFinite))continue;
      trees.samples++;
      if(Math.hypot(xp-xm,zp-zm)>1.4*24)trees.cliff++;
      if(y-g>4)trees.air++;
      if(y-g< -4)trees.buried++;
    }
  }
  return {gpu:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),preset:s.qualityPreset,tier:s.qualityTier,dpr:renderer?.getPixelRatio(),player:[...f.pos.toArray(),f.heading],camera:[...r.camera.position.toArray(),...r.camera.quaternion.toArray()],trees,terrain,geometry,canopy:w?.stats,render:renderer?.info.render,fades:window.__flyStats?.terra?.fades,flow:window.__flyStats?.ridgeFlow,worldCache:r.cinemaShadows?.worldCache,ready:!r.worldLoading};
}

async function record({p,errors}, name) {
  const pose=poses[name];
  await p.evaluate(([,lat,lon,altM,heading,pitch])=>{
    const r=window.__fly, h=heading*Math.PI/180;
    window.landscapePose=null;
    r.warpToGeo(lat,lon,{altM,headingRad:h,name:null});
    window.landscapePose={...r.flight.pos,heading:h,pitch,k:1/Math.cos(lat*Math.PI/180),speed:135};
    r.chaseRig?.snap?.();
  },pose);
  await p.waitForFunction(()=>!window.__fly.worldLoading && window.__wpCanopy?.stats?.looks>=4,null,{timeout:55000,polling:300}).catch(()=>{});
  await p.waitForTimeout(Number(process.env.SETTLE||8500));
  const data=await p.evaluate(scene);
  await p.screenshot({path:path.join(out,name+'.png'),timeout:30000});
  const result={url:url.href,pose,errors,data};
  if (process.env.CENSUS) result.census=await p.evaluate(async()=>{
    const r=window.__flyComposer.renderer, draw=r.renderBufferDirect, rows={};
    return new Promise(resolve=>{
      requestAnimationFrame(()=>{
        r.renderBufferDirect=function(camera,scene,g,m,o,group){
          const key=[m.isMeshDepthMaterial?'shadow':'colour',g.type,g.attributes.aBuildingStyle?'architecture':o.name||Object.keys(g.attributes).slice(-1)[0],o.isInstancedMesh?'instances':''].join('/');
          const row=rows[key]??={triangles:0,calls:0,empty:0};
          const t=r.info.render.triangles;
          const ret=draw.call(this,camera,scene,g,m,o,group);
          row.calls++;
          const n=r.info.render.triangles-t;
          row.triangles+=n;
          if(!n)row.empty++;
          return ret;
        };
        requestAnimationFrame(()=>{r.renderBufferDirect=draw;resolve(rows);});
      });
    });
  });
  save(name,result);
  console.log(arm,name,JSON.stringify({gpu:data.gpu,tier:data.tier,trees:data.trees,terrain:data.terrain,render:data.render,ready:data.ready,errors:errors.length}));
  if(process.env.MOTION==='1'){
    result.motion=await p.evaluate(async()=>{
      const frames=[],calls=[],tris=[],renderer=window.__flyComposer.renderer;
      const h=window.landscapePose;
      await new Promise(resolve=>{
        let last=0;
        requestAnimationFrame(function next(t){
          if(!last)h.start=performance.now();
          else{frames.push(t-last);calls.push(renderer.info.render.calls);tris.push(renderer.info.render.triangles);}
          last=t;
          if(performance.now()-h.start<12000)requestAnimationFrame(next);
          else resolve();
        });
      });
      const sorted=frames.slice().sort((a,b)=>a-b);
      const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
      return {frames:frames.length,avgFps:1000/mean(frames),p95Ms:sorted[Math.floor(.95*sorted.length)],over50:frames.filter(t=>t>50).length,calls:mean(calls),triangles:mean(tris)};
    });
    result.end=await p.evaluate(scene);
    console.log(name,JSON.stringify(result.motion),result.end.flow);
    save(name,result);
  }
  if(errors.length || !data.ready || !data.gpu)process.exitCode=1;
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--disable-background-timer-throttling']});
  let tab;
  try{
    for(const name of selection.split(',')){
      const spot=poses[name][0];
      if(tab?.spot!==spot){await tab?.p.close();tab=await open(browser,spot);}
      await record(tab,name);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
