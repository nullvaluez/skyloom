// Step 2 of the live proof: the reference scene drawn live with three.js (WebGL2), nothing traced here.
//   ?walk=1  walking about; also when the page comes as one file (pack.py). The picture gathers samples while one stands still.
//   light: sun = nested shadow maps with the sun's true size; sky and bounces = baked on the points; gloss = sky picture and one mirror for the panes.
import * as T from 'three';
import { blades } from 'unpack';
const PACK = window.PACKED, Q = new URLSearchParams(location.search), WALK = !!PACK || Q.has('walk'), FRAMES = +(Q.get('n') ?? (WALK ? 128 : 16)), LOOK = Q.get('look') ?? 'full'; let part = 1;
const size = () => [+(Q.get('w') ?? (WALK ? innerWidth * devicePixelRatio : 960)), +(Q.get('h') ?? (WALK ? innerHeight * devicePixelRatio : 540))].map((v) => Math.max(16, Math.round(v * part))); let [W, H] = size();
const info = PACK?.info ?? await (await fetch('/data/scene.json')).json(), bin = PACK ? null : await (await fetch('/data/scene.bin')).arrayBuffer(), skyPx = PACK?.sky ?? new Float32Array(await (await fetch('/data/sky.bin')).arrayBuffer());
const gl = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); gl.setPixelRatio(1); gl.setSize(W, H, !WALK); if (WALK) gl.domElement.style = 'width:100vw;height:100vh'; document.body.prepend(gl.domElement); if (WALK) { window.say?.('Preparing surfaces, light and shadow …\nThe first time this can take a minute.'); await new Promise((r) => setTimeout(r, 30)); } gl.outputColorSpace = T.LinearSRGBColorSpace; gl.toneMapping = T.NoToneMapping; gl.autoClear = false; gl.debug.checkShaderErrors = true;
const cx = gl.getContext(), sunDir = new T.Vector3(...info.sun.dir).normalize(), sunRgb = new T.Vector3(...info.sun.rgb);

// ---- pictures: noise, sky
const N = 64, noise = new T.Data3DTexture(new Uint8Array(N ** 3).map(((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s >>> 24; })(7)), N, N, N); Object.assign(noise, { format: T.RedFormat, type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
const half = new Uint16Array(1024 * 512 * 4); for (let i = 0; i < 1024 * 512; i++) { for (let c = 0; c < 3; c++) half[i * 4 + c] = T.DataUtils.toHalfFloat(Math.min(skyPx[i * 3 + c], 60)); half[i * 4 + 3] = 15360; }
const sky = new T.DataTexture(half, 1024, 512, T.RGBAFormat, T.HalfFloatType); Object.assign(sky, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, wrapS: T.RepeatWrapping, needsUpdate: true });

// ---- the shader of everything
const HEAD = /* glsl */ `precision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DShadow;
uniform sampler3D uNoise;uniform sampler2D uSky,uMirror,uGroundLight,uSunNear,uSunWide;uniform sampler2DShadow uSunNearC,uSunWideC;uniform vec3 uSun,uSunRgb,uEye;uniform mat4 uNearM,uWideM;uniform vec4 uGroundAt,uSunSize;uniform float uTurn;uniform vec2 uRes;uniform float uMode;
float n3(vec3 p){return texture(uNoise,p/${N}.).r;}
// the same kind of clouds as Blender's noise: 0..1 round .5
float fbm(vec3 p,int oct,float rough){float a=1.,s=0.,t=0.;for(int i=0;i<oct;i++){s+=a*(n3(p)-.5);t+=a;a*=rough;p=p*2.03+vec3(17.3,5.1,9.7);}return .5+s/t*.80;}
float fit(float v,float a,float b,float c,float d){return mix(c,d,clamp((v-a)/(b-a),0.,1.));}
vec3 skyAt(vec3 d,float lod){d=normalize(d);vec2 uv=vec2(.5-atan(d.x,-d.y)/6.2831853-.5,.5+asin(clamp(d.z,-1.,1.))/3.14159265);return textureLod(uSky,vec2(atan(d.x,d.y)/6.2831853+.5,uv.y),lod).rgb;}
`;
const VERT = /* glsl */ `${HEAD}
in vec3 position,normal;in vec2 aTone;in vec3 aSky,aBounce;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform mat3 uNormal;out vec3 vP,vN,vSky,vBounce;out vec2 vT;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vT=aTone;vSky=aSky;vBounce=aBounce;gl_Position=projectionMatrix*viewMatrix*w;}`;
const LIGHT = /* glsl */ `
in vec3 vP,vN,vSky,vBounce;in vec2 vT;out vec4 oColor;uniform vec3 uRgb,uRgb2;uniform vec4 uP;uniform vec3 uStops[5];uniform float uAt[5];
vec3 ramp(float v){vec3 c=uStops[0];for(int i=1;i<5;i++)c=mix(c,uStops[i],clamp((v-uAt[i-1])/max(uAt[i]-uAt[i-1],1e-4),0.,1.));return c;}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
const vec2 DISC[12]=vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float sunMap(sampler2D depth,sampler2DShadow cmp,mat4 M,vec3 p,vec3 n,float metres,float deep,float texel){
  vec3 q=(M*vec4(p+n*(texel*mix(1.2,3.,smoothstep(.01,.03,texel)))+uSun*texel*mix(.6,2.,smoothstep(.01,.03,texel)),1.)).xyz;if(any(lessThan(q.xy,vec2(.002)))||any(greaterThan(q.xy,vec2(.998))))return -1.;
  float a=6.2831853*fract(hash(gl_FragCoord.xy)+uTurn);mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  // how far off is what stands in the way: that times the size of the sun is the width of the edge
  // The looks go out from half a texel to the widest edge a thing 25 m away can throw; only what lies inside the sun's own cone counts.
  float big=texel/metres,far=max(.00465*25./metres,big*3.),grow=exp2(log2(far/(.5*big))/8.),e2=fract(hash(gl_FragCoord.yx+7.)+uTurn*1.7),rr=.5*big*exp2(log2(grow)*e2),sum=0.,m=0.;vec2 o=vec2(cos(a),sin(a));const mat2 GOLD=mat2(-.7373688,.6754903,-.6754903,-.7373688);
  for(int i=0;i<8;i++){float over=(q.z-texture(depth,q.xy+o*rr).r)*deep;if(over>.004&&over*.00465/metres+1.5*big>rr){sum+=over;m++;}o=GOLD*o;rr*=grow;}
  float gap=m>0.?sum/m:.3,wide=max(.00465*gap/metres,big*.75),lit=0.;for(int i=0;i<8;i++)lit+=texture(cmp,vec3(q.xy+r*DISC[(i*5+1)%12]*wide,q.z));
  return lit/8.;
}
float sunLit(vec3 p,vec3 n){float s=sunMap(uSunNear,uSunNearC,uNearM,p,n,uSunSize.x,uSunSize.z,uSunSize.x/4096.);if(s<0.)s=sunMap(uSunWide,uSunWideC,uWideM,p,n,uSunSize.y,uSunSize.w,uSunSize.y/4096.);return s<0.?1.:s;}
vec3 bumped(vec3 n,float h,float strength){vec3 dx=dFdx(vP),dy=dFdy(vP);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);vec3 g=sign(det)*(hx*r1+hy*r2);return normalize(mix(n,normalize(abs(det)*n-g),strength));}
float ggx(float nl,float nv,float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.,D=a2/(3.14159*d*d+1e-7),V=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);return D*V;}
vec3 groundLight(vec3 p){if(p.y<-12.8)p.y=-8.;vec2 q=(p.xy-uGroundAt.xy)*uGroundAt.zw;return texture(uGroundLight,clamp(q,.002,.998)).rgb;}
vec3 openLight(vec3 n){float u=n.z*.5+.5;return mix(vec3(.10,.085,.06),vec3(.20,.31,.52),u*u)+vec3(.15,.12,.085)*(1.-abs(n.z));}
vec3 openSky(vec3 n){return skyAt(vec3(n.xy*.8,max(n.z,.05)+.25),7.5)*mix(.55,1.,clamp(n.z*.5+.5,0.,1.));}
`;
// kinds: a colour, a roughness and a height for every surface of ../scene/mats.py, with its own numbers
const KIND = {
  vinyl: `lap=vT.y*.1016;float d=uP.x;c=uRgb*mix(.93,1.05,vT.x)*fit(fbm(p*.7,3,.55),.3,.7,.95,1.05);float s=fbm(p*vec3(9.,9.,.55),4,.6),low=fit(p.z,.1,1.5,1.,0.);c=mix(c,vec3(.17,.155,.125),clamp(low*.45+fit(s,.55,.8,0.,.12),0.,1.)*d);r=fit(fbm(p*3.,3,.55),.3,.7,.36,.52);h=fbm(p*vec3(7.,7.,260.),4,.65)*.0006;hs=.7;f0=.034;`,
  paint: `c=mix(uRgb,vec3(.23,.21,.18),fit(fbm(p*vec3(12.,12.,.8),4,.6),.56,.85,0.,1.)*uP.y*.12);r=fit(fbm(p*5.,3,.55),.3,.7,uP.x-.07,uP.x+.09);h=fbm(p*240.,3,.55)*.00025;hs=.5;f0=.036;`,
  brick: `c=ramp(vT.x)*fit(fbm(p*22.,4,.65),.25,.75,.66,1.3)*fit(fbm(p*260.,2,.55),.3,.7,.82,1.16);c=mix(c,vec3(.52,.47,.42),fit(fbm(p*2.1,5,.7),.56,.78,0.,.55)*fit(fbm(p*60.,3,.55),.35,.65,0.,1.));r=.88;h=fbm(p*170.,5,.7)*.0022;hs=.9;f0=.02;`,
  stone: `c=uRgb*fit(fbm(p*3.5,5,.65),.25,.75,1.-uP.z,1.+uP.z)*fit(fbm(p*uP.x,3,.55),.3,.7,.82,1.15);r=.9;h=fbm(p*uP.x,5,.7)*uP.y;hs=.8;f0=.02;`,
  // the joint lies 6 mm behind bricks 9.5 mm apart: it sees that much less, and the sun reaches only a part of it
  mortar: `joint=.632;c=uRgb*fit(fbm(p*3.5,5,.65),.25,.75,1.-uP.z,1.+uP.z)*fit(fbm(p*uP.x,3,.55),.3,.7,.82,1.15);r=.9;h=fbm(p*uP.x,5,.7)*uP.y;hs=.8;f0=.02;`,
  shingle: `c=ramp(vT.x)*mix(1.,fit(n3(p*620.),.2,.8,.62,1.42),.9)*fit(fbm(p*.55,4,.6),.3,.7,.86,1.12);c=mix(c,vec3(.055,.06,.05),fit(fbm(p*vec3(1.5,.5,.5),4,.6),.56,.8,0.,.3));r=.93;h=n3(p*620.)*.0011;hs=.8;f0=.02;`,
  concrete: `c=uRgb*mix(.88,1.1,vT.x)*fit(fbm(p*1.1,6,.68),.25,.75,.74,1.2)*fit(fbm(p*130.,3,.55),.3,.7,.84,1.12);c=mix(c,vec3(.17,.155,.125),fit(fbm(p*4.6,5,.7),.6,.8,0.,.5));if(uP.x>0.)c=mix(c,vec3(.06,.055,.05),fit(min(abs(p.x-uP.x),abs(p.x-uP.x-2.6)),.15,.8,1.,0.)*fit(fbm(p*2.3,5,.7),.45,.72,0.,.55));r=fit(fbm(p*2.,3,.55),.3,.7,.78,.92);h=(fbm(p*uRgb2,3,.5)*.7+fbm(p*300.,3,.55)*.45)*.0016;hs=.8;f0=.024;`,
  asphalt: `float gr=n3(p*95.);c=ramp(clamp((gr-.15)/.7,0.,1.))*fit(fbm(p*.5,6,.65),.25,.75,.72,1.25);r=.82;h=(n3(p*95.)+.4*n3(p*320.))*.0055;hs=.85;f0=.028;`,
  cedar: `c=ramp(vT.x)*fit(fbm(p*vec3(30.,30.,1.4),4,.65),.3,.7,.66,1.2);r=.86;h=fbm(p*vec3(60.,60.,2.),3,.6)*.0015;hs=.7;f0=.02;`,
  metal: `c=uRgb;r=fit(fbm(p*40.,3,.55),.3,.7,uP.x-.08,uP.x+.14);h=0.;f0=1.;`,
  plain: `c=uRgb;r=uP.x;h=0.;f0=.03;`,
  turf: `c=uRgb*fit(fbm(p*3.5,5,.65),.25,.75,.7,1.3);r=1.;`, // a lawn too far away for blades: no sheen, they would break it
};
const SOLID = (kind, ground) => /* glsl */ `${HEAD}${LIGHT}
void main(){vec3 p=vP,n=normalize(vN),v=normalize(uEye-p),c;float r,h=0.,hs=0.,f0=.04,lap=-1.,joint=0.;if(dot(n,v)<0.)n=-n;vec3 g=n;${KIND[kind]}
  if(uMode>1.5){if(uMode<2.5)c=vec3(.5);h=0.;}if(hs>0.&&uMode<1.5)n=bumped(n,h,hs);
  vec3 around=${ground ? 'groundLight(p)*mix(.55,1.,clamp(g.z,0.,1.))' : 'vSky+vBounce'};if(lap>=0.){float k=lap/sqrt(lap*lap+1.6e-4);around=vSky*k+vBounce*(.45+.55*k);}float seen=clamp(dot(vSky,vec3(.33))/max(dot(openSky(g),vec3(.33)),1e-3),0.,1.);if(dot(around,vec3(1.))<1e-4){around=openLight(g);seen=.7;}${ground ? 'seen=.6;' : ''}around*=(1.-uP.w)*(joint>0.?.66:1.);
  float nl=dot(n,uSun),gl=dot(g,uSun),lit=nl>0.&&gl>-.02?sunLit(p,g):0.,nv=max(dot(n,v),.02);if(joint>0.){float s=joint/max(gl,.05);lit*=.78*clamp(1.-s*uSun.z,0.,1.)+.22*clamp(1.-s*length((uSun-g*gl).xy),0.,1.);}if(uMode>2.5){around=vec3(.25,.28,.33);seen=.6;if(uMode<3.5)lit=step(0.,nl);}vec3 hv=normalize(v+uSun);float nh=max(dot(n,hv),0.),fr=pow(1.-max(dot(v,hv),0.),5.),F=f0+(1.-f0)*fr,env=f0+(max(1.-r,f0)-f0)*pow(1.-nv,5.);
  vec3 dif=${kind === 'metal' ? 'vec3(0.)' : 'c'}*(around+uSunRgb*max(nl,0.)*lit),sp=${kind === 'metal' ? 'c' : 'vec3(1.)'}*(uSunRgb*3.14159*max(nl,0.)*lit*ggx(max(nl,1e-3),nv,nh,max(r*r,.02))*F+mix(vec3(dot(around,vec3(.33)))*.35,skyAt(reflect(-v,n),min(8.,r*9.)),seen*clamp(reflect(-v,n).z*2.+.6,0.,1.))*env);
  oColor=vec4(${kind === 'turf' ? 'dif' : 'dif+sp'},1.);}`;
const BLADES = (ground) => /* glsl */ `${HEAD}${LIGHT}
void main(){vec3 p=vP,v=normalize(uEye-p),n=normalize(cross(dFdx(p),dFdy(p)));if(dot(n,v)<0.)n=-n;vec3 c=ramp(vT.x)*fit(fbm(p*.55,3,.55),.3,.7,.78,1.2);c=mix(c,vec3(.115,.10,.055),fit(vT.y,0.,.45,.75,0.));if(uMode>1.5&&uMode<2.5)c=vec3(.5);
  vec3 t=mix(c,vec3(.42,.5,.06),.35)*uP.y+c*(1.-uP.y);vec3 E=${ground ? 'groundLight(p)*mix(.22,1.,vT.y)' : 'vSky+vBounce'};if(dot(E,vec3(1.))<1e-4)E=openLight(vec3(n.xy,abs(n.z)))*.8;float lit=sunLit(p,vec3(0.)),nl=dot(n,uSun);if(uMode>2.5){E=vec3(.25,.28,.33);if(uMode<3.5)lit=1.;}vec3 h=normalize(v+uSun);
  oColor=vec4(c*(1.-uP.x)*(E+uSunRgb*max(nl,0.)*lit)+t*uP.x*(E*.9+uSunRgb*max(-nl,0.)*lit)+uSunRgb*3.14*lit*max(nl,0.)*ggx(max(nl,1e-3),max(dot(n,v),.05),max(dot(n,h),0.),.23)*(1.-uP.x)*mix(.028,1.,pow(1.-max(dot(v,h),0.),5.)),1.);}`;
const GLASS = /* glsl */ `${HEAD}${LIGHT}
void main(){vec3 p=vP,n=normalize(vN),v=normalize(uEye-p);if(dot(n,v)<0.)n=-n;float w=fbm(p*1.6,2,.4)*.0035;n=bumped(n,w,.35);float F=.0426+.9574*pow(1.-max(dot(n,v),0.),5.);F=min(F*2.*1.85,1.);vec2 q=gl_FragCoord.xy/uRes+(n.xz-normalize(vN).xz*sign(dot(normalize(vN),v)))*vec2(1.6,1.6);
  oColor=vec4((abs(vN.y)>.5?texture(uMirror,vec2(1.-q.x,q.y)).rgb:skyAt(reflect(-v,n),0.))*F,.83*(1.-F));}`;
const LAMP = /* glsl */ `${HEAD}${LIGHT}void main(){oColor=vec4(uRgb*uP.x,1.);}`;
const U = { uNoise: { value: noise }, uSky: { value: sky }, uMirror: { value: null }, uGroundLight: { value: null }, uSunNear: { value: null }, uSunWide: { value: null }, uSunNearC: { value: null }, uSunWideC: { value: null }, uSun: { value: sunDir }, uSunRgb: { value: sunRgb }, uEye: { value: new T.Vector3() }, uNearM: { value: new T.Matrix4() }, uWideM: { value: new T.Matrix4() }, uGroundAt: { value: new T.Vector4(-70, -13, 1 / 160, 1 / 73) }, uSunSize: { value: new T.Vector4() }, uTurn: { value: 0 }, uRes: { value: new T.Vector2(W, H) }, uMode: { value: { full: 0, clay: 2, flat: 3, sun: 4 }[LOOK] ?? 0 } };
const flat = (l) => { const s = [...l]; while (s.length < 5) s.push([1 + s.length * 1e-3, s.at(-1)[1]]); return { uStops: { value: s.map((q) => new T.Vector3(...q[1])) }, uAt: { value: s.map((q) => q[0]) } }; }, one = [[0, [1, 1, 1]]];
const mat = (text, { rgb = [1, 1, 1], rgb2 = [4, 4, 4], p = [0, 0, 0, 0], stops = one, ...more } = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: text, side: T.DoubleSide, uniforms: { ...U, uRgb: { value: new T.Vector3(...rgb) }, uRgb2: { value: new T.Vector3(...rgb2) }, uP: { value: new T.Vector4(...p) }, ...flat(stops) }, ...more });
const REDS = [[0, [.145, .045, .032]], [.35, [.23, .070, .045]], [.62, [.29, .098, .060]], [.85, [.20, .066, .058]], [1, [.36, .165, .10]]], TANS = [[0, [.25, .16, .11]], [.5, [.38, .27, .19]], [1, [.46, .36, .27]]], WOOD = [[0, [.045, .040, .036]], [.4, [.088, .078, .068]], [.75, [.125, .108, .090]], [1, [.17, .145, .12]]], COAL = [[0, [.028, .029, .032]], [.5, [.055, .057, .062]], [1, [.095, .097, .10]]];
const TAR = [[0, [.045, .045, .047]], [.55, [.085, .084, .083]], [.85, [.15, .145, .135]], [1, [.24, .225, .20]]], S = (k, o, g = false) => mat(SOLID(k, g), o), B = (stops, through, g = false) => mat(BLADES(g), { stops, p: [through, .35, 0, 0] });
const vinyl = (rgb) => S('vinyl', { rgb, p: [.55, 0, 0, 0] }), paint = (rgb, r = .38, d = .35) => S('paint', { rgb, p: [r, d, 0, 0] }), plain = (rgb, r = .6) => S('plain', { rgb, p: [r, 0, 0, 0] });
const MATS = {
  siding: vinyl([.170, .225, .262]), sage: vinyl([.27, .32, .235]), butter: vinyl([.62, .53, .34]), white: vinyl([.66, .66, .63]), trim: paint([.74, .73, .70]), sash: paint([.80, .80, .78], .32, .15), blind: paint([.72, .71, .67], .5, .1), curtain: B([[0, [.72, .69, .62]]], .45), room: plain([.50, .44, .36], .9), dark: plain([.055, .042, .034], .5), lamp: mat(LAMP, { rgb: [1, .62, .30], p: [9, 0, 0, 0] }),
  shutter: paint([.018, .021, .026], .42, .2), green: paint([.03, .07, .05]), navy: paint([.015, .03, .07]), door: paint([.20, .018, .016], .24, .1), garage: paint([.73, .72, .69], .40, .3), gutter: paint([.76, .75, .73], .33, .5), metal: S('metal', { rgb: [.62, .60, .56], p: [.3, 0, 0, 0] }), handle: S('metal', { rgb: [.30, .25, .19], p: [.28, 0, 0, 0] }), rubber: plain([.02, .02, .02], .8), black: paint([.012, .012, .013], .35, .1), red: plain([.45, .015, .012], .4), tar: plain([.012, .012, .013], .28),
  brick: S('brick', { stops: REDS }), tan: S('brick', { stops: TANS }), mortar: S('mortar', { rgb: [.40, .37, .325], p: [420, .0012, .25, 0] }), roof: S('shingle', { stops: WOOD }), coal: S('shingle', { stops: COAL }), concrete: S('concrete', { rgb: [.40, .385, .355], rgb2: [4, 210, 4] }), foundation: S('concrete', { rgb: [.34, .33, .31] }), walk: S('concrete', { rgb: [.40, .385, .355], rgb2: [4, 210, 4] }), drive: S('concrete', { rgb: [.43, .415, .385], rgb2: [4, 210, 4], p: [11.4, 0, 0, 0] }), kerb: S('concrete', { rgb: [.37, .36, .335], rgb2: [3, 60, 60] }), road: S('asphalt', { stops: TAR }),
  soil: S('stone', { rgb: [.085, .088, .038], p: [60, .012, .3, .72] }), dirt: S('stone', { rgb: [.075, .062, .045], p: [90, .006, .25, 0] }), clay: S('stone', { rgb: [.33, .125, .062], p: [90, .0008, .25, 0] }), pumpkin: S('stone', { rgb: [.60, .17, .018], p: [14, .0006, .12, 0] }), stalk: S('stone', { rgb: [.12, .10, .045], p: [60, .002, .25, 0] }), coir: S('stone', { rgb: [.13, .085, .045], p: [700, .004, .25, 0] }), mulch: S('stone', { rgb: [.075, .044, .028], p: [60, .002, .5, 0] }, true),
  bark: S('stone', { rgb: [.105, .092, .078], p: [34, .006, .45, 0] }, true), grass: B([[0, [.055, .105, .018]], [.45, [.095, .165, .030]], [.72, [.145, .205, .045]], [.86, [.27, .25, .095]], [1, [.40, .33, .17]]], .38, true), box: B([[0, [.018, .042, .012]], [.6, [.042, .085, .020]], [1, [.095, .145, .035]]], .22), thuja: B([[0, [.020, .045, .018]], [.7, [.05, .088, .030]], [1, [.11, .13, .045]]], .2), straw: B([[0, [.23, .17, .085]], [.6, [.42, .33, .18]], [1, [.55, .46, .29]]], .4), mums: B([[0, [.52, .20, .012]], [.6, [.72, .37, .025]], [1, [.80, .55, .08]]], .3),
  fall2: B([[0, [.13, .15, .018]], [.4, [.36, .30, .030]], [.75, [.58, .40, .045]], [1, [.28, .19, .07]]], .45, true), needles: B([[0, [.010, .024, .014]], [.6, [.028, .055, .028]], [1, [.075, .11, .05]]], .15, true), cedar: S('cedar', { stops: [[0, [.105, .080, .060]], [.5, [.170, .132, .098]], [1, [.245, .205, .165]]] }), bag: plain([.10, .16, .26], .30),
  fall: B([[0, [.30, .055, .015]], [.35, [.50, .16, .02]], [.7, [.62, .33, .035]], [1, [.36, .22, .07]]], .45, true), dead: B([[0, [.20, .055, .018]], [.3, [.36, .13, .025]], [.6, [.50, .27, .05]], [1, [.27, .16, .07]]], .3, true),
  glass: mat(GLASS, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendEquation: T.AddEquation }),
};

// ---- the scene
const scene = new T.Scene(), geo = {}, missing = new Set(); let triangles = 0; scene.matrixWorldAutoUpdate = false;
const cut = (A, [o, n]) => new A(bin, o, n), arrays = PACK?.arrays ?? Object.fromEntries(Object.entries(info.meshes).map(([k, m]) => [k, { pos: cut(Float32Array, m.pos), nor: cut(Int8Array, m.nor), tone: cut(Uint8Array, m.tone), tri: cut(Uint32Array, m.tri), ...(m.sky && { sky: cut(Uint16Array, m.sky), bounce: cut(Uint16Array, m.bounce) }) }]));
const buffers = new Map(), buffer = (a, n, C = T.BufferAttribute) => { if (!buffers.has(a)) buffers.set(a, new C(a, n, n === 4)); return buffers.get(a); };
for (const [k, a] of Object.entries(arrays)) { const g = geo[k] = new T.BufferGeometry(); g.setAttribute('position', buffer(a.pos, 3)); g.setAttribute('normal', buffer(a.nor, 4)); g.setAttribute('aTone', buffer(a.tone, 4)); if (a.sky) { g.setAttribute('aSky', buffer(a.sky, 3, T.Float16BufferAttribute)); g.setAttribute('aBounce', buffer(a.bounce, 3, T.Float16BufferAttribute)); } g.setIndex(buffer(a.tri, 1)); }
// the lawn in cells, so that what lies behind the eye is not drawn
function cells(k) { let from = 0; return arrays[k].cells.map((n) => { const g = new T.BufferGeometry(), P = arrays[k].pos, I = arrays[k].tri, box = new T.Box3(), v = new T.Vector3(); for (const a of ['position', 'normal', 'aTone']) g.setAttribute(a, geo[k].getAttribute(a)); g.setIndex(geo[k].index); g.setDrawRange(from, n); for (let i = from; i < from + n; i += 15) { const q = I[i] * 3; box.expandByPoint(v.set(P[q], P[q + 1], P[q + 2])); } g.boundingSphere = box.expandByScalar(.3).getBoundingSphere(new T.Sphere()); from += n; return g; }); }
const bare = {}, own = new Set(), without = (k) => bare[k] ??= (() => { const g = new T.BufferGeometry(); for (const a of ['position', 'normal', 'aTone']) g.setAttribute(a, geo[k].getAttribute(a)); g.setIndex(geo[k].index); return g; })();
for (const p of info.places) { const second = own.has(p.mesh); own.add(p.mesh); const m = MATS[p.mat]; if (!m) { missing.add(p.mat); continue; } for (const g of arrays[p.mesh].cells ? cells(p.mesh) : [second && arrays[p.mesh].sky ? without(p.mesh) : geo[p.mesh]]) { const o = new T.Mesh(g, m); o.matrixAutoUpdate = false; o.matrix.fromArray(p.at); o.matrixWorld.copy(o.matrix); o.name = p.mesh; o.userData.own = p.mesh.startsWith('hero-') && !p.at[12] && !p.at[13]; o.renderOrder = p.mat === 'glass' ? 10 : 0; scene.add(o); } triangles += geo[p.mesh].index.count / 3; }

// ---- the sun's two maps
const depthMat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, vertexShader: 'in vec3 position;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}', fragmentShader: 'precision lowp float;out vec4 o;void main(){o=vec4(1.);}' });
function sunView(mid, width, deep) {
  const cam = new T.OrthographicCamera(-width / 2, width / 2, width / 2, -width / 2, 0, deep); cam.up.set(0, 0, 1); cam.position.copy(mid).addScaledVector(sunDir, deep * .6); cam.lookAt(mid); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const make = (compare) => { const d = new T.DepthTexture(4096, 4096, T.FloatType); d.minFilter = d.magFilter = compare ? T.LinearFilter : T.NearestFilter; if (compare) d.compareFunction = T.LessEqualCompare; return new T.WebGLRenderTarget(4096, 4096, { depthTexture: d, depthBuffer: true }); };
  const M = new T.Matrix4().makeScale(.5, .5, .5).setPosition(.5, .5, .5).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); const t = [make(false), make(true)];
  scene.overrideMaterial = depthMat; const glassOff = scene.children.filter((o) => o.material === MATS.glass); glassOff.forEach((o) => { o.visible = false; }); for (const q of t) { gl.setRenderTarget(q); gl.clear(true, true, false); gl.render(scene, cam); } glassOff.forEach((o) => { o.visible = true; }); scene.overrideMaterial = null; return { t, M };
}
const near = sunView(new T.Vector3(7, -6, 1), 30, 90), wide = sunView(new T.Vector3(6, -8, 2), 130, 260);
U.uSunNear.value = near.t[0].depthTexture; U.uSunNearC.value = near.t[1].depthTexture; U.uSunWide.value = wide.t[0].depthTexture; U.uSunWideC.value = wide.t[1].depthTexture; U.uNearM.value.copy(near.M); U.uWideM.value.copy(wide.M); U.uSunSize.value.set(30, 130, 90, 260);

// ---- light on the ground seen from above, for blades and leaves
const top = new T.OrthographicCamera(-80, 80, 36.5, -36.5, 0, 100); top.position.set(10, 23.5, 50); top.up.set(0, 1, 0); top.lookAt(10, 23.5, 0); top.updateMatrixWorld(); const lightMap = new T.WebGLRenderTarget(2048, 1024, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }), soil = scene.children.find((o) => o.name === 'soil');
{ const s2 = new T.Scene(), o = new T.Mesh(soil.geometry, new T.RawShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, vertexShader: 'in vec3 position,aSky,aBounce;uniform mat4 viewMatrix,projectionMatrix;out vec3 v;void main(){v=aSky+aBounce;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float;in vec3 v;out vec4 o;void main(){o=vec4(v,1.);}' })); o.frustumCulled = false; s2.add(o); gl.setRenderTarget(lightMap); gl.clear(); gl.render(s2, top); U.uGroundLight.value = lightMap.texture; }

// ---- only for walking about: lawns as far as one can see and a wood on the horizon. They take the light of our lawn and throw no shadow
if (WALK) {
  const rnd = ((a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(7), DRIVES = [[10.05, 15.25], [-22.75, -17.55], [35.55, 40.75], [-36.95, -31.75]], [Y, Z] = info.profile;
  const height = (y) => { if (y < -21.35) return -.36 + (-21.35 - y) * .00285; let i = 0; while (i < Y.length - 2 && y > Y[i + 1]) i++; return Z[i] + (Z[i + 1] - Z[i]) * (y - Y[i]) / (Y[i + 1] - Y[i]); };
  const bare = (x, y) => (y > -21.4 && y < -12.9) || (y > -10.8 && y < -9.1) || (y > -13 && y < -2 && DRIVES.some(([a, b]) => x > a - .5 && x < b + .5)), P = [], K = [[], [], [], [], []];
  for (const [x0, x1, y0, y1, many, wide] of [[-60, 80, -27, -21.45, 150, .024], [-60, 80, -38, -27, 70, .038], [-60, 80, -59, -38, 26, .066], [-60, -26, -12.8, 7, 80, .032], [34, 72, -12.8, 7, 80, .032]]) for (let i = (x1 - x0) * (y1 - y0) * many; i > 0; i--) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0); if (bare(x, y)) continue; const patch = .5 + .5 * Math.sin(x * 1.1 + Math.sin(y * 1.3) * 1.4) * Math.sin(y * .9 + Math.sin(x * .7) * 1.7), dry = rnd() < .04 + .16 * patch * patch;
    P.push(x, y, height(y) - .012); K[0].push((.056 + rnd() * .026) / .25 * 255); K[1].push(32 * Math.log2(wide * (.75 + rnd() * .5) / .001)); K[2].push((.15 + rnd() * .6) / 1.2 * 255); K[3].push(rnd() * 256); K[4].push(255 * (dry ? .84 + rnd() * .16 : (rnd() + rnd() + rnd()) / 3 * .82 + .1 * (patch - .5))); }
  let k = 0; const a = blades({ blades: P.length / 3, cells: [] }, () => P, () => Uint8Array.from(K[k++])), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(a.nor, 4, true)); g.setAttribute('aTone', new T.BufferAttribute(a.tone, 4, true)); g.setIndex(new T.BufferAttribute(a.tri, 1)); triangles += a.tri.length / 3;
  const ring = new T.CylinderGeometry(92, 92, 26, 128, 1, true).rotateX(Math.PI / 2).translate(8, -8, 7), wood = mat(`${HEAD}${LIGHT}void main(){vec2 d=normalize(vP.xy-vec2(8.,-8.));float a=atan(d.y,d.x)*92.;
  float top=8.5+15.*(fbm(vec3(a*.09,2.,1.),3,.55)-.5)+6.*(fbm(vec3(a*.55,vP.z*.2,7.),3,.6)-.5),air=fbm(vec3(a*3.1,vP.z*3.1,5.),4,.75);if(vP.z>top-5.*max(air-.34,0.))discard;
  float s=smoothstep(.34,.66,fbm(vec3(a*.42,vP.z*.42,2.),4,.65));vec3 n=normalize(vec3(-d+.9*vec2(fbm(vec3(a*.5,vP.z*.5,11.),3,.6)-.5,s-.5),.35)),c=ramp(clamp(fit(fbm(vec3(a*.085,vP.z*.05,9.),3,.5),.3,.7,0.,1.)+.35*(air-.5),0.,1.));
  oColor=vec4(mix(c*(vec3(.15,.26,.48)*(.35+.65*s)+uSunRgb*(.06+.62*max(dot(n,uSun),0.))*s),skyAt(vec3(d,.04),2.),.10),1.);}`, { stops: [[0, [.030, .042, .018]], [.35, [.070, .068, .028]], [.62, [.165, .088, .026]], [1, [.115, .098, .078]]] });
  MATS.turf = S('turf', { rgb: [.036, .058, .015], p: [0, 0, 0, .3] }); for (const o of scene.children) if (o.name === 'far lawn') o.material = MATS.turf;
  for (const [q, m, name] of [[g, MATS.grass, 'grass'], [ring, wood, 'wood']]) { const o = new T.Mesh(q, m); o.matrixAutoUpdate = false; o.name = name; o.renderOrder = name === 'wood' ? 5 : 0; scene.add(o); }
}

// ---- camera, mirror, picture
const cam = new T.PerspectiveCamera(2 * Math.atan((36 / W * H) / 2 / +(Q.get('lens') ?? info.lens)) * 180 / Math.PI, W / H, .05, 500); cam.up.set(0, 0, 1); const nums = (k, d) => (Q.get(k)?.split(',').map(Number) ?? d); cam.position.set(...nums('eye', info.eye)); cam.lookAt(...nums('aim', info.aim)); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const P0 = cam.projectionMatrix.clone();
const float = (o = {}) => new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o }), depth = () => { const d = new T.DepthTexture(W, H, T.FloatType); return d; }, main = float({ depthTexture: depth() }), mirror = float({ depthTexture: depth() }), sum = [float({ type: T.FloatType }), float({ type: T.FloatType })];
const full = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = (text, uniforms) => { const m = new T.Mesh(full, new T.RawShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: 'in vec3 position;out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position,1.);}', fragmentShader: text })); m.frustumCulled = false; const s = new T.Scene(); s.add(m); return { s, u: uniforms }; }, flatCam = new T.Camera();
const back = quad(`${HEAD}in vec2 vU;out vec4 o;uniform mat4 uInv;void main(){vec4 a=uInv*vec4(vU*2.-1.,1.,1.);o=vec4(skyAt(a.xyz/a.w-uEye,0.),1.);}`, { ...U, uInv: { value: new T.Matrix4() } });
const add = quad('precision highp float;in vec2 vU;out vec4 o;uniform sampler2D a,b;uniform float k;void main(){vec3 c=min(texture(a,vU).rgb,vec3(40.));if(any(isnan(c)))c=vec3(0.);o=vec4(mix(texture(b,vU).rgb,c,k),1.);}', { a: { value: null }, b: { value: null }, k: { value: 1 } });
// Blender's own last step (AgX, medium high contrast), from a table: see tone.py
const TONE = 48, tone = new T.Data3DTexture(new Float32Array(TONE ** 3 * 4), TONE, TONE, TONE); { const t = PACK?.tone ?? new Float32Array(await (await fetch('/data/tone.bin')).arrayBuffer()); for (let i = 0; i < TONE ** 3; i++) for (let k = 0; k < 3; k++) tone.image.data[i * 4 + k] = t[i * 3 + k]; }
Object.assign(tone, { format: T.RGBAFormat, type: T.FloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true }); cx.getExtension('OES_texture_float_linear');
const show = quad(/* glsl */ `precision highp float;precision highp sampler3D;in vec2 vU;out vec4 o;uniform sampler2D a;uniform sampler3D uTone;
void main(){vec3 c=min(max(texture(a,vU).rgb,0.),64.);o=vec4(texture(uTone,((log2(c+.002)-log2(.002))/(log2(64.002)-log2(.002))*47.+.5)/48.).rgb,1.);}`, { a: { value: null }, uTone: { value: tone } });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
let moving = false;
function world(c, target, mirrored, plain = c.projectionMatrix) { gl.setRenderTarget(target); gl.setClearColor(0, 1); gl.clear(true, true, false); U.uEye.value.setFromMatrixPosition(c.matrixWorld); back.u.uInv.value.copy(plain).multiply(c.matrixWorldInverse).invert(); gl.render(back.s, flatCam); const g = scene.children.filter((o) => { o.frustumCulled = !mirrored; return mirrored && (o.material === MATS.glass || o.userData.own || (moving && o.name === 'grass')); }); g.forEach((o) => { o.visible = false; }); gl.render(scene, c); g.forEach((o) => { o.visible = true; }); }
const MIRROR_Y = -.72, eye2 = new T.PerspectiveCamera(), plain2 = new T.Matrix4(), cutAt = new T.Plane(), q4 = new T.Vector4(), c4 = new T.Vector4(); eye2.matrixAutoUpdate = false;
// the eye stands behind the wall: nothing between it and the panes may be drawn, so the near plane is laid on the mirror (Lengyel)
function layNear(c) { cutAt.setFromNormalAndCoplanarPoint(new T.Vector3(0, -1, 0), new T.Vector3(0, MIRROR_Y, 0)).applyMatrix4(c.matrixWorldInverse); c4.set(cutAt.normal.x, cutAt.normal.y, cutAt.normal.z, cutAt.constant); const e = c.projectionMatrix.elements; q4.set((Math.sign(c4.x) + e[8]) / e[0], (Math.sign(c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c4.multiplyScalar(2 / c4.dot(q4)); e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1; e[14] = c4.w; }
window.bench = { triangles, missing: [...missing], frames: 0, ms: [], calls: 0 };
window.step = () => {
  const i = window.bench.frames, t0 = performance.now(); if (i >= FRAMES) return true;
  const jx = (halton(i + 1, 2) - .5) * 2 / W, jy = (halton(i + 1, 3) - .5) * 2 / H; cam.projectionMatrix.copy(P0); cam.projectionMatrix.elements[8] += jx; cam.projectionMatrix.elements[9] += jy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); U.uTurn.value = (i * .61803) % 1;
  // the panes' mirror: the eye behind the wall, turned round so that triangles keep their sense
  const mm = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * MIRROR_Y, 0), flip = new T.Matrix4().makeScale(-1, 1, 1); eye2.matrixWorld.copy(mm).multiply(cam.matrixWorld).multiply(flip); eye2.matrixWorldInverse.copy(eye2.matrixWorld).invert(); eye2.projectionMatrix.copy(cam.projectionMatrix); eye2.projectionMatrix.elements[8] *= -1; plain2.copy(eye2.projectionMatrix); layNear(eye2); eye2.projectionMatrixInverse.copy(eye2.projectionMatrix).invert(); eye2.matrixWorldAutoUpdate = false;
  if (i % 4 === 0) { U.uMirror.value = null; world(eye2, mirror, true, plain2); U.uMirror.value = mirror.texture; }
  world(cam, main, false); window.bench.calls = gl.info.render.calls; add.u.a.value = main.texture; add.u.b.value = sum[i & 1].texture; add.u.k.value = 1 / (i + 1); gl.setRenderTarget(sum[(i + 1) & 1]); gl.render(add.s, flatCam); show.u.a.value = sum[(i + 1) & 1].texture; gl.setRenderTarget(null); gl.render(show.s, flatCam); cx.finish(); const px = new Uint8Array(4); cx.readPixels(0, 0, 1, 1, cx.RGBA, cx.UNSIGNED_BYTE, px);
  window.bench.frames++; window.bench.ms.push(Math.round(performance.now() - t0)); return window.bench.frames >= FRAMES;
};
// ---- walking about
if (WALK) {
  const [Y, Z] = info.profile, S = PACK?.stand, b = window.bench, hud = document.getElementById('hud'), held = new Set(), d = cam.getWorldDirection(new T.Vector3()), EYE = 1.65;
  const slope = (y) => { let i = 0; while (i < Y.length - 2 && y > Y[i + 1]) i++; return Z[i] + (Z[i + 1] - Z[i]) * Math.min(1, Math.max(0, (y - Y[i]) / (Y[i + 1] - Y[i]))); };
  const at = (i, j) => S.floor[Math.min(S.nx - 1, Math.max(0, i)) * S.ny + Math.min(S.ny - 1, Math.max(0, j))] / 1000;
  const ground = (x, y) => { if (!S) return slope(y); const u = (x - S.x) / S.cell - .5, v = (y - S.y) / S.cell - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
  const free = (x, y) => { if (!S) return true; const i = Math.floor((x - S.x) / S.cell), j = Math.floor((y - S.y) / S.cell); return i >= 0 && j >= 0 && i < S.nx && j < S.ny && !S.wall[i * S.ny + j] && Math.abs(ground(x, y) - ground(cam.position.x, cam.position.y)) < .27; };
  let yaw = Math.atan2(d.x, d.y), pitch = Math.asin(d.z), up = Q.has('eye') ? cam.position.z - ground(cam.position.x, cam.position.y) : EYE, last = performance.now(), cost = 16, turned = true, tries = 1;
  const fit = () => { [W, H] = size(); gl.setSize(W, H, false); for (const t of [main, mirror, ...sum]) t.setSize(W, H); U.uRes.value.set(W, H); cam.aspect = W / H; cam.fov = Q.has('lens') ? 2 * Math.atan(18 / cam.aspect / +Q.get('lens')) * 180 / Math.PI : T.MathUtils.clamp(50 - (cam.aspect - 1.78) * 4.5, 42, 58); cam.updateProjectionMatrix(); P0.copy(cam.projectionMatrix); turned = true; };
  fit(); addEventListener('resize', fit); cam.position.z = ground(cam.position.x, cam.position.y) + up;
  const START = 'Street test\nOne invented house, drawn live in your browser. Nothing of it is in the game yet.\n\nClick to start. Look with the mouse, walk with W A S D, Shift to hurry, Q and E lower and higher.\nEsc lets the mouse go. R: two thirds of the resolution. H: hide the line below.\nStand still for a moment: then the picture gets its full quality.';
  window.say?.(START); addEventListener('click', () => { window.say?.(''); gl.domElement.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat) { part = part === 1 ? 2 / 3 : 1; fit(); } if (e.code === 'KeyH' && !e.repeat) hud.hidden = !hud.hidden; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); held.add(e.code); }); addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());
  addEventListener('mousemove', (e) => { if (!document.pointerLockElement && !(e.buttons & 1)) return; yaw += e.movementX * .0018; pitch = Math.min(1.3, Math.max(-1.3, pitch - e.movementY * .0018)); turned = true; });
  const loop = (t) => {
    const dt = Math.min(.1, Math.max(0, t - last) / 1000), on = (a, c, e, g) => (held.has(a) || held.has(e)) - (held.has(c) || held.has(g)), f = on('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'), s = on('KeyD', 'KeyA', 'ArrowRight', 'ArrowLeft'), h = on('KeyE', 'KeyQ'), go = (held.has('ShiftLeft') ? 3 : 1.4) * dt / (Math.hypot(f, s) || 1), P = cam.position; last = t;
    const x = P.x + (Math.sin(yaw) * f + Math.cos(yaw) * s) * go, y = P.y + (Math.cos(yaw) * f - Math.sin(yaw) * s) * go; if (f || s) { if (free(x, y)) { P.x = x; P.y = y; } else if (free(x, P.y)) P.x = x; else if (free(P.x, y)) P.y = y; } up = Math.min(2.4, Math.max(.25, up + h * dt));
    const want = ground(P.x, P.y) + up, off = want - P.z; P.z = Math.abs(off) < .0005 ? want : P.z + off * (1 - Math.exp(-dt * 11)); moving = !!(f || s || h || turned || Math.abs(off) > .0005); turned = false; if (moving) b.frames = 0;
    cam.lookAt(P.x + Math.sin(yaw) * Math.cos(pitch), P.y + Math.cos(yaw) * Math.cos(pitch), P.z + Math.sin(pitch)); cam.updateMatrixWorld();
    // as many samples as the card has time for, while walking too
    const t0 = performance.now(); let n = 0, done = b.frames >= FRAMES; while (!done && (!n || performance.now() - t0 + cost < 12)) { const a = performance.now(); done = window.step(); cost += (performance.now() - a - cost) * .15; n++; } if (moving) tries = n; if (b.ms.length > 600) b.ms.splice(0, 300);
    hud.textContent = `${cost.toFixed(1)} ms a picture at ${W} x ${H} · ${tries} while walking · ${b.frames} of ${FRAMES} standing · x ${P.x.toFixed(1)} y ${P.y.toFixed(1)}, looking ${Math.round((yaw * 180 / Math.PI % 360 + 360) % 360)}°`; requestAnimationFrame(loop);
  };
  b.body = () => ({ x: cam.position.x, y: cam.position.y, z: cam.position.z, ground: ground(cam.position.x, cam.position.y), yaw });
  await gl.compileAsync(scene, cam); requestAnimationFrame(loop);
}
window.ready = true;
