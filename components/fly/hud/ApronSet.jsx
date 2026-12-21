'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useEnvironment, useGLTF } from '@react-three/drei';
import { BackSide, CanvasTexture, SRGBColorSpace } from 'three';
import { airportFrame } from '@/lib/fly/operations-airports';
import { readReducedMotion } from '@/lib/fly/immersive';
import { APRON_SUN, STAND_SIZE, airfieldLayout } from './apron-layout';

export const APRON_HDR = '/hdri/qwantani_dusk_1_puresky_1k.hdr';

// The same HDR panorama supplies the airframe reflections and the clouds.
// Resolve the solar disc, amber horizon and high blue sky in view direction,
// so their bearing stays fixed during orbit, zoom and the mirror pass.
const skyVertex = `
  varying vec3 vRay;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    vRay=p.xyz-cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;
const skyFragment = `
  uniform sampler2D panorama;
  uniform vec3 sun;
  varying vec3 vRay;
  float hash(vec2 p){
    vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p){
    vec2 f=fract(p),i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  void main(){
    vec3 d=normalize(vRay);
    float h=max(d.y,0.);
    float sep=length(d-sun);
    vec2 uv=vec2(fract(atan(d.z,d.x)*0.15915494+.29),asin(clamp(d.y,-1.,1.))*.31830989+.5);
    vec3 hdr=texture2D(panorama,uv).rgb;
    vec2 p=d.xz/(h+.055)*1.75;
    float wisps=noise(p)*.52+noise(p*2.1)*.28+noise(p*4.4)*.14+noise(p*9.1)*.06;
    float density=wisps+.13*(hdr.r-1.);
    float cloud=smoothstep(.46,.71,density);
    float dusk=exp(-h*5.);
    float dayglow=exp(-sep*1.65);
    vec3 blue=mix(vec3(.19,.25,.48),vec3(.013,.043,.136),smoothstep(.04,.43,h));
    vec3 horizon=mix(vec3(.79,.25,.19),vec3(1.,.44,.11),dayglow);
    vec3 sky=mix(blue,horizon,dusk);
    vec3 clouds=mix(vec3(.10,.083,.16),vec3(.55,.156,.088),dusk);
    clouds+=vec3(.86,.32,.11)*(1.-smoothstep(.49,.68,density))*dayglow;
    sky=mix(sky,clouds,cloud*.82);
    sky+=vec3(1.,.39,.075)*(.9*exp(-sep*5.)+1.65*exp(-sep*29.));
    sky=mix(sky,vec3(1.,.97,.76),1.-smoothstep(.0105,.012,sep));
    float ridge=.008+.017*noise(d.xz*8.)+.008*noise(d.xz*39.)+.002*noise(d.xz*171.);
    vec3 hills=vec3(.22,.095,.12)+vec3(.29,.13,.036)*dayglow;
    hills=mix(vec3(.617,.231,.171),hills,smoothstep(0.,ridge,h));
    sky=mix(hills,sky,smoothstep(ridge-.0015,ridge+.0015,h));
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;

export function SunsetSky() {
  const panorama = useEnvironment({ files: APRON_HDR });
  const uniforms = useMemo(() => ({ panorama: { value: panorama }, sun: { value: APRON_SUN } }), [panorama]);
  return <mesh name="apron-sky" renderOrder={-10} frustumCulled={false}>
    <sphereGeometry args={[4100,48,24]} />
    <shaderMaterial uniforms={uniforms} vertexShader={skyVertex} fragmentShader={skyFragment}
      side={BackSide} depthWrite={false} toneMapped={false} />
  </mesh>;
}

function paintPavement(cheap) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cheap ? 1024 : 2048;
  const ctx = canvas.getContext('2d');
  const half=STAND_SIZE/2, unit=canvas.width/STAND_SIZE;
  ctx.setTransform(unit,0,0,unit,canvas.width/2,canvas.height/2);
  let seed=89;
  const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  ctx.fillStyle='#78787b';
  ctx.fillRect(-half,-half,STAND_SIZE,STAND_SIZE);
  for(let x=-half;x<half;x+=8)for(let z=-half;z<half;z+=8){
    const c=Math.floor(139+random()*14);
    ctx.fillStyle='rgb('+c+','+c+','+(c+2)+')';
    ctx.fillRect(x+.045,z+.045,7.91,7.91);
    ctx.strokeStyle='#484749';
    ctx.lineWidth=.065;
    ctx.strokeRect(x,z,8,8);
    for(let i=0;i<7;i++){
      ctx.fillStyle='rgba(62,54,52,'+random()*.044+')';
      ctx.beginPath();ctx.ellipse(x+random()*8,z+random()*8,.4+random()*1.65,.5+random(),random()*3,0,Math.PI*2);ctx.fill();
    }
  }
  const line=(color,x,z,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,z,w,h);};
  const yellow='#eab647', white='#dbd7c8';
  for(const x of [-54,0,54]){
    line('#494749',x-.22,-half,.44,half+75);
    line(yellow,x-.115,-half,.23,half+75);
    for (let z=-23;z<0;z+=5){
      line('#514c46',x-1.4,z,2.8,.43);
      line(yellow,x-1.36,z+.1,2.72,.22);
    }
    for (const s of [-1,1]) {
      line(white,x+20*s,-30,.17,60);
      line(white,x+20*s-(s>0?4:0),-30,4,.17);
      for(let k=-26;k<30;k+=2) line('#d0644c',x+20*s+s*.38,k,.25,1.15);
    }
  }
  for(const z of [-45,45]){
    for(const dz of [-4,4]) line(white,-half,z+dz,STAND_SIZE,.22);
    for(let x=-half;x<half;x+=6) line(white,x,z,3.4,.17);
  }
  line('#454444',-half,74.7,STAND_SIZE,.6);
  line(yellow,-half,74.85,STAND_SIZE,.3);
  // Rubbed rubber follows the lead-in and a turning service lane.
  for(let i=0;i<95;i++){
    ctx.strokeStyle='rgba(31,29,33,'+(.02+random()*.04)+')';
    ctx.lineWidth=.08+random()*.19;
    const x=(i%2?1:-1)*(1.7+random()*2.5);
    ctx.beginPath();ctx.moveTo(x,random()*8-14);
    ctx.bezierCurveTo(x,20,x,45,random()*65-32,52);ctx.stroke();
  }
  const grit=document.createElement('canvas');
  grit.width=grit.height=192;
  const gc=grit.getContext('2d'),noise=gc.createImageData(192,192);
  for(let i=0;i<noise.data.length;i+=4){
    noise.data[i]=noise.data[i+1]=noise.data[i+2]=random()*255;
    noise.data[i+3]=39;
  }
  gc.putImageData(noise,0,0);
  ctx.resetTransform();ctx.fillStyle=ctx.createPattern(grit,'repeat');ctx.fillRect(0,0,canvas.width,canvas.height);
  const texture=new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  texture.anisotropy=cheap?2:8;
  return texture;
}

export function useApronSurface(cheap) {
  const map=useMemo(()=>paintPavement(cheap),[cheap]);
  useEffect(()=>()=>map.dispose(),[map]);
  return map;
}

function Fixtures({parts, children}) {
  const ref=useRef();
  useLayoutEffect(()=>{
    const mesh=ref.current;
    parts.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,color);
    });
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[parts]);
  return <instancedMesh ref={ref} args={[undefined,undefined,parts.length]}>
    <boxGeometry />{children}
  </instancedMesh>;
}

export function TerminalTraffic({runway}) {
  const {scene}=useGLTF('/models/player-stratoliner-mobile-v5.glb');
  const jets=useMemo(()=>[scene.clone(true),scene.clone(true),scene.clone(true)],[scene]);
  const departure=useRef();
  const wheels=useRef();
  useFrame((_,delta)=>{
    const jet=departure.current;
    if(!jet || readReducedMotion())return;
    const x=jet.position.x+Math.min(delta,.1)*58;
    jet.position.x=x>1900?-1700:x;
    const lift=Math.max(0,jet.position.x+370);
    const climb=Math.min(1,lift/140);
    jet.position.y=5+Math.max(0,lift-70)*.105*climb;
    jet.rotation.x=.145*climb;
    wheels.current.scale.y=1-Math.min(1,Math.max(0,lift-165)/90);
  });
  return <group>
    {[-36,28].map((x,i)=><group key={x} position={[x-1.38*(runway+98),0,runway+51]}>
      <primitive object={jets[i]} dispose={null} scale={.72} rotation-y={Math.PI+.08} position-y={4.7} />
      {[-6,6,0].map(dx=><mesh key={dx} position={[dx,1.55,dx===0?13:-4]}>
        <boxGeometry args={[1,3.1,2.6]}/><meshStandardMaterial color="#282731"/>
      </mesh>)}
    </group>)}
    <group ref={departure} position={[-590,5,runway]} rotation-order="YXZ" rotation-y={-Math.PI/2}>
      <primitive object={jets[2]} dispose={null} scale={.8} />
      <group ref={wheels}>
        {[-5,5,0].map(x=><mesh key={x} position={[x,-3.2,x===0?-13:4]}>
          <boxGeometry args={[.8,3.6,1.2]}/><meshStandardMaterial color="#282731"/>
        </mesh>)}
      </group>
    </group>
  </group>;
}

function BaggageTrain() {
  const train=useRef();
  useFrame((_,dt)=>{
    if (readReducedMotion()) return;
    train.current.position.x+=Math.min(.1,dt)*4.2;
    if (train.current.position.x>170) train.current.position.x=-180;
  });
  return <group ref={train} position={[-98,.1,44]}>
    <mesh position={[0,.6,0]}><boxGeometry args={[3.2,.94,1.7]}/><meshStandardMaterial color="#c59f55"/></mesh>
    <mesh position={[-.4,1.48,0]}><boxGeometry args={[1.8,1,1.5]}/><meshStandardMaterial color="#293449"/></mesh>
    <mesh position={[-.4,2.05,0]}><boxGeometry args={[2,.16,1.6]}/><meshBasicMaterial color="#ffa54e"/></mesh>
    {[-4,-8,-12].map(x=><mesh key={x} position={[x,.86,0]}>
      <boxGeometry args={[3,1.16,1.7]}/><meshStandardMaterial color="#81919a"/>
    </mesh>)}
    {[0,-4,-8,-12].map(x=><group key={x}>
      {[-1,1].map(s=><mesh key={s} rotation-x={Math.PI/2} position={[x+s,.25,0]}>
        <cylinderGeometry args={[.35,.35,1.75,10]}/><meshStandardMaterial color="#17202e"/>
      </mesh>)}
    </group>)}
  </group>;
}

export function ApronSet({airport,children}) {
  const layout=useMemo(()=>airfieldLayout(airport,airportFrame(airport).length),[airport]);
  return <group name="apron-airfield">
    <Fixtures parts={layout.steel}><meshStandardMaterial roughness={.76} metalness={.2}/></Fixtures>
    <Fixtures parts={layout.lamps}><meshBasicMaterial toneMapped={false}/></Fixtures>
    <points>
      <bufferGeometry>
        <float32BufferAttribute attach="attributes-position" args={[layout.beacons,3]}/>
      </bufferGeometry>
      <pointsMaterial color="#ffd592" size={3} transparent opacity={.9} sizeAttenuation={false} depthWrite={false} toneMapped={false}/>
    </points>
    <BaggageTrain />
    {children}
  </group>;
}

// A soft ambient footprint remains under the tires at grazing sunset angles,
// when the directional shadow travels many metres across the stand.
const footprintVertex = `
  varying vec2 ground;
  void main(){
    ground=vec2(position.x,-position.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const footprintFragment = `
  uniform vec3 gear[3];
  uniform float lengthM;
  varying vec2 ground;
  void main(){
    vec2 p=ground/lengthM;
    float shade=.42*exp(-dot(p*p,vec2(74.,15.)))+.21*exp(-dot(p*p,vec2(15.,76.)));
    for(int i=0;i<3;i++){
      vec2 dist=(ground-gear[i].xy)/gear[i].z;
      shade+=.74*exp(-dot(dist,dist)*.52)+.22*exp(-dot(dist,dist)*.07);
    }
    gl_FragColor=vec4(.026,.022,.043,min(.92,shade));
  }
`;

export function WheelContact({profile,id,length}) {
  const uniforms=useMemo(()=>{
    const pads=[];
    for(let i=0;i<3;i++){
      const point=profile?.gearPoints[i];
      const radius=i===2 && profile?.noseWheelRadius || profile?.wheelRadius || .19;
      pads.push((point?.[0]??0)+radius*.24,id==='warbird-prop'&&i===2?length*.43:point?.[2]??.28,radius*(i<2&&profile?.mainWheelRows>1?2.1:1.3));
    }
    return {lengthM:{value:length},gear:{value:new Float32Array(pads)}};
  },[profile,id,length]);
  return <mesh rotation-x={-Math.PI/2} position-y={.001} renderOrder={1}>
    <planeGeometry args={[length*1.6,length*1.6]} />
    <shaderMaterial uniforms={uniforms} vertexShader={footprintVertex} fragmentShader={footprintFragment}
      transparent depthWrite={false} toneMapped={false}/>
  </mesh>;
}
