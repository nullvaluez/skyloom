'use client';
/* eslint-disable react-hooks/immutability -- This imperative R3F driver owns the live reflection targets and runtime metrics outside React render state. */
import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, CubeUVReflectionMapping, HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, WebGLRenderTarget } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS, cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { PHYS_SKY_TEXT_ACTIVE } from '@/lib/fly/cinema-sky';
import { isMobileGraphicsClass } from '@/lib/fly/device-class';
import {registerCinemaResources} from '@/lib/fly/cinema-resources';
import {createCinemaEnvironmentPrewarm} from '@/lib/fly/cinema-environment-prewarm';
import {PHOTO_LIGHT_ON,PHOTO_CLOUDS_ON} from '@/lib/fly/photo-flags';
import {createPhotoGroundProbe,PHOTO_GROUND_GLSL} from '@/lib/fly/photo-ground-environment';
import {PHOTO_ENV_CLOUD_UNIFORMS,PHOTO_ENV_CLOUD_GLSL} from '@/lib/fly/photo-cloud-environment';
import {createCityProbe,PHOTO_CITY_GLSL} from '@/lib/fly/photo-city-environment';

// PHYS_SKY: the lower hemisphere is lit ground (albedo x sun + sky
// irradiance) instead of a near-black fill, which lit the aircraft bellies
// at 5% of the horizon. Flag off: the legacy text, unchanged.
const LOWER_HEMISPHERE = PHYS_SKY_TEXT_ACTIVE ? 'uPskyGround' : 'uCinemaFill*.045';

/** What materials see as their environment, still black. Its size is the one PMREMGenerator bakes. */
function display(size){
  const t=new WebGLRenderTarget(3*Math.max(size,112),4*size,{type:HalfFloatType,depthBuffer:false});
  t.texture.mapping=CubeUVReflectionMapping;t.texture.name='cinema-environment';return t;
}

/** A fixed-size, owned environment. Visible sky and IBL evaluate identical radiance. */
export function CinemaEnvironmentRig({runtime}) {
  const gl=useThree(s=>s.gl),scene=useThree(s=>s.scene),rig=useRef(null);
  useLayoutEffect(()=>{ // before the first frame: whatever compiles without an environment is made a second time
    const previous={environment:scene.environment,intensity:scene.environmentIntensity};
    const sky=new Scene(),geometry=new SphereGeometry(10,24,12);
    const ground=PHOTO_LIGHT_ON&&PHYS_SKY_TEXT_ACTIVE?createPhotoGroundProbe():null;
    const city=ground?createCityProbe():null;
    const envUniforms={...CINEMA_UNIFORMS,...(ground?.uniforms??{}),...(city?.uniforms??{}),...(PHOTO_CLOUDS_ON?PHOTO_ENV_CLOUD_UNIFORMS:{})};
    const material=new ShaderMaterial({side:BackSide,depthWrite:false,toneMapped:false,uniforms:envUniforms,
      vertexShader:'varying vec3 direction; void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 direction;${CINEMA_GLSL}${ground?PHOTO_GROUND_GLSL+PHOTO_CITY_GLSL:''}${PHOTO_CLOUDS_ON?PHOTO_ENV_CLOUD_GLSL:''}\nvoid main(){vec3 ray=normalize(direction);vec3 c=cinemaSky(ray);${ground?'c=photoTerrainEnvironment(ray,c);':`if(ray.y<0.)c=mix(c,${LOWER_HEMISPHERE},1.-smoothstep(-.55,0.,ray.y));`}${PHOTO_CLOUDS_ON?'c=photoCloudEnvironment(ray,c);':''}${city?'c=photoCityEnvironment(ray,c);':''}gl_FragColor=vec4(c,1.);}`});
    sky.add(new Mesh(geometry,material));
    const pmrem=new PMREMGenerator(gl),blendScene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,0,1);
    const quadGeometry=new PlaneGeometry(2,2),blend=new ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
      uniforms:{a:{value:null},b:{value:null},amount:{value:1}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'varying vec2 vUv;uniform sampler2D a,b;uniform float amount;void main(){gl_FragColor=mix(texture2D(a,vUv),texture2D(b,vUv),amount);}'});
    blendScene.add(new Mesh(quadGeometry,blend));
    const next={sky,pmrem,blendScene,camera,blend,ground,city,current:null,next:null,display:null,elapsed:0,last:-Infinity,signature:null,fade:1,size:isMobileGraphicsClass()?128:256};
    next.warm=createCinemaEnvironmentPrewarm(gl,next);
    // The scene has it from the first frame on: a material that compiles without one is built a second time when it comes, and the ground takes half a minute.
    next.display=display(next.size);scene.environment=next.display.texture;
    rig.current=next;
    const release=registerCinemaResources('sky-environment',()=>({current:next.current,next:next.next,display:next.display}));
    const lost=()=>{
      next.lost=true;scene.environment=null;
      next.warm.dispose();
      next.current?.dispose();next.next?.dispose();next.display?.dispose();next.pmrem.dispose();
      next.current=next.next=next.display=null;next.pmrem=null;
    };
    const restore=()=>{next.pmrem=new PMREMGenerator(gl);next.display=display(next.size);scene.environment=next.display.texture;next.warm=createCinemaEnvironmentPrewarm(gl,next);next.signature=null;next.last=-Infinity;next.lost=false;};
    gl.domElement.addEventListener('webglcontextlost',lost);
    gl.domElement.addEventListener('webglcontextrestored',restore);
    return()=>{release();scene.environment=previous.environment;scene.environmentIntensity=previous.intensity;
      gl.domElement.removeEventListener('webglcontextlost',lost);
      gl.domElement.removeEventListener('webglcontextrestored',restore);
      next.warm.dispose();next.current?.dispose();next.next?.dispose();next.display?.dispose();next.pmrem?.dispose();ground?.dispose();city?.dispose();material.dispose();geometry.dispose();blend.dispose();quadGeometry.dispose();rig.current=null;delete runtime.cinemaIBL;};
  },[gl,scene,runtime]);
  useFrame((_,dt)=>{
    const r=rig.current;if(!r||r.lost||!runtime.cinemaEnvironment)return;
    runtime.cinemaIBL??={};runtime.cinemaIBL.programWarm=r.warm.state;
    if(!r.warm.prepare())return;
    const e=cinemaEnvironment;r.elapsed+=Math.min(dt,.1);
    const signature=[...e.horizon,...e.zenith,...e.keyDir,e.overcast];
    if(r.ground){r.ground.update(runtime,r.elapsed);signature.push(r.ground.stats.revision);}
    if(r.city){r.city.update(runtime,r.elapsed);signature.push(r.city.stats.revision);}
    if(PHOTO_CLOUDS_ON){
      const p=PHOTO_ENV_CLOUD_UNIFORMS.uPhotoEnvObserver.value,layer=PHOTO_ENV_CLOUD_UNIFORMS.uPhotoEnvLayer.value;
      signature.push(layer.w>.98?1:0,p.x*.000016,p.z*.000016,p.y*.000024);
    }
    const changed=!r.signature||signature.some((v,i)=>Math.abs(v-r.signature[i])>.012);
    if(!r.next&&changed&&r.elapsed-r.last>=(r.ground?.stats.ready?4:2)){
      const baked=r.pmrem.fromScene(r.sky,0,.1,30,{size:r.size});r.last=r.elapsed;r.signature=signature;
      if(!r.current)r.current=baked;
      else r.next=baked;
      r.fade=r.next?0:1;r.dirty=true;
    }
    if(r.current){
      r.fade=Math.min(1,r.fade+dt/1.2);
      r.blend.uniforms.a.value=r.current.texture;r.blend.uniforms.b.value=(r.next||r.current).texture;r.blend.uniforms.amount.value=r.fade;
      if(r.next||r.dirty){
        const previous=gl.getRenderTarget();
        try{gl.setRenderTarget(r.display);gl.render(r.blendScene,r.camera);}
        finally{gl.setRenderTarget(previous);}
        r.dirty=false;
      }
      scene.environment=r.display.texture;scene.environmentIntensity=e.environment;
      if(r.next&&r.fade>=1){r.current.dispose();r.current=r.next;r.next=null;}
      runtime.cinemaIBL={size:r.size,width:r.display.width,height:r.display.height,blending:!!r.next,programWarm:r.warm.state,
        ...(r.ground?{ground:r.ground.stats,groundAlbedo:r.ground.stats.meanAlbedo,city:r.city.stats}:{}),...(PHOTO_CLOUDS_ON?{cloudField:PHOTO_ENV_CLOUD_UNIFORMS.uPhotoEnvLayer.value.w}:{} )};
    }
  },-.8);
  return null;
}
