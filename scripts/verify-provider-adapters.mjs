import assert from 'node:assert/strict';
import {register,registerHooks} from 'node:module';
register('./_node-resolve.mjs',import.meta.url);
register('./_alias-loader.mjs',import.meta.url);
// Next's bundler accepts this extensionless package subpath; native Node ESM
// needs the actual package entry. The route and NextResponse stay unmodified.
registerHooks({resolve(specifier,context,next){return next(specifier==='next/server'?'next/server.js':specifier,context);}});

const realFetch=globalThis.fetch,realNow=Date.now;
let now=Date.UTC(2026,9,7,12),calls=0;
Date.now=()=>now;
const response=value=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});
const request=(kind,query='lat=40&lon=-74')=>new Request(`http://localhost/api/${kind}?${query}`);
try {
  const traffic=await import('../app/api/aircraft/route.js?beta-traffic');
  globalThis.fetch=async()=>{calls++;return response({now:now/1000,ac:[{hex:'abc123'}]});};
  let result=await (await traffic.GET(request('aircraft'))).json();
  assert.equal(result.ac.length,1);assert.equal(result.source,'adsb.fi');assert.equal(result.availability,'live');
  assert.equal(result.retrievedAt,now);
  now+=3000; // an answer is shared for 2.5 s
  globalThis.fetch=async()=>{calls++;return new Response(null,{status:429});};
  result=await (await traffic.GET(request('aircraft'))).json();
  assert.equal(result.availability,'delayed');assert.equal(result.error,'serving_stale');assert.equal(result.ac.length,1);
  const cooled=calls;await traffic.GET(request('aircraft'));assert.equal(calls,cooled,'cooldown prevents retry storms');
  now+=5900;await traffic.GET(request('aircraft'));assert.equal(calls,cooled,'nobody is asked before his rest is over');
  now+=200;await traffic.GET(request('aircraft'));assert.equal(calls,cooled+3,'six seconds after the first refusal a feed is asked again');
  now+=6100;await traffic.GET(request('aircraft'));assert.equal(calls,cooled+3,'the second refusal in a row costs it more');
  now+=6000;globalThis.fetch=async()=>{calls++;return response({now:now/1000,ac:[{hex:'abc123'}]});};
  result=await (await traffic.GET(request('aircraft'))).json();assert.equal(result.availability,'live');assert.equal(calls,cooled+4);
  now+=3000;globalThis.fetch=async()=>{calls++;return new Response(null,{status:429});};
  await traffic.GET(request('aircraft'));
  now+=6100;const again=calls;await traffic.GET(request('aircraft'));assert.equal(calls,again+1,'an answer wipes the slate of the feed that gave it');
  now+=280000;
  result=await (await traffic.GET(request('aircraft'))).json();assert.equal(result.availability,'delayed');assert.equal(result.ac.length,1);assert(Math.abs(result.ageMs-(now-result.retrievedAt))<1000,'a kept answer says how old it is');
  now+=20000;
  result=await (await traffic.GET(request('aircraft'))).json();assert.equal(result.availability,'unavailable');assert.equal(result.ac.length,0);
  console.log('PASS traffic source/freshness, throttling, cooldown and bounded stale expiry');

  now+=301000;
  globalThis.fetch=async()=>response({now:now/1000,ac:[]});
  result=await (await traffic.GET(request('aircraft'))).json();assert.equal(result.availability,'live');assert.equal(result.ac.length,0);
  const { trafficStatus } = await import('../lib/fly/data-status.mjs');
  assert.equal(trafficStatus({now,ac:[]},null,now).quiet,true);
  assert.equal(trafficStatus({now,ac:[],stale:true},null,now).quiet,false);
  assert.equal(trafficStatus(null,Error('offline'),now).quiet,false);
  let kept=0;globalThis.fetch=async()=>{kept++;return response({now:now/1000,ac:[]});};
  now+=14000;await traffic.GET(request('aircraft'));assert.equal(kept,0,'"nobody flies here" is kept for a while');
  now+=2000;await traffic.GET(request('aircraft'));assert.equal(kept,3,'and asked again after that');
  console.log('PASS empty healthy airspace stays live');

  {
    const day=300_000,asked=[],by=(url)=>/adsb\.fi/.test(url)?'fi':/adsb\.lol/.test(url)?'lol':'live';
    let left=62,fi=200;
    globalThis.fetch=async(url)=>{const who=by(url);asked.push(who);
      if(who==='live')return new Response(null,{status:403});
      if(who==='fi')return fi===200?response({now:now/1000,aircraft:[{hex:'fi0001'}]}):new Response(null,{status:fi});
      return new Response(JSON.stringify({now:now/1000,ac:[{hex:'101001'}]}),{headers:{'content-type':'application/json','x-ratelimit-remaining':String(--left),'x-ratelimit-reset':'50000'}});};
    const ask=async(lat)=>(await traffic.GET(request('aircraft',`lat=${lat}&lon=10`))).json();
    now+=day;
    const start=performance.now(),three=await Promise.all([ask(10),ask(20),ask(30)]);
    assert.deepEqual(asked,['fi','fi','fi']);assert(three.every(v=>v.source==='adsb.fi'));assert(performance.now()-start>2100,'one question a second');
    asked.length=0;now+=day;
    const four=await Promise.all([ask(11),ask(21),ask(31),ask(41)]);
    assert.equal(asked.filter(v=>v==='fi').length,3);assert.equal(four[3].source,'adsb.lol','who would wait too long goes to the next feed');
    asked.length=0;now+=day;fi=429;
    assert.equal((await ask(50)).source,'adsb.lol','no answer for this place yet: the reserve is asked');assert.equal(left,60);
    now+=9000;asked.length=0;assert.equal((await ask(50)).availability,'delayed');assert(asked.includes('fi')&&!asked.includes('lol'),'a fresh answer is there: the reserve is spared');
    now+=21000;asked.length=0;assert.equal((await ask(50)).source,'adsb.lol');assert.equal(left,59);
    now+=60000;asked.length=0;assert.equal((await ask(50)).availability,'delayed');assert(!asked.includes('lol'),'its last sixty are kept for places without an answer');
    now+=60000;assert.equal((await ask(60)).source,'adsb.lol');assert.equal(left,58);
    console.log('PASS one question a second, the counted feed is a reserve');
    asked.length=0;now+=day;fi=200;
    const near=await Promise.all([ask(70.02),ask(69.95),ask(70.11)]);
    assert.deepEqual(asked,['fi'],'everybody over one region shares a question');assert(near.every(v=>v.availability==='live'));
    now+=5000;fi=429;left=0;
    const next=await ask(70.2);assert.equal(next.availability,'delayed');assert.equal(next.ac.length,1,'in a new cell the neighbour\'s answer holds while the feeds rest');
    console.log('PASS one answer a region, and its neighbour stands in');
  }

  const weather=await import('../app/api/weather/route.js?beta-weather');
  globalThis.fetch=async()=>response({current:{time:'2026-10-07T12:00',cloud_cover:25,wind_speed_10m:3,wind_direction_10m:180}});
  result=await (await weather.GET(request('weather'))).json();assert.equal(result.found,true);assert.equal(result.source,'open-meteo');assert.equal(result.observedAt,Date.UTC(2026,9,7,12));assert.equal(result.availability,'live');
  const stamp=result.retrievedAt;
  globalThis.fetch=async()=>{throw Error('offline');};
  result=await (await weather.GET(request('weather'))).json();assert.equal(result.retrievedAt,stamp,'cache does not invent a newer retrieval');
  result=await (await weather.GET(request('weather','lat=-30&lon=150'))).json();assert.equal(result.found,false);assert.equal(result.availability,'unavailable');
  console.log('PASS weather preserves observation time, cache provenance and offline fallback');
  {
    // Rain over a place; ten minutes later both services refuse, once.
    const ask=async()=>{const r=await weather.GET(request('weather','lat=41&lon=-74'));return {...(await r.json()),edge:r.headers.get('cdn-cache-control'),browser:r.headers.get('cache-control')};};
    const wet=async()=>response({current:{time:new Date(now).toISOString().slice(0,16),cloud_cover:92,precipitation:0.4,wind_speed_10m:3,wind_direction_10m:180}});
    now+=300000;globalThis.fetch=wet;const rain=await ask();assert.equal(rain.precip,'rain');assert.equal(rain.edge,'public, s-maxage=600, stale-while-revalidate=600');assert.equal(rain.browser,'no-cache');
    now+=600001;let tried=0;globalThis.fetch=async()=>{tried++;return new Response(null,{status:429});};
    const kept=await ask();assert.equal(tried,2);assert.equal(kept.precip,'rain','one refusal does not end the rain');assert.equal(kept.retrievedAt,rain.retrievedAt);assert.equal(kept.edge,'public, s-maxage=30, stale-while-revalidate=30');
    now+=30001;globalThis.fetch=wet;const back=await ask();assert.equal(back.retrievedAt,now,'and thirty seconds later there is a new report');
    now+=3600001;globalThis.fetch=async()=>new Response(null,{status:429});
    const lost=await ask();assert.equal(lost.found,false,'after an hour nobody pretends to know');assert.equal(lost.edge,'public, s-maxage=30, stale-while-revalidate=30');
    now+=30001;globalThis.fetch=wet;assert.equal((await ask()).found,true,'a refusal is not remembered as "no weather here"');
    const {keepsSky}=await import('../lib/fly/weather-model.js'),none={found:false,retrievedAt:now,cell:{lat:41,lon:-74}},far={...none,cell:{lat:48.75,lon:2.25}};
    assert.equal(keepsSky(back,{...none,retrievedAt:back.retrievedAt+60000},0.25),true);assert.equal(keepsSky(back,{...far,retrievedAt:back.retrievedAt+60000},0.25),false,'the sky of another place does not stay');
    assert.equal(keepsSky(back,{...none,retrievedAt:back.retrievedAt+3700000},0.25),false);assert.equal(keepsSky(null,none,0.25),false);assert.equal(keepsSky(back,rain,0.25),false,'a report always counts');
    console.log('PASS one refusal of the weather services leaves the sky as it was');
  }
  {
    const rules=(await (await import('../next.config.mjs')).default.headers()).filter(r=>r.headers.some(h=>/cache-control/i.test(h.key)));
    assert(rules.length>0&&rules.every(r=>!r.source.startsWith('/api')&&!r.source.startsWith('/:')),'no rule for the whole site replaces what a service says of its own answer');
    const {readdirSync,readFileSync}=await import('node:fs'),root=new URL('../app/api/',import.meta.url);
    const silent=readdirSync(root,{recursive:true}).map(String).filter(f=>/route\.js$/.test(f)&&!/cache-control|createCityHeightService|createLandCoverService/i.test(readFileSync(new URL(f.replaceAll('\\','/'),root),'utf8')));
    assert.deepEqual(silent.map(f=>f.replaceAll('\\','/')),['dev/device-report/route.js'],'every service says how long its answer holds');
    console.log('PASS every service speaks for its own cache time');
  }

  globalThis.fetch=async()=>{throw Error('invalid coordinates reached upstream');};
  const invalid=await weather.GET(request('weather','lat=bad&lon=150'));assert.equal((await invalid.json()).found,false);
  console.log('PASS invalid positions never become a fabricated weather observation');
  assert.equal((await traffic.GET(request('aircraft','lat=91&lon=0'))).status,400);
  assert.equal((await traffic.GET(request('aircraft','lat=0&lon=0&dist=300'))).status,400);

  now+=91000;
  for (const [kind, route] of [['weather',weather],['aircraft',traffic]]) {
    let attempts=0;
    globalThis.fetch=async()=>{
      attempts++;
      return response(kind==='aircraft' ? {now:now/1000,ac:[{hex:'123456'}]}
        : {current:{time:'2026-10-07T12:00',cloud_cover:25,wind_speed_10m:3,wind_direction_10m:180}});
    };
    const requests = Array.from({length:6},()=>route.GET(request(kind,'lat=33&lon=-80')));
    const bodies=await Promise.all(requests.map(async r=>(await r).json()));
    assert.equal(attempts,1);
    assert(bodies.every(v=>JSON.stringify(v)===JSON.stringify(bodies[0])));
    if (kind==='aircraft') assert.equal(bodies[0].availability,'live');
    else assert.equal(bodies[0].found,true);
    console.log('PASS simultaneous '+kind+' reads share one upstream and independent bodies');
  }
  const {providerGuard}=await import('../app/api/provider-guard.mjs');
  const guard=providerGuard(2);
  const read=()=>guard(request('aircraft'),'one',async()=>response({ok:true}));
  assert.equal((await read()).status,200);
  await assert.rejects(guard(request('aircraft'),'one',async()=>{throw Error('offline');}));
  const limited=await read();
  assert.equal(limited.status,429);
  assert.equal(limited.headers.get('cache-control'),'no-store');
  assert.equal(limited.headers.get('retry-after'),'60');
  now+=60000;
  assert.equal((await read()).status,200);
  console.log('PASS bounded requests, backoff and failed request cleanup');
  {
    const host=(env,header)=>async()=>{
      const before=Object.fromEntries(['VERCEL','SITE_ID','SITE_NAME'].map(k=>[k,process.env[k]]));
      for(const k in before)delete process.env[k];Object.assign(process.env,env);
      const own=providerGuard(1),ask=ip=>own(new Request('http://localhost/api/x',{headers:{[header]:ip}}),ip,async()=>response({ok:true}));
      const got=[(await ask('1.1.1.1')).status,(await ask('2.2.2.2')).status,(await ask('1.1.1.1')).status];
      for(const k in before)if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];
      return got;};
    const netlify={SITE_ID:'a',SITE_NAME:'b'};
    assert.deepEqual(await host({VERCEL:'1'},'x-real-ip')(),[200,200,429]);
    assert.deepEqual(await host(netlify,'x-nf-client-connection-ip')(),[200,200,429]);
    assert.deepEqual(await host({},'x-nf-client-connection-ip')(),[200,429,429],'an address nobody vouches for buys nothing');
    assert.deepEqual(await host(netlify,'x-real-ip')(),[200,429,429]);
    console.log('PASS on Vercel and on Netlify each player has an allowance of his own');
  }
} finally {globalThis.fetch=realFetch;Date.now=realNow;}
