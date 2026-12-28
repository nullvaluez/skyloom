import { CINEMA_GLSL } from '../../cinema-frame.js';
import { EXHAUST_HEAT_GLSL } from '../../exhaust-heat.js';
import { HDR_SAFE_GLSL } from '../../hdr-guard.js';
import { PSKY_AERIAL_LOOKUP_GLSL } from '../../sky-lite.js';
import { LIVING_GROUND_ACTIVE, LIVING_GROUND_GLSL } from '../../living-ground.js';
import { SKY_AIR_GLSL } from './air-glsl.js';
import { CLOUD_FIELD_GLSL, CLOUD_LIGHT_GLSL, CLOUD_SHADE_GLSL } from './cloud-glsl.js';
import { TILE_M } from './cloud-map.js';
import { FALL_GLSL, FALL_M } from './fall-map.js';
import { FIRST_GLSL } from './first-sky.js';
import { HIGH_CLOUD_GLSL } from './high-glsl.js';
import { SKY_BODIES_GLSL } from './night-glsl.js';

export const SCREEN_VERTEX = /* glsl */ `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

/** Pixel to ray. All distances are true metres along the ray; the drawn planet bends away as s*s. */
const VIEW_GLSL = /* glsl */ `
uniform sampler2D sceneDepth;
uniform vec4 uSkyLens;  // 1/P00, 1/P11, off-centre x, y
uniform vec4 uSkyProjZ; // projection z terms, 1 = reversed, how deep the horizon lies (sine)
uniform mat3 uSkyTrue;  // view axes to true metres
uniform vec4 uSkyCurve; // the eye off the bend's centre (m, x and z), curve (1/m), eye above the base (m)
vec3 skyRay(vec2 uv,out float perZ){
  vec3 v=uSkyTrue*vec3((uv*2.-1.+uSkyLens.zw)*uSkyLens.xy,-1.);perZ=length(v);return v/perZ;
}
// Linear depth of the scene, 1e9 for open sky.
float skyZ(ivec2 px){
  ivec2 size=textureSize(sceneDepth,0);float d=texelFetch(sceneDepth,clamp(px,ivec2(0),size-1),0).r;
  if(uSkyProjZ.z>.5?d<1e-7:d>.9999999)return 1e9;
  return uSkyProjZ.y/((uSkyProjZ.z>.5?d:d*2.-1.)+uSkyProjZ.x);
}
// Height above the cloud base after s metres: (a s + b) s + c.
vec3 skyPath(vec3 dir){
  return vec3(uSkyCurve.z*dot(dir.xz,dir.xz),dir.y+2.*uSkyCurve.z*dot(uSkyCurve.xy,dir.xz),uSkyCurve.w+uSkyCurve.z*dot(uSkyCurve.xy,uSkyCurve.xy));
}
`;

/** What stands in for all of it until the programs below have linked (first-sky.js). */
export const FIRST_FRAGMENT = `${VIEW_GLSL}${FIRST_GLSL}`;

const AIR_GLSL = `${CINEMA_GLSL}${PSKY_AERIAL_LOOKUP_GLSL}${SKY_AIR_GLSL}`;

// The stretch of a ray between the bases and the highest cloud. On a round planet that can be two; one is enough.
const SPAN_GLSL = /* glsl */ `
vec2 skySpan(vec3 path){
  float from=1e9,to=-1.,top=uSkyLean.z,low=min(-70.-260.*uSkyAlps,uSkyScrap.x>0.?uSkyScrap.y-8.:0.);
  if(path.z>low&&path.z<top)from=0.;
  for(int i=0;i<2;i++){
    float c=path.z-(i==0?low:top),q=path.y*path.y-4.*path.x*c;if(q<0.)continue;
    q=-.5*(path.y+(path.y<0.?-1.:1.)*sqrt(q));float u=q/path.x,v=c/q;
    if(u>0.){from=min(from,u);to=max(to,u);}if(v>0.){from=min(from,v);to=max(to,v);}
  }
  return vec2(from,min(to,180000.));
}
`;

// Where in its step a pixel begins: other ones round it, another one the next time.
const CHANCE_GLSL = /* glsl */ `
float skyChance(ivec2 cell){return fract(52.9829189*fract(dot(vec2(cell),vec2(.06711056,.00583715)))+uSkyFrame.z);}
`;

/** One ray for eight by eight of the trace, as wide as they are: how far all of them see nothing but air (in units of 4 m). */
export const BEAM = 8;
export const BEAM_FRAGMENT = /* glsl */ `
precision highp sampler3D;
layout(location=0) out vec4 o;
${VIEW_GLSL}
${CLOUD_FIELD_GLSL}
uniform vec4 uSkyFrame;
${SPAN_GLSL}
void main(){
  float perZ;vec3 dir=skyRay(gl_FragCoord.xy*${(2 * BEAM).toFixed(1)}/uSkyFrame.xy,perZ),path=skyPath(dir);
  // Its rim meets the clouds before its middle does: near the horizon by tens of kilometres, and the last ranks were cut off along a ruled line.
  float wide=4.*uSkyLens.y/uSkyFrame.y*${(BEAM / 2 + 1).toFixed(1)}*1.45;vec2 rise=skySpan(path+vec3(0.,wide,0.)),fall=skySpan(path-vec3(0.,wide,0.)),span=vec2(min(rise.x,fall.x),max(rise.y,fall.y));
  float s=span.x;
  for(int i=0;i<72;i++){
    if(s>=span.y)break;
    float y=(path.x*s+path.y)*s+path.z;cThin=0.;
    skyDensity(vec3(uSkyAir.x+dir.x*s,y,uSkyAir.y+dir.z*s),20.,0);float half_=s*wide+24.,free=max(-cInside,skyOver(y-half_,2.*path.x*s+path.y-wide-.016,half_))-half_;
    if(free<12.+s*.002)break;
    s+=free*.85;
  }
  o=vec4(min(s,span.y+400.)*.25);
}`;

/**
 * The march through the clouds, half the history's size each way: one pixel of every two by two, another one each frame.
 * The D3D compiler's time grows with the square of a program's text, so this loop stands alone and asks everything in one
 * place; what else is on a ray is TRACE_FRAGMENT's. One picture of integers holds light, transmittance, begin and mean
 * distance as half floats, and how far the ray goes.
 */
export const MARCH_FRAGMENT = /* glsl */ `
precision highp sampler3D;
layout(location=0) out highp uvec4 oMarch;
${VIEW_GLSL}
${CLOUD_FIELD_GLSL}
${CLOUD_SHADE_GLSL}
${CLOUD_LIGHT_GLSL}
${SPAN_GLSL}
uniform sampler2D uSkyBeam;uniform float uBeamOn;
uniform vec4 uSkyFar;
uniform vec4 uSkyFrame; // history width, height, this frame's share of a step, 1 = no past
uniform ivec2 uSkySub;
${CHANCE_GLSL}
uniform vec4 uSkyRain;  // how much falls out of heaps, out of the deck, its slant (m a metre, x and z)
uniform float uSkyClear; // metres before the eye that stay free of cloud: what stands there is looked at (runtime.stage.clearRadiusM)
const vec3 LUM=vec3(.2126,.7152,.0722);
// What a step asks the field: the place itself (0), toward the light four times close by (1 to 4) or twice (5, 6) and twice far out (7, 8),
// down to the lamps of the city (9, 10). Distance (m), the stretch it stands for (m), least width (m), detail and, after the point, how much it says about how the wall here is turned.
const vec4 ASK[11]=vec4[11](vec4(0.,0.,0.,3.),vec4(10.,21.,4.,2.10),vec4(37.,34.,8.,2.30),vec4(90.,70.,20.,1.35),vec4(165.,80.,45.,1.25),vec4(26.,62.,4.,2.50),vec4(120.,146.,34.,1.50),
  vec4(330.,260.,90.,1.),vec4(820.,680.,200.,1.),vec4(24.,40.,6.,2.),vec4(80.,90.,20.,1.));
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy);
  vec2 uv=(vec2(cell*2+uSkySub)+.5)/uSkyFrame.xy,px=vec2(textureSize(sceneDepth,0));
  // The farthest thing in this pixel's block. The aircraft does not stop a ray: the composite cuts it out,
  // and the cloud behind it is there when it moves on.
  ivec2 at=ivec2(uv*px),r=max(ivec2(1),ivec2(px/uSkyFrame.xy));
  float z=max(max(skyZ(at),max(skyZ(at+r),skyZ(at-r))),max(skyZ(at+ivec2(r.x,-r.y)),skyZ(at+ivec2(-r.x,r.y))));
  float perZ;vec3 dir=skyRay(uv,perZ),path=skyPath(dir);
  float limit=z*perZ<600.?1e9:z*perZ,cone=2.*uSkyLens.y/uSkyFrame.y*1.41,jitter=skyChance(cell);
  oMarch=uvec4(packHalf2x16(vec2(0.)),packHalf2x16(vec2(0.,1.)),0u,floatBitsToUint(limit));
  vec2 span=skySpan(path);float s0=span.x,s1=min(span.y,limit);
  if(uBeamOn>.5)s0=max(s0,4.*texelFetch(uSkyBeam,cell/${BEAM},0).r-24.);
  s0=max(s0,uSkyClear);
  if(s1<=s0)return;
  float mu=dot(dir,uSkyKey),T=1.,front=0.,s=s0+24.*jitter,leap=0.,most=1e9,sum=0.,weight=0.,deep=0.,near=0.,under=0.;vec3 light=vec3(0.);skyLook(mu);
  // The eye gets used to the light inside a cloud: white and grey, never blue; and one knows where the sun is.
  float sunward=.5+.5*mu;sunward*=sunward*sunward;
  vec3 grey=mix(vec3(1.,.995,1.03),uSkySunBase/max(dot(uSkySunBase,LUM),1e-4),.45*sunward)*mix(.62,1.7,sunward);
  // One question to the field a round, whatever a ray is about: the place itself, or a way toward the light. A card draws 32 pixels in
  // step, and every kind of work that one of them does is paid by all. Asked in one place too: the compiler copies its whole text to each.
  int ask=0;bvec4 want=bvec4(false);float n=0.,j=0.,y=0.,foot=1.,pace=3.5,rho=0.,inside=0.,crown=0.,body=0.,high=0.,wetHere=0.,fine=0.,broad=0.,wide=0.,rim=0.;
  float turn=.6;vec3 rel=vec3(0.),p=vec3(0.),lamp=vec3(0.),taps=vec3(0.);vec2 shade=vec2(0.); // taps: the billow's own shadow, the same past the light volume, the way down to the city's lamps
  for(int i=0;i<440;i++){
    if(ask==0){
      if(s>=s1||T<.03||n>219.)break;
      j=fract(jitter+n*.7548777);n+=1.;y=(path.x*s+path.y)*s+path.z;foot=max(.5,s*cone);pace=max(3.5,1.2*foot);
      rel=vec3(dir.x*s,y,dir.z*s);p=vec3(uSkyAir.x+rel.x,y,uSkyAir.y+rel.z);
      // Seen from low, far small clouds close up into sheets: only the larger ones stay, with glowing air between them.
      cThin=uSkyFar.z*smoothstep(9000.,48000.,s);cGrain=T>.35?uSkyMurk.w:0.;
    }
    vec4 a=ASK[ask];float d=skyDensity(ask>8?p-vec3(0.,a.x,0.):p+uSkyKey*a.x,max(foot,a.z),int(a.w));
    if(ask==0){
      // The skip carries the chance: it closes in on a cloud, and a fixed one would meet every wall at the same depth each frame.
      if(d<=0.){
        deep=0.;leap=max(pace*(.5+j),min(most,max((-cInside-4.)*(.84+.30*j),skyOver(y,2.*path.x*s+path.y-(s>9000.?.016:0.),0.)*(.8+.2*j))));s+=leap;
        continue;
      }
      // A leap that ends inside a cloud goes back to its wall, and the next one is shorter.
      if(leap>2.*pace&&cInside>pace){s-=min(leap,1.3*cInside);most=.4*leap;leap=0.;continue;}
      leap=0.;most=1e9;
      rho=d;inside=cInside;crown=cCrown;body=cBody;high=cHigh;wetHere=cWet;fine=cFine;broad=cWide;rim=cRim;taps=vec3(0.);turn=0.;
      wide=smoothstep(16000.,19500.,max(abs(rel.x),abs(rel.z)));lamp=uSkyCityAt.w>0.?skyCityLight(rel.xz,y):vec3(0.);
      // What little is seen behind the first of a cloud keeps their last answer. The light volume stands 156 by 88 m wide: read at one point,
      // a cloud close by shows it as terraces. Each step reads another point round it, past what it asks itself.
      bool look=foot<80.&&(T>.22||deep<1.);
      shade=skyShade(rel+uSkyKey*(look?205.:40.)+(fract(j*vec3(1.,1.618034,2.414214)+vec3(0.,.37,.71))-.5)*vec3(180.,100.,180.));
      shade.y=mix(shade.y,min(inside,500.)*.045+7.*(1.-high)*body,wide); // past the light volume a top is still lighter than its feet: the way up out of a cloud is told by how deep in it one is
      bool two=foot>9.*uSkyMurk.w||shade.x>3.||T<.5||rho<.3; // some kilometres off, in the shade of the whole cloud, in a veil and behind its first metres two are as good as four
      want=bvec4(look&&!two,look&&two&&rho>.07,wide>0.&&foot<200.,lamp.r>4e-4&&foot<40.&&T>.15); // the third: past the light volume one side of a tower stays in the sun
    }else{taps+=d*a.y*(ask<7?vec3(1.,0.,0.):ask<9?vec3(0.,1.,0.):vec3(0.,0.,1.));turn+=fract(a.w)*clamp((inside-cInside)/a.x,-1.2,1.2);}
    ask++;if(ask==1&&!want.x)ask=5;if(ask==5&&!want.y)ask=7;if(ask==7&&!want.z)ask=9;if(ask==9&&!want.w)ask=11;
    if(ask<11)continue;
    ask=0;
    // Round the eye cloud is walls and rags that rush at one and part, and halls between them that open for a moment on what lies
    // outside; or its inside is a grey card. So it is thick or nearly nothing, seldom between.
    float rag=smoothstep(.50,.69,fine),within=(1.-smoothstep(260.,900.,s))*smoothstep(0.,30.,inside);
    rho*=mix(1.,(.02+1.3*rag)*mix(.05,1.,smoothstep(.55,.70,broad)),within);
    // Toward a slope a cloud thins out and wraps round the rock: it does not end there as a wall.
    rho*=mix(.06+.5*rag,1.,smoothstep(0.,260.+3.*foot,limit-s));
    float stride=min(max(pace*min(1.3+.7*deep,4.)*(T<.3?1.7:1.),min(4./rho,70.))*(.72+.56*j),300.);deep+=1.; // a veil has no wall to meet: a third of its light goes in one stride
    if(want.x||want.y){near=taps.x;cTurn=turn;}else{near=foot>=80.||rho<=.07?0.:near;cTurn=.5;}
    cInside=inside;cCrown=crown;cBody=body;cHigh=high;cRim=rim;cFace=exp(-.35*SIGMA*near);cSunny=exp(-.6*shade.x);
    // It is thinner there too, and light comes from all sides.
    float close=1.-smoothstep(30.,480.,s);stride*=1.+1.5*close*smoothstep(10.,50.,inside);
    cSoft=max(.8*smoothstep(6000.,28000.,s),.75*uSkyMurk.y*uSkyMurk.y);
    vec3 lit=skyLight((near*lEdge+wide*taps.y)*SIGMA+shade.x,shade.y,y)*(1.+.9*close*(1.-uSkyMurk.y))*mix(1.,(.55+.8*rag)*(.30+.78*T)*mix(.36,1.,smoothstep(-.55,.60,dir.y))*(.36+1.25*exp(-.0085*inside)),within); // behind the first rags it is darker: that is what makes them seen. It is bright above, dark below, and brightest where the way out is short
    // Rain cloud is dark underneath.
    lit*=1.-.5*wetHere*max(uSkyRain.x,uSkyAnvil.w)*(1.-smoothstep(0.,700.,y));
    lit=mix(lit,dot(lit,LUM)*grey,.88*max(uSkyMurk.x,1.-smoothstep(30.,150.,front>0.?front:s))*close*(1.-uSkyCityAt.w));
    // The city's light comes from below: a base shows its lumps in it, a flank is already dark. Inside, it is a warm breath from below, and dark above.
    if(want.w)under=taps.z;
    lit+=lamp*mix(.3,1.,exp(-.3*SIGMA*under))*mix(.6,1.25,crown)*mix(1.,.95-.8*dir.y,close);
    // The wall closes faster than the light model's cloud does: its relief is as fine as the eye expects.
    float t=exp(-rho*SIGMA*mix(mix(2.2,1.,smoothstep(20.,60.,foot)),.26,close)*stride),w=T*(1.-t);
    light+=w*lit;sum+=w*s;weight+=w;if(front<=0.)front=s;
    T*=t;s+=stride;
  }
  if(weight<=0.)return;
  if(T<.03){light/=1.-T;T=0.;}
  float mean=sum/weight,shown=1.-smoothstep(110000.,175000.,mean); // from high up the horizon is farther than the march goes
  light*=shown;
  oMarch.xyz=uvec3(packHalf2x16(light.rg),packHalf2x16(vec2(light.b,1.-(1.-T)*shown)),packHalf2x16(vec2(front,mean)*.25)); // half floats end at 65 km
}`;

/** All that stands on a ray, through the air to the eye: shafts of sun, rain, the clouds as MARCH_FRAGMENT found them, the high layers. */
export const TRACE_FRAGMENT = /* glsl */ `
precision highp sampler3D;
layout(location=0) out highp uvec4 oTrace; // as half floats: light, transmittance; where the cloud begins and where most of it is (m), the sunlit share of the air
${VIEW_GLSL}
${CLOUD_FIELD_GLSL}
${CLOUD_SHADE_GLSL}
${CLOUD_LIGHT_GLSL}
${AIR_GLSL}
${HIGH_CLOUD_GLSL}
${FALL_GLSL}
uniform highp usampler2D uSkyMarch;
uniform vec4 uSkyFrame; // history width, height, this frame's share of a step, 1 = no past
uniform ivec2 uSkySub;
${CHANCE_GLSL}
uniform vec4 uSkyRain;  // how much falls out of heaps, out of the deck, its slant (m a metre, x and z)
uniform float uSkyLanes; // 1 under broken cloud: only there does the air stand in lanes of light and shade. One small cloud overhead drew two dark strips on a clear sky
// The share of sunlit air on the way out to 24 km: near air counts most, thin air above the haze little.
float skyShafts(vec3 dir,vec3 path,float limit,float chance){
  float reach=min(limit,24000.),lit=0.,all=0.;
  for(int i=0;i<24;i++){
    float u=(float(i)+chance)/24.,s=reach*u*u,y=(path.x*s+path.y)*s+path.z,w=u*exp(-s/11000.)*exp(-max(0.,y)/700.);
    if(w<.002)break;
    lit+=w*exp(-.3*skyShade(vec3(dir.x*s,y,dir.z*s)).x);all+=w;
  }
  return all>0.?lit/all:1.;
}
// Sun behind, rain before one: the bow stands 42 degrees round the point opposite the sun, a second one with its colours
// turned round nine degrees outside it, and the sky within is a little brighter.
vec3 skyBow(vec3 dir){
  float a=degrees(acos(clamp(-dot(dir,uCinemaSun),-1.,1.)));if(a>56.||uCinemaSun.y<.01)return vec3(0.);
  vec3 one=(a-vec3(42.3,41.45,40.6))/vec3(.66,.58,.62),two=(a-vec3(50.5,51.9,53.3))/vec3(.95,.9,1.);
  vec3 bow=exp(-one*one)*vec3(1.05,.85,1.15)+.3*exp(-two*two)*vec3(1.05,.85,1.15);
  return mix(bow,vec3(dot(bow,vec3(.33))),.3)+.16*(1.-smoothstep(37.,41.5,a));
}
// Rain below the bases: from the eye, or from where the ray comes down through them, to the ground.
vec4 skyRain(vec3 dir,vec3 path,float limit,float jitter,inout float at){
  const vec3 LUM=vec3(.2126,.7152,.0722);const vec4 NONE=vec4(0.,0.,0.,1.);
  if(uSkyRain.x+uSkyRain.y+uSkyAnvil.w<=.005)return NONE;
  float c=path.z,q=path.y*path.y-4.*path.x*c,from=0.,to=min(limit,${FALL_M.toFixed(1)}),through=1.;
  if(q>0.){q=-.5*(path.y+(path.y<0.?-1.:1.)*sqrt(q));float a=q/path.x,b=c/q,n=min(a,b),f=max(a,b);if(c<0.)to=min(to,f);else if(n>0.){from=n;to=min(to,f);}else to=0.;}else if(c>0.)to=0.;
  if(to<=from)return NONE;float snows=max(0.,-uSkyFar.w);
  for(int i=0;i<32;i++){
    float u=(float(i)+jitter)/32.,s=from+(to-from)*u*u,ds=(to-from)*(2.*u+.031)/32.,y=(path.x*s+path.y)*s+path.z;
    float t=exp(-mix(6.5e-4,1.2e-3,snows)*skyFall(dir.xz*s+uSkyRain.zw*y)*smoothstep(mix(400.,150.,snows),mix(1500.,1100.,snows),s)*ds); // a grey veil hanging to the ground; snow is seen as air that turns white
    at+=through*(1.-t)*s;through*=t;
  }
  float mass=1.-through;if(mass<=1e-4)return NONE;
  at/=mass;
  vec3 sun=uSkySunBase*skySunlit*skySunlit; // it hangs in the shade of its cloud
  return vec4((mix(uSkyDome,dot(uSkyDome,LUM)*vec3(.93,1.,1.10),.75)*.34+uSkyGround*.2+uSkyGlow*.3+sun*.022+skyBow(dir)*sun*.17*max(uSkyFar.w,0.))*mass,through);
}
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy);uvec4 march=texelFetch(uSkyMarch,cell,0);
  vec2 far=unpackHalf2x16(march.z)*4.;vec4 cloud=vec4(unpackHalf2x16(march.x),unpackHalf2x16(march.y));
  float perZ,limit=uintBitsToFloat(march.w),cone=2.*uSkyLens.y/uSkyFrame.y*1.41,jitter=skyChance(cell);
  vec3 dir=skyRay((vec2(cell*2+uSkySub)+.5)/uSkyFrame.xy,perZ),path=skyPath(dir);
  skySunlit=uSkyLanes>.01&&uSkyMood.w>.01&&uCinemaSun.y>-.03?mix(1.,skyShafts(dir,path,limit,jitter),uSkyLanes):1.;
  vec4 sum=vec4(0.,0.,0.,1.);vec2 where=vec2(6e4);
  float wetAt=0.;vec4 rain=skyRain(dir,path,limit,jitter,wetAt);
  // Rain, the clouds, the mackerel field, the ice: each goes through the air between it and the eye, and before or behind what is there already.
  // One loop, so that the compiler meets the air once.
  for(int i=0;i<4;i++){
    vec4 q=rain;float at=wetAt,begin=max(wetAt*.45,900.),reach=1e9;bool before=false;
    if(i==1){q=cloud;at=far.y;begin=far.x;before=path.z>=0.;} // under the bases the rain hangs before the cloud, from above behind it
    else if(i>1){
      if(sum.a<.004)break;
      if((i==2?uSkyHigh.w:uSkyHigh.z)<=.01)continue;
      at=begin=skyMeet(path,i==2?uSkyHigh.y:uSkyHigh.x);if(at<=0.||at>=limit)continue;
      if(i==2)q=skyMackerel(dir,at,cone);else q=skyIce(dir,at,cone);
      if(q.a>.997)continue;
      float shown=(1.-q.a)*smoothstep(0.,.07,dir.y+uSkyProjZ.w)*(1.-smoothstep(230000.,330000.,at));q=vec4(q.rgb*shown,1.-shown);before=at<where.x;reach=.5*uSkyFar.x;
    }
    if(q.a>=1.)continue;
    // Most of the haze lies under the clouds: rank behind rank of them shows down to the horizon, each paler and bluer, and the last ones melt into it. By night they do so sooner.
    float past=max(at-11000.,0.),thin=i==1&&past>0.?min(at,11000.+past*mix(mix(.75,1.6,uSkyMurk.y)+5.9e-6*past,1.5,uSkyMood.x*smoothstep(.55,.98,dot(dir,uSkyKey))*(1.-smoothstep(150.,1100.,(path.x*at+path.y)*at+path.z)))):at; // toward a low sun their feet are lost in its glow
    vec3 S,A;skyAir(dir,min(thin,reach),(path.x*at+path.y)*at+uSkyHaze.z,S,A);q.rgb=q.rgb*A+S*(1.-q.a);
    float own=(1.-q.a)*(before?1.:sum.a),rest=(1.-sum.a)*(before?q.a:1.);
    if(i<2)where=vec2(rest>.02?min(begin,where.x):begin,(at*own+where.y*rest)/max(own+rest,1e-4));
    else if(1.-q.a>.02&&(before||sum.a>.9))where=vec2(at);
    where=min(where,6e4);
    sum=before?vec4(q.rgb+q.a*sum.rgb,q.a*sum.a):vec4(sum.rgb+sum.a*q.rgb,sum.a*q.a);
  }
  oTrace=uvec4(packHalf2x16(sum.rg),packHalf2x16(sum.ba),packHalf2x16(where),packHalf2x16(vec2(skySunlit,0.)));
}`;

/** Full history size: this frame's pixel where it was traced, the reprojected past everywhere else. */
export const REBUILD_FRAGMENT = /* glsl */ `
layout(location=0) out vec4 oLight;
layout(location=1) out vec4 oDepth; // begin (m), most (m), samples held, sunlit share of the air
${VIEW_GLSL}
uniform highp usampler2D uTrace;
uniform sampler2D uPastLight,uPastDepth;
uniform vec4 uSkyFrame;
uniform ivec2 uSkySub;
uniform mat4 uPastClip;
uniform vec4 uPastBend;  // centre x, z, curve in scene units, scene units a metre
uniform vec4 uSceneBend; // the same now
uniform vec3 uSceneEye;
uniform vec2 uPastShift; // scene units: how far the origin and the wind have moved
uniform vec4 uSkyMurk;
vec4 past(vec2 uv,vec2 size){ // Catmull-Rom in five reads: the past stays sharp however often it is read again
  vec2 p=uv*size,c=floor(p-.5)+.5,f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;
  vec2 a=(c-1.)/size,b=(c+w2/w)/size,d=(c+2.)/size;
  vec4 s=texture(uPastLight,vec2(b.x,a.y))*w.x*w0.y+texture(uPastLight,vec2(a.x,b.y))*w0.x*w.y+texture(uPastLight,b)*w.x*w.y
    +texture(uPastLight,vec2(d.x,b.y))*w3.x*w.y+texture(uPastLight,vec2(b.x,d.y))*w.x*w3.y;
  return s/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y);
}
// Where the bit of cloud s metres off was on the last picture: the same air, the old camera, the old bend. z above 0: that camera saw it.
vec3 pastAt(vec3 dir,float s){
  vec3 at=uSceneEye+dir*vec3(uSceneBend.w,1.,uSceneBend.w)*s;
  vec2 c=at.xz-uSceneBend.xy;at.y+=dot(c,c)*uSceneBend.z;at.xz+=uPastShift;c=at.xz-uPastBend.xy;at.y-=dot(c,c)*uPastBend.z;
  vec4 clip=uPastClip*vec4(at,1.);return vec3(clip.xy/clip.w*.5+.5,clip.w);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),last=textureSize(uTrace,0)-1,o=(p-uSkySub)&1;
  bool mine=o==ivec2(0);ivec2 q=clamp((p-uSkySub+1)/2,ivec2(0),last);
  // The pixels traced round this one. Its own value is the traced one, or the mean of the two or four it lies between.
  vec4 sum=vec4(0.),square=vec4(0.),low=vec4(1e9),high=vec4(-1e9),now=vec4(0.);vec3 depth=vec3(0.),hue=vec3(0.),hues=vec3(0.);float densest=2.,shaft=0.; // shafts are wide: smoothed here, held long
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    uvec4 m=texelFetch(uTrace,clamp(q+ivec2(x,y),ivec2(0),last),0);
    vec4 v=vec4(unpackHalf2x16(m.x),unpackHalf2x16(m.y));vec3 d=vec3(unpackHalf2x16(m.z),unpackHalf2x16(m.w).x);
    sum+=v;square+=v*v;low=min(low,v);high=max(high,v);shaft+=d.z/9.;hues+=v.rgb*v.rgb/max(1.-v.a,1e-3);
    if(x<=0&&y<=0&&-x<=o.x&&-y<=o.y)now+=v/float((1+o.x)*(1+o.y));
    float dense=mine&&x==0&&y==0&&v.a<.98?-1.:v.a;if(dense<densest){densest=dense;depth=d;}
  }
  // Cloud round the eye is soft and moves fast: its past is short, so its grain is smoothed here instead.
  vec4 mean=sum/9.,spread=sqrt(max(vec4(0.),square/9.-mean*mean));
  float perZ;vec2 here=(vec2(p)+.5)/uSkyFrame.xy;vec3 dir=skyRay(here,perZ),was=pastAt(dir,depth.y);vec2 uv=was.xy;
  bool known=uSkyFrame.w<.5&&was.z>0.&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)));
  // A veil that rushes by before a cloud that hardly moves: one past fits only one of them, and the other broke into tiles. Where the two moved apart, this picture alone counts.
  float loose=known&&depth.x<3000.?smoothstep(1.2,4.5,length((pastAt(dir,max(depth.x,6.)).xy-uv)*uSkyFrame.xy)):0.;
  // In a turn the past is short for all of it, and what the chance leaves would stand as a weave on the sky: the nine round a pixel have
  // every share of a step among them, so their mean is smooth. Not across an edge. Standing still a veil gets some of it too, or its long steps show as a weave.
  // And what has no past at all, a strip along the edge of a turning picture, is their mean: each by itself it was a checker of light and dark.
  // What a tower stood before until now has no past either: it is filled from beside, or its first pictures are a hatch of new and nothing.
  vec4 held=known?texelFetch(uPastDepth,ivec2(uv*vec2(textureSize(uPastDepth,0))),0):vec4(0.);
  float hidden=now.a>.99&&skyZ(ivec2(here*vec2(textureSize(sceneDepth,0))))<1e8?0.:1.;
  const vec3 LUM=vec3(.2126,.7152,.0722);float moved=held.z>.25?length((uv-here)*uSkyFrame.xy):9.;
  now=mix(now,mean,held.z<.25&&uSkyFrame.w<.5?.88:max(.85*loose,max(.9*max(uSkyMurk.x,1.-smoothstep(200.,1100.,depth.y)),max(.6,.92*smoothstep(1.,6.,moved))*(1.-smoothstep(.07,.24,dot(spread.rgb,LUM)/max(dot(mean.rgb,LUM),1e-5)+2.*spread.a)))));
  // One bright pixel among nine is chance, not cloud: in what moves it would be drawn along as a dot.
  now=mix(now,clamp(now,mean-spread,mean+spread),smoothstep(.5,3.,moved));
  // What rushes past is drawn out along its way while the shutter is open, as for every eye and every camera, and the chance of its single steps goes with it.
  float close=known?1.-smoothstep(300.,1000.,depth.x):0.;
  if(close>0.){
    vec3 gone=pastAt(dir,max(mix(depth.x,depth.y,.4),7.));vec2 run=(gone.xy-here)*uSkyFrame.xy*.55;float way=length(run),least=9.*(1.-smoothstep(70.,280.,depth.x));
    if(gone.z>0.&&max(way,least)>1.2){
      run=(way>.05?run/way:vec2(1.,0.))*clamp(way,least,56.);vec2 beside=vec2(-run.y,run.x)/max(length(run),1e-3);vec4 all=vec4(0.);float count=0.,c=fract(52.9829189*fract(dot(vec2(p),vec2(.06711056,.00583715)))+uSkyFrame.z);
      for(int i=0;i<10;i++){
        vec2 at=vec2(p)+run*((float(i)+c)*.1-.5)+beside*(float(i%3)-1.)*(1.6+.25*least);
        uvec4 m=texelFetch(uTrace,clamp(ivec2(floor((at-vec2(uSkySub)+1.)*.5)),ivec2(0),last),0);
        float w=unpackHalf2x16(m.z).x<1500.?1.:.06;all+=w*vec4(unpackHalf2x16(m.x),unpackHalf2x16(m.y));count+=w;
      }
      now=mix(now,all/count,close*smoothstep(1.2,4.,max(way,least)));
    }
  }
  if(!known){oLight=now;oDepth=vec4(depth.xy,mine?hidden:0.,depth.z);return;}
  vec2 size=vec2(textureSize(uPastLight,0)); // its own size: a change of resolution resamples, it does not start again
  vec4 old=clamp(past(uv,size),max(low,mean-1.25*spread),min(high,mean+1.25*spread));
  // At a rim the neighbours hold all from nothing to a whole cloud, so light and cover each by itself let anything pass: yesterday's
  // light stayed there as a drawn outline. The colour the cloud has where there is any must be that of the cloud round it.
  float some=9.-sum.a;
  if(some>.02&&old.a<.995){
    hue=sum.rgb/some;vec3 off=1.25*sqrt(max(hues/some-hue*hue,vec3(0.)))+.04*hue;
    old.rgb=clamp(old.rgb/(1.-old.a),hue-off,hue+off)*(1.-old.a);
  }
  float n=min(held.z,mix(20.,6.,clamp((moved-1.)*.25,0.,1.)));
  if(depth.x<150.)n=min(n,4.); // inside a cloud the past is stale at once
  n=min(n,mix(20.,1.,loose));
  oLight=mine?mix(old,now,1./(n+1.)):n<.5?now:mix(old,now,loose);
  oDepth=vec4(mine||held.z<.5||loose>.5?depth.xy:held.xy,hidden*(mine?n+1.:n),mix(held.w,shaft,mine?1./(min(n,12.)+1.):.04));
}`;

export const COMPOSITE_FRAGMENT = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler2D inputBuffer,uCloudLight,uCloudDepth,uSkyTag; // uSkyTag: the world as it was drawn; its alpha holds the share of sky and bounce in a pixel's light (fly_image)
uniform highp sampler2D uSkyMap;
uniform vec2 uSkyShake; // how far the picture is shifted this frame; the clouds are not
uniform float uSkyExposure,uSkyMix,uGroundY;
uniform vec4 uSkyLean,uSkyMood,uSkyLayer,uSkyAir;
uniform vec3 uSkyKey,uSkySunBase,uSceneEye;
uniform vec4 uSceneBend;
uniform vec4 uSkyBolt; // lightning: from the eye (true metres), its light now
uniform float uSkyNear; // what is nearer than that (m) is the cabin's
uniform vec4 uSkyOwn,uSkyOwnWing,uSkyOwnNose; // the player's aircraft from the eye (true metres), 1 = it is out there; to a wing tip and to the nose, half as deep as the wing, half as wide as the hull
uniform vec4 uSkyMurk;uniform vec4 uSkyInner; // the light inside the cloud round the eye; how near cloud is, 0..1
uniform float uSkyRing; // how much of the ring of colours round the aircraft's shadow on a cloud shows
uniform float uSkyRun[8]; // the last quarter second of sunlight at the aircraft, newest first
uniform vec4 uSkyLamp[3];uniform vec3 uSkyLampHue[3]; // the aircraft's lamps from the eye (true metres), how thick the murk round them; their light now
#define uCamPos uSceneEye
#define uBendCenter uSceneBend.xy
#define uBendK uSceneBend.z
// Observation lounge: no cloud shadow on the room itself.
uniform mat4 loungeInverse;uniform float loungeOn;
${VIEW_GLSL}
${CLOUD_SHADE_GLSL}
${AIR_GLSL}
uniform highp sampler3D uSkyNoise;
${SKY_BODIES_GLSL}
${LIVING_GROUND_ACTIVE ? LIVING_GROUND_GLSL : 'void livingGround(vec3 a,vec3 b,float c,float d,inout vec3 e,out vec3 f){f=vec3(0.);}'}
${EXHAUST_HEAT_GLSL}
${HDR_SAFE_GLSL}
// The clouds are kept at two thirds of the picture. Read with straight lines between their pixels every edge is wool: a curve through sixteen of them keeps it as sharp as it was drawn, held within what stands beside it.
vec4 skyCrisp(vec2 uv){
  vec2 size=vec2(textureSize(uCloudLight,0)),p=uv*size,c=floor(p-.5)+.5,f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,a=(c-1.)/size,b=(c+w2/w)/size,d=(c+2.)/size;
  vec4 m=texture2D(uCloudLight,b),n=texture2D(uCloudLight,vec2(b.x,a.y)),s=texture2D(uCloudLight,vec2(b.x,d.y)),l=texture2D(uCloudLight,vec2(a.x,b.y)),r=texture2D(uCloudLight,vec2(d.x,b.y));
  vec4 v=(n*w.x*w0.y+l*w0.x*w.y+m*w.x*w.y+r*w3.x*w.y+s*w.x*w3.y)/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y);
  return clamp(v,min(m,min(min(n,s),min(l,r))),max(m,max(max(n,s),max(l,r))));
}
// What the cloud leaves of a thing s metres off, as if it were one even cloud with the same begin, mean and
// transmittance: the aircraft, a ridge and a tower keep their edge, a peak can stand in cloud.
float skyInFront(float T,vec2 at,float s){
  T=clamp(T,1e-5,.9999);float tau=-log(T),thick=max(0.,1.-tau*T/(1.-T))/max(at.y-at.x,12.); // in clear air a hair below zero by rounding: a black pixel
  return max(T,exp(-thick*max(s-at.x,0.)*mix(.3,1.,smoothstep(20.,300.,s)))); // round the eye it is thinner (TRACE_FRAGMENT)
}
// A lamp in murk lights the way between it and the eye: the light scattered in along the ray, in closed form.
vec3 skyLampGlow(vec3 dir,float s){
  vec3 sum=vec3(0.);
  for(int i=0;i<3;i++){
    vec3 p=uSkyLamp[i].xyz;float h=dot(p,dir),d=sqrt(max(dot(p,p)-h*h,.12));
    sum+=uSkyLampHue[i]*uSkyLamp[i].w*(atan(min(s,h+90.)-h,d)+atan(h,d))/d*exp(-.012*d);
  }
  return sum;
}
// How much of the sun the player's aircraft takes from a place q off it: wings and hull as a dozen discs, each as soft as the sun's own
// disc makes it at that distance. From a thousand feet on nothing but the half shade is left, wider than the wings and never black.
float skyOwnShade(vec3 q,vec2 from){ // from: so far off it begins and stands whole (m)
  float way=-dot(q,uSkyKey);if(uSkyOwn.w<.5||way<from.x)return 0.;
  vec3 d=q+uSkyKey*way;float soft=.0068*way,sum=0.,most=3.*soft+1.3*(length(uSkyOwnWing.xyz)+length(uSkyOwnNose.xyz));if(dot(d,d)>most*most)return 0.;
  for(int i=0;i<12;i++){
    float t=i<7?float(i-3)*.29:float(i-9)*.4,r=i<7?uSkyOwnWing.w*(1.-.55*abs(t)):uSkyOwnNose.w,v=soft*soft+r*r;
    vec3 p=i<7?uSkyOwnWing.xyz*t-uSkyOwnNose.xyz*(.06+.38*abs(t)):uSkyOwnNose.xyz*t,e=d-p+uSkyKey*dot(p,uSkyKey);
    sum+=r*r/v*exp(-dot(e,e)/v);
  }
  return (1.-exp(-2.6*sum))*smoothstep(from.x,from.y,way);
}
// How far a place stands from the point opposite the sun as the pilot sees it (radians): his shadow lies there, not where a camera behind him has its own.
float skyFromShade(vec3 rel){return acos(clamp(-dot(normalize(rel-uSkyOwn.xyz*step(.5,uSkyOwn.w)),uSkyKey),-1.,1.));}
// Fine drops send light back to where it came from: seen from above, the point opposite the sun has rings of colour on the cloud,
// blue inside and red outside, each paler than the last. The aircraft's shadow lies in the middle, darker where the cloud is close.
vec3 skyOnCloud(vec3 rel){
  float a=degrees(skyFromShade(rel));if(a>10.)return vec3(1.);
  vec3 r=a/vec3(1.13,1.,.87),one=(r-2.2)/.62,two=(r-4.3)/.75,three=(r-6.4)/.85;
  return (1.+.22*exp(-r*r*.9)+.34*exp(-one*one)+.18*exp(-two*two)+.09*exp(-three*three))*(1.-.62*skyOwnShade(rel-uSkyOwn.xyz,vec2(20.,60.))*exp(-length(rel)/1400.));
}
// On the player's own hull sun and shade run from the nose to the tail as it flies into them. Inside a cloud nothing of the sun itself is left on anybody.
float skyHullSun(vec3 q,float left){
  float n=dot(uSkyOwnNose.xyz,uSkyOwnNose.xyz);if(uSkyOwn.w<.5||dot(q,q)>2.8*n)return left*(1.-.8*uSkyMurk.x);
  float k=clamp(3.5-3.5*dot(q,uSkyOwnNose.xyz)/n,0.,6.99),least=.16*(1.-uSkyInner.w);int i=int(k);
  return least+(1.-least)*mix(uSkyRun[i],uSkyRun[i+1],k-float(i));
}
// Shreds between the eye and a thing close by, both inside a cloud: they rush past its wings and take it away for a moment. The cells of the cloud's own cauliflower with wisps in them.
float skyVeil(vec3 dir,float s){
  float sum=0.;vec3 at=vec3(uSkyAir.x,uSkyCurve.w-uSkyLean.w,uSkyAir.y);
  for(int i=0;i<6;i++){
    vec3 p=at+dir*(s*(float(i)+.5)/6.);
    sum+=smoothstep(.47,.70,textureLod(uSkyNoise,p.zxy*(104./${TILE_M.toFixed(1)})+vec3(.21,.57,.93),0.).r)*smoothstep(.40,.72,textureLod(uSkyNoise,p*(vec3(330.,560.,760.)/${TILE_M.toFixed(1)})+vec3(.77,.31,.05),0.).b);
  }
  return exp(-uSkyMurk.x*sum*min(s,160.)*.005*(1.-smoothstep(250.,850.,s))); // and is gone before land farther off begins, or a grey disc with an edge lies on it
}
bool inLounge(vec3 p){if(loungeOn<.5)return false;vec3 r=(loungeInverse*vec4(p,1.)).xyz;return abs(r.x)<12.6&&r.y>-.8&&r.y<5.8&&r.z+r.y*.2493>-1.3&&r.z<14.6;}
// How much of the sunlight the clouds leave at a point; rel: x and z from the eye, y above the base.
float skySunLeft(vec3 rel,float s){
  // The sun is a disc: a shadow's edge is as wide as the way from its cloud is long, and under a low sun it lies stretched
  // out on the land. Four looks at the rim of the disc once that is wider than the volume's own grain.
  float down=max(0.,(160.-rel.y)/uSkyKey.y),wide=.0052*down,far=smoothstep(13000.,19000.,s),left=0.;
  vec2 along=normalize(uSkyKey.xz+1e-5);int looks=wide>25.?4:1;
  for(int i=0;i<looks;i++){
    vec2 o=looks>1?vec2(i<2?-.72:.72,(i&1)==0?-.62:.62)*wide:vec2(0.);o.x=min(abs(o.x)/uSkyKey.y,900.)*sign(o.x);
    vec3 q=rel+uSkyKey*down;q.xz+=along*o.x+vec2(-along.y,along.x)*o.y;
    float tau=far<1.?skyShade(q).x:0.;
    if(far>0.){ // past the light volume the map itself tells where cloud stands, in the middle of its height
      vec2 at=uSkyAir.xy+rel.xz+uSkyKey.xz*max(0.,(.25*uSkyLayer.x-rel.y)/uSkyKey.y);
      vec4 m=textureLod(uSkyMap,at/${TILE_M.toFixed(1)},1.);tau=mix(tau,(2.+12.*smoothstep(.02,.12,m.z))*smoothstep(-40.-2.*wide,160.+2.*wide,m.x+uSkyLayer.y),far); // a low cloud is a thin one
    }
    // What a cloud scatters down through itself: a sixth of the sun under a fair-weather heap, less the thicker it is. With a thirtieth, woods and towns under it lay black.
    left+=.82*exp(-.35*tau)+.18/(1.+.012*tau);
  }
  return left/float(looks);
}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec2 still=vUv+uSkyShake;float perZ;vec3 dir=skyRay(still,perZ);
  float z=skyZ(ivec2(vUv*vec2(textureSize(sceneDepth,0)))),s=z*perZ;
  vec4 raw=texelFetch(inputBuffer,px,0);vec2 heat=exhaustHeatOffset(s);
  vec3 scene=heat==vec2(0.)?raw.rgb:texture2D(inputBuffer,vUv+heat).rgb,bodies=vec3(0.);
  vec4 depth=texelFetch(uCloudDepth,ivec2(min(still,.99999)*vec2(textureSize(uCloudDepth,0))),0);
  skySunlit=depth.w;
  ${LIVING_GROUND_GLSL.includes('float nlUp=1.;') ? 'vec3 near3=dir*vec3(uSceneBend.w,1.,uSceneBend.w)*min(s,9e4),face3=cross(dFdx(near3),dFdy(near3));nlUp=abs(face3.y)/max(length(face3),1e-6);' : ''}
  // Below broken cloud the low sky is the lit and the shaded air before it; higher up one looks past it.
  if(z>1e8){scene=cinemaSky(dir)*(1.-skyInShade(dir)*.8*exp(-max(dir.y,0.)/.16));bodies=skyBodies(dir);}
  else {
    vec3 world=uSceneEye+dir*vec3(uSceneBend.w,1.,uSceneBend.w)*s,path=skyPath(dir);
    float rise=(path.x*s+path.y)*s,y=rise+path.z,dXZ=distance(world.xz,uBendCenter);
    if(uSkyKey.y>.03&&y<uSkyLean.z&&!inLounge(world)){
      // Cloud takes sunlight only. A share of 1 means nobody said; a cabin lights itself by air.sunEye.
      float tag=texelFetch(uSkyTag,px,0).a,share=tag<0.?1.:mod(tag,2.);share=s<uSkyNear?1.:share>.9965?.38:share; // below zero: a thing that moves by itself (image/chunk.js)
      vec3 sunny=scene*(1.-share);float left=skySunLeft(vec3(dir.x*s,y,dir.z*s),s);if(tag>=2.&&s<900.)left=skyHullSun(dir*s-uSkyOwn.xyz,left);
      vec3 gone=sunny*(1.-left)*smoothstep(.03,.09,uSkyKey.y)*uSkyMix*uSkyMood.w;
      // Under the moon most of what is bright is a lamp: no more goes than the moon gave.
      scene-=mix(min(gone,uSkySunBase*.3),gone,uCinemaLight.x);
      // Straight away from the sun no blade, twig or clod shows its own shadow: round the shadow of whoever flies there runs a bright spot over
      // grass, fields and woods, a quarter brighter two or three degrees out. Every pilot knows it; it is always there with the sun behind.
      float spot=.8*exp(-skyFromShade(dir*s)/.050)*smoothstep(80.,300.,s);
      scene+=sunny*left*((1.+spot)*(1.-skyOwnShade(dir*s-uSkyOwn.xyz,vec2(150.,600.)))-1.)*uCinemaLight.x;
    }
    vec3 lamps,S,T;livingGround(world,dir*s,dXZ,world.y+dXZ*dXZ*uBendK,scene,lamps);
    skyAir(dir,s,rise+uSkyHaze.z,S,T);
    scene=(scene+lamps)*T+S;
  }
  vec4 cloud=skyCrisp(still);
  if(uSkyRing>0.&&cloud.a<.99&&dot(dir,uSkyKey)<-.80)cloud.rgb*=mix(vec3(1.),skyOnCloud(dir*depth.x),uSkyRing);
  float T=skyInFront(cloud.a,depth.xy,s),all=max(1.-cloud.a,1e-4);
  T=mix(1.,T,uSkyMix);
  // What comes straight through a cloud is gone long before the cloud has closed: no disc of the moon stands in a thick one.
  scene=scene*T+bodies*T*T*T+cloud.rgb*(1.-T)/all;
  if(uSkyMurk.x>.01&&s<900.)scene=mix(uSkyInner.rgb*(.86+.30*dir.y),scene,skyVeil(dir,s));
  if(uSkyLamp[0].w>1e-4)scene+=skyLampGlow(dir,s);
  if(uSkyBolt.w>0.&&cloud.a<.98){ // the cloud round a stroke lights up from within
    vec3 q=dir*min(depth.y,s)-uSkyBolt.xyz;float r=length(q);
    scene+=vec3(.66,.74,1.)*(1.-T)*uSkyBolt.w*(2.6e6/(r*r+7e5)*exp(-r/3400.)+.035*exp(-r/15000.));
  }
  gl_FragColor=vec4(hdrSafe(scene*uSkyExposure),1.);
}`;
