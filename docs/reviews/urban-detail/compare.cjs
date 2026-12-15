const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
// Recreate the local comparison from review-urban-detail.cjs captures.
const [run, tiers, origin='http://127.0.0.1:3920']=process.argv.slice(2);
assert.match(run||'',/^[a-z0-9_-]+$/i,'Specify the captured URBAN_RUN folder name');
if(tiers) assert.match(tiers,/^[a-z0-9_-]+$/i);
assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const base=path.resolve('.graphics-review/urban-15');
const root=path.join(base,run);
const results={};
for(const name of ['manhattan','lower','night','gahanna','paris']){
  const pair=['default','on'].map(arm=>path.join(root,name+'-'+arm+'.json'));
  if(!pair.every(f=>fs.existsSync(f))) continue;
  const [a,b]=pair.map(f=>JSON.parse(fs.readFileSync(f,'utf8')));
  for(const k of ['pose','zoom','fov','quality','preset','tier','width','browser','renderer','night','settleMs'])assert.deepEqual(a[k],b[k],name+' '+k);
  for(const arm of [a,b]){
    assert.deepEqual(arm.errors,[]);
    assert.equal(arm.replays?.length,2,'The comparison requires REPEAT_FLIGHTS=2');
    assert.equal(arm.fov,59);
    assert.equal(arm.flight.metres,1049);
    assert.equal(arm.flight.duration,8500);
    assert.deepEqual(arm.flight.tiers,['high/1']);
  }
  assert.equal(b.key.replace('|urban-detail-v3',''),a.key);
  assert.ok(b.key.includes('|urban-detail-v3'));
  const dist=(m,n)=>Math.hypot(...m.camera.map((v,i)=>v-n.camera[i]+(i===1?0:m.origin[i/2]-n.origin[i/2])));
  const position=dist(a,b), end=dist(a.end,b.end);
  const rotation=Math.hypot(...a.rotation.map((n,i)=>n-b.rotation[i]));
  const eq=(m,n)=>JSON.stringify(m)===JSON.stringify(n);
  const tiles=eq(a.tiles.map(t=>t[0]),b.tiles.map(t=>t[0]));
  const families=eq(a.stats.families,b.stats.families);
  const totals={};
  for(const d of b.districts) for(const [k,v] of Object.entries({...d,units:d.equipment.units})) if(typeof v==='number')totals[k]=(totals[k]||0)+v;
  const stats=m=>({...m.flight,replays:m.replays,geometry:m.bytes/1e6,load:m.readyMs/1e3,ring:m.stats.fullRingSec,
    body:m.aux,trim:m.tiles.reduce((s,t)=>s+t[1],0)/3-m.aux,columns:m.stats.columns,
    count:m.stats.families.reduce((x,y)=>x+y,0),tiles:m.tiles.length,evictions:m.end.stats.evictions-m.stats.evictions,readyEnd:m.end.stats.ready,
    colour:m.stats.geomBytes,contact:m.stats.contactPending,errors:m.errors});
  const row=results[name]={pose:a.pose,position,end,rotation,tiles,families,totals,a:stats(a),b:stats(b)};
  console.log(name,position.toFixed(5),end.toFixed(5),rotation.toFixed(8),tiles,families,totals);
  for(const s of [row.a,row.b]) console.log([s.fps,s.medianMs,s.p95Ms,s.p99Ms,s.worstMs,s.medianGpuMs,s.medianSubmit,s.medianDraws,s.medianTriangles,s.geometry.toFixed(2),s.load,s.ring,s.body,s.trim,s.columns,s.count,s.tiles,s.evictions,s.readyEnd,s.contact].join(' '));
}
assert.ok(Object.keys(results).length,'No complete default/on flight pairs found');
if(tiers){
  const street=['default','on'].map(a=>JSON.parse(fs.readFileSync(path.join(base,tiers,'street-'+a+'.json'),'utf8')));
  assert.deepEqual(street[0].pose,street[1].pose);
  assert.deepEqual(street[0].stats.families,street[1].stats.families);
  assert.deepEqual(street[0].tiles.map(t=>t[0]),street[1].tiles.map(t=>t[0]));
  const still=m=>({geometry:m.bytes/1e6,tiles:m.tiles.length,body:m.aux/1e6,indices:m.tiles.reduce((s,v)=>s+v[1],0)/3e6,count:m.stats.families.reduce((s,v)=>s+v)});
  results.street={pose:street[0].pose,still:true,a:still(street[0]),b:still(street[1])};
}
// Use a separate JS file so that the comparison also works offline via file://.
const config={results,previewOrigin:origin,captureTiers:tiers?'../'+tiers+'/':''};
fs.writeFileSync(path.join(root,'data.js'),'Object.assign(window,'+JSON.stringify(config)+');\n');
fs.copyFileSync(path.join(__dirname,'comparison.html'),path.join(root,'index.html'));
console.log('Open',path.join(root,'index.html'));
