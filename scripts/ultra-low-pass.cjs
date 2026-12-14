// Validation only. Monitor the real crash pipeline in flight, letting it
// perform the actual response first. Then sweep a scratch hull with the
// worker path disabled against the same unmodified geometry on that tick.
module.exports = function lowPass(route) {
  const rt=window.__fly, sys=rt.crashSys, api=window.__flyUltraReview;
  const diag=window.audit.low={armed:0,checks:0,diffs:0,hits:[],minAgl:Infinity,epochs:[],rebases:0};
  const reference=new sys.constructor(), original=sys.update;
  let anchor;
  sys.update=function(dt,ctx) {
    const {flight:f}=ctx;
    if(!ctx.enabled || !ctx.satellite || !sys.armed)return original.call(this,dt,ctx);
    diag.armed++;
    const agl=f.pos.y-f.groundElev;
    diag.minAgl=Math.min(agl,diag.minAgl);
    if (anchor && (anchor.x!==rt.origin.anchor.x || anchor.z!==rt.origin.anchor.z)) diag.rebases++;
    anchor=rt.origin.anchor.clone();
    const end=f.pos.clone();
    reference.armT=sys.armT;
    reference.start.copy(sys.start);
    for(let i=0;i<sys.from.length;i++)reference.from[i].copy(sys.from[i]);
    const result=original.call(this,dt,ctx);
    if(result)diag.hits.push({t:performance.now(),kind:result.kind,fraction:result.fraction,top:result.topY});
    if(api)api.set(false);
    try {
      const expected=reference.update(dt,{...ctx,flight:{pos:end,cfg:f.cfg,groundElev:f.groundElev,
        heading:f.heading,pitch:f.pitch,bank:f.bank}});
      diag.checks++;
      if(!end.equals(f.pos) || expected?.kind!==result?.kind || expected?.fraction!==result?.fraction ||
        reference.contact.lift!==sys.contact.lift || reference.contact.topY!==sys.contact.topY) diag.diffs++;
    } finally {if(api)api.set(true);}
    return result;
  };
  // Use the public warp action so trim, camera, stream, origin and crash
  // recovery run normally. The same course can be repeated after recovery.
  const pass=route==='midtown' ? [40.744,-73.997,85,64] : [48.882,2.216,123,68];
  window.placeLow=()=>{
    const [lat,lon,altM,heading]=pass;
    if(!rt.warpToGeo(lat,lon,{altM,headingRad:heading*Math.PI/180}))throw Error('Low placement refused');
    diag.epochs.push([performance.now(),...pass]);
  };
};
