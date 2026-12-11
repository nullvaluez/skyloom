import { DETAIL_GRID as GRID, DETAIL_X, PAGE_PX } from './world-detail.js';
import { sceneryDepth } from './world-clarity.js';

const streetFilter = !!sceneryDepth?.streets;

// Enhanced stores category and opacity in the same texel. Fetch once per
// bilinear corner, including across torus seams. Nearest ID remains categorical.
export function packedEarthBand(i, size, [x,y], birthSec) {
  return /* glsl */ `
uniform vec4 uEarthBounds${i};
uniform vec2 uEarthSlots${i};
uniform float uEarthBorn${i}[16];
vec4 earthBand${i}(vec2 p, vec3 worldSource, float worldFoliage, out float amount, out float identity,
    out float paintConfidence, out vec4 kinds, out vec4 worldPaint, out vec3 natural) {
  vec2 cell=(p-uEarthBounds${i}.xy)/max(1.,uEarthBounds${i}.z);
  amount=0.; identity=0.; paintConfidence=0.;
  kinds=vec4(0.,0.,0.,1.); worldPaint=vec4(0.); natural=vec3(0.);
  vec2 edge=min(cell,4.-cell);
  // A fine road page and a surface cell have unrelated origins and spans.
  // Measure the feather in THIS band's cells, independent of camera yaw.
  vec2 radius=abs(p-uSurfaceFocus)/max(1.,uEarthBounds${i}.z);
  float rim=min(min(edge.x,edge.y),1.5-max(radius.x,radius.y));
  if(rim<=0.) return vec4(0.);
  vec2 pixel=(cell+uEarthSlots${i})*${size}.-.5;
  vec2 base=floor(pixel), f=fract(pixel);
  vec4 w=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
  vec4 ids, opacity;
  for(int j=0;j<4;j++) {
    ivec2 t=ivec2(mod(base+vec2(j%2,j/2),${size*4}.));
    vec2 values=texelFetch(uEarthAppearance,t+ivec2(${x},${y}),0).ra;
    ids[j]=floor(values.x*255.+.5);
    opacity[j]=values.y;
    int index=t.x/${size}+(t.y/${size})*4;
    w[j]*=smoothstep(0.,${birthSec.toFixed(1)},uEarthTime-uEarthBorn${i}[index])*smoothstep(0.,.24,values.y);
  }
  float ready=dot(w,vec4(1.));
  amount=smoothstep(0.,.4,rim)*ready;
  if(ready<=0.)return vec4(0.);
  w/=ready;
  identity=ids[(f.x>=.5?1:0)+(f.y>=.5?2:0)];
  if(uPainterly>.5){
    paintConfidence=smoothstep(.5,1.,dot(w,vec4(equal(ids,vec4(identity)))));
    kinds=earthKinds(ids.x)*w.x+earthKinds(ids.y)*w.y+earthKinds(ids.z)*w.z+earthKinds(ids.w)*w.w;
    natural=earthNaturalKinds(ids.x)*w.x+earthNaturalKinds(ids.y)*w.y+earthNaturalKinds(ids.z)*w.z+earthNaturalKinds(ids.w)*w.w;
    worldPaint.a=dot(w,vec4(worldClassCoverage(ids.x),worldClassCoverage(ids.y),worldClassCoverage(ids.z),worldClassCoverage(ids.w)));
  } else { kinds=earthKinds(identity); natural=earthNaturalKinds(identity); }
  return vec4(0.,0.,0.,dot(w,opacity));
}`;
}

// The original terrain pass still owns light, sea, shadow, haze, altitude,
// and distant city mass. Resolve the land material here, before lighting.
// An absent or recycled page contributes exactly zero, including its AO.
export const DETAIL_DECL = /* glsl */ `
uniform vec4 uDetailGrid, uDetailSlots;
uniform vec2 uSurfaceFocus;
uniform float uDetailBorn[${GRID*GRID}];
// Analytic height gradients allow the mineral path to run only on rock.
// The screen-space footprint is computed outside that divergent path.
vec3 wdNoiseSlope(vec2 p) {
  vec2 i=floor(p), t=fract(p), f=t*t*(3.-2.*t);
  vec2 lo=mod(i,128.),hi=mod(i+1.,128.);
  vec4 h=fract(sin(vec4(lo.x,hi.x,lo.x,hi.x)*127.1+vec4(lo.y,lo.y,hi.y,hi.y)*311.7)*43758.5453);
  vec2 x=mix(h.xz,h.yw,f.x);
  return vec3(mix(x.x,x.y,f.y),vec2(mix(h.y-h.x,h.w-h.z,f.y),x.y-x.x)*6.*t*(1.-t));
}
vec4 wdFracture(vec3 p,vec3 w,float scale){
  p*=scale;
  vec4 result=vec4(0.);
  // Skip projections whose contribution is below one colour code.
  if(w.x>.002){vec3 a=wdNoiseSlope(p.yz);result+=vec4(a.x,0.,a.yz*scale)*w.x;}
  if(w.y>.002){vec3 a=wdNoiseSlope(p.xz);result+=vec4(a.x,a.y*scale,0.,a.z*scale)*w.y;}
  if(w.z>.002){vec3 a=wdNoiseSlope(p.xy);result+=vec4(a.x,a.yz*scale,0.)*w.z;}
  return result;
}
vec4 groundPage(vec2 flatXZ, float footprint, out float strength) {
  strength=0.;
  ${streetFilter ? `// A grazing ray covers a long, thin strip. Preserve across-street
  // contrast while integrating along the long axis in the resident page.
  vec2 dx=dFdx(flatXZ)*(${PAGE_PX}./max(1.,uDetailGrid.z));
  vec2 dy=dFdy(flatXZ)*(${PAGE_PX}./max(1.,uDetailGrid.z));
  vec2 axis=dot(dx,dx)>dot(dy,dy)?dx:dy;
  float major=length(axis), minor=abs(dx.x*dy.y-dx.y*dy.x)/max(.001,major);` : ''}
  if(uDetailGrid.w<.001 || uDetailGrid.z<1.) return vec4(0.);
  vec2 cell=(flatXZ-uDetailGrid.xy)/uDetailGrid.z;
  vec2 edge=min(cell,${GRID}.-cell);
  // Only the street layer uses the camera-led street window.
  vec2 aim=vec2(viewMatrix[0].z,viewMatrix[2].z);
  vec2 focus=(cameraPosition.xz-uDetailGrid.xy)/uDetailGrid.z-aim*${GRID}.*.23*max(0.,1.-abs(viewMatrix[1].z));
  vec2 fromFocus=abs(cell-focus);
  float rim=min(min(edge.x,edge.y),${(GRID*.5-.5).toFixed(1)}-max(fromFocus.x,fromFocus.y));
  float filterK=${streetFilter ? '(1.-smoothstep(1.2,3.55,minor))*(1.-smoothstep(3.3,7.,major))' : '1.-smoothstep(.85,2.25,footprint/max(.01,uDetailSlots.z))'};
  if(rim<=0. || filterK<=.001) return vec4(0.);
  vec2 slot=mod(floor(cell)+uDetailSlots.xy,${GRID}.);
  int index=int(slot.y)*${GRID}+int(slot.x);
  float age=uEarthTime-uDetailBorn[index];
  if(age<=0.)return vec4(0.);
  strength=uDetailGrid.w*filterK*smoothstep(0.,.75,age)*smoothstep(0.,${GRID===3?'.38':'.82'},rim);
  vec2 p=clamp(fract(cell)*${PAGE_PX}.,vec2(.5),vec2(${PAGE_PX-.5}));
  vec2 uv=(vec2(${DETAIL_X}.,0.)+slot*${PAGE_PX}.+p)/vec2(textureSize(uEarthAppearance,0));
  ${streetFilter ? `vec4 center=textureLod(uEarthAppearance,uv,0.);
  if(major<=1.)return center;
  vec2 delta=.345*axis*smoothstep(1.,2.,major);
  vec2 texel=1./vec2(textureSize(uEarthAppearance,0));
  vec2 lo=vec2(.5)-p, hi=vec2(${PAGE_PX-.5})-p;
  vec4 left=textureLod(uEarthAppearance,uv+clamp(-delta,lo,hi)*texel,0.);
  vec4 right=textureLod(uEarthAppearance,uv+clamp(delta,lo,hi)*texel,0.);
  vec4 result=.4*center+.3*(left+right);
  // Channel A is reflectance, not opacity. Unpaved samples have zero
  // weight so a pale sidewalk cannot grow a black fringe over grass.
  result.a=(.4*center.a*center.b+.3*(left.a*left.b+right.a*right.b))/max(.001,result.b);
  return result;` : 'return textureLod(uEarthAppearance,uv,0.);'}
}
`;

export const DETAIL_MINERAL = /* glsl */ `
    cinemaRockAmount=earthNatural.x*(1.-smoothstep(12.,40.,rockPixelM))*(1.-earthWater);
    float cliff=max(regionalCliff,smoothstep(.45,.82,1.-abs(mineralN.y))*earthNatural.x*(1.-earthWater)*uCohesiveWorld);
    if(cinemaRockAmount>.001 || cliff>.001){
      vec4 coarse=wdFracture(p,weight,1./32.);
      vec4 fine=vec4(.5,0.,0.,0.);
      if(rockPixelM<8.) fine=wdFracture(p,weight,1./8.);
      vec3 slope=-sign(coarse.x-.5)*coarse.yzw*4.8+fine.yzw*.65*(1.-smoothstep(2.,8.,rockPixelM));
      float rockNear=1.-smoothstep(480.,1750.,cameraM);
      vec3 pigment=worldSource/max(.025,dot(worldSource,vec3(.2126,.7152,.0722)));
      vec3 stone=mix(vec3(.31,.285,.25),pigment*.29,.34);
      // Only steep faces need the side projections. Top-down scree already
      // has its physical colour, AO and tangent normal from the land pass.
      if(cliff*rockNear>.001 && uMaterialScans>.5){
        float k=cmUVScale(5.)*.25;
        vec3 scan=textureGrad(uCinematicColor,vec3(p.yz*k,5.),rockDx.yz*k,rockDy.yz*k).rgb*weight.x
          + textureGrad(uCinematicColor,vec3(p.xz*k,5.),rockDx.xz*k,rockDy.xz*k).rgb*weight.y
          + textureGrad(uCinematicColor,vec3(p.xy*k,5.),rockDx.xy*k,rockDy.xy*k).rgb*weight.z;
        vec3 mineral=mix(vec3(dot(scan,vec3(.2126,.7152,.0722))),scan,.28);
        stone=mix(stone,mineral,rockNear*.58);
      }
      if(regionalCliff>.001){
        // Long vertical fractures with a horizontally periodic domain.
        vec3 q=p*vec3(.0625,.0078125,.0625)+coarse.xxx*vec3(.28,1.4,.28);
        float age=wdFracture(q,weight,1.).x;
        stone=mix(stone,mix(vec3(.285,.29,.295),vec3(.365,.36,.35),age),regionalCliff*(1.-rockNear*.48));
      }
      authored=mix(authored,stone,cliff*.82);
      authored*=1.+((coarse.x-.5)*.23+(fine.x-.5)*.12)*cinemaRockAmount;
      earthMaterialWeight*=1.-cliff;
      cinemaRockGradient=vec2(dot(slope,rockDx),dot(slope,rockDy));
    }
`;

// Terrain already samples the normal and colour arrays at physical scale.
// A second octave carries relief into approach range instead of increasing
// tessellation. The integer basis and period are invariant at a 4096 m rebase.
export const DETAIL_LAND = /* glsl */ `
  vec2 wdDx=dFdx(earthUV),wdDy=dFdy(earthUV);
  float wdK=0.;
  vec4 wd=groundPage(vEarthFlat,pixelM,wdK);
  wdK*=uEarthLight.x*(1.-smoothstep(.0,.24,earthWater));
  float wdStreet=wdK*wd.b;
  float wdOrganic=earthNatural.y;
  float wdScan=uCinematicMaterials*earthMaterialWeight*(1.-smoothstep(.9,5.5,pixelM))*(1.-wdStreet);
  if(wdScan>.001 && earthMaterial>=4.){
    mat2 basis=mat2(3.,4.,-4.,3.)/32.;
    vec3 coord=vec3(basis*earthUV+vec2(.371,.608),earthMaterial);
    vec4 albedo=textureGrad(uCinematicColor,coord,basis*wdDx,basis*wdDy);
    vec4 relief=textureGrad(uCinematicDetail,coord,basis*wdDx,basis*wdDy);
    float value=dot(albedo.rgb,vec3(.2126,.7152,.0722));
    // The coarsest mip is the scan's mean in linear light. No global
    // contrast bias for a dark scree scan or a bright grass scan.
    float mean=dot(textureLod(uCinematicColor,vec3(.5,.5,earthMaterial),12.).rgb,vec3(.2126,.7152,.0722));
    float deviation=clamp((value-mean)/(.05+mean),-.5,.55);
    authored*=1.+wdScan*(deviation*.58+(relief.a-.88)*.15);
    vec2 slope=transpose(basis)*(relief.rg-.5)*6.4;
    earthRelief.xy=clamp(earthRelief.xy+wdScan*slope*.65,vec2(.04),vec2(.96));
  }
  // Large stands retain canopy relief past individual trees. Retire both
  // scales by projected footprint; never dither the ground in screen space.
  float crownNoise=earthPaintNoise(earthUV*.375,vec2(384.))-.5;
  float leafVariation=earthPaintNoise(earthUV*1.25,vec2(1280.))-.5;
  float woodland=earthWood*(1.-smoothstep(3.,13.,pixelM))*(1.-wdStreet);
  earthCanopyHeight+=crownNoise*3.3+leafVariation*.58;
  authored*=1.+woodland*(.27*crownNoise+.19*leafVariation*(1.-smoothstep(.5,3.,pixelM)));
  // Preserve local luminance, but ease the legacy green pigment on native
  // colour imagery, especially where a deciduous wood meets a dry lawn.
  float wdLuma=dot(authored,vec3(.2126,.7152,.0722));
  authored=mix(authored,vec3(wdLuma),.23*clamp(wdOrganic+earthWood,0.,1.)*(1.-earthWater));
  if(wdK>.001) {
    float residual=clamp((wd.r*255.-128.)/150.,-.66,.80);
    authored*=1.+residual*wdK*1.04*(1.-.7*wd.b);
    // Shade on the actual ground, even beyond the small shadow cascade.
    // A building has no freestanding skirt or second shadow draw.
    float contact=wd.g*wdK;
    vec3 paving=vec3(.97,.995,1.03)*max(.022,wd.a);
    paving*=clamp(.85+.78*wdLuma,.82,1.18);
    authored=mix(authored,paving,wdStreet*${streetFilter ? '.94' : '.82'});
    authored*=1.-${streetFilter ? '.51' : '.39'}*contact;
    earthMaterialWeight*=1.-wdStreet;
    earthCanopyAmount*=1.-wdStreet;
  }
`;
