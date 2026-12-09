import {trueScaleOn} from './true-scale.js';

function once(s,from,to){if(s.split(from).length!==2)throw Error('PHOTO_SURFACES missing material anchor '+from);return s.replace(from,to);}
// The sharp aperture is integrated along each UV axis. A complete floor/bay
// in one pixel converges to its actual material coverage, including at a bank.
const helpers=`
float photoBand(float x,float fill,float dx){
  dx=max(.0001,abs(dx));float a=x-dx*.5,b=x+dx*.5;
  float aI=floor(a)*fill+clamp(fract(a)-.5*(1.-fill),0.,fill);
  float bI=floor(b)*fill+clamp(fract(b)-.5*(1.-fill),0.,fill);
  // At oblique incidence a separable rectangular sample still undersamples
  // the diagonal cut through the pane. Converge to its true area.
  return mix(clamp((bI-aI)/dx,0.,1.),fill,smoothstep(.31,.92,dx));
}
float photoNoise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);p=floor(p);
  return mix(mix(archHash(p),archHash(p+vec2(1,0)),f.x),mix(archHash(p+vec2(0,1)),archHash(p+1.),f.x),f.y);
}
float photoHorizon(vec4 h,vec2 d){
  d/=max(abs(d.x)+abs(d.y),.0001);return dot(h,vec4(max(d.x,0.),max(d.y,0.),max(-d.x,0.),max(-d.y,0.)));
}
`;
export function applyPhotoArchitecture(shader,holders,distant){
  const uv='vPhotoSurface',fs=shader.fragmentShader;
  shader.uniforms.uPhotoGroundSky=holders.uPskyGround??holders.uCinemaCloudLower;
  shader.vertexShader=once(shader.vertexShader,'#include <common>',`#include <common>\nvarying vec4 ${uv};${distant?'':'\nattribute vec4 aPhotoContext;'}`);
  shader.vertexShader=once(shader.vertexShader,'#include <begin_vertex>',`#include <begin_vertex>\n${uv}=${distant?'vec4(0.)':'aPhotoContext'};`);
  let s=once(fs,'void main() {',`${helpers}
void main() {
// Take continuous derivatives before either ownership/coverage discard.
vec2 photoDx=dFdx(vFacadeMetres),photoDy=dFdy(vFacadeMetres);
vec3 photoTu=-dFdx(vViewPosition)*photoDy.y+dFdy(vViewPosition)*photoDx.y;
photoTu*=sign(photoDx.x*photoDy.y-photoDx.y*photoDy.x)/max(length(photoTu),.00001);
vec2 photoDim=vPhotoSurface.zw*vPhotoSurface.zw*640.;
float photoBox=float(min(photoDim.x,photoDim.y)>.5);
vec2 photoRoofUV=mix(vArchitectureRoof*uCinematicMetres,vPhotoSurface.xy*photoDim,photoBox);
vec2 photoRoofFw=abs(dFdx(photoRoofUV))+abs(dFdy(photoRoofUV));`);
  s=once(s,'#include <common>',`#include <common>\nvarying vec4 ${uv};uniform vec3 uPhotoGroundSky;`);
  const skin=s.includes('vec3 wlBase =')?'wlBase':'diffuseColor.rgb',curtain=s.includes('float cityCurtain=')?'cityCurtain':'isGlass';
  // The new dielectric replaces the daylight coated-glass gain and the
  // previous independent ambient source. Leave twilight/neon/legacy alone.
  if(s.includes('float cityGlassMask='))s=once(s,'float cityGlassMask=cityCurtain','float cityGlassMask=(1.-uCinema*(1.-uArchitectureNight))*cityCurtain');
  if(s.includes('float bayMass=bayDaylight*bayTower*isWall;')){
    s=once(s,'float bayMass=bayDaylight*bayTower*isWall;','float bayMass=0.;');
    s=once(s,'reflectedLight.indirectDiffuse*=1.+bayDay*isWall*baySkyView;','// Local sky visibility is integrated by the photographic material.');
  }
  if(s.includes('reflectedLight.directSpecular+=lfG;'))s=once(s,'reflectedLight.directSpecular+=lfG;','reflectedLight.directSpecular+=lfG*(1.-uCinema*(1.-uArchitectureNight));');
  const pre='#include <normal_fragment_begin>';
  s=once(s,pre,`
float photoDay=uCinema*(1.-uArchitectureNight),photoWall=photoDay*isWall;
float photoVariant=fract(seed*.75487767+.1363),photoCurtain=${curtain};
float photoHouse=float(family==0.||family==6.),photoApt=float(family==1.),photoMasonry=float(family==2.);
// Building scale, material and real floor height are independent. Offices
// have continuous panes with opaque spandrels, apartments have deep recessed
// bays, masonry has single punched openings with solid piers.
float photoCommercial=float(family==3.||family==7.);
float photoRibbon=(1.-photoCurtain)*max(photoCommercial*step(.27,photoVariant),photoApt*step(.43,photoVariant));
float photoFloor=mix(3.02,3.88,max(photoCurtain,photoCommercial))*mix(.94,1.09,photoVariant);
float photoBay=mix(3.3+1.4*photoVariant,mix(2.1,3.2,photoVariant),photoMasonry);
photoBay=mix(photoBay,5.4+2.2*fract(seed*.328),photoRibbon);
photoBay=mix(photoBay,1.43+.54*photoVariant,photoCurtain);
vec2 photoPitch=vec2(photoBay,photoFloor),photoCell=vFacadeMetres/photoPitch;
vec2 photoFw=(abs(photoDx)+abs(photoDy))/photoPitch;
float photoResolve=1.-smoothstep(.14,.84,max(photoFw.x,photoFw.y));
float photoSpan=3.+floor(5.*photoVariant);
float photoCore=photoBand(photoCell.x/(photoSpan+2.)+.17*seed,.10+.09*photoMasonry+.07*photoApt,photoFw.x/(photoSpan+2.));
vec2 photoOpening=mix(vec2(.71+.11*photoVariant,.66),vec2(.46+.13*photoVariant,.71),photoMasonry);
photoOpening=mix(photoOpening,vec2(.978,.68+.12*photoVariant),photoRibbon);
photoOpening=mix(photoOpening,vec2(.966,.77+.13*photoVariant),photoCurtain);
photoOpening=mix(photoOpening,vec2(.54,.49),photoHouse);
float photoBandFloor=photoBand(photoCell.y+.5,photoOpening.y,photoFw.y);
float photoBayOpen=photoBand(photoCell.x,photoOpening.x,photoFw.x);
float photoPane=photoBayOpen*photoBandFloor*(1.-photoCore*(.84-.74*photoCurtain));
photoPane*=isWall*step(.5,vFacadeMetres.y)*float(family!=5.);
vec3 photoPig=max(${skin},vec3(.016));
// Some residential bays and office rooms have a lowered shade. Room returns
// are recessed behind the glass. The direction of the eye changes how much
// ceiling and side reveal are visible through the very same aperture.
float photoModule=archHash(vec2(floor(photoCell.x*(.45+.25*photoVariant)+.14*seed)+seed,floor(photoCell.y)));
float photoDrop=clamp((photoModule-.22)*1.45,0.,1.);
float photoBlindArea=mix(.41,1.-smoothstep(photoDrop-.045,photoDrop+.045,fract(photoCell.y+.5)),photoResolve);
vec3 photoN=normalize(vNormal),photoEye=normalize(vViewPosition),photoUp=normalize(viewMatrix[1].xyz);
float photoInc=max(.18,abs(dot(photoEye,photoN)));
vec2 photoLook=vec2(dot(photoEye,photoTu),dot(photoEye,photoUp))/photoInc;
float photoRecessM=mix(mix(.30,.98,photoApt)*mix(.85,1.15,photoVariant),.055,photoCurtain);
vec2 photoRoomCell=photoCell-photoLook*photoRecessM/photoPitch;
float photoThrough=photoBand(photoRoomCell.x,photoOpening.x,photoFw.x)*photoBand(photoRoomCell.y+.5,photoOpening.y,photoFw.y);
float photoRoom=mix(.74,photoThrough,photoResolve);
vec3 photoWallPig=clamp(photoPig,vec3(.025),vec3(.82));
// Two layers of glass see real rooms: a blind, side/rear returns or a dark
// opening. Insulated spandrels have a coloured opaque backing behind the
// same outer lite. They are not a grid of brightly painted masonry.
float photoSpandrel=photoCurtain+(.32+.33*photoVariant)*photoCommercial*photoRibbon;
vec3 photoPaneTint=mix(vec3(.82,.90,.93),vec3(.78,.87,.86),photoVariant);
vec3 photoBack=photoPaneTint*mix(vec3(.095,.105,.103),photoWallPig,.23+.12*photoVariant);
vec3 photoFrame=mix(photoWallPig,photoBack,clamp(photoSpandrel*(1.-photoCore*.73),0.,1.));
vec3 photoReveal=photoWallPig*(.43+.10*photoVariant);
vec3 photoInterior=mix(vec3(.045,.055,.059),mix(vec3(.32,.31,.27),photoWallPig,.25),photoBlindArea)*photoPaneTint;
vec3 photoWallBase=mix(photoFrame,mix(photoReveal,photoInterior,photoRoom),photoPane);
diffuseColor.rgb=mix(diffuseColor.rgb,photoWallBase,photoWall);
float photoCover=clamp(max(photoPane,photoSpandrel*(1.-photoCore*.73)),0.,1.);
roughnessFactor=mix(roughnessFactor,mix(.70+.13*photoVariant,.10+.09*photoVariant+.07*(1.-photoResolve),photoCover),photoWall);
metalnessFactor=mix(metalnessFactor,0.,photoWall);
// A known flat roof keeps its sampled/inferred material pigment. Weathering
// follows its actual oriented footprint. Membrane seams and standing metal
// laps have a physical width and frequency and integrate out at distance.
float photoRoof=photoDay*(1.-isWall)*smoothstep(.94,.99,abs(dot(photoN,photoUp)));
if(photoRoof>.001){
vec2 photoEdgeM=min(vPhotoSurface.xy,1.-vPhotoSurface.xy)*photoDim;
float photoEdge=photoBox*(1.-smoothstep(.05,1.25,min(photoEdgeM.x,photoEdgeM.y)));
float photoRoofY=dot(photoPig,vec3(.2126,.7152,.0722));
float photoMetal=float(family==5.)*smoothstep(.19,.55,photoRoofY);
float photoSeamPitch=mix(1.85,.61,photoMetal);
float photoSeam=photoBand(photoRoofUV.y/photoSeamPitch+.117*seed,mix(.028,.049,photoMetal),photoRoofFw.y/photoSeamPitch);
float photoDirt=.54*photoNoise(photoRoofUV*.076+seed)+.46*photoNoise(photoRoofUV*.29+seed*.37);
// Membrane rolls age differently. Broad replacement runs and a flashed
// perimeter can still resolve where a centimetre-wide lap cannot.
float photoPatch=photoBand(photoRoofUV.x/(9.+7.*photoVariant)+photoVariant,.29,photoRoofFw.x/(9.+7.*photoVariant))
 * photoBand(photoRoofUV.y/(12.+10.*photoVariant)+.265*seed,.57,photoRoofFw.y/(12.+10.*photoVariant));
vec3 photoRoofPig=clamp(photoPig,vec3(.026),vec3(.78))*(.62+.46*photoDirt-.19*photoEdge-.16*photoSeam+.12*photoPatch);
diffuseColor.rgb=mix(diffuseColor.rgb,photoRoofPig,photoRoof*.94);
roughnessFactor=mix(roughnessFactor,mix(.78+.12*photoDirt,.44+.11*photoDirt,photoMetal),photoRoof);
}
${pre}`);
  // The preceding legacy relief is parameterized on a different window
  // spacing. Use the new pane coordinates, flat wall normal and small real
  // pane bowing. Resolved mullions are already accounted for in coverage.
  const finishNormal='if(abs(archDet)>1.e-8)normal=normalize(abs(archDet)*normal-sign(archDet)*(dot(facadeSlope,facadeDx)*archRx+dot(facadeSlope,facadeDy)*archRy));';
  s=once(s,finishNormal,`${finishNormal}
vec2 photoBow=sin(6.2831853*photoCell)*(.002+.002*photoVariant)*photoCover*photoResolve;
normal=normalize(mix(normal,normalize(nonPerturbedNormal+photoTu*photoBow.x+photoUp*photoBow.y),photoWall));`);
  const begin='#include <lights_fragment_begin>';
  s=once(s,begin,`// Multiple air/glass interfaces in an insulating glass unit. Coatings
// reduce the two-to-four uncoated interface normal-incidence reflectance.
material.specularColorBlended=mix(material.specularColorBlended,vec3(.073+.033*photoCurtain),photoWall*photoCover);\n${begin}`);
  const cv=trueScaleOn()?'tsTrueNormalByInverseViewMatrix':'transformDirectionByInverseViewMatrix';
  const end='#include <lights_fragment_end>';
  s=once(s,end,`vec3 photoWn=${cv}(nonPerturbedNormal,viewMatrix);
float photoFaceH=photoHorizon(vPhotoSurface,photoWn.xz)*isWall;
// Projected visible sky on a vertical facade. Integrating cosine over a
// blocked elevation interval gives 2/pi*(h + sin(h)*cos(h)).
float photoHv=clamp(photoFaceH,0.,.995);
float photoBlocked=.63661977*(asin(photoHv)+photoHv*sqrt(1.-photoHv*photoHv));
#if defined(RE_IndirectSpecular) && defined(USE_ENVMAP)
 vec3 photoR=${cv}(reflect(-geometryViewDir,geometryNormal),viewMatrix);
 float photoHr=photoHorizon(vPhotoSurface,photoR.xz);
 float photoHide=1.-smoothstep(photoHr-.12,photoHr+.12,photoR.y);
 // The lower environment is the shared diffuse ground radiance. The upper
 // part stays the live roughness-filtered sky environment already in radiance.
 radiance=mix(radiance,uPhotoGroundSky,photoWall*photoCover*photoHide);
#endif
${end}`);
  const ao='#include <aomap_fragment>';
  s=once(s,ao,`
// An inset bay admits sunlight only through the real front aperture. This
// mask multiplies Three's current direct lobes, including their actual CSM.
#if NUM_DIR_LIGHTS > 0
 vec3 photoL=directionalLights[0].direction;float photoNL=dot(nonPerturbedNormal,photoL);
 vec2 photoSunOffset=vec2(dot(photoL,photoTu),dot(photoL,photoUp))*photoRecessM/(photoPitch*max(.15,photoNL));
 float photoAdmission=photoBand(photoCell.x+photoSunOffset.x,photoOpening.x,photoFw.x)*photoBand(photoCell.y+.5+photoSunOffset.y,photoOpening.y,photoFw.y);
 float photoSelf=photoWall*photoPane*smoothstep(.01,.16,photoNL)*(1.-photoAdmission)*(.72+.26*photoApt)*photoResolve;
 reflectedLight.directDiffuse*=1.-photoSelf;
 // Flush outer curtain glass and opaque glass spandrels reflect before the
 // sunlight reaches the rear room reveals. A recessed balcony pane does not.
 reflectedLight.directSpecular*=1.-photoSelf*(1.-photoCurtain);
#endif
// Occlude only diffuse sky. Some sky remains after obstruction via the
// ground and nearby walls; do not darken the physical key or the glint.
reflectedLight.indirectDiffuse*=1.-photoWall*photoBlocked*.76;
${ao}`);
  shader.fragmentShader=s;
}
