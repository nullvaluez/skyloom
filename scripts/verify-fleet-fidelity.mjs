/** Exercise the actual player profiles, including the handoff to runway physics. */
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
register('./_node-resolve.mjs',import.meta.url);
const {PLAYER_AIRCRAFT, resolveAircraft}=await import('../lib/fly/player-aircraft.js');
const {FlightModel}=await import('../lib/fly/flight-model.js');
const {FlightOperations}=await import('../lib/fly/flight-operations.js');
const {airportFrame,airportPoint,RUNWAY_MINIMA}=await import('../lib/fly/operations-airports.js');
const {Euler,Quaternion,Triangle,Vector3}=await import('three');
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {aircraftPresentation}=await import('../lib/fly/cinematic-earth.js');
const {attachVectorControls,fleetAnimator}=await import('../lib/fly/fleet-animation.js');
const {createEngineExhaust}=await import('../lib/fly/aircraft-presentation.js');
const {heroFacts}=await import('../lib/fly/finish/aircraft/models.js');
const fleet=PLAYER_AIRCRAFT.map(a=>resolveAircraft(a.id));
const cmd={turn:0,pitch:0,boost:false,speedPreset:'cruise'};

test('every player aircraft has distinct handling and a complete, unique recording',()=>{
  const banks=new Set(), handling=new Set();
  for(const {audio,cfg} of fleet){
    const bank=fs.readFileSync(new URL('../public'+audio.recording.url,import.meta.url));
    assert.equal(bank.toString('ascii',0,4),'fLaC');
    const rate=bank.readUIntBE(18,3)>>>4;
    const frames=bank.readUIntBE(21,5)%2**36;
    assert.ok(audio.recording.coreStart>0 && audio.recording.coreStart<audio.recording.exhaustStart);
    assert.ok(frames/rate>audio.recording.exhaustStart+1);
    banks.add(createHash('sha256').update(bank).digest('hex'));
    handling.add(JSON.stringify(cfg.handling));
  }
  assert.equal(banks.size,fleet.length);
  assert.equal(handling.size,fleet.length);
});

for(const {id,cfg} of fleet){
  test(id+' free flight, trim, boost, release and change of aircraft',()=>{
    const f=new FlightModel(cfg);
    f.pos.y=2500;
    f.step(1/60,cmd);
    assert.equal(f.engineSpool,cfg.handling.trim);
    if(cfg.unpowered){
      assert.ok(f.pos.y<2500);
      assert.equal(new FlightOperations().begin(f,id,'KLCK'),false);
    }
    const v=f.speed;
    for(let i=0;i<60;i++)f.step(1/60,{...cmd,boost:true});
    assert.ok(f.speed>v);
    if(cfg.unpowered){
      assert.equal(f.boosting,false);
      assert.equal(f.engineSpool,0);
      assert.ok(f.pos.y+f.speed**2/19.62<2500+v**2/19.62);
    }else{
      assert.ok(f.boosting && f.enginePower===1 && f.engineSpool<1);
      assert.ok(Math.abs(f.engineSpool-(1+(cfg.handling.trim-1)*Math.exp(-1/cfg.handling.up)))<1e-8);
    }
    const spool=f.engineSpool;
    f.step(1/60,cmd);
    assert.ok(!f.boosting && f.speed>v);
    if(!cfg.unpowered)assert.ok(f.enginePower<f.engineSpool && f.engineSpool<spool);
    f.bank=Math.PI/2;
    f.setConfig(resolveAircraft('glider').cfg);
    const y=f.pos.y;
    f.step(1/60,cmd);
    assert.equal(f.engineSpool,0);
    assert.ok(Math.abs(f.pos.y-y)<1);
  });
  if(cfg.unpowered)continue;
  test(id+' loaded turn costs airspeed, unloading restores cruise',()=>{
    const f=new FlightModel(cfg);
    f.pos.y=2500;
    for(let i=0;i<300;i++)f.step(1/60,{...cmd,turn:1});
    assert.ok(f.speed<cfg.speeds.cruise && f.speed>cfg.speeds.slow);
    assert.ok(f.engineSpool>cfg.handling.trim);
    const deficit=cfg.speeds.cruise-f.speed;
    for(let i=0;i<600;i++)f.step(1/60,cmd);
    // The assisted F-35 autothrottle converges exponentially. Verify
    // recovery at ten seconds as well as the final trim error.
    assert.ok(Math.abs(f.speed-cfg.speeds.cruise)<deficit*.005);
    if(f.dynamics?.active)for(let i=0;i<120;i++)f.step(1/60,cmd);
    assert.ok(Math.abs(f.speed-cfg.speeds.cruise)<.01);
  });
  test(id+' taxi, spool, rotation, approach, landing and braking',()=>{
    const results=[];
    for(const hz of [30,60,144]){
      const dt=1/hz, f=new FlightModel(cfg), o=new FlightOperations();
      assert.ok(o.begin(f,id,'KLCK'));
      assert.equal(f.engineSpool,0);
      assert.ok(o.startTaxi());
      for(let i=0;i<3*hz;i++)o.advance(dt,f,{});
      assert.ok(f.speed>0 && f.speed<o.profile.taxiSpeed*1.2);
      assert.ok(o.lineUp(f) && o.startTakeoff(f));
      assert.equal(f.engineSpool,0);
      for(let i=0;i<50*hz&&o.phase==='takeoffRoll';i++)o.advance(dt,f,{throttle:1,pitch:.65});
      assert.equal(o.phase,'airborne',o.reason);
      const event=o.events.find(e=>e.type==='takeoff');
      assert.ok(event.rollM>0 && event.rollM+65<RUNWAY_MINIMA[id].length,id+' roll '+event.rollM);
      assert.ok(f.engineSpool>.9 && f.engineSpool===o.telemetry.thrustFrac);
      results.push(event.rollM);
      o.advance(1/30,f,{throttle:0});
      assert.ok(f.engineSpool>0 && f.engineSpool<1 && f.enginePower===0);
      assert.ok(o.retry(f));
      assert.equal(f.engineSpool,o.throttle);
      const approachSpool=f.engineSpool;
      assert.ok(o.goAround(f));
      for(let i=0;i<hz;i++)o.advance(dt,f,{});
      assert.ok(f.engineSpool>approachSpool && f.enginePower===1 && o.vy>0);
      assert.ok(o.retry(f));
      const p=airportPoint(o.airport,600);
      f.pos.set(p.x,p.y+o.profile.clearance+8,p.z);
      f.heading=airportFrame(o.airport).heading;
      f.speed=o.profile.approach;
      f.pitch=-Math.PI/60;
      o.vy=Math.sin(f.pitch)*f.speed;
      o.setPowerPreset(0);
      // Same change in attitude for the different pitch rates.
      const flare=Math.round(.04/cfg.handling.approach*hz);
      for(let i=0;i<hz*35&&!o.grounded&&o.phase!=='crashed';i++)o.advance(dt,f,{pitch:i<flare?1:0});
      assert.equal(o.phase,'landingRoll',o.reason);
      for(let i=0;i<hz*40&&f.speed>.01&&o.phase!=='crashed';i++)o.advance(dt,f,{throttle:0,brake:1});
      assert.notEqual(o.phase,'crashed',o.reason);
      assert.ok(f.speed<=.01);
      assert.equal(o.events.filter(e=>e.type==='touchdown').length,1);
    }
    assert.ok(Math.max(...results)-Math.min(...results)<.01);
  });
}

// Medium, Low and phones: the lightweight models of the aircraft.
const lightweight=async(id,phone)=>{
  const entry=aircraftPresentation(resolveAircraft(id),phone,{mapStyle:'satellite',visuals:'enhanced'});
  const b=fs.readFileSync(new URL('../public'+entry.url,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  if(id==='fighter')attachVectorControls(scene);
  return {entry,scene};
};
const vertices=(scene,node)=>{
  scene.updateMatrixWorld(true);const out=[];
  node.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)out.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));});
  return out;
};
/** How far the front edge leaves its place, m: the foremost vertex in each of six strips of the span. */
const lift=(rest,now)=>{
  const xs=rest.map(p=>p.x),lo=Math.min(...xs),step=(Math.max(...xs)-lo)/6;let most=0;
  for(let k=0;k<6;k++){let front=-1;rest.forEach((p,i)=>{if(p.x>=lo+step*k-1e-6&&p.x<=lo+step*(k+1)+1e-6&&(front<0||p.z<rest[front].z))front=i;});if(front>=0)most=Math.max(most,Math.abs(now[front].y-rest[front].y));}
  return most;
};
const SWEPT={bane:['elevon-1-left','elevon-1-right','elevon-0-left','elevon-0-right'],shrike:['aileron-left','aileron-right']};

for(const phone of [false,true])for(const [id,names] of Object.entries(SWEPT)){
  test(`${id}/${phone?'mobile':'hero'}: at full stick the swept surfaces turn in the wing and not out of it`,async()=>{
    const {entry,scene}=await lightweight(id,phone),nodes=names.map(n=>scene.getObjectByName(n)),rest=nodes.map(o=>vertices(scene,o));
    const animate=fleetAnimator(scene,entry.parts);
    for(const [lateral,pull] of [[1,0],[-1,0],[0,1],[0,-1]]){
      animate({dynamics:{active:true,lateral,pull}},1/60);
      nodes.forEach((o,i)=>{const m=lift(rest[i],vertices(scene,o));assert.ok(m<.15,`${names[i]} leaves the wing by ${m.toFixed(2)} m`);});
    }
    const {parts}=JSON.parse(fs.readFileSync(new URL(`../public/finish/aircraft/${id}/${id}.json`,import.meta.url)));
    for(const n of names)assert.ok(new Vector3(...entry.parts.hinges[n]).normalize().distanceTo(new Vector3(...parts.find(p=>p.name===n).axis))<.002,`${n}: the hinge of the large model`);
  });
}

test('every part without a hinge of its own turns about its own x or y, as it always did',async()=>{
  for(const {id} of fleet)for(const phone of [false,true]){
    const {entry,scene}=await lightweight(id,phone),{ailerons,elevators,rudder}=entry.parts;
    assert.deepEqual(Object.keys(entry.parts.hinges??{}).sort(),(SWEPT[id]??[]).slice().sort(),id);
    fleetAnimator(scene,entry.parts)({dynamics:{active:true,lateral:.8,pull:.6}},1/60);
    const bank=.8*.38,is=(n,x,y=0)=>{if(n&&!SWEPT[id]?.includes(n))for(const o of scene.getObjectsByProperty('name',n))assert.ok(o.quaternion.angleTo(new Quaternion().setFromEuler(new Euler(x,y,0)))<1e-6,`${id}: ${n}`);};
    ailerons.forEach((n,i)=>is(n,(i?1:-1)*bank*.7));elevators.forEach(n=>is(n,-.6*.3));[rudder].flat().forEach(n=>is(n,0,bank*.3));
  }
});

test('the tail strobe and the landing lamps of an aircraft that names their places sit on its skin; one without a high fin at its tail names them',async()=>{
  for(const {id} of fleet)for(const phone of [false,true]){
    const {entry,scene}=await lightweight(id,phone);
    if(!entry.lights){assert.ok(!['flying-wing','bane','shrike'].includes(id),`${id}: its strobe hangs in the air at the height of its highest point`);continue;}
    scene.updateMatrixWorld(true);
    const triangle=new Triangle(),near=new Vector3();
    for(const place of [entry.lights.tail,...entry.lights.landing]){
      const lamp=new Vector3(...place);let gap=Infinity;
      scene.traverse(o=>{if(!o.isMesh)return;const {index,attributes:{position:p}}=o.geometry;
        for(let i=0;i<(index?.count??p.count);i+=3){for(const [k,v] of [[0,triangle.a],[1,triangle.b],[2,triangle.c]])v.fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld);gap=Math.min(gap,triangle.closestPointToPoint(lamp,near).distanceTo(lamp));}});
      assert.ok(gap<.3,`${id}: a lamp ${gap.toFixed(2)} m off the skin`);
    }
  }
});

test('no afterburner flame is much wider than its nozzle',()=>{
  const table=fs.readFileSync(new URL('../components/fly/PlayerPlane.jsx',import.meta.url),'utf8').match(/const plumeRadius = \{([^}]*)\}/)[1];
  const plume=Object.fromEntries([...table.matchAll(/'?([\w-]+)'?: ([\d.]+)/g)].map(m=>[m[1],+m[2]]));
  assert.ok(plume.military>0);
  for(const {id,afterburner:cfg} of fleet){
    if(!cfg?.enabled)continue;
    const exhaust=createEngineExhaust([[0,0,0]],cfg.scale??1,plume[id]??cfg.radius),{radius}=heroFacts(id).engines[0];
    exhaust.mesh.geometry.computeBoundingBox();
    const wide=exhaust.mesh.geometry.boundingBox.max.x;exhaust.dispose();
    assert.ok(wide<1.25*radius,`${id}: flame ${wide.toFixed(2)} m, nozzle ${radius} m`);
  }
});
