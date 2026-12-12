// Package local game captures and measurements for the file:// viewer.
// Run after review-landscape.cjs has captured both complete sets with MOTION=1.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [control='before', candidate='after', repeatControl, repeatCandidate] = process.argv.slice(2);
assert.equal(Boolean(repeatControl),Boolean(repeatCandidate),'Supply both repeat folders or neither');
const root = path.resolve('.graphics-review/landscape');
const dest = path.resolve('docs/reviews/landscape');
fs.mkdirSync(path.join(dest,'media'),{recursive:true});
const shots = {};
for (const name of ['grove','ridge','midtown','downtown']) {
  const read = arm=>JSON.parse(fs.readFileSync(path.join(root,arm,name+'.json')));
  const pair = [control,candidate].map(read);
  const [a] = pair;
  function measures({pose,data,end,motion,errors}){
    assert.deepEqual(a.pose,pose);
    for (const field of ['gpu','dpr','tier','preset']) assert.equal(a.data[field],data[field]);
    assert(a.data.camera.every((v,i)=>Math.abs(v-data.camera[i])<.001),name+' camera mismatch');
    assert(data.ready && data.gpu?.includes('RTX 5080') && data.tier==='high' && motion.frames>0);
    assert(errors.every(e=>e.startsWith('THREE.WebGLProgram: Program Info Log:') && e.includes('warning X')));
    assert(Math.hypot(end.player[0]-data.player[0],end.player[2]-data.player[2])>1500);
    return {trees:data.trees,frames:motion.frames,fps:+motion.avgFps.toFixed(1),
      p95:+motion.p95Ms.toFixed(1),over50:motion.over50,draws:Math.round(motion.calls),
      triangles:Math.round(motion.triangles),refinements:end.flow?end.flow.quads-(data.flow?.quads||0):0};
  }
  shots[name]={pose:a.pose,passes:pair.map((run,i)=>{
    const file='media/'+name+(i?'-after':'-before')+'.png';
    const sample={file,...measures(run)};
    if (repeatControl) sample.repeat=measures(read(i?repeatCandidate:repeatControl));
    fs.copyFileSync(path.join(root,i?candidate:control,name+'.png'),path.join(dest,file));
    return sample;
  })};
}
fs.writeFileSync(path.join(dest,'measurements.js'),'window.flights = '+JSON.stringify(shots,null,2)+';\n');
