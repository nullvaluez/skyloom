import * as T from 'three';
import { field, strip, target, endZone } from './approach.mjs';

// This is a small offline set, in runway metres. The corridor and slope belong
// to the sim. The terminals, lighting and skyline are illustrative scenery.
const color = hex => new T.Color(hex);
export function randomSequence() {
  let s = 231;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function paint(size, height, draw) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  draw(c.getContext('2d'), size, height);
  return new T.CanvasTexture(c);
}

export function glowMap() {
  return paint(128, 128, ctx => {
    const g = ctx.createRadialGradient(64,64,0,64,64,64);
    for (const [k,a] of [[0,1],[.055,1],[.09,.61],[.14,.24],[.24,.11],[.45,.045],[1,0]]) {
      g.addColorStop(k,'rgba(255,255,255,'+a+')');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0,0,128,128);
  });
}

function asphalt() {
  const rng = randomSequence();
  const tex = paint(512, 4096, (c,w,h) => {
    c.fillStyle = '#777678';
    c.fillRect(0,0,w,h);
    // The first 1024 m carry the touchdown paint and accumulated tyre marks.
    c.translate(w / 2, h);
    c.scale(w / field.width, -h / 1024);
    const rect = (x,s,b,l) => c.fillRect(x-b/2,s,b,l);
    c.fillStyle = '#efece3';
    for (const side of [-1,1]) {
      rect(side*22,0,.95,1024);
      for (let i=0;i<6;i++) rect(side*(1.95+3.4*i),6,1.9,32);
      for (const s of [150, 450, 600, 750]) {
        const stripes = s===150 ? 3 : s===450 ? 2 : 1;
        for(let n=0;n<stripes;n++) rect(side*(8+n*2.6),s,1.65,23);
      }
      rect(side*10.5, target, 6, endZone-target);
    }
    for (let s=108;s<1024;s+=60) rect(0,s,.92,32);
    c.save();
    c.translate(0,79);
    c.scale(1,-2.6);
    c.font = '900 11px Arial';
    c.textAlign = 'center';
    c.fillText(field.reciprocal.slice(0,2),0,0);
    c.fillText(field.reciprocal.slice(2),0,10);
    c.restore();
    c.globalCompositeOperation = 'multiply';
    for(let n=0;n<1500;n++) {
      const x = ((rng()+rng()+rng()-1.5)*5+(rng()>.5?1:-1)*5);
      const s = 110 + (rng()+rng()+rng())*110;
      const l = 40 + rng()*520;
      const g = c.createLinearGradient(0,s,0,s+l);
      g.addColorStop(0,'rgba(35,33,38,0)');
      g.addColorStop(.08,'rgba(35,33,38,'+(.025+rng()*.08)+')');
      g.addColorStop(1,'rgba(35,33,38,0)');
      c.fillStyle = g;
      rect(x,s,.08+rng()*.35,l);
    }
  });
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapT = T.RepeatWrapping;
  return tex;
}

function surface(scene, grass) {
  const rng = randomSequence();
  const grain = paint(512,512,(c,w,h) => {
    const d = c.createImageData(w,h);
    for (let i=0; i<d.data.length; i+=4) {
      const b = Math.floor(255*rng());
      d.data.set([b,b,b,255],i);
    }
    c.putImageData(d,0,0);
  });
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.anisotropy = 4;
  const m = new T.MeshStandardMaterial(grass ?
    { color:0x51522f, roughness:1 } : { map:asphalt(), color:0xa8abaf, roughness:.56, metalness:.2 });
  if (m.map) m.map.repeat.y = strip.length/1024;
  m.onBeforeCompile = program => {
    program.uniforms.uGrain = { value:grain };
    program.vertexShader = 'varying vec2 vRoad;\n' + program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position,1.)).xz;');
    program.fragmentShader = 'varying vec2 vRoad;\nuniform sampler2D uGrain;\n' + program.fragmentShader.replace(
      '#include <map_fragment>', '#include <map_fragment>\n' + [
        'vec2 p = vRoad;',
        'float grit = texture2D(uGrain, p/13.).r - .5;',
        'float mottling = texture2D(uGrain, p/330.).r - .5;',
        'float variation = texture2D(uGrain, p/3200.).r - .5;',
        grass ?
          'diffuseColor.rgb *= .9 + .35*variation + .43*mottling + .42*grit;' :
          'float groove = 1. - smoothstep(.01,.025+fwidth(p.y),abs(mod(p.y,7.)-3.5));\n' +
          'float seam = 1. - smoothstep(.0,.025+fwidth(p.x),abs(mod(p.x,5.1)-2.55));\n' +
          'diffuseColor.rgb *= 1. + .45*grit + .09*mottling + .07*variation - .28*max(seam,groove);'
      ].join('\n'));
  };
  m.customProgramCacheKey = () => grass ? 'meadow' : 'pavement';
  const plane = new T.Mesh(new T.PlaneGeometry(grass?7200:field.width,grass?7200:strip.length),m);
  plane.rotation.x = -Math.PI/2;
  plane.position.set(0,grass?-.08:0,grass?-600:-strip.length/2);
  plane.receiveShadow = true;
  scene.add(plane);
}

export function airfield(scene, bloom) {
  surface(scene,true);
  surface(scene,false);
  const rng = randomSequence();
  const boxes=[], lights=[], colours=[], sizes=[];
  function box(x,y,s,w,h,d,hex) { boxes.push([x,y+h/2,-s,w,h,d,hex]); }
  function lamp(x,y,s,hex,size) {
    lights.push(x,y,-s);
    colours.push(...color(hex).toArray());
    sizes.push(size);
  }
  for (const side of [1,-1]) {
    for(let i=0;i<strip.length;i+=60) {
      box(side*23.5,0,i,.19,.42,.19,0xedab51);
      lamp(side*23.5,.49,i,0xffedba,2.7);
      lamp(side*97,.25,i,0x4d9cff,3.2);
    }
    for(let i=0;i<strip.length;i+=15) lamp(side*.38,.025,i,0xffebc3,.72);
    for(let i=0;i<12;i++) lamp(side*(.8+i*1.85),.16,0,0x73ffbb,1.45);
    for(let i=-900;i<2800;i+=78) {
      const x = side*(400+rng()*230), h=7+rng()*14;
      box(x,0,i,110,h,75,0x777780);
      box(x,h,i,113,1,78,0xbcb9b1);
      box(x-side*55.5,h*.45,i,.8,.4*h,71,0x324659);
      box(x-side*56,h*.62,i,.35,.3,71,0x8c929d);
      box(x-side*56,h*.34,i,4,.6,76,0x4b5160);
      for (const k of [-20,15]) {
        box(x-side*23,h+1,i+k,11,2,16,0x57525a);
        box(x-side*53,0,i+k,38,5,9,0x6f6e75);
        box(x-side*40,h+1,i+k+3,2,4,2,0x6f6c77);
      }
      for(let j=-33;j<36;j+=6) {
        box(x-side*56,h*.45,i+j,.2,.41*h,.32,0xb1ada8);
        if (rng()<.72) lamp(x-side*56.3,h*.58,i+j,0xffbb75,3+rng()*3);
      }
      if (rng()>.27) {
        const u = side*(202+rng()*85);
        const pole = i%3===0 ? 21 : 24;
        box(u,0,i,.32,pole,.32,0x464655);
        box(u,pole-.4,i,1,1,4,0x454651);
        for(let v=-1;v<=1;v++) lamp(u-side*.55,pole,i+v,0xffce8d,9);
      }
    }
    // Layer small breaks into the horizon and soften it with distance fog.
    for(let i=0;i<540;i++){
      const s = 4500*rng()-1450;
      const h = 8+Math.pow(rng(),4)*56;
      const u=side*(1100+rng()*1150);
      box(u,0,s,25+rng()*30,h,17+rng()*24,0x4a4450);
      box(u,h,s,13,4,10,0x464355);
      if (h>55) {
        box(u,h+4,s,1,6,1,0x434054);
        lamp(u,h+10,s,0xff785d,9);
      }
    }
  }
  // A low, irregular tree line breaks the flat apron silhouette.
  const trees=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),2400);
  const crown=new T.Object3D();
  for (let i=0;i<trees.count;i++) {
    const side=i%2?1:-1, s=4400*rng()-1500;
    const size=2.6+rng()*6.8;
    crown.position.set(side*(660+60*Math.sin(s*.022)+38*rng()),size*.67,s);
    crown.scale.set(size,size*.86,size*1.4);
    crown.rotation.y=rng()*Math.PI;
    crown.updateMatrix();
    trees.setMatrixAt(i,crown.matrix);
    trees.setColorAt(i,color(0x393b30).multiplyScalar(.55+rng()));
  }
  scene.add(trees);
  // Tower, taxiway, infield and the approach lamps.
  const x=-300,s=-228;
  box(x,0,s,11,54,12,0x9a9090);
  box(x,49,s,15,5,16,0x565869);
  box(x,54,s,21,2.5,19,0xaba19b);
  box(x,56,s,18,6,18,0x344053);
  box(x,62,s,22,1.4,21,0xd6d1c9);
  for(let j=-2;j<=2;j++){
    box(x+j*2.4,63,s,.3,7+j*1.8,.3,0x3b4855);
    lamp(x+9,59,s+j*3,0xffddac,6);
  }
  lamp(x+4.8,74,s,0xff422d,9);
  box(-150,-.07,1190,49,.035,3050,0x57555b);
  box(-150,-.03,1190,.29,.014,3050,0xce8c33);
  for(const turn of [52,635,1100,1600,2140]) {
    box(-76,-.079,turn,107,.059,22,0x46464b);
    box(-76,-.018,turn,107,.01,.35,0xe1a349);
    for(let j=-122;j<-26;j+=15) for(const side of [-1,1])lamp(j,.4,turn+side*11,0x328aff,4.8);
    box(-42,0,turn+20,1,1.3,4.5,0xd49830);
    box(-41.5,.2,turn+20,.2,.9,4.2,0x45372b);
  }
  for(let i=-30;i>-800;i-=30) {
    box(0,0,i,5,.22,.2,0x645454);
    for(let j=-2;j<=2;j++) lamp(j,.35,i,0xffdb99,2.6);
  }
  const buildings = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),boxes.length);
  const temp = new T.Object3D();
  boxes.forEach(([x,y,z,w,h,d,hex],i)=>{
    temp.position.set(x,y,z);
    temp.scale.set(w,h,d);
    temp.updateMatrix();
    buildings.setMatrixAt(i,temp.matrix);
    buildings.setColorAt(i,color(hex));
  });
  scene.add(buildings);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(lights,3));
  geo.setAttribute('aColor',new T.Float32BufferAttribute(colours,3));
  geo.setAttribute('aSize',new T.Float32BufferAttribute(sizes,1));
  const bulbs = new T.ShaderMaterial({
    uniforms:{map:{value:bloom},height:{value:900}},
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:[
      'uniform float height;attribute float aSize;attribute vec3 aColor;varying vec3 vColor;',
      'void main(){vec4 mv=modelViewMatrix*vec4(position,1.);',
      'gl_Position=projectionMatrix*mv;',
      'gl_PointSize=clamp(aSize*height*projectionMatrix[1][1]*.5/-mv.z,3.,96.);',
      'vColor=aColor*4.5*exp(mv.z*.0011);}'
    ].join('\n'),
    fragmentShader:[
      'uniform sampler2D map;varying vec3 vColor;',
      'void main(){gl_FragColor=vec4(vColor,texture2D(map,gl_PointCoord).a);}'
    ].join('\n'),
  });
  scene.add(new T.Points(geo,bulbs));
  return bulbs;
}
