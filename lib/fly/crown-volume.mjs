import { BufferAttribute, BufferGeometry, DataTexture, InstancedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, RGBAFormat } from 'three';

// 34 triangles, the same count as the crossed foliage. Fourteen sloping
// clusters occupy the crown's volume and overlap in plan as well as elevation.
// The six-sided silhouette of the trunk uses three tapered, solid faces.
export function crownVolume(pool) {
  const pos=[],normals=[],uv=[],colors=[],index=[];
  const vertex=(x,y,z,u,v,r,g,b,nx,ny,nz)=>{
    pos.push(x,y,z);uv.push(u,v);colors.push(r,g,b);
    const inv=1/Math.max(.001,Math.hypot(nx,ny,nz));
    normals.push(nx*inv,ny*inv,nz*inv);
  };
  for(let layer=0;layer<3;layer++) {
    const count=[5,6,3][layer];
    for(let j=0;j<count;j++){
      const a=(j+.37*layer)*Math.PI*2/count+.22*Math.sin(j*11+layer*2);
      const x=Math.cos(a),z=Math.sin(a),variation=Math.sin(9.6*a+layer)*.055;
      const start=[.31,.47,.67][layer]+variation*.65;
      const high=[.75,.97,1.045][layer]+variation*.42;
      const w=[.75,.78,.57][layer]+variation;
      const root=[.68,1.04,.57][layer]+variation, tip=[.47,.04,-.32][layer];
      const first=pos.length/3;
      for(const [side,up] of [[-1,0],[1,0],[1,1],[-1,1]]) {
        const f=side*w*(up?.88:1);
        const d=up?tip:root;
        const px=x*d-z*f, pz=z*d+x*f;
        const py=(up?high:start)+side*variation;
        const light=.56+.12*layer+.23*up+variation;
        const u=(j+layer)%2 ? (side+1)*.25 : (1-side)*.25;
        vertex(px,py,pz,u,up,light,light,light*.96,px,.58+up*.83,pz);
      }
      index.push(first,first+1,first+2,first,first+2,first+3);
    }
  }
  for(let i=0;i<3;i++) {
    const a=i*2*Math.PI/3,b=(i+1)*2*Math.PI/3,first=pos.length/3;
    for(const [t,y] of [[a,0],[b,0],[b,.76],[a,.76]]) {
      const x=Math.cos(t),z=Math.sin(t),r=.067-.049*y;
      vertex(x*r,y,z*r,.76,y,.59,.43,.29,x,0,z);
    }
    index.push(first,first+2,first+1,first,first+3,first+2);
  }
  const g=new BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['color',colors,3],['normal',normals,3],['uv',uv,2]])
    g.setAttribute(name,new BufferAttribute(new Float32Array(data),size));
  g.setAttribute('aCanopyPhase',new InstancedBufferAttribute(new Float32Array(pool),1));
  g.setIndex(index);
  return g;
}

// Two coverages (sparse/full), lobe irradiance and a small slope perturbation.
// A 2D mip chain resolves tiny leaves into irregular sprays and finally mass.
// The existing trunk cell stays opaque including in the sparse season.
export function crownAtlas() {
  const w=256,h=256, rgba=new Uint8Array(w*h*4);
  let seed=0x4df763;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  for(let i=0;i<w*h;i++){rgba[i*4+2]=163;rgba[i*4+3]=128;}
  for(let c=0;c<96;c++) {
    const t=c*2.399963, f=Math.sqrt(c/96), radius=f*(.83+.06*Math.cos(5*t));
    const x=64+Math.cos(t)*radius*56,y=125+Math.sin(t)*radius*115;
    const r=7+random()*10, s=r*(1.34+random()*.68);
    for(let l=0;l<56;l++) {
      const a=random()*Math.PI*2,b=Math.sqrt(random());
      const u=x+Math.sin(a)*r*b,v=y+Math.cos(a)*s*b;
      const rx=1.15+random()*2.7,ry=rx*(.85+random()*.94);
      const keep=random()<.34;
      const light=121+66*(1-b*b)+39*Math.cos(t+3.8)+random()*36;
      for(let j=Math.max(2,Math.floor(v-ry));j<Math.min(254,v+ry);j++){
        for(let i=Math.max(2,Math.floor(u-rx));i<Math.min(125,u+rx);i++) {
          const dx=(i-u)/rx,dy=(j-v)/ry;
          if(dx*dx+dy*dy>1)continue;
          const k=4*(j*w+i);
          if(keep)rgba[k]=255;
          rgba[k+1]=255;
          rgba[k+2]=Math.min(255,light+dy*16);
          rgba[k+3]=Math.round(128+72*Math.sin(a)*b+30*dx);
        }
      }
    }
  }
  let sparse=0,full=0;
  for(let i=0;i<w*h;i++) {
    if(i%w>=w/2)rgba[4*i]=rgba[4*i+1]=255;
    else {sparse+=rgba[4*i];full+=rgba[4*i+1];}
  }
  const texture=new DataTexture(rgba,w,h,RGBAFormat);
  texture.name='leaf-sprays'; texture.minFilter=LinearMipmapLinearFilter; texture.magFilter=LinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return {texture,coverageRatio:sparse/full};
}

// Roads and pale paths can occupy most of a coarse photo sample in a park.
// Keep its lightness within the leaf reflectance range before shading it.
export const LEAF_RESPONSE = /* glsl */ `
  if(vLeafCard>.5){
    vec3 treeLight=diffuseColor.rgb;
    float y=dot(treeLight,vec3(.2126,.7152,.0722));
    float conifer=vTreeFamily.x, trait=vTreeFamily.y;
    float green=smoothstep(.88,1.26,treeLight.g/max(.003,treeLight.r));
    vec3 hue=mix(vec3(.86,1.10,.43),vec3(.53,1.14,.59),trait);
    hue=mix(hue,vec3(.52,1.08,.77),.75*conifer);
    float pigment=.022+.153*y/(y+.103);
    diffuseColor.rgb=mix(hue,clamp(treeLight/max(.005,y),vec3(.3),vec3(1.52)),green*.41)*pigment;
    diffuseColor.rgb*=mix(.49,1.43,wpLeaf.b)*mix(.68,1.07,vTreeFamily.z);
  }
`;
export const LEAF_NORMAL = /* glsl */ `
  if(vLeafCard>.5){
    vec3 crownUp=viewMatrix[1].xyz;
    normal=normalize(normal + .29*crownUp+
      vec3((wpLeaf.a-.5)*.83,(wpLeaf.b-.64)*.72,0.));
  }
`;
