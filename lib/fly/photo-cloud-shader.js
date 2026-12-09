import {PHOTO_FIELD_GLSL} from './photo-cloud-field.js';

function once(s,from,to){const p=s.indexOf(from);if(p<0||s.indexOf(from,p+from.length)>=0)throw Error('Photo cloud shader anchor '+from.slice(0,60));return s.slice(0,p)+to+s.slice(p+from.length);}
function replaceFunction(s,fn,withText){const i=s.indexOf(fn);if(i<0)throw Error('Photo cloud function '+fn);const j=s.indexOf('\n}',i);return once(s,s.slice(i,j+2),withText);}

export function photoFieldShader(s){
  s=replaceFunction(s,'float cinemaBank(vec2 x,float h,vec2 cell){','');
  s=replaceFunction(s,'float cinemaDensity(vec3 q,float footprint,float h){',PHOTO_FIELD_GLSL);
  s=once(s,'if(h<=0.||h>=1.)return 0.;','if(h<=(uCinema>.5?-.55:0.)||h>=1.)return 0.;');
  if(s.includes('if(uCinema>.5)return cinemaDensity(q,footprint,h);'))s=once(s,'if(uCinema>.5)return cinemaDensity(q,footprint,h);','if(uCinema>.5)return cinemaDensity(vec3(q.x,(p.y-base)/1024.,q.z),footprint,h);');
  return s;
}

// Beam extinction over measured distances, using the same moving density as
// the view. An expanding midpoint rule concentrates the first sample at a
// nearby surface and collects overlying water over several km at grazing sun.
// One loop body is shared by every quality level to avoid dozens of expanded
// copies of the entire density function on D3D11 and phone compilers.
const OPTICS=`
float photoHG(float mu,float g){float gg=g*g;return .07957747*(1.-gg)/pow(max(1.+gg-2.*g*mu,.002),1.5);}
float photoFineHeight(vec3 uv,float lod){return dot(textureLod(cinemaNoiseVolume,uv,lod).rg,vec2(366.,245.));}
vec3 photoWaterLight(vec3 p,float d,float fp,vec2 column,vec3 outward,float mu){
 photoInterval=0.;
 float n=clamp(lightSamples,2.,4.);
 if(n>2.5&&column.y>30.){
   // The stored surface normal covers the updraft. Orient it by the same
   // filtered water-boundary displacement that determines the visible edge.
   // A minimum 2-texel footprint only contributes resolved cloud folds.
   vec2 q=mod((p.xz*metricScale+phase.xz)/1024.,128.);float y=(p.y-base)/1024.;
   vec3 uv=vec3(3.75*q.x+.875*q.y,4.25*y+.25*q.x,3.75*q.y-.875*q.x)/8.;
   float lod=clamp(log2(max(2.5,fp*.034)),1.32,3.),du=exp2(lod)/64.;
   float centre=photoFineHeight(uv,lod);
   vec3 dg=vec3(photoFineHeight(uv+vec3(du,0.,0.),lod),photoFineHeight(uv+vec3(0.,du,0.),lod),photoFineHeight(uv+vec3(0.,0.,du),lod))-centre;
   vec3 slope=vec3((3.75*dg.x+.25*dg.y-.875*dg.z)*metricScale,4.25*dg.y,(.875*dg.x+3.75*dg.z)*metricScale)/(8192.*du);
   slope*=min(.85,.62/max(.001,length(slope)));
   outward=normalize(outward-slope*(1.-smoothstep(125.,470.,abs(column.x)))*smoothstep(30.,145.,column.y));
 }
 float exitM=clamp((base+thickness-p.y)/max(.075,uCinemaKey.y),160.,4600.);
 float reach=min(exitM,mix(2700.,4450.,1.-smoothstep(.08,.65,uCinemaKey.y)));
 float tau=0.,nearDensity=d,nearDist=1.;
 for(int j=0;j<4;j++){
   if(float(j)>=n)break;
   float t0=float(j)/n,t1=(float(j)+1.)/n;
   float a=reach*t0*t0*t0,b=reach*t1*t1*t1;
   float s=mix(a,b,.47),sampleD=densityAt(p+uCinemaKey*s,max(fp*.48,min(200.,(b-a)*.12)));
   if(j==0){nearDensity=sampleD;nearDist=s;}
   tau+=sampleD*(b-a)*.0027;
 }
 // Single scatter is angular and dies across the solar column. Its forward
 // lobe can survive only on an optically thin fringe. Higher orders sample
 // a smaller optical depth and are more isotropic. There is no added rim.
 float ndl=clamp(dot(outward,uCinemaKey),-1.,1.);
 // On the sheltered side, a wide final cone can skip the first backlit
 // lobe. The oriented distance field bounds its local chord to the nearest
 // surface. Combine that estimate with the sampled column without summing
 // extinction twice, and leave hanging mist on its own optical depth.
 float radius=clamp(190.+.22*max(column.y,0.),190.,510.);
 float depth=clamp(column.x,0.,radius),rad=radius-depth;
 float localChord=max(0.,-rad*ndl+sqrt(max(0.,rad*rad*ndl*ndl+depth*(2.*radius-depth))));
 tau=max(tau,localChord*.0027*d*.82*smoothstep(-35.,90.,column.y));
 float T=exp(-tau),T2=exp(-tau*.32),T3=exp(-tau*.13);
 float phase1=mix(photoHG(mu,-.21),photoHG(mu,.76),.76);
 float sunSide=smoothstep(-.32,.88,ndl),skySide=smoothstep(-.72,.83,outward.y);
 float nearRelief=clamp((d-nearDensity)*85./max(32.,nearDist),-.32,.32);
 vec3 sky=mix(uCinemaCloudLower,uCinemaCloudUpper,.13+.76*skySide)*(.51+.49*skySide);
 float skyChord=max(0.,-rad*outward.y+sqrt(max(0.,rad*rad*outward.y*outward.y+depth*(2.*radius-depth))));
 sky*=mix(.59,1.,exp(-d*skyChord*.0014));
 // Integrating beyond first order returns diffuse solar irradiance from a
 // lit water-cloud wall. Its escape probability depends on the exposed
 // outward surface and the sampled intervening optical depth. Thin edges
 // retain an angular first-order forward lobe with no painted perimeter.
 float higher=(.032+.29*sunSide)*(T2-T)+.034*(T3-T2);
 higher+=.21*sunSide*exp(-.40*tau)*(1.-exp(-d*2.2));
 higher*=1.+.31*nearRelief;
 return sky+uCinemaKeyColor*uCinemaAir.w*(phase1*T+higher);
}`;

export function photoMarchShader(source){
  let s=photoFieldShader(source);
  // The old far deck samples one horizontal shell and therefore projects
  // thin plates against the skyline. The full photographic march takes over
  // the larger tier-specific curved volume; retain cirrus separately.
  const far='if(uCinema>.5)livFarDeck(ray,livTR,metricRay,rayCone,livSceneT,livFarL,livFarA);';
  if(s.includes(far))s=once(s,far,'');
  if(s.includes('void livFarDeck('))s=replaceFunction(s,'void livFarDeck(','');
  if(s.includes('vec3 livFarLight('))s=replaceFunction(s,'vec3 livFarLight(','');
  if(s.includes('float livKeyDepth(vec3 p,float fp){'))s=replaceFunction(s,'float livKeyDepth(vec3 p,float fp){','');
  s=once(s,'void main(){',OPTICS+'\nvoid main(){');
  const bounds='cloudRayBounds(eye,ray,limit,bendCenter,bendK,base,high)';
  s=once(s,bounds,'cloudRayBounds(eye,ray,limit,bendCenter,bendK,base-.55*thickness,high)');
  // Fixed 46 km / 72 intervals can cross a whole cloud wall between
  // samples. Screen-space random offsets then turn the unobserved segment
  // into grain. Walk in physical metres and use the geographic field's
  // clearance to approach the water, then integrate a short local interval.
  s=once(s,' float stride=(b-a)/steps;',` float stride=(b-a)/steps,photoWalk=a,photoLastM=0.,photoEnd=b,photoPrevD=0.,photoPrevT=a;
 vec3 photoPrevL=vec3(0.);float photoLimit=uCinema>.5?steps*(steps>=64.?2.7:1.75):steps;
 photoMapScale=metricScale;`);
  s=once(s,' for(int i=0;i<96;i++){',' for(int i=0;i<200;i++){');
  s=once(s,'if(float(i)>=steps||trans<.015)break;','if(float(i)>=photoLimit||trans<.015)break;');
  s=once(s,'  float t=a+(float(i)+sampleJitter)*stride;',`  float t=a+(float(i)+sampleJitter)*stride;
  if(uCinema>.5){t=photoWalk;if(t>=b)break;}`);
  s=once(s,'footprint=max(stride,t*rayCone);','footprint=uCinema>.5?max(16.,t*rayCone):max(stride,t*rayCone);');
  const first=s.indexOf('  float shadow=0.;'),last=s.indexOf('  float alpha=',first);
  if(first<0||last<0)throw Error('Photo cloud source integration anchors');
  const prev=s.slice(first,last),cinema=prev.indexOf('  if(uCinema>.5){');
  if(cinema<0)throw Error('Photo cloud source lighting branch');
  const fallback=prev.slice(0,cinema).replace('  vec3 color=','  color=');
  const ray=s.includes('vec3 tsTrueRay(vec3 r)')?'tsTrueRay(ray)':'normalize(vec3(ray.x/metricScale,ray.y,ray.z/metricScale))';
  s=once(s,'  float d=densityAt(p,footprint);if(d<.002)continue;',`  photoDirection=${ray};photoInterval=uCinema>.5?clamp(20.+t*metricRay*.0014,20.,76.):0.;
  // Outside the vertical envelope densityAt can return before the field
  // lookup. Its distance to the envelope is then the next safe advance.
  photoFreeM=max(0.,max(base-.55*thickness-p.y,p.y-base-thickness));
  float d=densityAt(p,footprint);
  if(uCinema>.5){
    float distM=t*metricRay;
    float localM=clamp(30.+.0017*distM,30.,88.);
    if(d>.002&&photoColumn.y < -85.)localM=max(localM,115.);
    if(t>=photoEnd-.01)photoEnd=b;
    float travel=clamp(max(localM,photoFreeM*.86),1.,max(1.,(photoEnd-t)*metricRay));
    // A rare skipped thin boundary gets a second, deterministic midpoint
    // before any opacity is accumulated. The ordinary step limit covers it.
    if(d>.018&&photoLastM>max(175.,3.5*localM)){
       photoEnd=t;photoWalk=t-.48*photoLastM/max(.001,metricRay);photoLastM=0.;continue;
    }
    photoWalk=t+travel/max(.001,metricRay);photoLastM=d>.002?0.:travel;
    stride=travel/max(.001,metricRay);
  }
  if(d<.002&&(uCinema<.5||photoPrevD<.002)){photoPrevT=t;photoPrevD=0.;continue;}`);
  s=once(s,prev,`  vec3 color=vec3(0.);
  if(uCinema>.5){if(d>.002){vec2 localColumn=photoColumn;color=photoWaterLight(p,d,footprint,localColumn,photoOuterNormal,dot(${ray},uCinemaKey));}
    float before=photoPrevD;vec3 beforeL=photoPrevL;
    photoPrevD=d;photoPrevL=color;
    color=(beforeL*before+color*d)/max(.0001,before+d);
    d=(before+d)*.5;stride=max(0.,t-photoPrevT);photoPrevT=t;
  }
  else{${fallback}  }
`);
  if(s.includes('vec3 livAir(')){
    s=once(s,'float trans=1.;vec3 light=vec3(0);','float trans=1.,photoMoment=0.;vec3 light=vec3(0);');
    s=once(s,'  light+=trans*alpha*color;', '  photoMoment+=trans*alpha*t*metricRay;\n  light+=trans*alpha*color;');
    const after=s.includes(' light+=trans*livFarL;')?' light+=trans*livFarL;':' gl_FragColor=vec4(light,trans);';
    s=once(s,after,` if(uCinema>.5&&trans<.9999){float opacity=1.-trans;light=livAir(ray,${ray},photoMoment/opacity,light/opacity)*opacity;}\n`+after);
  }
  return s;
}

export function photoCompositeShader(s,marchHasAir){
  s=photoFieldShader(s);
  s=once(s,'if((p.y<base||(uCinema>.5&&uCinemaSun.y>.08&&p.y<base+thickness))&&shadowDir.y>.08&&!loungeInterior',
    'if((p.y<base||(uCinema>.5&&uCinemaSun.y>.035&&p.y<base+thickness))&&shadowDir.y>(uCinema>.5?.035:.08)&&!loungeInterior');
  s=once(s,'if(uCinema>.5&&uCinemaSun.y>.08){','if(uCinema>.5&&uCinemaSun.y>.035){');
  s=once(s,'baySlant=1./max(shadowDir.y,.08);','baySlant=1./max(shadowDir.y,.035);');
  if(marchHasAir)s=once(s,'if(uR25CFlags.y>.5&&c.a<.999){','if(uCinema<.5&&uR25CFlags.y>.5&&c.a<.999){');
  return s;
}

export function photoFilterShader(src){
  let s=once(src,' for(int i=-2;i<=2;i++){',' vec4 centre=texture2D(clouds,vUv);\n for(int i=-1;i<=1;i++){');
  s=once(s,'  float weight=exp(-float(i*i)*.32);',`  vec4 sampleCloud=texture2D(clouds,uv);
  float dy=abs(dot(sampleCloud.rgb-centre.rgb,vec3(.2126,.7152,.0722)));
  float weight=exp(-float(i*i)*1.32-2.4*abs(sampleCloud.a-centre.a)-.9*dy);`);
  return once(s,'sum+=texture2D(clouds,uv)*weight;','sum+=sampleCloud*weight;');
}
