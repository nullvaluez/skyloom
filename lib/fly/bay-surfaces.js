import { BAY_SURFACES } from './fly-constants.js';
import { pinned } from './fly-pins.js';

export const BAY_SURFACES_ON = pinned(BAY_SURFACES, '__flyBaySurfacesOverride').enabled === true;

function once(source, from, to) {
  if (source.split(from).length !== 2) throw Error('BAY_SURFACES: missing or repeated material anchor ' + from);
  return source.replace(from, to);
}

/** Replace the aperture before it is used by glazing, the analytic normal and
 * the distance filter. One building's seed survives streaming and near/far LOD.
 * A dark window is a recess in the worker's cladding, never a painted grid
 * over the lit surface. Night retains the original pitch and opening. */
export function applyBayArchitecture(shader,holders) {
  let s = shader.fragmentShader;
  shader.uniforms.uBayCityLight=holders.uCinemaLight;
  shader.uniforms.uBayCitySky=holders.uCinemaHorizon;
  shader.uniforms.uBayCityFill=holders.uCinemaFill;
  shader.uniforms.uBayCityKey=holders.uCinemaKeyColor;
  s=once(s,'#include <common>',`#include <common>
uniform vec4 uBayCityLight;
uniform vec3 uBayCitySky,uBayCityFill,uBayCityKey;
float bayCityVisibility;
float bayFilteredPulse(float at,float duty,float footprint){
  // Defined after <common>, before the architecture functions below.
  float w=max(.0001,abs(footprint)),p=fract(at),a=p-.5*w,b=p+.5*w;
  float integral=(floor(b)-floor(a))*duty+clamp(fract(b)-.5*(1.-duty),0.,duty)-clamp(fract(a)-.5*(1.-duty),0.,duty);
  return mix(clamp(integral/w,0.,1.),duty,smoothstep(.18,.5,w));
}`);
  s=once(s,'void main() {',`void main() {
bayCityVisibility=1.;
// Derivatives precede the coverage/discard branches. Recover the true sign
// of each extruded wall's U axis even when adjacent rings wind differently.
vec2 bayDu=dFdx(vFacadeMetres),bayDv=dFdy(vFacadeMetres);
vec3 bayTu=-dFdx(vViewPosition)*bayDv.y+dFdy(vViewPosition)*bayDu.y;
bayTu*=sign(bayDu.x*bayDv.y-bayDu.y*bayDv.x)/max(length(bayTu),.00001);`);
  const cell = 'vec2 cell = vFacadeMetres / pitch;';
  s = once(s, cell, `float bayDay = uCinema*(1.-uArchitectureNight);
float bayTower = float(family>=1. && family<=4.);
float bayVariant = fract(seed*.61803399+.19);
// Residential slab edges, deep narrow openings in masonry, larger office panes.
float bayRibbon = float(family==1. || (family==3. && bayVariant<.43));
float bayPier = float(family==2. || (family==3. && bayVariant>.76));
vec2 bayOpening = mix(mix(vec2(.78,.72),vec2(.93,.44),bayRibbon),vec2(.46,.76),bayPier);
opening = mix(opening,bayOpening,bayDay*bayTower);
pitch.x *= mix(1.,mix(mix(1.48,1.96,bayRibbon),1.21,bayPier),bayDay*bayTower);
${cell}`);
  // The evenly scattered 7 m tar/plant rectangles in LOOK_FACADE were
  // printed on top of mapped roof pigment, even on roofs with modeled plant.
  // Retire that synthetic layer. Real parapets, vents and sampled colour stay.
  if (s.includes('float lfRoof=(1.-isWall)*cityFlat;')) {
    s = once(s, 'float lfRRes=(1.-smoothstep(', 'float lfRRes=(1.-bayDay)*(1.-smoothstep(');
  }
  // Bring the existing daylight indirect cut closer to the open sky above a
  // street. Low elevations retain their street-level contact; direct and cast
  // shadows stay on the scene's key. No new source of ambient light.
  const lights = '#include <lights_fragment_end>';
  s = once(s, lights, `${lights}
float baySkyView=mix(.17,.48,smoothstep(2.,95.,vFacadeMetres.y));
reflectedLight.indirectDiffuse*=1.+bayDay*isWall*baySkyView;`);
  // Keep the stone piers solid and the glazing grouped. Each stripe retires
  // to its own area, including on an oblique wall.
  const filter = '// Only first derivatives of continuous coordinates enter the relief transform.';
  s = once(s, filter, `float baySpan=3.+floor(bayVariant*3.);
float baySpine=archStripe(cell.x/baySpan+bayVariant,.064);
float bayService=archStripe(cell.y/(6.+mod(seed,4.))+.5,.045);
paneMask*=1.-bayDay*bayTower*(baySpine*.82+bayService*(1.-baySpine)*.60);
${filter}`);
  // The old daytime elevation layered nearly black punched windows, room
  // hashes and a slab grid over every facade, then darkened whole curtain
  // walls again. Keep the mapped pigment and family but let horizontal
  // balconies, vertical masonry piers and flush office glass read at
  // different scales. The same construction reaches the far ring.
  const skin=s.includes('vec3 wlBase =')?'wlBase':'diffuseColor.rgb';
  const curtain=s.includes('float cityCurtain=')?'cityCurtain':'isGlass';
  const coat=s.includes('vec3 cityTint=')?'cityTint':'vec3(.035,.053,.062)';
  const rough='#include <roughnessmap_fragment>';
  s=once(s,rough,`float bayCurtain=${curtain};
float bayTowerWall=bayTower*isWall*bayDay;
float bayColumn=bayFilteredPulse(cell.x/(4.+3.*bayVariant)+.13*seed,.18+.14*bayPier,width.x/(4.+3.*bayVariant));
float bayFloors=3.+floor(fract(.37*seed)*4.);
float bayHeader=bayFilteredPulse(cell.y/bayFloors+.5,.080,width.y/bayFloors);
float baySlab=bayFilteredPulse(cell.y+.5,mix(.08,.16,bayRibbon),width.y);
float bayFrame=mix(mix(bayColumn*.86,baySlab*.90,bayRibbon),max(.78*bayColumn,.72*bayHeader),bayCurtain);
vec3 baySkin=clamp(${skin},vec3(.025),vec3(.90));
float baySkinY=dot(baySkin,vec3(.2126,.7152,.0722));
vec3 bayOpaque=baySkin*mix(.90,1.16,bayVariant);
// Spandrel/stone stays one material through the depth of a bay. Low-iron
// glass has a dark substrate; its daytime colour also comes from the angular
// environment below. Draw bright trim at the slab and pier scale only.
vec3 bayCladding=mix(bayOpaque,bayOpaque*1.10+vec3(.028,.026,.023),bayFrame);
vec3 bayCoating=mix(vec3(.075,.095,.102),clamp(${coat}*2.1,vec3(.035),vec3(.17)),bayCurtain*.72);
vec3 bayWindow=mix(bayCoating,vec3(baySkinY)*vec3(.86,.94,.99),.26*(1.-bayCurtain));
float bayGlass=mix(paneMask,mix(.92,.78,bayHeader),bayCurtain)*(1.-bayFrame);
diffuseColor.rgb=mix(diffuseColor.rgb,mix(bayCladding,bayWindow,bayGlass),bayTowerWall*.86);
${rough}`);
  // Receivers keep the scene's real CSM term. The material relief projects
  // the depth of a slab/fin along that same physical key. Only the direct
  // lobe is cut by the projected shadow; occluded faces retain sky and
  // ground bounce. Height and reflection direction control that bounce.
  const ao='#include <aomap_fragment>';
  s=once(s,ao,`#if NUM_DIR_LIGHTS > 0
  vec3 bayL=directionalLights[0].direction,bayUp=normalize(viewMatrix[1].xyz);
  float bayNdl=dot(nonPerturbedNormal,bayL),baySunY=dot(bayL,bayUp);
  float bayDaylight=bayDay*smoothstep(-.025,.14,baySunY);
  float bayMass=bayDaylight*bayTower*isWall;
  float baySkyOpen=smoothstep(2.,120.,vFacadeMetres.y);
  float bayFront=smoothstep(.015,.18,bayNdl);
  float bayFace=max(.12,bayNdl);
  float baySlabM=mix(.18,1.10,bayRibbon)*(1.-.79*bayCurtain);
  float bayH=clamp(baySlabM*max(0.,baySunY)/(pitch.y*bayFace),0.,.80);
  float bayDeckShadow=bayFilteredPulse(cell.y+.5+.5*bayH,bayH,width.y)*(1.-baySlab);
  float bayLat=dot(bayL,bayTu);
  float bayW=clamp(mix(.20,.82,bayPier)*abs(bayLat)/(pitch.x*bayFace),0.,.50);
  float bayBladeShadow=bayFilteredPulse(cell.x+.5+.5*sign(bayLat)*bayW,bayW,width.x)*(1.-bayRibbon)*.66;
  float bayRecess=bayFront*max(bayDeckShadow,bayBladeShadow)*(.35+.65*bayGlass);
  reflectedLight.directDiffuse*=1.-.82*bayMass*bayRecess;
  reflectedLight.directSpecular*=1.-.77*bayMass*bayRecess;
  // Overhangs admit less diffuse sky. Next to an actual CSM occluder the
  // indirect sunlight is weaker, but the background dome remains present.
  float bayShelter=max((1.-bayCityVisibility)*smoothstep(.05,.32,bayNdl),bayRecess*.48);
  float bayContact=bayDaylight*bayShelter*mix(.46,.62,isWall);
  reflectedLight.indirectDiffuse*=1.-bayContact;
  reflectedLight.indirectSpecular*=1.-.76*bayContact;
  vec3 bayRef=reflect(-geometryViewDir,nonPerturbedNormal);
  float bayRefY=dot(bayRef,bayUp);
  vec3 bayHorizon=max(uBayCitySky,vec3(.06));
  float baySkyY=dot(bayHorizon,vec3(.2126,.7152,.0722));
  // At low sun the orange horizon occupies a small solid angle. A vertical
  // back wall sees mainly the cool hemisphere. Only a window reflecting
  // the solar direction can return the warm horizon at its full intensity.
  float bayHighSun=smoothstep(.10,.46,baySunY);
  float bayClear=1.-.84*uBayCityLight.w;
  float baySunlit=smoothstep(.015,.44,bayNdl)*bayCityVisibility;
  float bayLateShade=bayMass*(1.-bayHighSun)*bayClear*(1.-baySunlit);
  reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.34,.43,.57),bayLateShade);
  reflectedLight.indirectSpecular*=mix(vec3(1.),vec3(.26,.37,.53),bayLateShade);
  vec3 baySkyLight=mix(uBayCityFill*.13,mix(vec3(baySkyY),bayHorizon,.66),bayHighSun);
  // Approximately diffuse ground can return only the incident irradiance
  // times its albedo. The projected sun term falls with solar elevation.
  vec3 bayWorldLight=.46*baySkyLight+uBayCityKey*vec3(.15,.13,.105)*max(baySunY,0.)*bayClear;
  float bayOpen=1.-.64*bayShelter;
  reflectedLight.indirectDiffuse+=material.diffuseColor*bayMass*bayOpen
    *mix(bayWorldLight*.21,baySkyLight*.31,baySkyOpen);
  vec3 bayMirror=mix(bayWorldLight*.70,baySkyLight,smoothstep(-.32,.31,bayRefY+.13*baySkyOpen));
  float baySolarGlint=smoothstep(.958,.998,dot(bayRef,bayL))*baySunlit*bayClear;
  bayMirror=mix(bayMirror,bayHorizon,baySolarGlint*(1.-bayHighSun));
  float bayFresnel=.032+.16*pow(1.-max(0.,dot(nonPerturbedNormal,geometryViewDir)),5.);
  reflectedLight.indirectSpecular+=bayMirror*bayFresnel*bayMass*bayGlass*bayOpen;
#endif
${ao}`);
  shader.fragmentShader = s;
}
