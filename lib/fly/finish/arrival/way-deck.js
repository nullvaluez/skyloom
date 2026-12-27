/**
 * The clouds one flies over on a short way: a deck between one and three and a half kilometres, on a round Earth, walked through step by step and lit by the sun of
 * this minute, or by the moon. uAlong: how far one has come, kilometres, and which way the way goes, so that the deck lies still while one flies over it.
 */
/** How much cloud stands over a point: large fields, heaps in them and ragged small ones, drawn out along the wind; and how high it grows. */
export const FIELD = `vec2 field(vec2 m,float more,float lod){m*=vec2(.72,1.12);vec4 g=textureLod(uGrain,m/150.,max(lod-1.,0.)),e=textureLod(uGrain,m/38.+.3,lod),s=textureLod(uGrain,m/12.+.7,lod+1.6);return vec2(smoothstep(.43,.59,g.x*.46+e.y*.34+s.z*.20+more),g.z);}`;
export const DECK = /* glsl */ `#version 300 es
precision highp float;precision highp sampler3D;in vec2 p;out vec4 o;
uniform sampler3D uNoise;uniform sampler2D uGrain;uniform vec3 uFrom,uSun,uSunlight,uSky,uGround,uHaze,uAlong;uniform vec4 uLens;uniform mat3 uCam;uniform float uTime,uCover;
const float ZB=1.1,ZT=3.7,R=6371.;
float h1(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
vec2 flat_(vec2 q){return vec2(dot(q,uAlong.yz)+uAlong.x,dot(q,vec2(uAlong.z,-uAlong.y)));}
${FIELD}
float dens(vec3 q,vec2 m,float fine,float lod){
  float h=(q.z-ZB)/(ZT-ZB);if(h<=0.||h>=1.)return 0.;
  vec2 g=field(m,uCover,lod);float c=g.x;
  float top=mix(.22,1.,c*(.45+.75*g.y)),shape=smoothstep(0.,.12,h)*smoothstep(top,top*.45,h)*c;if(shape<=.01)return 0.;
  float s=shape*1.45-(1.-textureLod(uNoise,vec3(m/6.4,q.z/5.),0.).r)*.66;if(fine>0.&&s>0.)s-=(1.-textureLod(uNoise,vec3(m/1.7,q.z/1.5)+.37,0.).r)*.34*fine;
  return clamp(s*2.8,0.,1.);
}
void main(){
  vec2 v=(p+uLens.zw)*uLens.xy;vec3 d=normalize(uCam*vec3(v,-1.)),e=uFrom;
  float a=max((1.-d.z*d.z)/(2.*R),1e-7),q1=d.z*d.z-4.*a*(e.z-ZT),q0=d.z*d.z-4.*a*(e.z-ZB);o=vec4(0.);
  if(e.z>ZT&&(q1<=0.||d.z>=0.))return;
  float t0=e.z>ZT?(-d.z-sqrt(q1))/(2.*a):0.,t1=q0>0.&&d.z<0.?(-d.z-sqrt(q0))/(2.*a):(-d.z+sqrt(max(q1,0.)))/(2.*a);
  t1=min(t1,t0+mix(10.,46.,smoothstep(12.,150.,t0)));
  const int N=30;float step_=(t1-t0)/float(N),t=t0+step_*h1(gl_FragCoord.xy+fract(uTime)*61.),T=1.,first=-1.;vec3 L=vec3(0.);
  float mu=max(dot(d,uSun),0.),phase=.66+.5*pow(mu,5.)+1.3*pow(mu,36.),fine=smoothstep(130.,30.,t0),lod=clamp(log2(max(t0,1.)*uLens.y/38.*.36),0.,5.);
  for(int i=0;i<N&&T>.02;i++,t+=step_){
    vec3 q=vec3(e.xy+d.xy*t,e.z+d.z*t+a*t*t);float s=dens(q,flat_(q.xy),fine,lod);if(s<=0.)continue;if(first<0.)first=t;
    float sh=0.;for(int k=1;k<5;k++){float l=.22*float(k*k);vec3 w=q+uSun*l;sh+=dens(w,flat_(w.xy),0.,lod)*.22*float(2*k-1);}
    float h=(q.z-ZB)/(ZT-ZB),lit=exp(-sh*2.5)*.90+exp(-sh*.42)*.10;
    vec3 c=uSunlight*lit*phase*(1.-.5*exp(-s*3.))+uSky*mix(.30,1.,h*h)+uGround*(1.-h)*.5;
    float A=1.-exp(-s*step_*3.);L+=T*A*c;T*=1.-A;
  }
  float al=1.-T;if(al<=.004)return;
  vec3 c=mix(L/al,uHaze,1.-exp(-max(first,0.)/190.));c=1.-exp(-c*1.25);o=vec4(pow(max(c,0.),vec3(1./2.2)),1.)*al;
}`;
