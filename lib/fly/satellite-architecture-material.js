import { DoubleSide, MeshStandardMaterial, Vector4 } from 'three';
import { immersiveOn } from './immersive';
import { BUILDING_PROFILES, ARCHITECTURE_UV_PERIOD } from './building-profiles';
import { applyBendAnchorSat, applyBendAnchorSatSkyline } from './toy-world/world-bend';
import { nearGroundOn } from './near-ground';
import { applyNightGroundReceiver } from './night-ground';
import { BUILDING_EMISSION_GLSL, HDR_WINDOW_GAIN, CITY_LAMP_GLSL } from './night-lighting-policy';
import { CITY_NIGHT_ON, CITY_NIGHT_KEY } from './city-night.js';
import { applyDaylightSurface } from './daylight-depth';
import { stylizedEarthOn, STYLIZED_EARTH } from './stylized-earth';
import { CINEMATIC_MATERIAL_UNIFORMS, CINEMATIC_MATERIAL_GLSL } from './cinematic-materials';
import { applyPainterlySurface } from './painterly-flight';
import { WORLD_ART_UNIFORMS, WORLD_ART_DECL } from './world-art-direction';
import { CINEMA_UNIFORMS, cinemaEnvironment } from './cinema-frame';
import { cinemaOn } from './cinema-policy';
import { CINEMA_PIGMENT_GLSL } from './cinema-art';
import { CITY_FACADES_ON, CITY_FACADES_KEY, applyCityFacades } from './city-facades';
import { BUILDING_REALISM_ON, BUILDING_REALISM_KEY, applyArchitecturalRealism } from './architectural-realism';
import { FACADE_FILTER_GLSL } from './facade-filtering';
import { DISTANCE_SOFTEN_ON, DISTANCE_SOFTEN_START, DISTANCE_SOFTEN_END } from './distance-soften';
// SHIP PASS CITY (CT-5, NIGHT_RHYTHM): window occupancy + twilight, one uniform.
import { NIGHT_RHYTHM_ON, NIGHT_RHYTHM_KEY, applyNightRhythm } from './night-rhythm';
// LOOK PASS C (LOOK_FACADE): material and night-window edits, anchored after the passes above.
import { LOOK_FACADE_ON, LOOK_FACADE_KEY, applyLookFacade } from './look-facade';
// WORLD PASS D (WORLD_LOOK): the worker colour as the albedo authority, latched per page load.
import { worldPassOn, worldPassConfig } from './world-pass';
import { applyWorldFacadeLighting } from './world-facade-lighting';
import { CITY_CHARACTER_ON, FLIGHT_CLARITY_ON, FLIGHT_RELIEF_ON, sceneryDepth } from './world-clarity';
import { applyFacadeShadowFootprint, applyFlightFacadeRelief } from './flight-facade-relief';
import { BAY_SURFACES_ON, applyBayArchitecture } from './bay-surfaces';
import { PHOTO_SURFACES_ON } from './photo-flags';
import { applyDistrictLight } from './district-light';
import { applyPhotoArchitecture } from './photo-architecture';
import { applyScenicMaterial } from './scenic-light.js';
import { hdrGuardSurface } from './hdr-guard.js';
import { horizonFillConfig } from './horizon-fill.js';
import { SCENIC_LIGHT_ON, NEIGHBORHOODS_ON } from './scenic-flags.js';
import { applyBayRoofShadows } from './bay-roof-shadow';
import { applyWildCity } from './wild/city.js';
import { WILD_CITY_ON } from './wild-earth.js';
import { FINISH_CITY_ON } from './finish-line.js';
import { createCityMaterial } from './finish/city/material.js';

/**
 * WORLD PASS D (LOOK): which colour terms the worker owns for this page load,
 * or null (flag off, or below desktop High / Ultra: the program is then
 * byte-identical). Read once per material from the latched reader, never per
 * frame, so a governor step can never recolour a city.
 *   roof: the roof albedo is the vertex colour (the photo read, its block
 *         median or the typology palette), not the shader's hash palette.
 *   wall: the wall albedo is the vertex colour (tag material, region palette).
 */
export function worldLookShader() {
  let on = false;
  try {
    on = worldPassOn('look');
  } catch {
    on = false;
  }
  if (!on) return null;
  const roof = worldPassOn('look', 'roofPhoto') || worldPassOn('look', 'authority');
  const wall = worldPassOn('look', 'authority') && worldPassOn('look', 'walls');
  if (!roof && !wall) return null;
  const cfg = worldPassConfig('look').shader ?? {};
  return { roof, wall, roofPatchKeep: Number.isFinite(cfg.roofPatchKeep) ? cfg.roofPatchKeep : 0.5 };
}

const wlf = (x) => Number(x).toFixed(4);
/** Replace exactly one occurrence of `from`; a miss or a repeat throws. */
function wlOnce(src, from, to) {
  const at = src.indexOf(from);
  if (at < 0 || src.indexOf(from, at + from.length) >= 0) throw new Error(`WORLD_LOOK: shader anchor ${at < 0 ? 'missing' : 'repeated'}: ${from.slice(0, 70)}`);
  return src.slice(0, at) + to + src.slice(at + from.length);
}

/**
 * WORLD PASS D: anchored edits, applied after every other facade pass. The
 * vertex colour is captured before any pass touches it; where the city
 * palette used to REPLACE the albedo by day, the worker's colour stands in.
 * Lighting, windows, floor bands, joints and weathering still modulate it.
 */
export function applyWorldLook(shader, look) {
  let s = shader.fragmentShader;
  // The worker says a wall's material. The near ring: in the wall vertices'
  // style byte (2 curtain glass, 3 opaque; look-roofs.js encodeWallModes),
  // restored to the 0 / 1 wall flag here, before any pass reads isWall. The far
  // mass: in its red channel (+4 glass, +8 opaque; colour.js lookWallMode),
  // removed before anything else reads diffuseColor. Round 3: the near byte is
  // `material + 4 x (gain code + 1)`; the gain (0.5 to 8, log-spaced over 62
  // steps; colour.js nightGainCode) scales the wall to the old palette's value
  // at night only (uArchitectureNight), so the night city keeps its value and
  // the day look is untouched.
  const decode = look.wall
    ? '\nfloat wlZ=isWall;\nisWall=min(isWall,1.);\nfloat wlZm=wlZ-4.*floor(wlZ*.25);\nfloat wlMode=wlZm>2.5?2.:wlZm>1.5?1.:0.;\nfloat wlNight=wlZ>3.5?exp2(-1.+4.*(floor(wlZ*.25)-1.)/62.):1.;\nfloat wlModeR=wlBase.r>7.5?2.:wlBase.r>3.5?1.:0.;\nwlBase.r-=wlModeR>1.5?8.:wlModeR>.5?4.:0.;\nwlMode=max(wlMode,wlModeR);\ndiffuseColor.rgb=wlBase*mix(1.,wlNight,uArchitectureNight);'
    : '';
  s = wlOnce(s, 'float isWall = style.z;', `float isWall = style.z;\nvec3 wlBase = diffuseColor.rgb; // WORLD_LOOK: the worker colour, before any pass${decode}`);
  if (look.wall) {
    // The governor can lower the live shader tier while the World Pass tiles
    // stay resident. Keep the cheap base aperture correct on those tiers:
    // foreshortened bays must not erase still-resolved storeys (or emit window
    // light across their opaque bands). High's LOOK_FACADE treatment remains
    // unchanged, including its authored distance fade. No extra samples.
    const anchor = '// Only first derivatives of continuous coordinates enter the relief transform.';
    s = wlOnce(s, anchor, `// WORLD_LOOK: preserve resolved facade axes on lower tiers.
${LOOK_FACADE_ON ? 'if(uLookFacade<.5){' : ''}
float wlMinX=archMinify(width.x),wlMinY=archMinify(width.y);${DISTANCE_SOFTEN_ON ? '\nwlMinX=max(wlMinX,architectureDistanceMix);wlMinY=max(wlMinY,architectureDistanceMix);' : ''}
paneMask=mix(pane.x,opening.x,wlMinX)*mix(pane.y,opening.y,wlMinY)*isWall*step(.5,vFacadeMetres.y);
${LOOK_FACADE_ON ? '}' : ''}
// WORLD_LOOK: end facade filter.
${anchor}`);
  }
  if (s.includes('cityRoof=mix(cityRoof,cityShell,citySide);')) {
    if (look.roof) s = wlOnce(s, 'cityRoof=mix(cityRoof,cityShell,citySide);', 'cityRoof=wlBase; // WORLD_LOOK: roof albedo from the worker (photo / block / palette)\ncityRoof=mix(cityRoof,cityShell,citySide);');
    if (look.wall) {
      // Walls: the worker's material is the albedo; a tagged wall also says
      // curtain glass or not, an untagged one keeps the shader's choice.
      const at = s.indexOf('cityWall*=mix(');
      const end = s.indexOf(';', at) + 1;
      if (at < 0 || s.indexOf('cityWall*=mix(', end) >= 0) throw new Error('WORLD_LOOK: shader anchor cityWall jitter missing or repeated');
      s = `${s.slice(0, end)}\ncityWall=wlBase; // WORLD_LOOK: wall albedo from the worker (tag material / region palette)${s.slice(end)}`;
      s = wlOnce(s, 'float cityCurtain=step(2.5,cityClass)*step(cityClass,3.5);', 'float cityCurtain=step(2.5,cityClass)*step(cityClass,3.5);\ncityCurtain=wlMode>1.5?0.:wlMode>.5?1.:cityCurtain; // WORLD_LOOK: the tag decides');
    }
  } else if (look.roof || look.wall) {
    const w = `${look.roof ? '(1.-isWall)' : '0.'}+${look.wall ? 'isWall' : '0.'}`;
    s = wlOnce(s, 'cmArchitectureAmount *= (1.0-isGlass*.88)*(1.0-minify);', `diffuseColor.rgb=mix(diffuseColor.rgb,wlBase,(${w})*(1.-uArchitectureNight)*uCinema); // WORLD_LOOK\ncmArchitectureAmount *= (1.0-isGlass*.88)*(1.0-minify);`);
  }
  shader.fragmentShader = s;
  if (look.wall) applyWorldFacadeLighting(shader, CINEMA_UNIFORMS.uCinemaSun);
}

/** Appended to the architecture program key only while the look stream is on. */
export function worldLookKey(look) {
  return look ? `|world-look-v6-${look.roof ? 'r' : ''}${look.wall ? 'w' : ''}-${wlf(look.roofPatchKeep)}` : '';
}

const profileGLSL = BUILDING_PROFILES.map((p, i) => `${i ? 'else ' : ''}if (family < ${(i + 0.5).toFixed(1)}) {
  pitch = vec2(${p.pitch.toFixed(2)}, ${p.floor.toFixed(2)});
  opening = vec2(${p.window.map((x) => x.toFixed(2)).join(', ')});
  baseRough = ${p.roughness.toFixed(2)}; occupancy = ${p.occupancy.toFixed(2)}; warmth = ${p.warmth.toFixed(2)};
}`).join('\n');

/** The far mass is cut exactly where a detailed tile draws, through that tile's birth and death. */
export function applyArchitectureCoverage(shader, instanceCoverage) {
  // Mask only resident detailed tiles; a fixed circular hole outlives a quality reduction.
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
uniform vec4 uArchitectureTiles[24];
uniform float uArchitectureTileCount;
uniform float uArchitectureTileK[24];
varying float vArchitectureCovered;
float architectureCoverage(vec2 anchor) {
float covered = 0.0;
for (int i = 0; i < 24; i++) {
  if (float(i) >= uArchitectureTileCount) break;
  vec4 tile = uArchitectureTiles[i];
  if (all(greaterThanEqual(anchor, tile.xy)) && all(lessThan(anchor, tile.zw))) covered = uArchitectureTileK[i];
}
return covered;
}`).replace('vSkyDist = bendD;', instanceCoverage ? 'vSkyDist = bendD;' : 'vSkyDist = bendD;\nvArchitectureCovered = architectureCoverage(wAnchor.xz);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vArchitectureCovered;\nuniform float uArchitectureNearFade;')
    .replace('if ( uSkyHole.x > 0.0 ) skyA *= smoothstep( uSkyHole.x, uSkyHole.x + uSkyHole.y, vSkyDist );',
      // The detailed block draws where Bayer < fade x birth; the mass is cut
      // over exactly that set, so a block fading in never leaves a hole.
      'if (wbBayer4(gl_FragCoord.xy) < uArchitectureNearFade * vArchitectureCovered) discard;');
}

/** Same factory used at runtime and shader prewarm. Exactly one material per ring.
 * Procedural facade masks are an analytic atlas: no per-building textures/draws.
 */
export function createSatelliteArchitectureMaterial({ distant = false, lighting = true, fadeUniform, instanceCoverage = false } = {}) {
  if (FINISH_CITY_ON) return createCityMaterial({ distant, lighting, fadeUniform, instanceCoverage });
  const blocks = NEIGHBORHOODS_ON && horizonFillConfig().distantCity;
  const immersive = immersiveOn('materials');
  const character = CITY_CHARACTER_ON && cinemaOn();
  const stableSamples = (FLIGHT_CLARITY_ON || character) && cinemaOn();
  const facadeRelief = FLIGHT_RELIEF_ON && LOOK_FACADE_ON && cinemaOn();
  const districts = !!sceneryDepth?.elevations && cinemaOn();
  const baySurfaces = BAY_SURFACES_ON && cinemaOn();
  const photoSurfaces = PHOTO_SURFACES_ON && cinemaOn();
  const worldLook = worldLookShader(); // WORLD PASS D: latched, null with the flag off
  const earth = stylizedEarthOn();
  const groundLighting = nearGroundOn('lighting');
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.5 });
  if (distant) applyBendAnchorSatSkyline(material, fadeUniform);
  else applyBendAnchorSat(material, null, fadeUniform);
  const bendKey = material.customProgramCacheKey();
  const state = { uArchitectureNight: { value: 0 }, uArchitectureLighting: { value: lighting ? 1 : 0 }, uArchitectureDetail: { value: distant ? 0 : 1 } };
  if (distant) Object.assign(state, {
    uArchitectureTiles: { value: Array.from({ length: 24 }, () => new Vector4()) },
    uArchitectureTileCount: { value: 0 }, uArchitectureNearFade: { value: 0 },
    // Each covered tile's CHUNK_FADE birth progress (1 once settled).
    uArchitectureTileK: { value: new Float32Array(24).fill(1) },
  });
  material.userData.architecture = { distant, uniforms: state };
  if((baySurfaces||photoSurfaces)&&distant)material.userData.baySkylineReceiver=true;
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.(shader, renderer);
    Object.assign(shader.uniforms, state);
    shader.uniforms.uCinema=CINEMA_UNIFORMS.uCinema;
    shader.uniforms.uCinemaArt=CINEMA_UNIFORMS.uCinemaArt;
    Object.assign(shader.uniforms, WORLD_ART_UNIFORMS);
    Object.assign(shader.uniforms, CINEMATIC_MATERIAL_UNIFORMS);
    if (distant) applyArchitectureCoverage(shader, instanceCoverage);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aBuildingStyle;
varying vec2 vArchitectureRoof;
varying vec3 vBuildingStyle;
varying vec2 vFacadeMetres;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vBuildingStyle = aBuildingStyle;
vArchitectureRoof = position.xz;
vFacadeMetres = (uv - vec2(0.5, 0.0)) * vec2(${ARCHITECTURE_UV_PERIOD.join(', ')});`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBuildingStyle;
varying vec2 vArchitectureRoof;
varying vec2 vFacadeMetres;
uniform float uArchitectureNight;
uniform float uArchitectureLighting;
uniform float uArchitectureDetail;
uniform float uCinema;
uniform float uCinemaArt;
${CINEMA_PIGMENT_GLSL}
${CINEMATIC_MATERIAL_GLSL}
${WORLD_ART_DECL}
${FACADE_FILTER_GLSL}
float archHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float archStripe(float coordinate,float size){
 float footprint=max(fwidth(coordinate),.001);
 float duty=min(1.,size*2.);
 return mix(archCoverage(coordinate,duty,footprint),duty,archMinify(footprint));
}
`).replace('#include <color_fragment>', `#include <color_fragment>
// Style bytes are discrete even though WebGL interpolates the varying. Tiny
// perspective interpolation errors in a constant seed become visible static
// after the occupancy sine hash amplifies them. Recover exact integers first.
vec3 style = floor(vBuildingStyle + 0.5);
float family = style.x;
float seed = style.y;
float isWall = style.z;
float cmArchitectureAmount = uCinematicMaterials*uArchitectureDetail;${DISTANCE_SOFTEN_ON ? `
float architectureDistanceMix = smoothstep(${DISTANCE_SOFTEN_START.toFixed(1)},${DISTANCE_SOFTEN_END.toFixed(1)},${distant ? 'vSkyDist' : 'vSatDist'}*uCinematicMetres);
cmArchitectureAmount *= 1.0-architectureDistanceMix;` : ''}
float cmArchitectureDay = uCinematicMaterials*(1.0-uArchitectureNight);
vec2 cmArchitectureUV=mix(vArchitectureRoof*uCinematicMetres,vFacadeMetres,isWall)/${STYLIZED_EARTH.materials.repeatM.toFixed(1)}+vec2(fract(seed*.127),fract(seed*.317));
float cmArchitectureLayer=isWall<.5?3.0:family<2.5?2.0:1.0;
// Slate belongs to pitched domestic roofs; offices use broad membrane/concrete.
// Glass retains its existing optical response and never gets a brick normal.
if(uMaterialScans>.5&&isWall<.5&&family!=0.&&family!=6.)cmArchitectureLayer=1.;
vec4 cmArchitectureTex=vec4(.5,.5,.5,.9),cmArchitectureRelief=vec4(.5,.5,.5,1.0);
${stableSamples ? `float matScale=cmUVScale(cmArchitectureLayer);
vec3 matUV=vec3(cmArchitectureUV*matScale,cmArchitectureLayer);
vec2 matDx=mix(roofDx,wallDx,isWall)*matScale,matDy=mix(roofDy,wallDy,isWall)*matScale;
if(cmArchitectureAmount>.001){
  cmArchitectureTex=textureGrad(uCinematicColor,matUV,matDx,matDy);
  cmArchitectureRelief=textureGrad(uCinematicDetail,matUV,matDx,matDy);
}` : 'if(cmArchitectureAmount>.001){cmArchitectureTex=cmColor(cmArchitectureUV,cmArchitectureLayer);cmArchitectureRelief=cmDetail(cmArchitectureUV,cmArchitectureLayer);}'}
${earth ? `
// Broad material identity survives the detail ladder and the near/far handoff.
// Roofs sit below sunlit facades in value, including when seams have minified.
float roofValue = mix(1.16,${STYLIZED_EARTH.materials.roofValue.toFixed(2)},cmArchitectureDay);
diffuseColor.rgb *= mix(roofValue,1.04,isWall);
diffuseColor.rgb *= vec3(1.025,1.008,0.975);
` : ''}
vec2 pitch = vec2(3.0,3.4), opening = vec2(0.45,0.6);
float baseRough = 0.85, occupancy = 0.5, warmth = 0.5;
${profileGLSL}
pitch.x *= 0.94 + 0.12 * fract(seed * 0.137);
if(uUrbanArt>.5){
 // Legible typologies at flight distance: balcony decks, narrow masonry bays,
 // broad industrial clerestories and continuous curtain walls.
 float variant=mod(seed,4.);
 pitch.x*=mix(.8,1.4,variant/3.);
 if(family==1.)opening=vec2(.60,.57);
 if(family==4.)opening=vec2(.91,.90);
 if(family==5.)opening=vec2(.79,.23);
}
${character ? `
// Choose the bay module and the aperture together so a narrow residential
// pier, a punched stone window and a wide office ribbon read differently.
float bayType = floor(fract(seed*.381966+.233)*5.);
float bayWall = step(.5,family)*step(family,4.5);
float bayGlass = float(family==4.);
pitch.x *= mix(1.,.79+.122*bayType,bayWall);
opening.x = mix(opening.x,clamp(opening.x*(1.19-.092*bayType),.29,.91),bayWall*(1.-bayGlass));
opening.y *= mix(1.,.88+.21*fract(seed*.273),bayWall*(1.-bayGlass));
` : ''}
vec2 cell = vFacadeMetres / pitch;
vec2 width = max(fwidth(cell), vec2(0.001));
// Integrate the periodic aperture across each pixel, including cell boundaries.
// Retire the room pattern by Nyquist; keeping it to 1.4 cells/pixel aliases.
vec2 pane = vec2(archCoverage(cell.x,opening.x,width.x),archCoverage(cell.y,opening.y,width.y));
float paneMask = pane.x * pane.y * isWall * step(0.5, vFacadeMetres.y);
// Fade subpixel windows to their area average instead of sparkling during motion.
float minify = archMinify(max(width.x,width.y));${DISTANCE_SOFTEN_ON ? '\nminify = max(minify,architectureDistanceMix);' : ''}
paneMask = mix(paneMask, opening.x * opening.y * isWall, minify);
// Only first derivatives of continuous coordinates enter the relief transform.
// Never differentiate paneMask/minify: those already depend on derivatives.
vec2 facadeDx=dFdx(vFacadeMetres),facadeDy=dFdy(vFacadeMetres);
float isGlass = step(3.5,family) * (1.0-step(4.5,family));
if(uWorldArt>.5){
  float sourceValue=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float district=fract(seed*.173);
  vec3 roofPigment=mix(vec3(.115,.16,.19),vec3(.32,.145,.075),smoothstep(.30,.70,district));
  vec3 wallPigment=mix(vec3(.34,.39,.40),vec3(.56,.48,.34),district);
  vec3 pigment=mix(roofPigment,wallPigment,isWall);
  pigment*=clamp(pow(max(.006,sourceValue)/max(.02,dot(pigment,vec3(.2126,.7152,.0722))),.25),.75,1.22);
  diffuseColor.rgb=mix(diffuseColor.rgb,pigment,(1.-isGlass)*.52);
}
if(uUrbanArt>.5){
 float variant=mod(seed,4.);
 vec3 warmStone=vec3(.50,.36,.23),brick=vec3(.27,.105,.060),ivory=vec3(.65,.60,.48),slate=vec3(.11,.15,.19);
 vec3 facade=variant<.5?ivory:variant<1.5?warmStone:variant<2.5?slate:vec3(.34,.40,.40);
 if(family==2.)facade=mix(brick,ivory,variant/3.);
 if(family==4.)facade=mix(vec3(.055,.115,.16),vec3(.22,.18,.115),variant/3.);
 if(family==5.)facade=mix(vec3(.24,.30,.31),vec3(.45,.41,.31),variant/3.);
 float sourceValue=max(.02,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
 facade*=clamp(pow(sourceValue/max(.025,dot(facade,vec3(.2126,.7152,.0722))),.18),.72,1.2);
 // Roof identity comes from the building, not equipment printed across an
 // infinite X/Z grid. Real rooftop geometry carries vents and mechanical rooms.
 float roofChoice=fract(seed*.618034);
 vec3 roof=mix(vec3(.060,.072,.082),vec3(.23,.225,.205),smoothstep(.18,.84,roofChoice));
 if(family==0.||family==6.)roof=mix(roof,vec3(.24,.105,.055),smoothstep(.62,.86,roofChoice));
 if(family==5.||family==7.)roof=mix(vec3(.14,.16,.165),vec3(.34,.34,.31),roofChoice);
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(roof,facade,isWall),.72);
 if(uCohesiveWorld>.5){
   float blockVariation=fract(seed*.75487766);
   vec3 coordinated=mix(vec3(.94,.97,1.02),vec3(1.05,1.015,.94),blockVariation);
   diffuseColor.rgb*=coordinated*mix(.90,1.025,isWall);
 }
 // Broad panels remain meaningful after individual windows become subpixel.
 float bay=archStripe(vFacadeMetres.x/(pitch.x*3.),.045);
 float deck=archStripe(cell.y,.055);
 float apartment=float(family==1.||family==6.);
 float structural=float(family==3.||family==4.||family==7.);
 diffuseColor.rgb*=1.-isWall*(deck*apartment*.32+bay*structural*.35);
 float accent=archStripe(vFacadeMetres.x/(pitch.x*6.)+fract(seed*.031),.16);
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.64,.72,.81),accent*isWall*float(family==1.)*.52);
 // Dim structural albedo at night, preserving independently lit interiors.
 if(uCinema<.5)diffuseColor.rgb*=mix(1.,mix(.34,.64,isWall),uArchitectureNight);
}
cmArchitectureAmount *= (1.0-isGlass*.88)*(1.0-minify);
// Neutral roof UVs make facade minification zero on a roof. Do not reuse that
// footprint to keep a small repeating roof texture visible at every distance.
cmArchitectureAmount *= mix(1.,isWall,uUrbanArt*(1.-uMaterialScans));
if(uMaterialScans>.5){
  float surfacePixel=max(length(dFdx(cmArchitectureUV*4.)),length(dFdy(cmArchitectureUV*4.)));
  cmArchitectureAmount*=1.-smoothstep(.18,1.2,surfacePixel);
  // Preserve each building's authored cladding colour while adding measured
  // pore/mortar variation. No blanket red brick tint on concrete or plaster.
  float grain=dot(cmArchitectureTex.rgb,vec3(.2126,.7152,.0722));
  cmArchitectureTex.rgb=vec3(clamp(.40+grain*.38,.40,.64));
}
diffuseColor.rgb *= mix(vec3(1.0),clamp(cmArchitectureTex.rgb*2.05,vec3(.58),vec3(1.35)),cmArchitectureAmount*.48);
// Tall, low-frequency weather streaks remain resolved after fine masonry retires.
float weatherStreak=archHash(vec2(floor(vFacadeMetres.x/1.7),seed));
diffuseColor.rgb *= 1.0-cmArchitectureAmount*.045*weatherStreak*isWall;
if(uPainterly>.5){
  // Existing regional vertex palettes still own each building's identity.
  // Reduce photographic grit while retaining windows, courses and roof seams.
  float wash=sin(vFacadeMetres.y*.21+seed)*sin(vFacadeMetres.x*.13+seed*.37);
  float resolved=1.0-smoothstep(.25,1.0,max(width.x,width.y));
  diffuseColor.rgb*=1.0+wash*.035*resolved*(1.0-uArchitectureNight);
}
// The vertex albedo already identifies the stable facade palette variant.
// Keep neutral/bronze/charcoal glazing coordinated with it instead of applying
// a cyan filter to every material; only a blue source variant reads blue.
vec3 glazing = mix(vec3(0.28), mix(vec3(0.32), diffuseColor.rgb, 0.35), isGlass);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * glazing + 0.035, paneMask);
// A recessed opening has a dark upper reveal and a sun-catching lower sill.
// These are metre-scale bands, filtered with the same footprint as the pane.
vec2 paneLocal=fract(cell)-.5;
float revealTop=(1.0-smoothstep(.025+width.y,.065+width.y,abs(paneLocal.y-opening.y*.5)))*pane.x;
float sill=(1.0-smoothstep(.018+width.y,.050+width.y,abs(paneLocal.y+opening.y*.5+.035)))*pane.x;
float revealSide=(1.0-smoothstep(.018+width.x,.045+width.x,abs(abs(paneLocal.x)-opening.x*.5)))*pane.y;
float revealDetail=cmArchitectureDay*isWall*(1.0-minify);
diffuseColor.rgb*=1.0-revealDetail*(revealTop*.34+revealSide*.16);
diffuseColor.rgb+=vec3(.055,.052,.046)*sill*revealDetail*(1.0-isGlass*.65);
// Narrow masonry courses and concrete floor bands are restricted to resolved facades.
float mortar = archStripe(vFacadeMetres.y/.24,.028) * (1.0-smoothstep(.18,.65,fwidth(vFacadeMetres.y/.24)));
float isMasonry = step(1.5,family) * (1.0-step(2.5,family));
diffuseColor.rgb *= 1.0 - isMasonry * isWall * mortar * ${distant ? '0.0' : '0.10'};
${character && !distant ? `
// Several window bays share one structural pier. Filter at the scale of the
// group, so the masonry rhythm outlasts the individual panes without moiré.
float baySpan = 2.+mod(bayType,3.);
float bayPier = archStripe(cell.x/baySpan,.052);
float bayCourse = archStripe(cell.y/(3.+bayType),.058);
float bayMech = archStripe((cell.y+1.)/(10.+2.*bayType),.041)*smoothstep(19.,28.,vFacadeMetres.y);
float bayStrength = isWall*bayWall*(1.-uArchitectureNight)*(1.-smoothstep(.36,1.2,max(width.x/baySpan,width.y/4.)));
float bayFrame = mix(bayPier,bayCourse,step(2.5,bayType));
diffuseColor.rgb *= 1.+bayStrength*(bayFrame*.38-bayMech*.4-.048);
diffuseColor.rgb += vec3(.045,.041,.036)*(bayStrength*bayFrame)*(1.-bayMech);
` : ''}
float entrance = (1.0-smoothstep(0.85,1.05,abs(vFacadeMetres.x))) * step(0.0,vFacadeMetres.y) * (1.0-step(2.5,vFacadeMetres.y)) * isWall;
diffuseColor.rgb *= 1.0 - entrance * ${distant ? '0.0' : '0.38'};
if(uCinema>.5){
 // Distinct structural scales: office spandrels, industrial ribs, and a
 // stone/concrete ground plinth. Filter each detail at its own metre scale.
 float spandrel=archStripe(cell.y,.095)*isGlass;
 float ribs=archStripe(vFacadeMetres.x/.9,.065)*float(family==5.||family==7.);
 ribs*=1.-smoothstep(.18,.65,fwidth(vFacadeMetres.x/.9));
 float plinth=(1.-smoothstep(2.2,3.8,vFacadeMetres.y))*float(family!=0.&&family!=6.);
 diffuseColor.rgb*=1.-isWall*(spandrel*.22+ribs*.15+plinth*.20)*(1.-uArchitectureNight);
 // Roof treatments use the same stable family as the walls. No tiny roof
 // detail survives its pixel footprint, so long banks do not glitter.
 vec2 roofM=vArchitectureRoof*uCinematicMetres;
 float house=float(family==0.||family==6.),industrial=float(family==5.||family==7.);
 float roofPitch=mix(3.6,.42,house);
 float roofJoint=archStripe(roofM.y/roofPitch,.035);
 roofJoint*=1.-smoothstep(.18,.65,fwidth(roofM.y/roofPitch));
 float roofRib=archStripe(roofM.x/1.2,.055)*(1.-smoothstep(.18,.65,fwidth(roofM.x/1.2)));
 diffuseColor.rgb*=1.-(1.-isWall)*(roofJoint*.15+roofRib*industrial*.17)*uArchitectureDetail;
 // Unlit structure sits behind the interior sources at night.
 diffuseColor.rgb*=mix(1.,mix(.62,.80,isWall),uArchitectureNight);
 if(uCinemaArt>.5){
   // Warm masonry / cool glazing come from each building's stable identity.
   // Preserve roofs and windows as separate surfaces under the shared sun.
   vec3 pigment=cinemaPigment(diffuseColor.rgb,1.30);
   vec3 tint=mix(vec3(1.045,1.,.92),vec3(.79,.96,1.10),isGlass);
   diffuseColor.rgb=mix(diffuseColor.rgb,pigment*tint,1.-uArchitectureNight);
   float panel=archStripe(vFacadeMetres.x/(pitch.x*3.),.065);
   panel*=1.-smoothstep(.20,.70,fwidth(vFacadeMetres.x/(pitch.x*3.)));
   diffuseColor.rgb*=1.-panel*isWall*float(family==3.||family==4.)*.16*(1.-uArchitectureNight);
 }
}
${immersive ? `
// Metre-space panels and roof seams disappear before becoming subpixel noise.
float floorBand=1.-smoothstep(.035+width.y,.10+width.y,abs(fract(cell.y)-.025));
vec2 roofCell=vArchitectureRoof*uCinematicMetres/vec2(2.4,12.0);
vec2 roofWidth=max(fwidth(roofCell),vec2(.001));
vec2 roofJoint=1.-smoothstep(vec2(.009)+roofWidth,vec2(.025)+roofWidth,abs(fract(roofCell)-.5));
float roofSeam=max(roofJoint.x,roofJoint.y)*(1.-smoothstep(.18,.7,max(roofWidth.x,roofWidth.y)));
float surfaceDetail=(1.-minify)*uArchitectureDetail;
diffuseColor.rgb*=1.-surfaceDetail*(floorBand*isWall*mix(.12,.30,cmArchitectureDay)+roofSeam*(1.-isWall)*.14*(1.-uUrbanArt));
float groundOcclusion=mix(.72,1.,smoothstep(0.,5.,vFacadeMetres.y));
diffuseColor.rgb*=mix(1.,groundOcclusion,isWall);
` : ''}
`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(baseRough, mix(0.38,0.19,isGlass), paneMask);
roughnessFactor = mix(roughnessFactor,cmArchitectureTex.a,cmArchitectureAmount*(1.0-paneMask)*.45);
if(uUrbanArt>.5)roughnessFactor=mix(roughnessFactor,mix(.24,.12,isGlass),paneMask*.8);
if(uCinema>.5){
 // Different buildings catch broad, differently sized sky highlights. Raise
 // subpixel glazing roughness rather than letting distant panes sparkle.
 float glazingRough=mix(.16,.29,fract(seed*.173));
 roughnessFactor=mix(roughnessFactor,mix(glazingRough,.42,minify),paneMask);
 roughnessFactor=mix(roughnessFactor,max(.72,baseRough),(1.-isWall)*.65);
}
`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
// Analytic facade relief in the same metre-based atlas. Uniformly disabled on
// medium/low and distant geometry; no normal textures or extra draw calls.
// Compute coordinate derivatives for the entire pixel quad, including where
// distance filtering has retired the normal map to zero strength.
normal=cmNormal(normal,-vViewPosition,cmArchitectureUV,cmArchitectureRelief.xy,cmArchitectureAmount*.45);
vec2 facadeSlope=vec2(0.);
float reliefResolved=archReliefResolved(max(width.x,width.y));
float archRecessScale=1.;
if (uArchitectureDetail > 0.5 && isWall > 0.5) {
  facadeSlope=-mix(.035,${STYLIZED_EARTH.materials.facadeReliefM.toFixed(2)},uCinematicMaterials)*archPaneSlope(cell,opening,pitch)*reliefResolved*archRecessScale;
}
if(uCinema>.5){
 // Analytic broad bowing: no finite differences across pane-mask edges.
 facadeSlope+=archGlassSlope(cell,pitch,seed)*paneMask*reliefResolved*archRecessScale;
}
vec3 archDx=dFdx(-vViewPosition),archDy=dFdy(-vViewPosition);
vec3 archRx=cross(archDy,normal),archRy=cross(normal,archDx);
float archDet=dot(archDx,archRx);
if(abs(archDet)>1.e-8)normal=normalize(abs(archDet)*normal-sign(archDet)*(dot(facadeSlope,facadeDx)*archRx+dot(facadeSlope,facadeDy)*archRy));
`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = mix(0.02, 0.22, paneMask * isGlass);
if(uCinema>.5)metalnessFactor=mix(.015,.16,paneMask*isGlass);
`).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if(uCinema>.5){
 // Coated architectural glass is still dielectric. Neutral Fresnel gives
 // white/gold sky reflections instead of metallic, universally blue walls.
 material.specularColorBlended=mix(material.specularColorBlended,vec3(.065),paneMask);
}
`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// Floor and suite occupancy remain stable through time, re-streams and LOD changes.
${groundLighting ? BUILDING_EMISSION_GLSL : 'float darkBuilding = step(0.09, fract(seed * 0.173));'}
float floorOccupied = step(0.20, archHash(vec2(floor(cell.y), seed)));
float suiteOccupied = step(1.0-occupancy*0.75, archHash(vec2(floor(cell.x / 2.0)+seed, floor(cell.y))));
float occupied = mix(floorOccupied*suiteOccupied, occupancy*0.6, minify);
${groundLighting ? '' : 'vec3 lamp = mix(vec3(0.60,0.72,0.86),vec3(1.0,0.51,0.20),clamp(warmth+(fract(seed*0.071)-0.5)*0.18,0.0,1.0));'}
float urbanGain=1.;
if(uUrbanArt>.5){
 float activity=fract(seed*.619);
 float office=float(family==3.||family==4.||family==7.);
 float floorGroup=archHash(vec2(floor(cell.y/(2.+mod(seed,3.))),seed));
 float room=archHash(vec2(floor(cell.x/(1.+mod(seed,3.))),floor(cell.y)+seed));
 float activeFloor=step(mix(.55,.40,office),floorGroup);
 float activeRoom=step(mix(.48,.36,office),room);
 float activeBuilding=smoothstep(.18,.38,activity);
 occupied=mix(activeFloor*activeRoom,(office>.5?.38:.24),minify)*activeBuilding;
 urbanGain=mix(.65,1.5,activity);
 // Adjacent buildings have a coherent light temperature, not random RGB pixels.
 lamp=mix(vec3(1.,.53,.20),vec3(.62,.82,1.),office*step(.58,fract(seed*.271)));
}
if(uCinema>.5){
 // Same building ID, dark decision, source gain and lamp color as pavement spill.
${CITY_NIGHT_ON ? CITY_LAMP_GLSL : ' lamp=(warmth<.45&&fract(seed*.271)>.72)?vec3(.62,.78,1.):vec3(1.,.63,.32);'}
 urbanGain=${HDR_WINDOW_GAIN.toFixed(2)};occupied=mix(floorOccupied*suiteOccupied,occupancy*.6,minify);
 // Light recedes inside the opening; the filtered area average is retained
 // when a floor becomes smaller than one pixel.
 float interior=mix(.82,1.18,smoothstep(-.35,.35,paneLocal.y));
 urbanGain*=mix(interior,1.,minify);
}
float glow = paneMask * occupied * darkBuilding * ${groundLighting ? 'buildingGlow' : '(0.14 + fract(seed*0.113)*0.24)'};
glow += entrance * ${distant ? '0.0' : '0.19'} * darkBuilding;${CITY_NIGHT_ON ? `
if(uCinema>.5 && uArchitectureNight>0.){
 // The original room filter, occupancy clock and unlit buildings still own
 // the openings. A wash of light on the lower storeys grounds each facade.
 float tower=float(family==3.||family==4.);
 float base=isWall*darkBuilding*(1.-smoothstep(.5,7.,vFacadeMetres.y));
 vec3 spill=mix(vec3(1.,.37,.10),lamp,.30);
 totalEmissiveRadiance+=spill*base*(.002+.006*fract(seed*.381))*uArchitectureLighting*uArchitectureNight;
 // Per-building groups of lit service bays on selected tall glass walls.
 // Integrate both edges and retire to the mean at sub-pixel size.
 float trim=tower*step(.67,fract(seed*.397))*isWall*darkBuilding;
 float band=archCoverage(cell.x/10.,.070,width.x/10.);
 band=mix(band,.070,smoothstep(.22,.48,width.x/10.));
 vec3 edge=mix(vec3(.10,.58,1.),vec3(1.,.38,.09),step(.53,fract(seed*.457)));
 totalEmissiveRadiance+=edge*trim*band*smoothstep(14.,30.,vFacadeMetres.y)*.25*uArchitectureNight*uArchitectureLighting;
 // Lift resolved windows more than distant clusters. Preserve the unlit
 // structure instead of raising the average radiance of the entire wall.
 urbanGain*=1.+uArchitectureNight*(mix(.92,.16,minify)+.50*tower);
}` : ''}
totalEmissiveRadiance += lamp * glow * uArchitectureNight * uArchitectureLighting * (uCinema>.5?1.:mix(1.,2.15,uWorldArt))*urbanGain;
if(uUrbanArt>.5){
 float storefront=archStripe(vFacadeMetres.x/8.+seed*.07,.28)*isWall*(1.-smoothstep(2.8,4.,vFacadeMetres.y))*step(.4,vFacadeMetres.y);
 float commercial=step(.67,fract(seed*.381))*float(family!=5.);
 totalEmissiveRadiance+=vec3(1.,.52,.19)*storefront*commercial*uArchitectureNight*1.2;
}
`);
    if (blocks) {
      // Fade the same building on opposite sides of the same test in both
      // layers. Occupied streets appear progressively within a streamed tile.
      const original = distant ? 'wbBayer4(gl_FragCoord.xy) < uArchitectureNearFade * vArchitectureCovered'
        : 'wbBayer4( gl_FragCoord.xy ) >= uSatBldgFade';
      const opacity = distant ? 'uArchitectureNearFade * vArchitectureCovered' : 'uSatBldgFade';
      const phase = 'fract(floor(vBuildingStyle.y+.5)*.618034)*.48';
      const threshold = `clamp((${opacity} - ${phase})/.52,0.,1.)`;
      if (shader.fragmentShader.includes(original)) {
        shader.fragmentShader = wlOnce(shader.fragmentShader, original,
          `wbBayer4(gl_FragCoord.xy) ${distant ? '<' : '>='} ${threshold}`);
      }
    }
    // PLAY PASS CITY (CITY_FACADES): the daytime facade pass, anchored edits on
    // the text above. Flag off: this program is byte-identical to before.
    if (CITY_FACADES_ON) applyCityFacades(shader);
    if (BUILDING_REALISM_ON) applyArchitecturalRealism(shader);
    // SHIP PASS CITY (CT-5): anchored edits on the emission above, after the
    // facade pass (which leaves emission untouched). Flag off: nothing here.
    if (NIGHT_RHYTHM_ON) applyNightRhythm(shader);
    if (LOOK_FACADE_ON) applyLookFacade(shader, { groundLighting, nightRhythm: NIGHT_RHYTHM_ON, distant, ...(worldLook ? { worldLook } : null) });
    // WORLD PASS D (WORLD_LOOK): last, so it can stand in where the passes above replace the albedo.
    if (worldLook) applyWorldLook(shader, worldLook);
    if (baySurfaces) {
      applyBayArchitecture(shader,CINEMA_UNIFORMS);
    }
    if (photoSurfaces) applyBayRoofShadows(shader,true,baySurfaces);
    else if (baySurfaces&&!distant) applyBayRoofShadows(shader);
    // Each shadow sample is compared on the roof's own plane: no stripes of false shade.
    else if ((SCENIC_LIGHT_ON || WILD_CITY_ON) && !distant) applyBayRoofShadows(shader, false, false);
    if (facadeRelief) {
      applyFlightFacadeRelief(shader, worldLook?.wall, material, renderer);
      if (!distant) applyFacadeShadowFootprint(shader);
    }
    if(districts) applyDistrictLight(shader,distant);
    if (stableSamples) {
      // Both near and far coverage can discard lanes before <color_fragment>.
      // The per-building seed is constant on the primitive and only offsets UV.
      const period = STYLIZED_EARTH.materials.repeatM.toFixed(1);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `void main() {
vec2 roofCoord=vArchitectureRoof*uCinematicMetres/${period};
vec2 wallCoord=vFacadeMetres/${period};
vec2 roofDx=dFdx(roofCoord),roofDy=dFdy(roofCoord);
vec2 wallDx=dFdx(wallCoord),wallDy=dFdy(wallCoord);`);
    }
  };
  material.customProgramCacheKey = () => `${bendKey}|cinematic-architecture-v12-filtered-${distant ? 'far-coverage' : 'near'}${immersive ? '|immersive-surface-v1' : ''}${groundLighting ? '|ground-window-v2' : ''}${earth ? '|earth-architecture-v2' : ''}${CITY_FACADES_ON ? CITY_FACADES_KEY : ''}${BUILDING_REALISM_ON ? BUILDING_REALISM_KEY : ''}${NIGHT_RHYTHM_ON ? NIGHT_RHYTHM_KEY : ''}${DISTANCE_SOFTEN_ON ? '|distance-soften-v1' : ''}${LOOK_FACADE_ON ? LOOK_FACADE_KEY : ''}${worldLookKey(worldLook)}${stableSamples ? '|material-grad' : ''}${CITY_NIGHT_KEY}`;
  if (character) {
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key+'|city-character-v1';
  }
  if (instanceCoverage) {
    const previousKey=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>previousKey+'|instance-coverage';
  }
  if (baySurfaces) {
    const base = material.customProgramCacheKey();
    material.customProgramCacheKey = () => base + (distant ? '|bay-architecture-skyline-receive-v4' : '|bay-architecture-roof-pcf-v4');
  }
  if (facadeRelief) {
    const base = material.customProgramCacheKey();
    material.customProgramCacheKey = () => base + '|flight-facade-relief-v1';
  }
  if (districts) {
    const base=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>base+'|district-light-v1';
  }
  // Upper facades and every roof are excluded from pavement spill; their own
  // visible window emission still varies with the shared building seed.
  if (!distant) applyNightGroundReceiver(material, 'buildings', {
    weight: 'isWall * (1.0-smoothstep(1.0,5.0,vFacadeMetres.y))', heightM: 5, coolFill: 0.015,
  });
  applyDaylightSurface(material, 'building');
  applyPainterlySurface(material, 'architecture');
  if(photoSurfaces){
    const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
    material.onBeforeCompile=function(shader,renderer){previous.call(this,shader,renderer);applyPhotoArchitecture(shader,CINEMA_UNIFORMS,distant);};
    material.customProgramCacheKey=()=>key.call(material)+'|photo-surfaces-building-v2';
    material.defaultAttributeValues={...material.defaultAttributeValues,aPhotoContext:[0,0,0,0]};
  }
  if (blocks) {
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '|block-entry-v1';
  }
  applyScenicMaterial(material, 'city');
  return hdrGuardSurface(applyWildCity(material, distant));
}

export function setSatelliteArchitectureNight(material, sunFrac = 1) {
  const state = material?.userData.architecture;
  if (!state) return;
  if(cinemaOn()){state.uniforms.uArchitectureNight.value=cinemaEnvironment.night;return;}
  const t = Math.max(0, Math.min(1, 1 - sunFrac / 0.36));
  state.uniforms.uArchitectureNight.value = t * t;
}

export function setSatelliteArchitectureDetail(material, enabled) {
  const u = material?.userData.architecture?.uniforms;
  if (u) u.uArchitectureDetail.value = enabled ? 1 : 0;
}

/** Update after the detailed ring, before skyline rendering. Bounds are rebased every frame. */
export function setSatelliteArchitectureCoverage(material, buildings, origin, fade = 1) {
  const u = material?.userData.architecture?.uniforms;
  if (!u?.uArchitectureTiles) return;
  let count = 0;
  if (buildings?.object.visible) buildings.forEachArchitectureCoverage((tile, mesh, k) => {
    const half = Math.PI * 6378137 / (2 ** tile.z);
    const x = mesh.position.x - (origin?.x || 0), z = mesh.position.z - (origin?.z || 0);
    const minX = x - half, minZ = z - half, maxX = x + half, maxZ = z + half;
    // A tile can return while its previous mesh still fades out. Both use the
    // same Bayer threshold, so their union is max(k), not a sum or last writer.
    // Deduplicate before applying the cap so the tail never displaces a tile.
    for (let i = 0; i < count; i++) {
      const bounds = u.uArchitectureTiles.value[i];
      if (bounds.x === minX && bounds.y === minZ && bounds.z === maxX && bounds.w === maxZ) {
        u.uArchitectureTileK.value[i] = Math.max(u.uArchitectureTileK.value[i], k);
        return;
      }
    }
    // 16 detailed + 2 resident slack + 4 fading tiles fit the 24 shader slots.
    if (count >= u.uArchitectureTiles.value.length) return;
    u.uArchitectureTileK.value[count] = k;
    u.uArchitectureTiles.value[count++].set(minX, minZ, maxX, maxZ);
  });
  u.uArchitectureTileCount.value = count;
  u.uArchitectureNearFade.value = Math.max(0, Math.min(1, fade));
}
