'use client';
/* eslint-disable react-hooks/immutability -- R3F frame callbacks update owned Three objects and shared runtime telemetry, not React state. */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CinemaShadows, airframeRefit, airframeShadowBreak, airframeShadowOn, applyShadowCasterRequests, shadowReachConfig } from '@/lib/fly/cinema-shadows';
import { cameraModelSize } from '@/lib/fly/camera-framing';
import { lightBlock } from '@/lib/fly/ship-light';
import { cinemaOn, cinemaProfile } from '@/lib/fly/cinema-policy';
import { compactDepthShadowTarget } from '@/lib/fly/compact-shadow-target';
import { toSceneDir } from '@/lib/fly/true-scale';
import { mobileEnhancedOn, mobileShadowRange, resolveMobileEnhanced, stepMobileShadowRange } from '@/lib/fly/mobile-enhanced';
import { useFlyStore } from '@/stores/fly-store';
import { lookShadowAglWeight, lookShadowAoSun, lookShadowCloudGate, lookShadowKeyGain, lookShadowLightDepthAt, lookShadowRangeM } from '@/lib/fly/look-shadow';
import { DEPTH_PASS } from '@/lib/fly/fly-constants';
import {PHOTO_LIGHT_ON} from '@/lib/fly/photo-flags';
import { CITY_CHARACTER_ON } from '@/lib/fly/world-clarity';
import { DETAIL_SUBMISSIONS } from '@/lib/fly/world-detail';
import { scheduleWorldShadows } from '@/lib/fly/world-shadow-cache';
import { registerSceneMaterials, visitRenderables } from '@/lib/fly/composer-preflight';
import { ultraActive, ultraLive } from '@/lib/fly/ultra-cpu';

export function CinemaShadowRig({runtime,sunRef}){
  const rig=useRef(null),legacyShadow=useRef(false),mobileRange=useRef(null),lookAo=useRef({});
  useEffect(()=>{
    const sun=sunRef.current,castShadow=sun?.castShadow;
    legacyShadow.current=!!castShadow;
    return ()=>{rig.current?.dispose();rig.current=null;delete runtime.cinemaShadows;delete runtime.adoptCinematicWarmScene;if(sun)sun.castShadow=castShadow;};
  },[runtime,sunRef]);
  useFrame(({scene,camera,gl},dt)=>{
    const e=runtime.cinemaEnvironment;
    // The store can switch styles before React removes this frame subscriber.
    // Retire its lights immediately: otherwise outgoing terrain compiles the
    // Classic samplers PLUS cinematic cascades and exceeds WebGL's 16 units.
    if(!e||!cinemaOn()){
      lookShadowCloudGate(null);
      rig.current?.dispose();rig.current=null;delete runtime.cinemaShadows;delete runtime.adoptCinematicWarmScene;
      if(sunRef.current)sunRef.current.castShadow=legacyShadow.current;
      return;
    }
    const profile=cinemaProfile(),key=profile.cascades;
    if(rig.current?.profileKey!==key){
      rig.current?.dispose();rig.current=null;
      if(profile.cascades){rig.current=new CinemaShadows(camera,scene,profile);rig.current.profileKey=key;}
    }
    const r=rig.current;
    r?.setMapSize(profile.shadowSize);
    r?.setShadowPaused(profile.shadowPaused===true);
    const lookKey=PHOTO_LIGHT_ON?1:lookShadowKeyGain();
    if(sunRef.current){sunRef.current.castShadow=false;sunRef.current.intensity=r?0:e.sun*lookKey;}
    // LOOK PASS B (SHADOW): the cloud-shadow gate follows the live profile (0 off High/Ultra).
    const lookCloud=lookShadowCloudGate(r?profile:null);
    if(!r){applyShadowCasterRequests(false);runtime.cinemaShadows={cascades:0};delete runtime.adoptCinematicWarmScene;return;}
    const state=useFlyStore.getState();
    // LOOK PASS B (SHADOW): desktop High/Ultra reach further; every other
    // profile (and the flag off) keeps its own range.
    // r3: eased back to the profile's own reach above ~2-4.5 km AGL.
    const lookK=runtime.cinemaGeography?.worldUnitsPerMetre??1,lookGround=runtime.cinemaGeography?.groundVisualM;
    const lookAgl=Number.isFinite(lookGround)?(camera.position.y-lookGround)/lookK:NaN;
    let rangeM=lookShadowRangeM(profile,undefined,lookAgl);
    lookShadowLightDepthAt(r,profile,lookAgl);
    // SHIP PASS LIGHT (SHADOW_REACH, LT-5): Medium desktops reuse the phone
    // rule with their own tunables; flag off, `reach` is exactly the old
    // mobileEnhancedOn() branch.
    const mobileReach=mobileEnhancedOn(state);
    const reach=mobileReach?resolveMobileEnhanced():shadowReachConfig(state);
    if(reach){
      const config=reach;
      const ground=runtime.cinemaGeography?.groundVisualM;
      const agl=Number.isFinite(ground)?camera.position.y-ground:NaN;
      mobileRange.current=stepMobileShadowRange(mobileRange.current,
        mobileShadowRange(rangeM,agl,config),state.warpEpoch,dt,config.shadowResponseSec);
      rangeM=mobileRange.current.rangeM;
    }else mobileRange.current=null;
    const range=rangeM*(runtime.cinemaGeography?.worldUnitsPerMetre??1);
    // Camera.reverseDepth becomes authoritative when the renderer initializes.
    if(r.fov!==camera.fov||r.aspect!==camera.aspect||r.reverse!==gl.capabilities.reversedDepthBuffer||Math.abs(r.maxFar-range)>5){
      r.maxFar=range;
      camera._reversedDepth=!!gl.capabilities.reversedDepthBuffer;
      r.fov=camera.fov;r.aspect=camera.aspect;r.reverse=camera.reversedDepth;r.updateFrustums();
    }
    // TRUE_SCALE: the cascades fit and render in scene units, where the TRUE
    // key direction is S⁻¹·keyDir (identity at k0 = 1). A parallel projection
    // along it in scene space is exactly the true projection after S.
    toSceneDir(r.lightDirection.fromArray(e.keyDir),r.lightDirection).negate();
    for(const light of r.lights){light.intensity=e.sun*lookKey;light.color.fromArray(e.keyColor);compactDepthShadowTarget(light.shadow,gl.shadowMap.type);}
    // Register new streamed materials before their first color draw. A dispose
    // listener drops evicted materials, so the registry never pins the world.
    // TRUE EARTH: this walks the WHOLE scene every frame. Before replacing it
    // with event-driven registration (a missed producer = a recompile hitch),
    // measure it: objects scanned and an EMA of its cost reach the diagnostics
    // overlay via runtime.cinemaShadows.
    const scanStart=performance.now();r.scanObjects=0;
    r.countingRegister??=object=>{r.scanObjects++;r.registerObject(object);};
    if (DETAIL_SUBMISSIONS) visitRenderables(scene,r.countingRegister);
    else if (ultraLive && ultraActive.scene) registerSceneMaterials(scene,r.countingRegister);
    else scene.traverse(r.countingRegister);
    // Prewarm's retained twins intentionally live outside the scene graph.
    // They still need this same material patch: matching lights without the
    // CSM defines/key compiles another program, leaving the real terrain cold.
    r.adoptWarmScene??=object=>object.traverse(r.registerObject);
    runtime.adoptCinematicWarmScene=r.adoptWarmScene;
    const scanMs=performance.now()-scanStart;r.scanMs=r.scanMs==null?scanMs:r.scanMs+(scanMs-r.scanMs)*.05;
    // SHIP PASS LIGHT (AIRFRAME_SHADOW, LT-4): in chase and photo views
    // cascade 0 ends just past the player's airframe, so the player's own
    // shadow (it receives on High/Ultra, PlayerPlane.jsx) gets cascade-0
    // texels sized to it. Flag off: airframeShadowOn() is false and the break
    // stays null, the practical split, exactly as before.
    let airframeBreak=null;
    if(airframeShadowOn(state)){
      const size=cameraModelSize(runtime.flight),p=runtime.flight?.renderPos??runtime.flight?.pos,a=runtime.origin?.anchor;
      const k=runtime.cinemaGeography?.worldUnitsPerMetre??1;
      const distM=p&&a?Math.hypot(camera.position.x-(p.x-a.x),camera.position.y-p.y,camera.position.z-(p.z-a.z)):NaN;
      airframeBreak=airframeShadowBreak({distM,lengthM:size?Math.max(size.length,size.width)*Math.max(1,k):NaN,rangeM:range,cameraMode:state.cameraMode,cascades:r.cascades});
    }
    if(airframeRefit(r.airframeBreakM,airframeBreak,lightBlock('AIRFRAME_SHADOW').refitFrac))r.setAirframeFit(airframeBreak,lightBlock('AIRFRAME_SHADOW'));
    // SHIP PASS LIGHT: other streams' casters (requestShadowCasters), bounded.
    const requestedCasters=applyShadowCasterRequests(!r.shadowPaused);
    camera.updateMatrixWorld();r.update();
    const fullPhotoShadow=profile.name==='high'||profile.name==='ultra';
    r.updatePhotoScales(lookK,fullPhotoShadow);
    if ((DETAIL_SUBMISSIONS || CITY_CHARACTER_ON) && r.cascades > 1) scheduleWorldShadows(r,runtime.origin?.anchor,performance.now()/1000);
    runtime.shadowRadiusM=rangeM;
    // LOOK PASS B (SHADOW): city-scale AO by day, today's AO at low sun.
    const ao=runtime.aoPass?.configuration;
    if(PHOTO_LIGHT_ON&&ao&&!runtime.loungeRoom?.active){
      // Broad sky obstruction is already present in the facade horizon and
      // hull bake. Screen-space AO is only for nearby contact detail.
      if(Math.abs(ao.aoRadius-4.5*lookK)>.05)ao.aoRadius=4.5*lookK;
      if(Math.abs(ao.intensity-.86)>.005)ao.intensity=.86;
    }else lookShadowAoSun(ao,runtime.sun?.sinEl,DEPTH_PASS.n8ao,lookAo.current);
    Object.assign(runtime.cinemaShadows??={}, {cascades:r.cascades,paused:!!r.shadowPaused,size:profile.shadowSize,rangeM,baseRangeM:profile.shadowRangeM,materials:r.owned.size,bytes:r.cascades*profile.shadowSize**2*5,scanObjects:r.scanObjects,scanMs:r.scanMs,
      airframeBreakM:r.airframeBreakM,reach:reach?(mobileReach?'mobile':'medium'):null,requestedCasters,lookCasters:lookShadowAglWeight(lookAgl)>0&&(lookCloud>0||lookShadowRangeM(profile)>profile.shadowRangeM),
      ...(r.worldShadowStats ? { worldCache:r.worldShadowStats } : {}),
      ...(PHOTO_LIGHT_ON?{photoContactHardening:r.photoPcf&&fullPhotoShadow&&!r.shadowPaused,photoMapSizes:r.lights.map(l=>l.shadow.mapSize.x),
        bytes:r.lights.reduce((n,l)=>n+5*l.shadow.mapSize.x*l.shadow.mapSize.y,0),photoTexelM:r.photoScale?.value.map(v=>v.x),photoBias:r.lights.map(l=>l.shadow.bias)}:{})});
  },-.9);
  return null;
}
