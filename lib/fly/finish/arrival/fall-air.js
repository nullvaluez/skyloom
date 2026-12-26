import { PUFFS } from './fall-earth.js';

/** What stands before the Earth during the fall: one's own aircraft, the clouds over the place and the one of them one drops through, its torn wisps, the height and the ring on the place. GLSL only, for the worker (fall.js); every program small, so that it links in a few milliseconds. */
export const CRAFT_V = /* glsl */ `#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNor;layout(location=2) in vec2 aUv;layout(location=3) in vec4 aCol;
uniform mat3 uTurn;uniform vec3 uPlace;uniform vec4 uCrop;uniform float uUnit; // its axes and place before the eye; the middle, half size and depth of the piece of the picture it is drawn in
out vec3 vN,vV;out vec2 vUv;out vec4 vCol;out float vMetal;
void main(){vec3 v=uTurn*aPos*uUnit+uPlace;vN=uTurn*aNor.xyz;vV=-v;vUv=aUv;vCol=aCol;vMetal=aNor.w;gl_Position=vec4((v.xy+uCrop.xy*v.z)/uCrop.z,(-v.z+uPlace.z)/uCrop.w*-v.z*.5,-v.z);}`;

export const CRAFT = /* glsl */ `#version 300 es
precision highp float;in vec3 vN,vV;in vec2 vUv;in vec4 vCol;in float vMetal;out vec4 o;
uniform sampler2D uSkin;uniform vec3 uSun,uUp,uLight,uAbove,uBelow,uRim;
void main(){
  vec3 n=normalize(vN),v=normalize(vV),c=vCol.a>.5?vCol.rgb*vCol.rgb:pow(texture(uSkin,vUv).rgb,vec3(2.2)),r=reflect(-v,n);
  float nl=max(dot(n,uSun),0.),f=.05+.45*vMetal+.75*pow(1.-max(dot(n,v),0.),4.),h=max(dot(n,normalize(uSun+v)),0.),e=dot(r,uUp);
  vec3 env=mix(uBelow,uAbove,smoothstep(-.12,.2,e))+uRim*exp(-e*e*40.);
  vec3 col=c*(nl*uLight+mix(uBelow,uAbove,.5+.5*dot(n,uUp)))+f*(env+uLight*(pow(h,90.)*2.2+pow(h,14.)*.12)*step(0.,dot(n,uSun)));
  o=vec4(pow(1.-exp(-col*1.25),vec3(1./2.2)),1.);
}`;

/**
 * The clouds over the place, near ones first: heaps of different size at one height, each marched for itself, so that most of the picture
 * costs nothing. By day the sun lights them and the sky fills their shadow. By night the town does, from below: its light comes up through
 * the thin parts, and what the lamps say of the ground under a cloud (uNight) is what it glows with.
 */
export const CLOUD = /* glsl */ `#version 300 es
precision highp float;precision highp sampler3D;in vec2 p;out vec4 o;
uniform vec3 uFrom,uSun,uSunlight,uSky,uGround,uHaze,uTown;uniform mat3 uCam;uniform vec4 uLens,uAt;uniform vec4 uBall[${PUFFS}];uniform float uSeed[${PUFFS}];uniform int uBalls;uniform float uTime,uFar;uniform sampler3D uNoise;uniform sampler2D uNight;
float dens(vec3 q,vec3 k){
  float r=length(q*vec3(1.,1.,q.z<0.?1.9:1.));if(r>1.5)return 0.;
  vec3 x=q*vec3(.62,.62,.36)+k;float n=texture(uNoise,x+uTime*.002).r,m=texture(uNoise,x*3.1+.37).r;
  return clamp((.92-r+(n-.5)*1.5+(m-.5)*.46)*2.8,0.,1.)*smoothstep(1.5,1.25,r);
}
void main(){
  vec3 ray=normalize(uCam*vec3((p+uLens.zw)*uLens.xy,-1.)),all=vec3(0.);float through=1.,grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uTime*.618));
  for(int c=0;c<uBalls;c++){
    vec3 big=uBall[c].w*vec3(1.,.9,.46),from=(uFrom-uBall[c].xyz)/big,d=ray/big,seed=vec3(uSeed[c],uSeed[c]*1.7,uSeed[c]*.6);float k=length(d);d/=k; // the cloud is a ball in here
    float b=dot(from,d),h=b*b-dot(from,from)+2.25;if(h<0.||-b+sqrt(h)<0.)continue;
    float near=max(-b-sqrt(h),0.),end=-b+sqrt(h),n=c==0?28.:18.,step_=(end-near)/n,t=near+step_*grain;
    vec3 sun=normalize(uSun/big),sum=vec3(0.);float T=1.,phase=.75+1.5*pow(max(dot(ray,uSun),0.),6.),town=0.;
    if(uTown.x>0.)town=pow(max(textureLod(uNight,uAt.zw+vec2(uBall[c].x,-uBall[c].y)/(40030.*uAt.y),1.5).r-.05,0.)*1.12,1.5);
    for(float i=0.;i<n;i++){
      vec3 q=from+d*t;float a=dens(q,seed);
      if(a>.01){float x=1.-exp(-a*step_*13.);vec3 light=mix(uGround,uSky,clamp(.5+q.z*.8,0.,1.));
        if(uSunlight.x>0.){float s=dens(q+sun*.10,seed)*.10+dens(q+sun*.28,seed)*.22+dens(q+sun*.62,seed)*.36;light+=uSunlight*(exp(-s*11.)*phase+.26*exp(-s*2.6))*(1.-.55*exp(-a*3.))*mix(.55,1.05,smoothstep(-.45,.55,q.z+(texture(uNoise,q*.9+seed).r-.4)*.8));}
        if(town>0.){float s=dens(q-vec3(0.,0.,.16),seed)*.16+dens(q-vec3(0.,0.,.5),seed)*.34;light+=uTown*town*(exp(-s*10.)*1.15+.20*exp(-s*2.4))*mix(1.25,.24,smoothstep(-.4,.5,q.z));}
        sum+=T*x*light;T*=1.-x;if(T<.015)break;}
      t+=step_;
    }
    float a=1.-T;if(a<.004)continue;
    all+=through*a*pow(1.-exp(-mix(uHaze,sum/a,exp(-near/k/uFar))*1.25),vec3(1./2.2));through*=T;if(through<.02)break;
  }
  o=vec4(all,1.-through);
}`;

/** The last of the cloud, all round the eye: torn layers that fly past. uVeil: how thick 0..1, how far one has come; uFloor: the light that comes from below. */
export const VEIL = /* glsl */ `#version 300 es
precision highp float;in vec2 p;out vec4 o;uniform vec4 uVeil;uniform vec3 uWhite,uFloor;uniform vec2 uAim;uniform sampler2D uGrain;
void main(){
  vec2 x=(p-uAim)*vec2(uVeil.z,1.);float a=0.,shade=0.,th=mix(1.05,-.35,uVeil.x);
  for(int i=0;i<7;i++){
    float k=float(i),z=fract(k/7.-uVeil.y),w=smoothstep(0.,.16,z)*smoothstep(1.,.5,z);vec2 u=x*(z*.55+.02)+vec2(k*.37,k*.713);
    vec4 g=texture(uGrain,u*.42),f=texture(uGrain,u*1.7+.2);float n=g.x*.62+g.y*.25+f.z*.20-.03,c=w*smoothstep(th,th+.42,n);
    shade=mix(shade,.87+.20*g.w+.10*f.x,c);a=1.-(1.-a)*(1.-c);
  }
  float full=smoothstep(.70,1.,uVeil.x);shade=mix(shade/max(a,.001),1.,full*.82);a=mix(a,1.,full);o=vec4(mix(uWhite,uFloor,smoothstep(.9,-1.,p.y+(shade-1.)*2.))*shade,1.)*a;
}`;

/** A piece of a picture, a rolling figure or the ring, in a box of the screen. */
export const BOX_V = /* glsl */ `#version 300 es
uniform vec4 uBox;out vec2 p;void main(){p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;gl_Position=vec4(uBox.xy+p*uBox.zw,0.,1.);}`;
export const BOX = /* glsl */ `#version 300 es
precision highp float;in vec2 p;out vec4 o;uniform sampler2D uMap;uniform vec4 uKind,uInk,uUv; // kind: 0 picture, 1 figure, 2 word, 3 ring
void main(){
  vec2 u=p*.5+.5;
  if(uKind.x<.5){o=texture(uMap,u)*uInk.a;return;}
  if(uKind.x>2.5){float r=length(p)*uKind.y,w=fwidth(r),ring=clamp(1.-(abs(r-uKind.z)-uKind.w)/w,0.,1.),dot_=clamp(1.-(r-uKind.w*2.)/w,0.,1.),hug=exp(-pow(abs(r-uKind.z)/(uKind.w*3.5),2.))*.45;float a=max(ring,dot_);o=vec4(uInk.rgb*a,max(a,hug*(1.-a)))*uInk.a;return;}
  vec2 m=vec2(0.);
  if(uKind.x<1.5){for(int i=0;i<11;i++)m+=texture(uMap,vec2(u.x,(uKind.y+1.-u.y+(float(i)-5.)*.1*uKind.z)/10.)).rg/11.;m*=mix(1.,smoothstep(0.,.16,u.y)*smoothstep(1.,.84,u.y),uKind.w);}
  else m=texture(uMap,vec2(mix(uUv.x,uUv.z,u.x),mix(uUv.w,uUv.y,u.y))).rg;
  o=vec4(uInk.rgb*m.r,max(m.r,m.g*.62))*uInk.a;
}`;
