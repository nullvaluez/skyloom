'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AirfieldGroundSet } from '@/lib/fly/airfield/airfield-ground';
import { peekAirfieldFeatures } from '@/lib/fly/airfield/airfield-data';
import { releaseGradeMask, syncGradeMask } from '@/lib/fly/airfield/flight-grade-mask';
import { runwayFlightOn } from '@/lib/fly/runway-flight';
import { sessionSiteSync, resolveLoungeSite } from '@/lib/fly/lounge-site';
import { airportFrame, airportLocal } from '@/lib/fly/operations-airports';
import { noteGroundChanged } from '@/lib/fly/terrain-ground-query';
import { isMobileGraphicsClass } from '@/lib/fly/device-class';
import { AirportStructures } from '../observation/AirportStructures';

// A cold worker may finish *after* the bounded first reveal. Finish mapping
// in the background, keeping the last complete field live until its successor
// has a sampled, uploadable surface. Never switch on a fast roll or in the flare.
function mountField(root, options) {
  const {runtime,site}=options;
  let current, upgrade, tried=false;
  function publish(field) {
    if (current) {
      releaseGradeMask(current);
      current.dispose();
    }
    current=runtime.runwayField=field;
    root.add(field.group);
    field.overlays();
  }
  publish(new AirfieldGroundSet(options));
  const release=runtime.engine.setGroundProvider((x,z)=>
    current.state==='ready'?current.groundAt(x,z):null);
  return {
    step(state) {
      const time=state.clock.elapsedTime;
      current.update(state,time);
      if (!tried && (current.stats.partial || current.stats.dataError)) {
        const data=peekAirfieldFeatures(site.ident);
        if (data && data.tiles.loaded>(current.data?.tiles.loaded??0)) {
          tried=true;
          upgrade=new AirfieldGroundSet(options);
          upgrade.areaKey+=':mapped';
          upgrade.stats.recovered=true;
        }
      }
      const f=runtime.flight;
      if (upgrade && (runtime.worldLoading || f.speed<8 || f.agl>65)) {
        upgrade.update(state,time);
        if (upgrade.state==='ready') {
          publish(upgrade);
          upgrade=null;
        } else if (upgrade.state==='error') {
          upgrade.dispose();
          upgrade=null;
        }
      }
      if (current.state!=='ready') return false;
      syncGradeMask(current,runtime.origin.anchor);
      if (current.lastPublished!==current.heights.version) {
        current.lastPublished=current.heights.version;
        noteGroundChanged();
      }
      return true;
    },
    dispose() {
      if (runtime.runwayField===current) delete runtime.runwayField;
      releaseGradeMask(current);
      release();
      current.dispose();
      upgrade?.dispose();
    },
  };
}

// One bounded field follows the assigned airport. Hold it during a circuit,
// including go-arounds, without retaining an airport across the world.
function FlightArea({runtime,airport}) {
  const root=useRef(null), active=useRef(null);
  const gl=useThree(s=>s.gl);
  const site=useMemo(()=>sessionSiteSync(airport) ?? resolveLoungeSite(airport),[airport]);
  const compact=isMobileGraphicsClass();
  // Only place a terminal where the lounge has an authored/scored site.
  // Generic sites retain the streamed buildings and mapped apron.
  const terminal=site.authored && !compact;
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const field=mountField(root.current,{runtime,site,flightAirport:airport,compact,terminal,
      anisotropy:Math.min(compact?4:16,gl.capabilities.getMaxAnisotropy())});
    active.current=field;
    return ()=>{ active.current=null; field.dispose(); };
  },[airport,compact,gl,runtime,site,terminal]);

  useFrame(state=>{
    const field=active.current;
    if (!field || runtime.airportWatch?.active) return;
    if (field.step(state) && !ready) setReady(true);
  },-39);
  return <group ref={root} name="flight-airfield">
    {terminal && ready && <AirportStructures runtime={runtime} flightSite={site}/>}
  </group>;
}

function FlightAreas({runtime}) {
  const [area,setArea]=useState(null);
  const current=useRef(null), last=useRef(null), next=useRef(0);
  useFrame(({clock})=>{
    const o=runtime.operations;
    const a=o?.profile && o.phase!=='hangar' && !runtime.airportWatch?.active ? o.airport : null;
    if (last.current===a && clock.elapsedTime<next.current) return;
    last.current=a;
    next.current=clock.elapsedTime+.5;
    let wanted=null;
    if (a) {
      const pos=runtime.flight.pos, l=airportLocal(a,pos.x,pos.z);
      const distance=Math.hypot(l.cross,Math.max(0,-l.along,l.along-airportFrame(a).length));
      if (distance<(current.current===a?18000:13000)) wanted=a;
    }
    if (wanted!==current.current) {current.current=wanted;setArea(wanted);}
  },-40);
  return area ? <FlightArea key={area.id} runtime={runtime} airport={area}/> : null;
}

export function AirportAreas({runtime}) {
  return runwayFlightOn() ? <FlightAreas runtime={runtime}/> : null;
}
