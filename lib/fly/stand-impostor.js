import {
  DataTexture, DoubleSide, InstancedBufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, MeshLambertMaterial, PlaneGeometry, RGBAFormat,
} from 'three';

// Each 64² cell is an orthographic stand of overlapping crowns. RGB stores
// two components of the crown normal and the local sky visibility. Empty
// texels carry a neutral normal, so mip filtering cannot make a black fringe.
export function standPixels() {
  const n=64, side=n*4, data=new Uint8Array(side*side*4);
  let seed=13891;
  const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  for (let tile=0;tile<16;tile++) {
    const depth=new Float32Array(n*n);
    const at=(x,y)=>((y+(tile>>2)*n)*side+x+(tile%4)*n)*4;
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const p=at(x,y);
      data[p]=data[p+1]=128; data[p+2]=185;
    }
    const pine=tile>=8, rotation=random()*Math.PI*2, count=22+(tile%4)*3;
    // Different stand outlines and heights. A lobe is a crown, with a
    // ragged fringe, a denser sunlit core and dark clefts at intersections.
    for(let tree=0;tree<count;tree++){
      const a=tree*2.39996+rotation, r=Math.sqrt(tree/count);
      const reach=1+.17*Math.sin(a*3+rotation)+.1*Math.cos(a*5-rotation);
      const cx=32+Math.sin(a)*r*22*reach, cy=32+Math.cos(a)*r*20*reach;
      const w=(5+random()*6)*(pine ? .74 : 1), h=(pine ? 1.74 : .92)*w;
      const top=(1-r)*9+random()*6;
      for(let y=Math.max(2,Math.floor(cy-h));y<=Math.min(61,cy+h);y++) {
        const v=(y+.5-cy)/h;
        const half=w*(pine?1-.77*v:1);
        for(let x=Math.max(2,Math.floor(cx-half));x<=Math.min(61,cx+half);x++){
          const u=(x+.5-cx)/half, q=1-u*u-v*v;
          if(q<0)continue;
          const pores=random(), b=Math.sqrt(q), z=top+b*w+pores*1.9;
          if(z<depth[y*n+x] || q<.26*pores)continue;
          depth[y*n+x]=z;
          const p=at(x,y);
          data[p]=Math.round(128+u*86+(pores-.5)*28);
          data[p+1]=Math.round(128+v*73+((y-32)/32)*26);
          data[p+2]=Math.min(255,Math.round(51+111*b+54*pores+31*(1-r)));
          data[p+3]=Math.round(255*Math.min(1,.23+.69*b+pores*.24));
        }
      }
    }
  }
  return data;
}

// A single view-aligned ellipse spans a stand, with its projected vertical
// radius derived from BOTH height and plan extent. Looking down never turns
// the forest edge-on. The near trees retain their physical trunks and shadows.
export function createStandImpostor(pool,base,bend,volume=false) {
  const atlas=new DataTexture(standPixels(),256,256,RGBAFormat);
  atlas.name='stand-normals'; atlas.generateMipmaps=true;
  atlas.minFilter=LinearMipmapLinearFilter; atlas.magFilter=LinearFilter; atlas.needsUpdate=true;
  const geometry=new PlaneGeometry(2,2);
  geometry.setAttribute('aCanopyPhase',new InstancedBufferAttribute(new Float32Array(pool),1));
  const material=new MeshLambertMaterial({color:base.color,side:DoubleSide});
  bend(material);
  const before=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    before(shader,renderer);
    shader.uniforms.uStandAtlas={value:atlas};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', `#include <common>
      attribute vec3 aWpDens;
      varying vec4 vStandUV;
      varying vec3 vStandRight;
      varying vec3 vStandUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 pivot=(modelMatrix*instanceMatrix[3]).xyz;
        float h=max(.001,length(instanceMatrix[1].xyz));
        float r=max(.001,length(instanceMatrix[0].xyz));
        vec3 eye=normalize(cameraPosition-(pivot+vec3(0.,.55*h,0.))+vec3(.00001,0.,.00001));
        vec3 right=normalize(vec3(eye.z,0.,-eye.x));
        vec3 up=cross(eye,right);
        float seed=fract(instanceMatrix[0].x/r*11.34);
        float vertical=length(vec2(.54*h*up.y,r*eye.y));
        vec3 offset=right*position.x*r*(.87+.26*seed)+up*position.y*vertical*(.93+.16*fract(seed*31.));
        transformed=vec3(dot(offset.xz,instanceMatrix[0].xz)/(r*r),.56+offset.y/h,
                         dot(offset.xz,instanceMatrix[2].xz)/(r*r));
        // Use the model yaw to pick the variant. Its seed survives moving
        // pool origins, rebases and camera turns.
        float variant=floor(seed*8.)+8.*aWpDens.y;
        vec2 cell=vec2(mod(variant,4.),floor(variant*.25));
        vStandUV=vec4((cell+.025+.95*uv)*.25,aWpDens.x,aWpDens.z);
        vStandRight=mat3(viewMatrix)*right;
        vStandUp=mat3(viewMatrix)*up;
      #endif`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform sampler2D uStandAtlas;
      varying vec4 vStandUV;
      varying vec3 vStandRight;
      varying vec3 vStandUp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec4 stand=texture2D(uStandAtlas,vStandUV.xy);
      float edge=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(stand.a<mix(.96,.37,vStandUV.z) || edge>=vStandUV.w) discard;
      float luminance=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      ${volume ? `
      float treeY=.022+.152*luminance/(luminance+.111);
      vec3 standHue=clamp(diffuseColor.rgb/max(.005,luminance),vec3(.3),vec3(1.51));
      vec3 standLeaf=mix(vec3(.81,1.1,.48),vec3(.52,1.14,.66),smoothstep(.94,1.6,standHue.g));
      diffuseColor.rgb=mix(standLeaf,standHue,.34)*treeY*mix(.34,1.35,stand.b);
      ` : `
      // A pale neighbourhood pixel contains footpaths and exposed soil.
      // Bound those outliers without flattening different local leaf colours.
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luminance),.16);
      diffuseColor.rgb*=mix(.31,1.06,stand.b)/(1.+1.36*max(0.,luminance-.092));`}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      vec2 slope=(stand.rg-.5)*1.8;
      vec3 skyward=vec3(viewMatrix[1].xyz);
      normal=normalize(skyward*.61+vStandRight*slope.x+vStandUp*slope.y+
                       cross(vStandRight,vStandUp)*sqrt(max(.05,1.-dot(slope,slope)))*.54);`);
  };
  material.customProgramCacheKey=()=>key+(volume?'|forest-stand-v2':'|forest-stand-v1');
  return {geometry,material,dispose(){material.dispose();atlas.dispose();}};
}
