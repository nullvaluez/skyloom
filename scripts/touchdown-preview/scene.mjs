import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { buildFleetGear } from '../../lib/fly/fleet-gear.mjs';
import { operationsProfile } from '../../lib/fly/operations-profiles.js';
import { airfield, paint, glowMap, randomSequence } from './airfield.mjs';
import { sample } from './approach.mjs';
import { wheelDetail } from './wheels.mjs';

const sun = new T.Vector3(-.971,.089,.235).normalize();
const profile = operationsProfile('airliner');

function evening(scene, hdr) {
  hdr.mapping = T.EquirectangularReflectionMapping;
  scene.environment = hdr;
  scene.environmentIntensity = .29;
  scene.environmentRotation.y = -2.3;
  scene.fog = new T.FogExp2(0xc98765,.00099);
  const dome = new T.Mesh(new T.SphereGeometry(5500,36,22), new T.ShaderMaterial({
    uniforms: { sky:{value:hdr}, sun:{value:sun} },
    depthWrite:false, side:T.BackSide,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D sky;
      uniform vec3 sun;
      varying vec3 ray;
      float hash(vec2 p) {
        vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        t+=dot(t,t.yxz+33.33);
        return fract((t.x+t.y)*t.z);
      }
      float noise(vec2 p) {
        vec2 f=fract(p), i=floor(p);
        f=f*f*(3.-2.*f);
        vec4 v=vec4(hash(i),hash(i+vec2(1.,0.)),hash(i+vec2(0.,1.)),hash(i+vec2(1.)));
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      float cloudBank(vec2 p) {
        float t=0.,a=.52;
        for(int i=0;i<7;i++){
          t+=a*noise(p);
          p=mat2(1.75,-1.11,1.11,1.75)*p+vec2(14.55,7.44);
          a*=.52;
        }
        return t;
      }
      void main(){
        vec3 d=normalize(ray);
        float a=atan(d.z,d.x)-atan(sun.z,sun.x);
        float h=max(0.,d.y);
        vec2 uv=vec2(fract(.596+a*.159155),.50+asin(h)*.56);
        vec3 cloud=texture2D(sky,uv).rgb;
        float distanceToSun=length(d-sun);
        float sunset=exp(-distanceToSun*3.6);
        float warmth=exp(-h*8.);
        vec3 tint=mix(vec3(.041,.09,.175),vec3(.78,.21,.043),warmth);
        vec3 c=cloud*tint*.59;
        c=mix(c,vec3(.97,.32,.101),.76*exp(-h*16.));
        vec2 u=d.xz/(h+.12);
        float n=cloudBank(u*1.32+vec2(5.75,-2.2));
        float cover=smoothstep(.42,.67,n)*smoothstep(.01,.085,h);
        vec3 shade=vec3(.055,.054,.096)+vec3(.46,.151,.052)*warmth;
        float edge=exp(-abs(n-.52)*11.);
        c=mix(c,shade+edge*vec3(.58,.207,.078)*(.35+sunset*3.),cover*.94);
        c+=vec3(1.,.32,.032)*(.87*sunset+.006/(.0013+distanceToSun*distanceToSun));
        c+=vec3(10.,6.,2.3)*(1.-smoothstep(.0105,.012,distanceToSun));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder=-5;
  scene.add(dome);
  const light = new T.DirectionalLight(0xffac59,8.5);
  light.castShadow = true;
  Object.assign(light.shadow.camera,{left:-49,right:49,top:44,bottom:-44,near:2,far:340});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(1536,1536);
  light.shadow.normalBias=.025;
  light.shadow.bias=-.000055;
  light.shadow.radius=3;
  const fill = new T.DirectionalLight(0xb9d9ff,.73);
  fill.position.set(3,5,-1);
  scene.add(light,light.target,fill,new T.HemisphereLight(0xc3d9ff,0x664241,.32));
  return z=>{
    dome.position.z=z;
    light.target.position.set(0,3,z);
    light.position.copy(light.target.position).addScaledVector(sun,144);
  };
}

function jet(scene, hull, glow) {
  const plane = new T.Group();
  // Fit the v5 nacelles above the road and extend the struts into the wing.
  // Wheel centres, suspension, contact height and pitch come from the sim.
  hull.position.y = .8;
  const gear = buildFleetGear('airliner',{...profile,modelOffsetY:1.8});
  const wheels = wheelDetail(gear,profile);
  const restY = gear.legs.map(leg=>leg.position.y);
  plane.add(hull,gear.root);
  scene.add(plane);
  plane.traverse(o=>{
    if (!o.isMesh) return;
    o.castShadow=true;
    o.receiveShadow=true;
    if (o.material.name==='cabin') {
      o.material.roughness=.19;
      o.material.metalness=.46;
    }
    if (o.material.name==='hull') o.material.roughness=.25;
    if (['hull','trim','accent','metal','cabin'].includes(o.material.name)) {
      // A warm rim on the sun-facing silhouette, shared across the painted
      // surfaces, glazing and nacelles. Keep the shadow side cool.
      o.material.onBeforeCompile=shader=>{
        shader.uniforms.uSun={value:sun};
        shader.fragmentShader='uniform vec3 uSun;\n'+shader.fragmentShader.replace(
          '#include <opaque_fragment>',[
            'vec3 toward=normalize(mat3(viewMatrix)*uSun);',
            'float edge=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);',
            'float lighting=smoothstep(-.63,.13,dot(toward,normal));',
            'outgoingLight+=vec3(1.,.38,.091)*lighting*(.073+edge*2.2);',
            '#include <opaque_fragment>'
          ].join('\n'));
      };
    }
  });
  for (const end of ['left','right']) {
    const flap=hull.getObjectByName('flap-'+end);
    flap.quaternion.setFromAxisAngle(new T.Vector3(...flap.userData.hinge),.49);
  }
  const fans=hull.getObjectByName('fan-rotors');
  const mat=new T.Matrix4();
  const hubs=Array.from({length:fans.count},(_,i)=>{
    fans.getMatrixAt(i,mat);
    return new T.Vector3().setFromMatrixPosition(mat);
  });
  function flare(x,y,z,tint,size) {
    const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,color:tint,blending:T.AdditiveBlending,
      transparent:true,depthWrite:false,toneMapped:false}));
    lamp.material.color.multiplyScalar(2.6);
    lamp.position.set(x,y,z);
    lamp.scale.setScalar(size);
    plane.add(lamp);
    return lamp;
  }
  for (const sign of [-1,1]) {
    flare(sign*29.62,1.5,8.2,sign===1?0x43ffb7:0xff3b27,2.4);
    flare(sign*6.6,-.72,-3.99,0xffe3b5,4.2);
    flare(sign*2.66,.5,-19,0xffe2b8,1.6);
    // Connect the v5 flap-track fairings to the moving surface above them.
    for (const [x,y,z] of [[11.21,-1.61,8.27],[17.7,-.97,9.28],[23.01,-.54,9.64]]) {
      const rib=new T.Mesh(new T.BoxGeometry(.33,.94,1.48),new T.MeshStandardMaterial({color:0x838997}));
      rib.position.set(sign*x,y+.46,z);
      hull.add(rib);
    }
  }
  const beacon=flare(0,3.85,1,0xff2c12,4);
  const shadow=paint(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'rgba(7,4,10,1)');
    gradient.addColorStop(.35,'rgba(7,4,10,.58)');
    gradient.addColorStop(1,'rgba(7,4,10,0)');
    c.fillStyle=gradient;c.fillRect(0,0,128,128);
  });
  const shade = [[0,0,21,65],[0,5,62,19],[-10.8,-1.2,6,12],[10.8,-1.2,6,12],
    ...profile.gearPoints.map(([x,,z])=>[x,z,4.2,6])].map(([x,z,w,h],i)=>{
    const quad=new T.Mesh(new T.PlaneGeometry(w,h),
      new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}));
    quad.rotation.x=-Math.PI/2;
    quad.position.set(x,.016,z);
    scene.add(quad);
    return (pose)=>{
      quad.position.z=z-pose.along;
      const high=i===6 ? Math.max(0,pose.pitch*21) : 0;
      quad.material.opacity=(i>=4?.94:.5)*Math.exp(-pose.h*(i>=4?1.4:.23)-high);
    };
  });
  return (pose,tape)=>{
    plane.position.set(0,profile.clearance+pose.h+pose.lift,-pose.along);
    wheels(pose,tape.score?.alongM);
    plane.rotation.x=pose.pitch;
    for(const [i,leg] of gear.legs.entries()) leg.position.y=restY[i]+pose.oleo;
    beacon.material.opacity=Math.pow(Math.max(0,Math.cos(5.6*pose.t)),22);
    mat.makeRotationZ(2.3*pose.t);
    for (const [i,v] of hubs.entries()) fans.setMatrixAt(i,mat.setPosition(v));
    fans.instanceMatrix.needsUpdate=true;
    for (const update of shade) update(pose);
  };
}

function rubberSmoke(scene) {
  const rng=randomSequence();
  const smoke=paint(128,128,c=>{
    for(let i=0;i<82;i++) {
      const a=rng()*Math.PI*2,r=rng()*40,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
      const g=c.createRadialGradient(x,y,0,x,y,12+rng()*15);
      g.addColorStop(0,'rgba(255,255,255,.38)');
      g.addColorStop(1,'rgba(255,255,255,0)');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    }
  });
  const puffs=Array.from({length:38},(_,i)=>{
    const particle=new T.Sprite(new T.SpriteMaterial({map:smoke,transparent:true,
      depthWrite:false,color:0xffe2c8,rotation:rng()*6}));
    scene.add(particle);
    return {particle,side:i%2?1:-1,delay:rng()*.29,dx:rng()-.5,rise:rng()*1.5,size:rng()*3+3};
  });
  return (pose,tape)=>{
    const contact=tape.bounce?.t??tape.touchdown;
    const active=contact!=null && pose.t>=contact;
    const start=active?sample(tape,contact):null;
    for (const {particle,side,delay,dx,rise,size} of puffs){
      const t=pose.t-contact-delay;
      particle.visible=active && t>0 && t<1.8;
      if (!particle.visible) continue;
      const x=side*profile.gearPoints[1][0]+dx*(1+t*3);
      particle.position.set(x,.24+(rise+1.3)*t,-start.along+4.56-delay*start.speed-t*7);
      particle.scale.set(size*(.4+1.7*t),size*(.18+.84*t),1);
      particle.material.opacity=Math.min(1,t*18)*.71*Math.pow(1-t/1.8,2);
    }
  };
}

export async function stage(canvas, assets) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.85;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(34,1,.4,7500);
  const [model,hdr]=await Promise.all([
    new GLTFLoader().loadAsync(assets.model),new HDRLoader().loadAsync(assets.sky),
  ]);
  const sky=evening(scene,hdr);
  const glow=glowMap();
  const bulbs=airfield(scene,glow);
  const airplane=jet(scene,model.scene,glow);
  const smoke=rubberSmoke(scene);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,2100/Math.max(w,h)));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    bulbs.uniforms.height.value=canvas.height;
  }
  resize();
  return {
    resize,
    render(pose,tape,shot){
      const z=-pose.along;
      sky(z);
      airplane(pose,tape);
      smoke(pose,tape);
      // Keep one horizontal field on phones. Raise the composition above the
      // controls and track the descent without cutting on wheel contact.
      const ratio=camera.aspect;
      const mobile=ratio<.85;
      const range=Math.max(1,(mobile?1.31:1.48)/ratio);
      let aim=0;
      if(shot==='chase'){
        camera.position.set(6*range,19+pose.h,z+94*range);
        aim=pose.h+3.7;
        camera.fov=37;
      } else if(shot==='gear'){
        camera.position.set(23*range,1.42+pose.h,z+13*range);
        aim=pose.h+1.7;
        camera.fov=29;
      } else {
        camera.position.set(73*range,6.25+pose.h*.64,z-(52+Math.min(16,pose.h*.75))*range);
        aim=5.35+pose.h;
        camera.fov=33;
      }
      camera.setViewOffset(1000,1000,0,mobile?116:61,1000,1000);
      camera.aspect=ratio;
      camera.updateProjectionMatrix();
      camera.lookAt(shot==='gear'?6.6:0,aim,z+(shot==='gear'?3.2:shot==='runway'?-2.6:0));
      renderer.render(scene,camera);
    },
  };
}
