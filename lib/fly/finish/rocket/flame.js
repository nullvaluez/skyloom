import { AdditiveBlending, BackSide, CylinderGeometry, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';

/** The fire: a white-hot core under the liquid engines with its diamonds, a sheet of gold round it, and the two solids, which burn whiter than anything else in the sky. It has its own light; space as the smoke's. */
const VERT = /* glsl */ `
uniform vec3 uBase,uAt,uDown;uniform vec4 uShape;uniform float uK;varying vec3 vP;
void main(){vec3 d=uDown,u=normalize(cross(d,vec3(.13,.02,.99))),v=cross(d,u);float s=(.5-position.y)*uShape.w,r=uShape.y*(1.+s/uShape.x*uShape.z);
vP=uAt+d*s+(u*position.x+v*position.z)*r;gl_Position=projectionMatrix*viewMatrix*vec4(uBase+vP*vec3(uK,1.,uK),1.);}`;
const FRAG = /* glsl */ `
precision highp float;precision highp sampler3D;
uniform sampler3D uNoise;uniform vec3 uEyeAt,uAt,uDown,uSide;uniform vec4 uShape,uFlame,uClock;varying vec3 vP;
// uShape: how long, how wide what holds it is, how it widens; uFlame: gain, thin air 0..1, solids 0..1, liquid 0..1; uClock: seconds, throat m, solids apart m
float line(float s,float r,float w,float k){return exp(-pow(r/w,k));}
vec3 fire(vec3 p){
  vec3 q=p-uAt;float s=dot(q,uDown),L=uShape.x;if(s<0.||s>uShape.w)return vec3(0.);vec3 o=q-uDown*s;float r=length(o),x=s/L,thin=uFlame.y,T=uClock.x;
  float n=texture(uNoise,vec3(o.x,s*.32-T*62.,o.z)*.03+.1).r,m=texture(uNoise,vec3(o.xz,s*.4-T*120.).xzy*.085).g,lick=(n-.45)*1.3+(m-.5)*.7;
  vec3 c=vec3(0.);float d0=uClock.y;
  // The liquid core: narrow at the engines, a waist, and then it opens; more so the thinner the air.
  float w=d0*(.55+.35*thin+s/(38.-20.*thin)*(.55+thin)),f=w*(1.+lick*smoothstep(4.,50.,s)*1.1);
  float body=exp(-pow(r/max(f,.3),2.6)),far=1.-smoothstep(.18,1.,x+lick*.22);
  vec3 hue=mix(vec3(1.,.80,.50),vec3(1.,.42,.12),smoothstep(.04,.55,x+.25*r/max(f,.3)));
  c+=hue*body*far*uFlame.w*(5.5*exp(-s/34.)+.9)*(1.-.55*thin*smoothstep(20.,80.,s));
  float D=d0*(1.9+2.6*thin),k=fract(s/D+.0)*D,cone=exp(-pow(abs(k-D*.5)/(D*.17),2.))*exp(-pow(r/(d0*.30*(1.2-abs(k-D*.5)/D)),2.))*exp(-s/(D*3.4));
  c+=vec3(1.,.86,.66)*cone*9.*uFlame.w;
  // The solids: opaque, whiter, longer, ragged.
  if(uFlame.z>0.)for(int i=0;i<2;i++){float e=i==0?1.:-1.;vec3 a=o-uSide*e*uClock.z*(1.+.012*s);float ra=length(a),wa=d0*(.36+.2*thin+s/52.),fa=wa*(1.+lick*smoothstep(2.,30.,s)*1.25);
    float b=exp(-pow(ra/max(fa,.3),3.)),g=1.-smoothstep(.3,.95,x*1.15+lick*.3);c+=mix(vec3(1.,.91,.70),vec3(1.,.58,.2),smoothstep(.14,.8,x+.2*ra/max(fa,.3)))*b*g*uFlame.z*(15.*exp(-s/44.)+2.6);}
  return c;
}
void main(){
  vec3 rd=normalize(vP-uEyeAt),q=uEyeAt-uAt;float L=uShape.x,a=dot(rd,uDown),b=dot(q,uDown);vec3 dp=rd-uDown*a,qp=q-uDown*b;
  // What of the ray lies in the cone that holds it.
  float g=uShape.y*uShape.z/L,R0=uShape.y,A=dot(dp,dp)-g*g*a*a,B=dot(dp,qp)-g*a*(R0+g*b),C=dot(qp,qp)-(R0+g*b)*(R0+g*b),D=B*B-A*C;if(D<=0.||A<=0.)discard;D=sqrt(D);
  float t0=max((-B-D)/A,0.),t1=(-B+D)/A,h0=(0.-b)/a,h1=(uShape.w-b)/a;t0=max(t0,min(h0,h1));t1=min(t1,max(h0,h1));if(t1<=t0)discard;
  float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),n=26.,dt=(t1-t0)/n;vec3 c=vec3(0.);
  for(float i=0.;i<n;i++)c+=fire(uEyeAt+rd*(t0+(i+r)*dt));
  gl_FragColor=vec4(c*dt*uFlame.x/uClock.y,1.);
}`;
export class Flame {
  constructor(noise) {
    this.u = { uNoise: { value: noise }, uBase: { value: new Vector3() }, uAt: { value: new Vector3() }, uDown: { value: new Vector3(0, -1, 0) }, uSide: { value: new Vector3(1, 0, 0) }, uEyeAt: { value: new Vector3() }, uShape: { value: new Vector4(120, 12, 2, 0) }, uFlame: { value: new Vector4(1, 0, 1, 1) }, uClock: { value: new Vector4(0, 5, 4.2, 0) }, uK: { value: 1 } };
    this.mesh = new Mesh(new CylinderGeometry(1, 1, 1, 20, 6), new ShaderMaterial({ name: 'rocket-flame', uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: BackSide, transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  /** at: the engines' plane, m from the pad; down: which way they blow; thin: 1 - air density; long: metres. */
  set({ t, at, down, side, thin, solids, liquid, gain, long, cut = 1e4, throat = 4.6 }) {
    const u = this.u, on = Math.max(solids, liquid) > 0; this.mesh.visible = on; if (!on) return;
    u.uAt.value.copy(at); u.uDown.value.copy(down); u.uSide.value.copy(side); u.uShape.value.set(long, throat * 2.1, 2.6 + 6 * thin, Math.min(long, Math.max(8, cut))); u.uFlame.value.set(gain, thin, solids, liquid); u.uClock.value.set(t % 97, throat, 4.3, 0);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
