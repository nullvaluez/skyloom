'use client';
import { Component, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, MeshReflectorMaterial, OrbitControls, useGLTF } from '@react-three/drei';
import { Vector3 } from 'three';
import { ApronSet, APRON_HDR, SunsetSky, TerminalTraffic, useApronSurface, WheelContact } from './ApronSet';
import { APRON_SUN, STAND_SIZE } from './apron-layout';
import { HangarExterior } from './HangarExterior';
import { CameraGlide, easeInOutCubic, hangarCameraGoal, hangarExposureScale, hangarReflectorResolution, liveryLuminance } from './hangar-stage';
import { lightBlock, shipPassOn } from '@/lib/fly/ship-light';
import { livingWorldBlock, livingWorldOn } from '@/lib/fly/living-world';
import { readReducedMotion } from '@/lib/fly/immersive';
import { AVIATION_MOTION_ON } from '@/lib/fly/launch-pass';
import { isPhoneClass } from '@/lib/fly/device-class';
import { useFlyStore } from '@/stores/fly-store';
import { computeModelCorrection } from '@/lib/fly/model-loader';
import { operationsProfile } from '@/lib/fly/operations-profiles';
import { LandingGear } from '../LandingGear';
import { attachVectorControls, fleetAnimator, applyFleetLivery, disposeFleetGeometry } from '@/lib/fly/fleet-animation';
import { useAdventureStore } from '@/stores/adventure-store';
import { applyAirframeDetail } from '@/lib/fly/airframe-detail';
import { applyShaderErrorPolicy } from '@/lib/fly/shader-ready';
import { createHangarWarmSignal, HangarEnvironment, HangarPrewarm, HangarWarmContext } from './HangarPrewarm';
class ModelBoundary extends Component {
  state={error:false};
  static getDerivedStateFromError(){return {error:true};}
  componentDidCatch(){this.props.onError?.();}
  render(){return this.state.error?null:this.props.children;}
}
function Aircraft({aircraft,onReady,earnedPreview=false,onLuma}){
  const warm=useContext(HangarWarmContext);
  const {scene}=useGLTF(aircraft.entry.url);
  const clone=useMemo(()=>{const object=scene.clone(true);if(aircraft.id==='fighter'&&aircraft.entry.parts)attachVectorControls(object);object.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;const copy=m=>{const c=m.clone();c.vertexColors=!!o.geometry.attributes.color;return c;};o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);}});
    return object;},[scene,aircraft.id,aircraft.entry.parts]);
  const livery=useAdventureStore(s=>s.progress.liveries[aircraft.id]);
  useEffect(()=>{applyFleetLivery(clone,aircraft.id,earnedPreview?'earned':livery);onLuma?.(liveryLuminance(clone));warm?.invalidate();},[clone,aircraft.id,livery,earnedPreview,onLuma,warm]);
  // LIVING WORLD AIRFRAME_DETAIL: the flight model's panel lines, glass and pilot on the display model.
  // After the paint, so a livery change re-applies it; materials here are per-mount copies. Null on Neon, Classic, Low and phone.
  useEffect(()=>{const finish=applyAirframeDetail(clone,aircraft.id,{mode:'hangar',canopyMaterial:aircraft.entry.canopyMaterial});warm?.invalidate();return()=>finish?.dispose();},[clone,aircraft.id,aircraft.entry.canopyMaterial,livery,earnedPreview,warm]);
  const animate=useMemo(()=>fleetAnimator(clone,aircraft.entry.parts),[clone,aircraft.entry.parts]);
  useFrame((_,dt)=>animate(null,dt,true));
  useEffect(()=>()=>disposeFleetGeometry(clone),[clone]);
  useEffect(()=>()=>clone.traverse(o=>{if(o.isMesh)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}),[clone]);
  const correction=useMemo(()=>computeModelCorrection(clone,aircraft.entry.targetLenM,aircraft.entry.yawFixRad),[clone,aircraft]);
  const p=operationsProfile(aircraft.id);
  useEffect(()=>{onReady(aircraft.id);},[onReady,aircraft.id,clone]);
  return <group position={[0,p?.clearance??.35,0]}>
    <group position-y={p?.modelOffsetY??0}><group rotation-y={correction.rotY} scale={correction.scale}><primitive object={clone} dispose={null}/></group></group>
    <LandingGear flight={{speed:0}} aircraftId={aircraft.id} preview/>
  </group>;
}
function Bay({aircraft,airport,onReady,onError,onExteriorReady,view,preparing=false}){
  // A flying wing is far wider than it is long: frame (and house) its span too.
  // For every other airframe span*.7 stays below its length or the 15/28 m floors,
  // so their framing is unchanged.
  const reach=Math.max(aircraft.entry.targetLenM,(aircraft.entry.span||0)*.7);
  const length=Math.max(28,reach),width=length*1.65,depth=length*1.5,height=Math.max(13,length*.4);
  const viewLength=Math.max(15,reach),cutaway=useRef(),controls=useRef();
  const {camera,size}=useThree();
  useFrame(()=>{cutaway.current?.traverse(mesh=>{const side=mesh.userData.cutawaySide;if(side===undefined)return;
    mesh.visible=side==='roof'?camera.position.y<height-.5:camera.position.x*side<width*.48;
  });});
  useEffect(()=>{
    const positions={quarter:[.65,.46,-1.35],front:[0,.25,-1.65],side:[1.65,.32,.08],rear:[-.62,.36,1.5],canopy:[.45,.25,-.72],field:[.65,.6,-2]};
    const portrait=size.width<size.height;
    // Near-square desktop panels also need horizontal room for the fleet's
    // wings and the dispatch column. Avoid the old landscape/portrait cliff.
    const aspect=size.width/Math.max(1,size.height);
    const distanceScale=Math.max(portrait?(viewLength>25?1.8:1.55):1,Math.min(2,1.4/aspect));
    const position=positions[view||'quarter'].map(v=>v*viewLength*distanceScale);
    position[1]=Math.min(position[1],height*.7);
    camera.position.set(...position);
    camera.setViewOffset(size.width,size.height,size.width>900?size.width*.08:0,portrait?size.height*.17:0,size.width,size.height);
    camera.lookAt(0,viewLength*.07,0);camera.updateProjectionMatrix();controls.current?.target.set(0,viewLength*.07,0);controls.current?.update();
  },[camera,viewLength,height,view,aircraft.id,size.width,size.height]);
  return <>
    <color attach="background" args={['#7d9fb4']}/>
    <fog attach="fog" args={['#a6bbc6',900,4000]}/>
    <Suspense fallback={null}><HangarEnvironment files="/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr" background backgroundRotation={[0,2.6,0]} environmentIntensity={.65}/></Suspense>
    <hemisphereLight args={['#d6edff','#17212e',.65]}/>
    <directionalLight position={[width*.6,height*1.4,depth*1.5]} intensity={3} color="#ffe6bb" castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-width} shadow-camera-right={width} shadow-camera-top={width} shadow-camera-bottom={-width} shadow-camera-far={length*6} shadow-normalBias={.025} shadow-bias={-.0001}/>
    <directionalLight position={[-width,height,-depth]} intensity={.8} color="#9aeaff"/>
    <HangarExterior airport={airport} onLoaded={onExteriorReady}/>
    <group ref={cutaway} name="hangar-architecture">
      <mesh rotation-x={-Math.PI/2} position-y={-.025} receiveShadow><planeGeometry args={[width,depth]}/><meshStandardMaterial color="#263844" metalness={.48} roughness={.36}/></mesh>
      <mesh castShadow userData={{cutawaySide:'roof'}} position={[0,height,0]}><boxGeometry args={[width,.7,depth]}/><meshStandardMaterial color="#172630" metalness={.5} roughness={.48}/></mesh>
      {[-1,1].map(side=><group key={side}>
        <mesh castShadow userData={{cutawaySide:side}} position={[side*width/2,height/2,0]}><boxGeometry args={[.65,height,depth]}/><meshStandardMaterial color="#1b303e" metalness={.4} roughness={.5}/></mesh>
        {/* Open portal: daylight, runway and airport remain visible behind the aircraft. */}
        <mesh position={[side*(width/2-.6),height/2,depth/2]}><boxGeometry args={[1.2,height,1.5]}/><meshStandardMaterial color="#344e5c" metalness={.65}/></mesh>
        <mesh position={[side*(width/2-1.3),height/2,depth/2-.8]}><boxGeometry args={[.1,height*.92,.08]}/><meshBasicMaterial color="#a9edff" toneMapped={false}/></mesh>
        <mesh position={[side*width*.42,.012,0]} rotation-x={-Math.PI/2}><planeGeometry args={[.10,depth*.9]}/><meshBasicMaterial color="#76defb" toneMapped={false}/></mesh>
      </group>)}
      <mesh position={[0,height-.5,depth/2]}><boxGeometry args={[width,1.4,1.6]}/><meshStandardMaterial color="#233b49" metalness={.6}/></mesh>
      {Array.from({length:5},(_,i)=><group key={i} position={[0,0,-depth/2+i*depth/4]}>
        <mesh userData={{cutawaySide:'roof'}} position={[0,height-.6,0]}><boxGeometry args={[width,.5,.45]}/><meshStandardMaterial color="#0e1b26" metalness={.6}/></mesh>
        <mesh userData={{cutawaySide:'roof'}} position={[0,height-.92,0]}><boxGeometry args={[width*.64,.07,.16]}/><meshBasicMaterial color="#dbf4ff" toneMapped={false}/></mesh>
        {[-1,1].map(side=><mesh userData={{cutawaySide:side}} key={side} position={[side*(width/2-.6),height/2,0]}><boxGeometry args={[.55,height,.55]}/><meshStandardMaterial color="#111f2b" metalness={.5}/></mesh>)}
        <mesh position={[0,.001,0]} rotation-x={-Math.PI/2}><planeGeometry args={[width,.025]}/><meshBasicMaterial color="#4b626c"/></mesh>
      </group>)}
      {/* Curved service-bay paint is a ground reference, clear of the wheels. */}
      <mesh rotation-x={-Math.PI/2} position-y={.007}><ringGeometry args={[viewLength*.66,viewLength*.66+.035,96,1,.2,Math.PI*1.6]}/><meshBasicMaterial color="#6ea2b7" transparent opacity={.65}/></mesh>
      <mesh position={[0,.008,-viewLength*.59]} rotation-x={-Math.PI/2}><planeGeometry args={[viewLength*.24,.09]}/><meshBasicMaterial color="#b3e8f4"/></mesh>
      {[-1,1].map(side=><group key={side} position={[side*width*.43,0,depth*.14]}>
        <mesh position={[0,.65,0]}><boxGeometry args={[1.8,1.3,3]}/><meshStandardMaterial color="#263b49" metalness={.65} roughness={.32}/></mesh>
        <mesh position={[0,1.33,0]}><boxGeometry args={[1.9,.07,3.1]}/><meshStandardMaterial color="#7596a3" metalness={.8}/></mesh>
      </group>)}
    </group>
    <ModelBoundary key={aircraft.id} onError={onError}><Suspense fallback={null}>
      <Aircraft aircraft={aircraft} onReady={onReady}/>
      <ContactShadows position={[0,.004,0]} opacity={.8} scale={width} blur={1.8} far={Math.min(height,viewLength*.25)} resolution={512} frames={preparing?Infinity:1} color="#020713"/>
    </Suspense></ModelBoundary>
    <OrbitControls ref={controls} target={[0,viewLength*.07,0]} minDistance={viewLength*.8} maxDistance={length*2.5} maxPolarAngle={Math.PI*.485} minPolarAngle={.25} enablePan={false} enableDamping dampingFactor={.1}/>
  </>;
}
// HANGAR_STAGE owns the outdoor stand. The classic indoor Bay remains
// available on the same fallback switch and shares the aircraft loader.
const STAGE = livingWorldOn('HANGAR_STAGE');
const cfg = livingWorldBlock('HANGAR_STAGE') ?? {};
// SHIP PASS LIGHT (HANGAR_EXPOSURE, LT-7): null with the flag off, so the
// studio intensities and the reflector size are exactly today's.
const EXPOSURE = shipPassOn('HANGAR_EXPOSURE') ? lightBlock('HANGAR_EXPOSURE') : null;
/** A spot light aimed at a point (its target is not in the scene, so its matrix is set here). */
function StageSpot({aim,...props}){
  const ref=useRef();
  const [x,y,z]=aim;
  useEffect(()=>{const l=ref.current;if(!l)return;l.target.position.set(x,y,z);l.target.updateMatrixWorld();},[x,y,z]);
  return <spotLight ref={ref} {...props}/>;
}
const _goal = new Vector3();
const _goalTarget = new Vector3();
const _revealFrom = new Vector3();
function StageBay({aircraft,airport,onReady,onError,onExteriorReady,view,inspect,preparing=false}){
  const tier=useFlyStore(s=>s.qualityTier);
  const cheap=isPhoneClass()||tier==='low';
  const pavement=useApronSurface(cheap);
  const reach=Math.max(aircraft.entry.targetLenM,(aircraft.entry.span||0)*.8);
  const viewLength=Math.max(12,reach),controls=useRef();
  const {camera,size,gl}=useThree();
  const glide=useMemo(()=>new CameraGlide(),[]);
  const look=useMemo(()=>new Vector3(),[]);
  const motion=useRef({idle:0,dragging:false,phase:0});
  const framing=useRef(null);
  const key=useRef(null);
  // Offset and camera travel together when the controls fold away.
  useEffect(()=>{
    const goal=hangarCameraGoal(view,viewLength,size.width,size.height,inspect,aircraft.entry.span);
    _goal.set(...goal.position);_goalTarget.set(...goal.target);
    const next=`${aircraft.id}|${view||'quarter'}|${inspect}`,previous=key.current;key.current=next;
    const from=camera.view;
    const recenter=previous!==null && previous!==next && from && !readReducedMotion() &&
      (from.offsetX!==goal.offset[0] || from.offsetY!==goal.offset[1]);
    framing.current=recenter ? {x:from.offsetX,y:from.offsetY,to:goal.offset} : null;
    if(!recenter)camera.setViewOffset(size.width,size.height,...goal.offset,size.width,size.height);
    const c=controls.current,m=motion.current;
    if(readReducedMotion()||previous===next){
      glide.stop();camera.position.copy(_goal);look.copy(_goalTarget);camera.lookAt(look);
      if(c){c.enabled=true;c.target.copy(look);c.update();}
      m.idle=0;
      return;
    }
    if(previous===null){
      _revealFrom.copy(_goal).sub(_goalTarget).multiplyScalar(cfg.reveal?.distance??1.28).add(_goalTarget);
      _revealFrom.y+=viewLength*.105;
      camera.position.copy(_revealFrom);look.copy(_goalTarget);camera.lookAt(look);
      glide.start(_revealFrom,_goalTarget,_goal,_goalTarget,{minSec:cfg.reveal?.seconds??1.7,maxSec:cfg.reveal?.seconds??1.7});
    }else glide.start(camera.position,c?c.target:look,_goal,_goalTarget,cfg.glide);
    if(c)c.enabled=false;
    m.idle=0;m.phase=0;
  },[camera,viewLength,view,inspect,aircraft.id,aircraft.entry.span,size.width,size.height,glide,look]);
  // A press on the canvas takes the camera back at once: the glide stops where
  // it is and the orbit controls (re-enabled in the capture phase, before
  // their own listener) start the drag from there.
  useEffect(()=>{
    const el=gl.domElement;
    const take=()=>{const c=controls.current,m=motion.current;m.idle=0;if(glide.active){glide.stop();if(c){c.target.copy(look);c.enabled=true;c.update();}}};
    el.addEventListener('pointerdown',take,{capture:true});el.addEventListener('wheel',take,{capture:true,passive:true});
    return()=>{el.removeEventListener('pointerdown',take,{capture:true});el.removeEventListener('wheel',take,{capture:true});};
  },[gl,glide,look]);
  // Keep the gear stationary on the painted stand. A slow, bounded camera
  // move starts only after the user has stopped inspecting the plane.
  useFrame((_,delta)=>{
    const dt=Math.min(delta,.1),m=motion.current,c=controls.current;
    if(glide.active){
      glide.step(dt,camera.position,look);camera.lookAt(look);
      const f=framing.current;
      if(f){
        const t=easeInOutCubic(glide.t);
        camera.setViewOffset(size.width,size.height,f.x+(f.to[0]-f.x)*t,f.y+(f.to[1]-f.y)*t,size.width,size.height);
      }
      if(!glide.active&&c){c.target.copy(look);c.enabled=true;c.update();}
      return;
    }
    if (!c || m.dragging || readReducedMotion()) return;
    m.idle+=dt;
    if(m.idle>(cfg.turntable?.idleSec??6)){
      const phase=m.phase;
      m.phase+=dt*.14;
      const yaw=(Math.sin(m.phase)-Math.sin(phase))*(inspect ? .48 : .13);
      camera.position.sub(c.target).applyAxisAngle(camera.up,yaw).add(c.target);
      camera.lookAt(c.target);
    }
  });
  const [liveryLuma,setLiveryLuma]=useState(null);
  const exposure=EXPOSURE&&liveryLuma!==null?hangarExposureScale(liveryLuma,EXPOSURE):1;
  const spot=(from,to,e)=>Math.hypot(from[0]-to[0],from[1]-to[1],from[2]-to[2])**2*e*exposure;
  const aim=[0,viewLength*.1,0],span=viewLength*1.12;
  const keyPos=[viewLength*.52,viewLength*.82,-viewLength*.32];
  const sun=APRON_SUN.clone().multiplyScalar(viewLength*3);
  return <>
    <color attach="background" args={['#c67863']}/>
    <fog attach="fog" args={['#c88776',130,1180]}/>
    <ModelBoundary><Suspense fallback={null}>
      <HangarEnvironment files={APRON_HDR} environmentIntensity={.25} environmentRotation={[0,1.2,0]}/>
      <SunsetSky />
    </Suspense></ModelBoundary>
    <hemisphereLight args={['#a0c4ff','#705553',.72]}/>
    <directionalLight name="hangar-stage-sun" position={sun} intensity={4.1*exposure} color="#ff9847" castShadow
      shadow-mapSize={[1024,1024]} shadow-camera-left={-span} shadow-camera-right={span}
      shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-far={viewLength*7}
      shadow-normalBias={.016} shadow-bias={-.00015}/>
    <directionalLight position={[3,4,-8]} intensity={.65} color="#adc9ff"/>
    <StageSpot name="hangar-stage-key" position={keyPos} aim={aim} angle={.86} penumbra={.85} decay={2} intensity={spot(keyPos,aim,1.35)} color="#ffedd9"/>
    <StageSpot name="hangar-stage-pool" position={[0,viewLength*.87,0]} aim={aim} angle={.96} penumbra={1} decay={2} intensity={viewLength**2*.44*exposure} color="#bedaff"/>
    {[-1,1].map(side=>{
      const pos=[side*span,span*.56,span*.75];
      return <StageSpot key={side} name="hangar-stage-rim" position={pos} aim={aim} angle={.58} penumbra={.86} decay={2}
        intensity={spot(pos,aim,side<0?2.9:1.35)} color={side<0?'#ffb574':'#91c9ff'}/>;
    })}
    <HangarExterior airport={airport} onLoaded={onExteriorReady} apron/>
    <ApronSet airport={airport}>
      <ModelBoundary><Suspense fallback={null}><TerminalTraffic runway={airport.taxiOffset+75}/></Suspense></ModelBoundary>
    </ApronSet>
    <mesh name="hangar-stage-floor" rotation-x={-Math.PI/2} position={[0,-.006,Math.min(0,airport.taxiOffset+73-airport.width/2-STAND_SIZE/2)]} receiveShadow>
      <planeGeometry args={[STAND_SIZE,STAND_SIZE]}/>
      {cheap?<meshStandardMaterial map={pavement} color="#c2bcc5" metalness={.055} roughness={.64}/>
        :<MeshReflectorMaterial map={pavement} resolution={hangarReflectorResolution(tier,EXPOSURE)}
          blur={[180,100]} mixBlur={.87} mixStrength={.48} mixContrast={1} depthScale={.65}
          minDepthThreshold={.3} maxDepthThreshold={1.3} mirror={0} color="#b3adb9" metalness={.055} roughness={.64}/>}
    </mesh>
    <group name="hangar-stage-turntable">
      <WheelContact profile={operationsProfile(aircraft.id)} id={aircraft.id} length={viewLength}/>
      <ModelBoundary key={aircraft.id} onError={onError}><Suspense fallback={null}>
        <Aircraft aircraft={aircraft} onReady={onReady} onLuma={EXPOSURE?setLiveryLuma:undefined}/>
        <ContactShadows position={[0,.004,0]} opacity={.93} scale={viewLength*1.65} blur={1.5}
          far={viewLength*.38} resolution={cheap?256:512} frames={preparing?Infinity:1} color="#130f18"/>
      </Suspense></ModelBoundary>
    </group>
    <OrbitControls ref={controls} minDistance={viewLength*.4} maxDistance={Math.max(135,viewLength*8)} maxPolarAngle={Math.PI*.495} minPolarAngle={.22} enablePan={false} enableDamping dampingFactor={.1}
      onStart={()=>{motion.current.dragging=true;motion.current.idle=0;}} onEnd={()=>{motion.current.dragging=false;motion.current.idle=0;}}/>
  </>;
}
function FirstBayFrame({ ready, id, onDrawn }) {
  const frame = useRef(0);
  useFrame(() => {
    if (!ready || frame.current) return;
    frame.current = requestAnimationFrame(() => onDrawn(id));
  });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return null;
}

export function HangarScene({idle,onDrawn,aircraft,airport,onReady,onError,onExteriorReady,view,inspect}){
  const [prepared,setPrepared]=useState(false),[loadedId,setLoadedId]=useState(null);
  const tier=useFlyStore(s=>s.qualityTier);
  const signal=useMemo(()=>createHangarWarmSignal(),[]),readyCallback=useRef(onReady);
  useLayoutEffect(()=>{readyCallback.current=onReady;},[onReady]);
  const modelReady=useCallback(id=>{setLoadedId(id);readyCallback.current?.(id);},[]);
  const changeKey=`${aircraft.id}|${airport.id}|${tier}|${view??'quarter'}`;
  return <ModelBoundary onError={onError}>
    {/* r185 renders deprecated PCFSoft as PCF. Select that effective type before
        compile, so the first shadow draw cannot rekey every lit material. */}
    <Canvas shadows="percentage" frameloop={prepared?(idle?'demand':'always'):'never'} dpr={[1,1.5]} camera={{fov:42,near:.1,far:6000}} onCreated={({gl})=>applyShaderErrorPolicy(gl)} aria-label={`${aircraft.entry.name} on the apron at ${airport.id}; drag to inspect`}>
      <HangarWarmContext.Provider value={signal}>
      {STAGE
        ?<StageBay inspect={inspect} aircraft={aircraft} airport={airport} onReady={modelReady} onError={onError} onExteriorReady={onExteriorReady} view={view} preparing={!prepared}/>
        :<Bay aircraft={aircraft} airport={airport} onReady={modelReady} onError={onError} onExteriorReady={onExteriorReady} view={view} preparing={!prepared}/>}
      <HangarPrewarm idle={idle} signal={signal} preparing={!prepared} modelReady={loadedId===aircraft.id} changeKey={changeKey} onPrepared={setPrepared}/>
      {AVIATION_MOTION_ON && onDrawn && !idle && <FirstBayFrame key={aircraft.id} ready={prepared && loadedId===aircraft.id} id={aircraft.id} onDrawn={onDrawn}/>}
      </HangarWarmContext.Provider>
    </Canvas>
  </ModelBoundary>;
}

const previewReady=()=>{};
/** A stationary reward inspection using the same private model/material clone.
 * Demand rendering releases the GPU between drags; no extra scenery pipeline. */
export function RewardAircraftPreview({aircraft,onError=previewReady}) {
  const length=Math.max(12,aircraft.entry.targetLenM);
  return <ModelBoundary onError={onError}><Canvas frameloop="demand" dpr={[1,1.25]} camera={{position:[length*.65,length*.42,-length*1.4],fov:42,near:.1,far:600}} aria-label={`${aircraft.entry.name} wearing your earned livery; drag to inspect`}>
    <hemisphereLight args={['#d6edff','#233744',2]}/>
    <directionalLight position={[length,length,length]} intensity={3} color="#ffe6bb"/>
    <Suspense fallback={null}><Environment files="/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr" environmentIntensity={.65}/><Aircraft aircraft={aircraft} onReady={previewReady} earnedPreview/></Suspense>
    <OrbitControls target={[0,length*.07,0]} enablePan={false} enableZoom={false} enableDamping={false}/>
  </Canvas></ModelBoundary>;
}
