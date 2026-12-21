'use client';

import { applyBendFade } from '@/lib/fly/toy-world/world-bend';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { airfieldSuppressions, airfieldSuppressesAirport, subscribeAirfieldSuppression } from '@/lib/fly/airfield/airfield-suppression';
import { useFrame } from '@react-three/fiber';
import { useFlyStore } from '@/stores/fly-store';
import { livingAirportsOn } from '@/lib/fly/airport-feature-policy';
import { AirportLandmark } from './AirportLandmark';
import { OperationsGuidance } from './OperationsGuidance';
import { MeshStandardMaterial, MeshBasicMaterial, DoubleSide } from 'three';
import { airportFrame, airportPoint, nearbyOperationsAirports, subscribeAirports } from '@/lib/fly/operations-airports';
import { airportPavementGeometry } from '@/lib/fly/airport-pavement';
import { loadNearbyRunways } from '@/lib/fly/runway-catalog';
import { FAST_START_ON } from '@/lib/fly/launch-pass';
import { OPERATIONS_HANGAR, airportHangarOrigin } from '@/lib/fly/operations-hangar';

// One mesh per airport. Pavement and paint use the exact same height profile as
// contact. Absolute Mercator coordinates live on the group, never in float32.
// `observed`: an observation lounge's AIRFIELD GROUND draws this airport's
// surfaces and lights now (lib/fly/airfield/airfield-suppression.js), so the
// runway mesh, its paint/lights and the authored stand-in hangar stand down;
// the landmark set stays (it is the structures workstream's to retire).
function Airport({ airport, enhanced, scenery, runtime, observed = false }) {
  const resource=useMemo(()=>{
    const origin=airportPoint(airport,0);
    const geometry=airportPavementGeometry(airport,enhanced);
    const material=[new MeshStandardMaterial({vertexColors:true,roughness:.95,side:DoubleSide}),new MeshBasicMaterial({vertexColors:true,side:DoubleSide})];material.forEach(applyBendFade);return {origin,geometry,material};
  },[airport,enhanced]);
  useFrame(()=>{if(enhanced){const night=1-Math.max(0,Math.min(1,((runtime.sun?.sinEl??1)+.08)/.16));resource.material[1].color.setScalar(.35+night*1.6);}});
  useEffect(()=>()=>{resource.geometry.dispose();resource.material.forEach(m=>m.dispose());},[resource]);
  const h=airportHangarOrigin(airport),frame=airportFrame(airport),hangar=OPERATIONS_HANGAR;
  return <group>
    {!observed&&<mesh name="operations-pavement" position={[resource.origin.x,resource.origin.y,resource.origin.z]} geometry={resource.geometry} material={resource.material} dispose={null}/>}
    {!observed&&airport.authored!==false&&<group name="operations-hangar" position={[h.x,h.y,h.z]} rotation-y={-frame.heading} scale={[frame.k,1,frame.k]}>
      <mesh position={[0,hangar.wallHeight,0]}><boxGeometry args={[hangar.width,hangar.roofThickness,hangar.depth]}/><meshStandardMaterial color="#8a9398"/></mesh>
      <mesh position={[airport.taxiSide*(hangar.width/2-1),hangar.wallHeight/2,0]}><boxGeometry args={[1,hangar.wallHeight,hangar.depth]}/><meshStandardMaterial color="#777d80"/></mesh>
      {[-1,1].map(side=><mesh key={side} position={[0,hangar.wallHeight/2,side*(hangar.depth/2-.5)]}><boxGeometry args={[hangar.width,hangar.wallHeight,1]}/><meshStandardMaterial color="#777d80"/></mesh>)}
    </group>}
    {scenery&&<AirportLandmark airport={airport} runtime={runtime}/>}
  </group>;
}
export function AirportOperationsLayer({runtime}) {
  const visuals=useFlyStore(s=>s.visuals),style=useFlyStore(s=>s.mapStyle);
  const enhanced=livingAirportsOn('worldArt')&&visuals==='enhanced'&&style==='satellite';
  const scenery=livingAirportsOn('scenery')&&visuals==='enhanced'&&style==='satellite';
  // Every live suppression disc (lounge + flight areas); each runway record
  // stands down when any disc's replacement draws it.
  const suppressions=useSyncExternalStore(subscribeAirfieldSuppression,airfieldSuppressions,airfieldSuppressions);
  const [airports,setAirports]=useState([]);
  useEffect(()=>{
    let active=true,lastCell='',pending=false,retryAfter=0;
    const tick=()=>{
      const f=runtime.flight,g=runtime.geo;if(!active||!f||!g)return;
      const selected=runtime.operations?.airport?.id;
      const rows=nearbyOperationsAirports(f.pos.x,f.pos.z,16000).sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||Math.hypot(a.a.lat-g.y,a.a.lon-g.x)-Math.hypot(b.a.lat-g.y,b.a.lon-g.x)).slice(0,4);
      setAirports(prev=>prev.map(a=>a.id).join()===rows.map(a=>a.id).join()?prev:rows);
      if (FAST_START_ON && useFlyStore.getState().screen === 'title') return;
      const cell=`${Math.round(g.y*5)},${Math.round(g.x*5)}`;
      if(!pending&&Date.now()>retryAfter&&cell!==lastCell){pending=true;loadNearbyRunways(g.y,g.x).then(()=>{if(active)lastCell=cell;}).catch(()=>{retryAfter=Date.now()+15000;}).finally(()=>{pending=false;});}
    };
    tick();const timer=setInterval(tick,2000),unsub=subscribeAirports(tick);return()=>{active=false;clearInterval(timer);unsub();};
  },[runtime]);
  return <group>
    {airports.map((a,i)=><Airport key={a.id} airport={a} enhanced={enhanced} scenery={scenery&&airports.findIndex(b=>(b.ident||b.id)===(a.ident||a.id))===i} runtime={runtime} observed={airfieldSuppressesAirport(a,suppressions)}/>)}
    <OperationsGuidance runtime={runtime}/>
  </group>;
}
