import { Vector4 } from 'three';
import { isMobileGraphicsClass } from './device-class.js';
import { GRID_SIZE } from './water-grid.js';

// Named vectors let the terrain submission cache skip unchanged inputs.
// No sampler, program switch on first emission, or per-tile uniform array.
export const WASH_SAMPLES = isMobileGraphicsClass() ? 4 : 8;
const vector = () => ({ value:new Vector4(0,0,0,0) });
export function washUniforms() {
  const uniforms = { uWashBounds:vector(), uWashBox:vector(), uWashImpact:vector(), uWashAxis:vector(), uWaveGrid:vector() };
  for (let i=0;i<=WASH_SAMPLES;i++) {
    uniforms['uWashPath'+i]=vector();
    uniforms['uWashPower'+i]=vector();
  }
  return uniforms;
}

const segmentCalls = Array.from({length:WASH_SAMPLES}, (_,i) =>
  `  if(uWashBounds.w>${i}.) washSegment(p,uWashPath${i},uWashPath${i+1},uWashPower${i},uWashPower${i+1},best,track,power);`).join('\n');

export const WASH_GLSL = `
uniform vec4 uWashBounds,uWashBox,uWashImpact,uWashAxis;
#ifdef WATER_GRID_ATLAS
uniform vec4 uWaveGrid;
// RG holds the normal slope. BA holds signed elevation in metres.
// Sample once before ray displacement so the height also bends the view.
vec4 readWaterGrid(vec2 world,float mask){
 if(uWaveGrid.z<=0. || mask<=.65)return vec4(0.);
 vec2 cell=(world-uWaveGrid.xy)*uWaveGrid.z;
 vec2 edge=min(cell,vec2(${GRID_SIZE-1}.)-cell);
 float weight=smoothstep(1.,10.,min(edge.x,edge.y))*smoothstep(.65,.97,mask);
 if(weight<=0.)return vec4(0.);
 vec2 uv=(cell+vec2(.5,OCEAN_FIELD_TOP+.5))/vec2(textureSize(uEarthAppearance,0));
 vec4 grid=textureLod(uEarthAppearance,uv,0.);
 vec2 grad=(grid.rg*255.-128.)*(.35/127.);
 float level=(dot(grid.ba,vec2(65280.,255.))-32768.)/32767.;
 // Magnify small disturbances without adding more than four centimetres
 // to a heavy flyby. Differentiate the same curve for the visible slope.
 if(uWaveGrid.w>1.){
   float extra=tanh((uWaveGrid.w-1.)*level/.04);
   level+=.04*extra;
   grad*=1.-(1.-1./uWaveGrid.w)*extra*extra;
 }
 float steepness=length(grad);
 return weight*vec4(grad*min(1.,.35/max(.001,steepness)),smoothstep(.08,.35,steepness),level);
}
#endif
${Array.from({length:WASH_SAMPLES+1},(_,i)=>`uniform vec4 uWashPath${i},uWashPower${i};`).join('\n')}
// Closest point on a short arc. A joint contributes once, even on a high-g
// pull. Signed distance is positive under the right wing (north is -Z).
void washSegment(vec2 p,vec4 a,vec4 b,vec4 fa,vec4 fb,inout float best,inout vec4 track,inout vec4 power){
 vec2 along=a.xy-b.xy;
 float len2=dot(along,along);
 vec2 v=p-b.xy;
 float u=clamp(dot(v,along)/max(.0001,len2),0.,1.);
 vec2 d=v-along*u;
 float d2=dot(d,d);
 if(len2>.0001 && d2<best){
   best=d2;
   // The radial normal and distance stay continuous around the outside
   // of a turn, where either neighbouring segment can win the tie.
   float side=dot(d,vec2(-along.y,along.x))<0.?-1.:1.;
   track=vec4(d*inversesqrt(max(.00001,d2)),mix(b.z,a.z,u),side*mix(b.w,a.w,u));
   power=mix(fb,fa,u);
 }
}
float disturbWater(inout SeaSample s,vec2 world,float pixelM,float mask){
 float foam=0.;
 if(uWashBounds.w>0. && mask>.65){
  vec2 p=(world-uWashBounds.xy)*uWashBounds.z;
  if(all(greaterThan(p,uWashBox.xy))&&all(lessThan(p,uWashBox.zw))){
   float best=1.e9;
   vec4 track=vec4(0.),power=vec4(0.);
${segmentCalls}
   float age=track.z, width=abs(track.w), lateral=sqrt(best);
   float aft=sqrt(max(0.,dot(p,p)-best));
   float onset=smoothstep(.24*width,1.65*width,aft);
   float weight=smoothstep(.65,.98,mask)*onset*(1.-smoothstep(460.,500.,aft));
   float peak=max(power.x,power.y)*weight;
   if(peak>.01 && age>0.){
    // Turbulence broadens as the vortex pair separates. A smooth
    // centre and rough flanks distort reflections before any air breaks
    // through. Keep texture fixed to the water, including through turns.
    float wind=(track.w<0.?power.x:power.y)*weight;
    float drive=wind/(wind+8.);
    float grain=clamp(.36*s.crest+.22*s.fine,-1.,1.);
    float band=max(1.2,power.z)*(.94+.86*drive)+age*1.8;
    float radius=width+min(3.,wind*.17)*age;
    float q=(lateral-radius)/band+.19*grain;
    float lane=(1.-smoothstep(.05,1.15,abs(q)))*smoothstep(.24,.8,lateral/max(.1,radius));
    float resolved=1.-smoothstep(.25,1.1,pixelM/band);
    float centre=1.-smoothstep(.18,.86,lateral/max(.1,radius));
    float calm=centre*peak/(peak+8.)*.81*(1.-smoothstep(.25,1.,pixelM/max(.1,radius)));
    float shear=drive*lane;
    float angle=clamp(3.*q,-1.,1.)*shear*.117;
    s.slope*=1.-calm+.52*shear*resolved;
    s.slope+=track.xy*angle*resolved;
    s.unresolved=s.unresolved*(1.-calm*.62)+.048*shear*(1.-.36*resolved)+angle*angle*(1.-resolved*resolved);

    // Newly entrained bubbles only occupy the steep, compressed parts of
    // the fronts. Within a second the rough water outlives the white lace.
    float bubbles=power.w*smoothstep(10.,24.,wind)*smoothstep(.035,.17,age)*(1.-smoothstep(.38,1.48,age));
    float strand=smoothstep(.15,.88,s.lace+.15*grain+.11*(1.-abs(q)));
    float film=mix(.18,.065+.75*strand,resolved*s.crestResolved);
    foam=lane*bubbles*film;
   }
  }
 }
 if(uWashImpact.w>0. && mask>.65){
   vec2 d=(world-uWashImpact.xy)*uWashImpact.w;
   float t=uWashImpact.z;
   vec2 axis=uWashAxis.xy;
   vec2 q=d-axis*(.48*dot(d,axis));
   float r=length(q), radius=uWashAxis.z*(1.2+18.*t*uWashAxis.w);
   float fade=smoothstep(.65,.98,mask)*(1.-smoothstep(.32,1.12,t));
   float edge=(r-radius)/max(1.2,.22*radius)+clamp(s.crest,-2.,2.)*.23;
   float crest=1.-smoothstep(.0,1.,abs(edge));
   s.slope+=q/max(1.,r)*edge*crest*.32*fade;
   s.unresolved+=.09*crest*fade;
   foam=max(foam,fade*clamp(.6+.22*s.fine,0.,1.)*(.74*crest+.24*(1.-smoothstep(0.,radius,r))));
 }
 return foam;
}
`;
