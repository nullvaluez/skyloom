import { EARTH, SKY } from './fall-earth.js';
import { SKY_WAY } from './way.js';
import { FIELD } from './way-deck.js';

/**
 * The Earth of a jump: the one of the fall (fall-earth.js), and what a long way over it shows besides. The photographs of both ends and of the middle lie over each
 * other; round the pole, where yesterday's winter had no light for a photograph, clouds are drawn; over the dark half they lie in the light of the moon; and round the
 * magnetic pole stands the northern light, in its oval, as every night. The fall's own shader stays as it is: it stands in the HTML of every page.
 */
const swap = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`the Earth of the way: ${String(from).slice(0, 60)}`); return text.replace(from, () => to); };
const YESTERDAY = `vec4 yesterday(vec2 d,float want,float glare){
  vec4 a=sky(0,d);for(int i=1;i<${SKY_WAY.length};i++){float z=uDay[i].w,w=z<4.5?1.:smoothstep(z-.8,z,want);if(w<=0.)continue;vec4 e=sky(i,d);float k=e.a*w,all=k+a.a*(1.-k);a=vec4(mix(a.rgb,e.rgb,k/max(all,1e-4)),all);}
  return a;
}`;
const NIGHT = /* glsl */ `
uniform vec3 uAlong;uniform vec2 uDeck;${FIELD}
uniform vec4 uMag; // the magnetic pole as the place has it, and whether it can be seen
// Weather as it turns round the pole: q is the Earth laid flat from there.
float swirl(vec2 q,float px){float l=log2(max(px*256.,1e-6));vec2 a=textureLod(uGrain,q*1.3,max(l+.4,0.)).xy-.5,b=textureLod(uGrain,q*2.9+a*.42,max(l+1.5,0.)).zw-.5;return textureLod(uGrain,q*3.3+b*.34+a*.62,max(l+1.7,0.)).x*.62+textureLod(uGrain,q*10.+a*1.1+b*.8,max(l+3.3,0.)).y*.38;}
// The northern light: curtains a hundred to three hundred kilometres high over an oval round the magnetic pole, green below, red above.
vec3 aurora(vec3 d,float b,float c,float limb,vec3 pole){
  vec3 e=uEye+vec3(0.,0.,1.),x=normalize(cross(uMag.xyz,pole)),y=cross(uMag.xyz,x),sum=vec3(0.);
  for(int i=0;i<9;i++){float h=.0150+.0042*float(i),r=1.+h,k=b*b-c+h*(2.+h);if(k<=0.)continue;k=sqrt(k);
    for(int far=0;far<2;far++){float t=far==0?(c-h*(2.+h))/(-b+k):-b+k;if(t<=0.||(far==1&&limb>0.))continue;
      vec3 q=(e+d*t)/r;float m=dot(q,uMag.xyz),night=smoothstep(.02,-.20,dot(q,uSun));if(m<.55||night<=0.)continue;
      float w=acos(clamp(m,-1.,1.)),az=atan(dot(q,y),dot(q,x))/6.2831853,fold=textureLod(uGrain,vec2(az*3.,uTone.w*.0011),0.).y-.5,fine=textureLod(uGrain,vec2(az*41.+fold*2.2,.31+uTone.w*.0023),0.).x,o=w-(.375+.065*smoothstep(.1,-.6,dot(q,uSun)))-fold*.10;
      float band=exp(-pow(o/.0105,2.))+.42*exp(-pow((o-.047-.05*fold)/.0085,2.))+.05*exp(-pow(o/.05,2.));
      float up=exp(-max(h-.0165,0.)/.0092),slant=min(1./max(abs(dot(q,d)),.10),7.);
      sum+=mix(vec3(.08,1.,.40),vec3(.72,.16,.42),smoothstep(.022,.046,h))*band*up*(.25+1.5*smoothstep(.38,.72,fine))*night*slant;}
  }
  return sum*.030;
}
`;
let text = swap(EARTH, /vec4 yesterday\(vec2 d,float want,float glare\)\{[\s\S]*?\n\}/, YESTERDAY);
text = swap(text, `uDay[${SKY.length}]`, `uDay[${SKY_WAY.length}]`);
text = swap(text, 'int i=want>5.6?3:2;', 'int i=sky(2,dw).a>.5?2:sky(4,dw).a>.5?4:3;');
text = swap(text, 'void main(){\n', `${NIGHT}void main(){\n`);
text = swap(text, '    land*=uTop.z;', `    float bare=(1.-smoothstep(.15,.34,noon))*smoothstep(-.2,.3,s);
    if(bare>0.){float ds=t*uPx,g=(uv.x-.5)*TAU;vec2 q=vec2(cos(g),sin(g))*lat/(1.+s);float w=swirl(q,sqrt(ds*min(ds/view,ds*8.))*.6),v=smoothstep(.47,.64,w)*bare*.86;land=mix(land,vec3(.52,.56,.62)*(.72+.6*w),v);cloud=max(cloud,v);direct=mix(direct,smoothstep(-.03,.10,up)*(.40+.60*up),v);}
    land*=uTop.z;`);
text = swap(text, '*town*mix(2.3,1.55,uTone.z))*(1.-.75*cloud);', '*town*mix(2.3,1.55,uTone.z))*(1.-.75*cloud)+dark*cloud*vec3(.020,.028,.047)*(1.+5.*relief)*smoothstep(.02,.5,dot(land,L)+.3);');
text = swap(text, '  col*=uTone.x;', '  if(uMag.w>0.)col+=aurora(d,b,c,limb,vec3(0.,uAt.y,uAt.x))*uMag.w;\n  col*=uTone.x;');
text = swap(text, 'pow(nh,18.)*.045', 'pow(nh,22.)*.016'); // no fog of light on the sea of a day this bright
text = swap(text, 'land=mix(land,c_,k);cloud=a*k;', 'c_=mix(vec3(dot(c_,L)),c_,1.38-.38*a);land=mix(land,c_,k);cloud=a*k;'); // the colours land has under clear winter air
// The clouds over the place throw their shadows; the air over the edge is as bright as one remembers it.
text = swap(text, /    if\(uSeason\.w>0\.\)\{float dim=[^\n]*/, '    if(uDeck.x>0.){vec2 g=P.xy*6371.+uSun.xy/max(uSun.z,.24)*2.6;surf*=1.-.62*uDeck.x*smoothstep(-.02,.2,up)*field(vec2(dot(g,uAlong.yz)+uAlong.x,dot(g,vec2(uAlong.z,-uAlong.y))),uDeck.y,max(log2(max(t*uPx*6371./38.*256.,1.)),0.)).x;}');
text = swap(text, '*glow+blue*upper)*day*(1.+3.*fwd)', '*glow+blue*upper)*day*(1.4+3.*fwd)');
export const EARTH_WAY = text;
