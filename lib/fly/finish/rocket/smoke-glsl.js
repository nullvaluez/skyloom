import { BEND, COUNT } from './column.js';

/**
 * Smoke as a body and not as a stack of pictures: a tube round the middle line of the table and the puffs that roll out of the trench,
 * both pushed in and out by billows as large as they are wide. A ray walks to its skin in long steps and into it in short ones, so
 * every bulge has its own bright side and its own shade, and it stays where it is when one flies past it, or through it.
 * Space: true metres, the pad is nought, y up.
 */
export const LOBES = 12;
export const SMOKE_GLSL = /* glsl */ `
precision highp float; precision highp sampler3D; precision highp sampler2D;
uniform sampler2D uCol; uniform sampler3D uNoise; uniform vec4 uSpan; // y0, y1, 1: there is a column, time
uniform vec4 uLobe[${LOBES}]; uniform vec4 uLobeBox[2]; // puffs: where, how wide; what holds them all, .w of the first: how many
uniform vec3 uSun, uSkyUp, uSkyDown, uFireAt, uFire; uniform vec4 uWispy; // x: how thick all of it is, y: how old the trench smoke is, z: how thick, w: a pixel at one metre
#define ROW(r) mix(texelFetch(uCol,ivec2(i,r),0),texelFetch(uCol,ivec2(i+1,r),0),f)
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
struct Body{float d;float r;vec2 off;float age;float thick;float hot;vec3 sun;vec3 away;vec3 along;float low;float swell;float tear;}; // metres to its skin; girth; how far the wind took it; the light up here; from the middle outward; the way of the middle line
Body bodyAt(vec3 p){
  Body b;float h=clamp((p.y-uSpan.x)/(uSpan.y-uSpan.x),0.,1.),x=pow(h,${(1 / BEND).toFixed(5)})*${COUNT - 1}.,i_=min(floor(x),${COUNT - 2}.),f=x-i_;int i=int(i_);
  vec4 a=ROW(0),s=ROW(1),e=ROW(2),l=ROW(3);vec3 T=normalize(vec3(s.x,1.,s.y)),q=vec3(p.x-a.x,0.,p.z-a.y);float over=max(p.y-uSpan.y,uSpan.x-p.y);
  b.along=T;b.away=q-T*dot(q,T);float d=length(b.away);if(over>0.)d=length(vec2(d,over));
  b.d=uSpan.z>.5?d-a.z:1e6;b.r=a.z;b.off=e.xy;b.age=a.w;b.thick=s.z;b.hot=s.w;b.sun=l.rgb;b.low=1.;b.swell=0.;b.tear=.46;
  if(uLobeBox[0].w>0.&&all(greaterThan(p,uLobeBox[0].xyz-40.))&&all(lessThan(p,uLobeBox[1].xyz+40.))){
    float g=1e6,rr=0.,ww=0.;vec3 aw=vec3(0.);
    for(int j=0;j<${LOBES};j++){vec4 o=uLobe[j];if(o.w<=0.)continue;vec3 v=(p-o.xyz)*vec3(1.,1.75,1.);float dl=length(v)-o.w,w=exp(-dl*.06);g=smin(g,dl/1.3,18.);rr+=w*o.w;ww+=w;aw+=w*v;}
    rr/=max(ww,1e-9);if(g<b.d){b.r=mix(b.r,rr,smoothstep(12.,-12.,g-b.d));b.away=aw/max(ww,1e-9);b.age=uWispy.y;b.thick=uWispy.z;b.sun=texelFetch(uCol,ivec2(4,3),0).rgb;}
    float near=smoothstep(30.,-10.,g);b.low=mix(1.,smoothstep(-6.,70.,p.y),near);b.swell=uLobeBox[1].w*near;b.tear=mix(.46,.34,near);b.r*=mix(1.,.55,near);b.hot=mix(b.hot,.95*exp(-length(p.xz)*.016)*smoothstep(240.,60.,uFireAt.y),near);
    b.d=smin(b.d,g,24.);
  }else if(uLobeBox[0].w>0.){vec3 c=max(max(uLobeBox[0].xyz-40.-p,p-uLobeBox[1].xyz-40.),0.);b.d=min(b.d,max(length(c),12.));}
  return b;
}
// How far inside the smoke a point lies, m, below 0 outside; and in y how far out on a head it is, 0 in a crease. m: the point in the smoke's own frame.
float fineness; // of this sample: from near by a head is made of smaller ones
vec2 inside(vec3 m,float d,float r,float tear){
  float o=log2(max(r,8.)),l=floor(o),f=smoothstep(.1,.9,o-l),t=1./(2.45*exp2(l));
  vec4 v=mix(texture(uNoise,m*t),texture(uNoise,m*t*.5+.31),f);float n=clamp((v.r*.52+v.g*.31+v.b*.17-.34)*1.8,0.,1.);
  float small=0.;if(fineness>0.){float g=texture(uNoise,m*t*3.1+.5).g*.6+texture(uNoise,m*t*3.1+.5).b*.4;small=.15*(1.-g)*fineness;n*=mix(1.,.62+.55*g,fineness);}
  // Torn, not turned on a lathe: a slow field takes whole pieces out of its side and lets others stand out.
  float torn=smoothstep(.24,.74,texture(uNoise,m*t*.43+.7).a);
  return vec2(-d-r*(small+.42*(1.-n)+tear*(1.-torn)+.10*(1.-v.a)),n*(.55+.45*torn));
}
float smokeAt; // how far away the smoke of this ray begins, m
float hg(float mu,float g){return (1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);}
/** What the smoke sends to the eye along a ray from t0 to t1, and in a what it lets through. */
vec4 smokeAlong(vec3 ro,vec3 rd,float t0,float t1){
  float t=t0,left=1.,mu=dot(rd,uSun),first=-1.;smokeAt=t0;vec3 sum=vec3(0.);
  float ahead=min(hg(mu,.76),8.);
  for(int i=0;i<STEPS;i++){
    if(t>t1||left<.015)break;
    vec3 p=ro+rd*t;Body b=bodyAt(p);float px=t*uWispy.w;fineness=smoothstep(.030,.008,px/max(b.r,1.));
    if(b.d>0.){t+=max(b.d*.8,b.r*.03+px);continue;}
    vec3 m=p-vec3(b.off.x,b.swell,b.off.y);vec2 e=inside(m,b.d,b.r,b.tear);
    if(e.x<0.){t+=max(-e.x*.6,b.r*.016+px);continue;}
    // Its edge is sharp while it is young, and frays with the years.
    float old=smoothstep(12.,190.,b.age),soft=b.r*mix(.03,.62,old),dens=smoothstep(0.,1.,e.x/soft)*b.thick*uWispy.x,sigma=dens*mix(36.,5.,old)/b.r,ds=clamp(b.r*mix(.035,.07,old),px,b.r*.12);
    // Toward the sun: does this head turn to it, does the next one stand before it, and on which side of the whole body are we.
    vec3 lp=uSun-b.along*dot(b.along,uSun);float h1=b.r*.10,h2=b.r*.40,d0=length(b.away),R=b.r,l1=length(b.away+lp*h1)-d0,l2=length(b.away+lp*h2)-d0;
    float a1=(inside(m+uSun*h1,b.d+l1,R,b.tear).x-e.x)/h1,e2=inside(m+uSun*h2,b.d+l2,R,b.tear).x/h2;
    float turn=dot(b.away,uSun)/max(d0,1e-3),faces=clamp(.40-.66*a1,0.,1.),before=smoothstep(-.55,.45,e2),side=smoothstep(-.35,.55,turn);
    float skin=exp(-max(e.x,0.)/(b.r*.09)),crown=smoothstep(.08,.70,e.y),foot=b.low;
    float direct=faces*(1.-.90*before)*mix(.03,1.,side)*mix(.14,1.,crown);
    direct=direct*1.10+.055*(1.-before)*side+.012;                          // light that has gone from drop to drop comes round the corner, a little
    direct+=.11*ahead*skin*(1.-.7*before)*(1.-abs(turn))*smoothstep(-.2,.75,mu); // seen against the sun its thin rims burn
    direct*=mix(.10,1.,foot);
    float up=clamp(.42+.46*b.away.y/max(d0,1e-3)+.42*(crown-.4),0.,1.),open=mix(.13,1.,crown)*mix(.75,1.,skin)*mix(.16,1.,foot)*mix(.66,1.,side);
    vec3 c=b.sun*direct*.30+mix(uSkyDown,uSkyUp,up)*open*.62;
    // It is still burning inside: two, three hulls behind the engines the creases glow, and what lies round the fire is lit by it.
    vec3 to=uFireAt-p;float d2=dot(to,to),dl=sqrt(d2);
    c+=uFire*vec3(1.,.62,.36)*(3.4*b.hot*b.hot*mix(1.,.12,crown))+uFire*(420./(d2+2400.)*exp(-dl*.0026)+vec3(1.,.8,.55)*5200./(d2+900.)*exp(-dl*.021))*clamp(.25+.75*dot(b.away/max(d0,1e-3),to/dl),0.,1.)*mix(.2,1.,crown)*mix(.4,1.,foot);
    float a=1.-exp(-sigma*ds);
    if(first<0.&&a>.02){first=t;smokeAt=t;}
    sum+=left*a*c;left*=1.-a;t+=ds;
  }
  return vec4(sum,left<.015?0.:left);
}
`;
