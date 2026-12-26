import { DataTexture, LinearFilter, NearestFilter, NoColorSpace, RedFormat, RGBAFormat, Vector2, Vector3, Vector4 } from 'three';
import { STYLIZED_EARTH } from './stylized-earth';
import { CINEMATIC_MATERIAL_UNIFORMS, CINEMATIC_MATERIAL_GLSL } from './cinematic-materials';
import { PAINTERLY } from './painterly-policy';
import { applyPainterlySurface } from './painterly-flight';
import { WORLD_ART, WORLD_ART_UNIFORMS, WORLD_ART_DECL, WORLD_TERRAIN_GLSL } from './world-art-direction';
import { LOOK_GRADE_COMPILED } from './look-grade-flag.js';
import { CITY_NIGHT_ON, CITY_NIGHT_KEY } from './city-night.js';
import { COASTAL_WATER_UNIFORMS, COASTAL_WATER_GLSL, SEA_STATE_ACTIVE, SEA_REGION_COMPILED, BAY_WATER_KEY, WATER_KEY } from './coastal-water';
import { PHOTO_SURFACES_ON } from './photo-flags';
import { waterEnvironment } from './photo-water';
import { trueScaleShader } from './true-scale';
import { CINEMA_UNIFORMS } from './cinema-frame';
import { cinemaOn } from './cinema-policy';
import { CINEMA_PIGMENT_GLSL } from './cinema-art';
import { applyTerrainShadowPatch, terrainShadowKey, terrainShadowMode } from './terrain-shadow';
import { addGradeMask } from './airfield/flight-grade-mask';
import { applyScenicMaterial } from './scenic-light.js';
import { FLIGHT_IMMERSION_ON, SCENIC_LIGHT_ON, WATER_DYNAMICS_ON, WATER_WAKE_ON } from './scenic-flags.js';
import { applyTerrainDfg } from './terrain-dfg';
import { CITY_CONTINUITY_ON, FLIGHT_CLARITY_ON } from './world-clarity';
import { applyCityMass } from './city-continuity-material';
import { CITY_HEIGHT_LAYOUT } from './city-height-grid.mjs';
import { DETAIL_SURFACE, detailLayout } from './world-detail.js';
import { DETAIL_UNIFORMS } from './world-detail-stream.js';
import { registerTerrainInputs } from './ultra-submission.js';
import { expandSurface } from './ultra-shader-source.js';
import { GRID_SIZE } from './water-grid.js';
import { WASH_SAMPLES } from './water-wake-shader.js';
import { ultraActive, ultraLive } from './ultra-cpu.js';
import { DETAIL_DECL, DETAIL_LAND, DETAIL_MINERAL, packedEarthBand } from './world-detail-material.js';
import { WILD_CITY_ON, WILD_TERRAIN_ON } from './wild-earth.js';
import { WILD_CITY_GROUND, WILD_CITY_GROUND_DECL, WILD_CITY_GROUND_UNIFORMS, WILD_CITY_KEY } from './wild/city.js';
import { WILD_SURFACE_DECL, WILD_SURFACE_NORMAL, wildSurfaceLand } from './wild/terrain-surface.js';
import { WILD_SURFACE_UNIFORMS } from './wild/terrain-uniforms.js';
import { FINISH_AIRPORTS_ON, FINISH_IMAGE_ON, FINISH_LAND_ON, FINISH_NATURE_ON } from './finish-line.js';
import { LEVEL_DECL, LEVEL_NORMAL, LEVEL_ON, LEVEL_VERTEX } from './finish/airports/seams.js';
import { LAND_UNIFORMS } from './finish/land/canvas.js';
import { LAND_DECL, LAND_KEY, LAND_LAMPS, LAND_NORMAL, LAND_READ, LAND_ROUGHNESS, LAND_WATER, LAND_WET, landPaintText } from './finish/land/ground-shader.js';
import { SEA_BAND, seaBands, WATER_TAG, seaPart } from './finish/land/sea-part.js';
import { ICE_GLSL } from './finish/nature/season.js';
import { SEA_UNIFORMS } from './finish/land/sea-field.js';
import { SKY_UNIFORMS } from './finish/sky/uniforms.js';
import { CINEMA_GLSL } from './cinema-sky.js';
import { natureLight, natureScans } from './finish/nature/ground-materials.js';
import { natureMountains } from './finish/nature/mountains.js';
import { groundClassesDecl, groundMain } from './finish/nature/ground-main.js';
import { NATURE_DECL, NATURE_GROUND_KEY, NATURE_GROUND_UNIFORMS, NATURE_ON_PAINT, NATURE_PHOTO_READ, natureGround, natureLiftText, natureSeasonText } from './finish/nature/ground-shader.js';

const legacySkim = FLIGHT_IMMERSION_ON && SEA_STATE_ACTIVE && !WATER_DYNAMICS_ON;
const empty = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
empty.needsUpdate = true;
// Three R8 classification bands packed without resampling or extra storage.
// This frees two sampler units for Enhanced DEM relief and colour reference.
export const EARTH_CLASS_LAYOUT = { width:1024,height:1536, bands:[[0,0,512],[512,0,512],[0,512,1024]] };
const baseLayout = CITY_CONTINUITY_ON || WILD_CITY_ON ? CITY_HEIGHT_LAYOUT : EARTH_CLASS_LAYOUT;
const appearance = DETAIL_SURFACE ? detailLayout(baseLayout) : baseLayout;
// The stock atlas is full. Reuse spare rows under the city pages if the
// detail layout already provides them, otherwise reserve a strip at the end.
export const WATER_GRID_TOP = WATER_DYNAMICS_ON && WASH_SAMPLES===8 ? baseLayout.height : 0;
export const EARTH_APPEARANCE_LAYOUT = WATER_GRID_TOP ?
  {...appearance,height:Math.max(appearance.height,WATER_GRID_TOP+GRID_SIZE)} : appearance;
export const EARTH_UNIFORMS = {
  uEarthClasses: { value: empty },
  uEarthAppearance: { value: empty },
  uSkim: { value: new Vector4(0,0,0,0) }, uSkimSpan: { value: 0 },
  uEarthOn: { value: 0 }, uEarthTime: { value: 0 },
  uEarthPattern: { value: new Vector3() },
  uEarthMaterialPhase: { value: new Vector2() },
  uShowcaseGranite: { value: 0 },
  uShowcaseCliffs: { value: Array.from({length:4},()=>new Vector4()) },
  uEarthSun: { value: new Vector3(0, 1, 0) },
  uEarthLight: { value: new Vector4(1, 0, 0, 1) },
};
for (let i = 0; i < STYLIZED_EARTH.bands.length; i++) Object.assign(EARTH_UNIFORMS, {
  [`uEarthMap${i}`]: { value: empty }, [`uEarthBounds${i}`]: { value: new Vector4() },
  [`uEarthClass${i}`]: { value: empty },
  [`uEarthSlots${i}`]: { value: new Vector2() }, [`uEarthBorn${i}`]: { value: new Float32Array(16).fill(-100) },
});

export function makeEarthAtlas(size,height=size) {
  const t = new DataTexture(new Uint8Array(size * height * 4), size, height, RGBAFormat);
  t.minFilter = t.magFilter = LinearFilter;
  t.colorSpace = NoColorSpace; t.generateMipmaps = false; t.needsUpdate = true;
  t.name = 'stylized-earth-surface-atlas';
  return t;
}

export function makeEarthClassAtlas(size,height=size) {
  const texture=new DataTexture(new Uint8Array(size*height),size,height,RedFormat);
  texture.minFilter=texture.magFilter=NearestFilter;texture.generateMipmaps=false;
  texture.colorSpace=NoColorSpace;texture.needsUpdate=true;texture.name='cinematic-surface-identities';return texture;
}

export function clearEarthUniforms(ownerAtlas) {
  if (ownerAtlas && EARTH_UNIFORMS.uEarthAppearance.value !== ownerAtlas) return;
  EARTH_UNIFORMS.uEarthOn.value = 0;
  EARTH_UNIFORMS.uEarthClasses.value = empty;
  EARTH_UNIFORMS.uEarthAppearance.value = empty;
  for (let i = 0; i < 3; i++) { EARTH_UNIFORMS[`uEarthMap${i}`].value = empty; EARTH_UNIFORMS[`uEarthClass${i}`].value = empty; }
}

const kindDeclarations = `
vec4 earthKinds(float id){
  return vec4(float(id==2.0),float(id==1.0||id==2.0||id==9.0),float(id==3.0),
    float(id==0.0||id==7.0||id==8.0||id==10.0||id==11.0||id==14.0));
}
vec3 earthNaturalKinds(float id){return vec3(float(id==4.||id==5.||id==14.),float(id==1.||id==2.||id==3.||id==9.),float(id==6.));}
`;
const declarations = kindDeclarations+STYLIZED_EARTH.bands.map((band, i) => `
uniform sampler2D uEarthMap${i};
uniform vec4 uEarthBounds${i};
uniform vec2 uEarthSlots${i};
uniform float uEarthBorn${i}[16];
vec4 earthBand${i}(vec2 p, vec3 worldSource, float worldFoliage, out float amount, out float identity, out float paintConfidence,out vec4 kinds,out vec4 worldPaint,out vec3 natural) {
  vec2 cell = (p-uEarthBounds${i}.xy)/max(1.0,uEarthBounds${i}.z);
  amount = 0.0;
  identity = 0.0;
  paintConfidence = 0.0;
  kinds=vec4(0.0,0.0,0.0,1.0);
  worldPaint=vec4(0.0);
  natural=vec3(0.);
  if (any(lessThan(cell,vec2(0.0))) || any(greaterThanEqual(cell,vec2(4.0)))) return vec4(0.0);
  vec2 slot = mod(floor(cell)+uEarthSlots${i},4.0);
  vec2 inset = clamp(fract(cell),vec2(${(0.5/band.size).toFixed(9)}),vec2(${(1-0.5/band.size).toFixed(9)}));
  vec4 value = texture2D(uEarthMap${i},(slot+inset)/4.0);
  identity = floor(texture2D(uEarthClasses,(vec2(${EARTH_CLASS_LAYOUT.bands[i][0].toFixed(1)},${EARTH_CLASS_LAYOUT.bands[i][1].toFixed(1)})+(slot+inset)*${band.size.toFixed(1)})/vec2(${EARTH_CLASS_LAYOUT.width.toFixed(1)},${EARTH_CLASS_LAYOUT.height.toFixed(1)})).r*255.0+0.5);
  kinds=earthKinds(identity);
  natural=earthNaturalKinds(identity);
  if(uPainterly>.5){
    vec2 origin=vec2(${EARTH_CLASS_LAYOUT.bands[i][0].toFixed(1)},${EARTH_CLASS_LAYOUT.bands[i][1].toFixed(1)});
    vec2 pixel=(slot+inset)*${band.size.toFixed(1)}-.5,base=floor(pixel),f=fract(pixel);
    // Bilinear confidence, categorical IDs. Fade inward through the existing
    // appearance at a class boundary; never blur greenery across a road/water.
    vec2 bandSize=vec2(${(band.size*4).toFixed(1)});
    vec4 ids=floor(vec4(
      texture2D(uEarthClasses,(origin+mod(base,bandSize)+.5)/vec2(${EARTH_CLASS_LAYOUT.width.toFixed(1)},${EARTH_CLASS_LAYOUT.height.toFixed(1)})).r,
      texture2D(uEarthClasses,(origin+mod(base+vec2(1,0),bandSize)+.5)/vec2(${EARTH_CLASS_LAYOUT.width.toFixed(1)},${EARTH_CLASS_LAYOUT.height.toFixed(1)})).r,
      texture2D(uEarthClasses,(origin+mod(base+vec2(0,1),bandSize)+.5)/vec2(${EARTH_CLASS_LAYOUT.width.toFixed(1)},${EARTH_CLASS_LAYOUT.height.toFixed(1)})).r,
      texture2D(uEarthClasses,(origin+mod(base+vec2(1,1),bandSize)+.5)/vec2(${EARTH_CLASS_LAYOUT.width.toFixed(1)},${EARTH_CLASS_LAYOUT.height.toFixed(1)})).r)*255.+.5);
    vec4 same=vec4(equal(ids,vec4(identity)));
    paintConfidence=smoothstep(.5,1.,mix(mix(same.x,same.y,f.x),mix(same.z,same.w,f.x),f.y));
    kinds=mix(mix(earthKinds(ids.x),earthKinds(ids.y),f.x),mix(earthKinds(ids.z),earthKinds(ids.w),f.x),f.y);
    natural=mix(mix(earthNaturalKinds(ids.x),earthNaturalKinds(ids.y),f.x),mix(earthNaturalKinds(ids.z),earthNaturalKinds(ids.w),f.x),f.y);
    if(uWorldArt>.5){
      // Interpolate the MATERIALS, not their discrete IDs or a confidence
      // fade through dark photography. This avoids black class outlines.
      // Cinema takes its pigment from the satellite image. Only coverage
      // survives the blend; use the identical four categorical alpha values.
      if(uCinema>.5)worldPaint.a=mix(mix(worldClassCoverage(ids.x),worldClassCoverage(ids.y),f.x),
        mix(worldClassCoverage(ids.z),worldClassCoverage(ids.w),f.x),f.y);
      else worldPaint=mix(mix(worldClassSurface(worldSource,ids.x,worldFoliage),worldClassSurface(worldSource,ids.y,worldFoliage),f.x),
        mix(worldClassSurface(worldSource,ids.z,worldFoliage),worldClassSurface(worldSource,ids.w,worldFoliage),f.x),f.y);
    }
  }
  float edge = min(min(cell.x,cell.y),min(4.0-cell.x,4.0-cell.y));
  int index = int(slot.x)+int(slot.y)*4;
  amount = smoothstep(0.0,0.65,edge)*smoothstep(0.0,${STYLIZED_EARTH.birthSec.toFixed(1)},uEarthTime-uEarthBorn${i}[index])*smoothstep(0.0,0.24,value.a);
  return value;
}`).join('\n');

// Only an exact full blend replaces the coarser material ID and its weight,
// including a change of material family. Keep partial blends in geographic order.
function earthBandBlends(cinema, blend, rich) {
  const read = (i, name) => `EarthBandSample ${name};
    ${name}.surface = earthBand${i}(vEarthFlat,worldSource,worldFoliage,${name}.amount,${name}.identity,${name}.confidence,${name}.kinds,${name}.paint,${name}.natural);`;
  const apply = name => `{
    float amount=${name}.amount, identity=${name}.identity, paintConfidence=${name}.confidence;
    vec4 kinds=${name}.kinds, worldPaint=${name}.paint, surface=${name}.surface;
    vec3 natural=${name}.natural;
    ${blend}
  }`;
  if (cinema && !rich) return read(0, 'coarseBand') + apply('coarseBand');
  if (cinema) return `
    ${read(2, 'fineBand')}
    if (fineBand.amount != 1.0) {
      ${read(1, 'middleBand')}
      if (middleBand.amount != 1.0) {
        ${read(0, 'coarseBand')}
        ${apply('coarseBand')}
      }
      ${apply('middleBand')}
    }
    ${apply('fineBand')}`;
  return [0,1,2].map(i => `{
    float amount, identity, paintConfidence;vec4 kinds,worldPaint;vec3 natural; vec4 surface = earthBand${i}(vEarthFlat,worldSource,worldFoliage,amount,identity,paintConfidence,kinds,worldPaint,natural);
    ${blend}
  }`).join('\n');
}

const DISTRICT_GLOW = CITY_NIGHT_ON ? `
// At distance the photographed blocks outlast the streamed streets. Let
// their brighter surfaces pick up light from the district, including Low
// and phone where a second satellite atlas is outside the texture budget.
if(uCinema>.5 && uCinemaLight.y>0. && earthBuilt>0.){
  float builtLight=smoothstep(.045,.45,dot(earthWaterImagery,vec3(.2126,.7152,.0722)));
  float range=length(vEarthWorld-cameraPosition)/max(uEarthPattern.z,1.);
  float district=earthBuilt*(1.-earthWater)*smoothstep(1300.,5200.,range);
  outgoingLight+=vec3(1.,.45,.145)*uCinemaLight.y*district*(.001+.006*builtLight*builtLight);
}` : '';

let terrainInputsRegistered = false;
const landTexts = [new Map(), new Map(), new Map(), new Map()]; // by own and city: the ground's text before its last hook -> after it
/** One shader on the existing terrain. Water cannot intersect a second flat sheet. */
export function applyEarthSurface(material) {
  if (!material || material.userData.earthSurface || !material.isMeshStandardMaterial) return;
  if (!terrainInputsRegistered) {
    registerTerrainInputs(EARTH_UNIFORMS, WORLD_ART_UNIFORMS, CINEMATIC_MATERIAL_UNIFORMS,
      COASTAL_WATER_UNIFORMS, CINEMA_UNIFORMS, WILD_TERRAIN_ON ? WILD_SURFACE_UNIFORMS : {}, WILD_CITY_ON ? WILD_CITY_GROUND_UNIFORMS : {}, FINISH_LAND_ON ? LAND_UNIFORMS : {}, FINISH_NATURE_ON ? NATURE_GROUND_UNIFORMS : {}, FINISH_LAND_ON ? SEA_UNIFORMS : {});
    terrainInputsRegistered = true;
  }
  material.userData.earthSurface = true;
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  // SHIP PASS LIGHT (TERRAIN_SHADOW): the receiver path, fixed for the session
  // (flag, device policy, Enhanced). null = today's text and key exactly.
  const terrainShadow = terrainShadowMode();
  const stableSamples = (FLIGHT_CLARITY_ON || DETAIL_SURFACE) && cinemaOn();
  const detailed = DETAIL_SURFACE && cinemaOn();
  const wild = WILD_TERRAIN_ON && cinemaOn();
  const city = WILD_CITY_ON && cinemaOn();
  const land = FINISH_LAND_ON && wild; // the ground canvas: streets, shores and lamp light
  const nature = FINISH_NATURE_ON && land; // the sharp photo in the same canvas
  const own = nature && !detailed; // the finished game's own text (finish/nature/ground-main.js) in place of all that follows here
  const sea = land && material.userData.groundPart === 'sea'; // the water, the surf and the beach alone, drawn over the tile (finish/land/sea-part.js)
  const rich = material.userData.groundTwin !== true; // FINISH LINE (PACE): false for the short program of the first seconds (finish/pace/ground-twin.js)
  material.onBeforeCompile = (shader, renderer) => {
    previous?.(shader, renderer);
    // SEA_STATE: the regional water colour reads the z11 colour reference. Its
    // sampler is declared by the R25 tile patch (run above, in `previous`) only
    // when that colour term compiles, and sharing it costs no texture unit (the
    // Ultra terrain program already binds 15 of 16). Flag off: the 2026-09-28 call.
    const seaRegion=SEA_REGION_COMPILED&&shader.fragmentShader.includes('uniform sampler2D uR25Ref;')?'seaRegional(uR25Ref,vEarthFlat)':'vec4(0.)';
    const seaArgs=SEA_STATE_ACTIVE?`${rich ? 'earthPixelM' : '4096.'},earthWater,${seaRegion}`:'earthPixelM,earthWaterImagery,earthWater';
    Object.assign(shader.uniforms, EARTH_UNIFORMS);
    if (detailed) Object.assign(shader.uniforms, DETAIL_UNIFORMS);
    Object.assign(shader.uniforms, WORLD_ART_UNIFORMS);
    Object.assign(shader.uniforms, COASTAL_WATER_UNIFORMS);
    Object.assign(shader.uniforms, CINEMATIC_MATERIAL_UNIFORMS);
    // R25 D GROUND (Visuals Enhanced, one-sun sub-flag): the daylight ground
    // value stops being a baked literal and becomes the live normaliser
    // uR25GroundValue (r25GroundFrame writes groundValue x oneSun.groundValueK).
    // Read at COMPILE time through the per-material holder applyR25Terrain
    // attaches (its predicate is world-bend's r25GroundOn('oneSun'), the same
    // one the '-r25g' key token reads) — so this module imports nothing new.
    // No holder / Classic / flag-off: the r25-w0 text byte for byte.
    Object.assign(shader.uniforms,CINEMA_UNIFORMS);
    if (wild) Object.assign(shader.uniforms, WILD_SURFACE_UNIFORMS);
    if (city) Object.assign(shader.uniforms, WILD_CITY_GROUND_UNIFORMS);
    if (land) Object.assign(shader.uniforms, LAND_UNIFORMS, SEA_UNIFORMS, SKY_UNIFORMS);
    if (nature) Object.assign(shader.uniforms, NATURE_GROUND_UNIFORMS);
    const r25Holder = material.userData.__r25Ground;
    const r25Ground = !!r25Holder?.earthGroundOn?.();
    const cinemaBands = cinemaOn();
    if (r25Ground) shader.uniforms.uR25GroundValue = r25Holder.uR25GroundValue;
    // Other source inputs (atlas layout, art constants and feature flags)
    // are module constants. Shadow mode and the detail policy can vary
    // between materials. The incoming shader text may vary on every call.
    const variant = ultraLive && ultraActive.glsl
      ? terrainShadowKey(terrainShadow) + '/' + stableSamples + '/' + detailed + (wild ? '/wild' : '') + (city ? '/city' : '') + (land ? '/land' : '') + (nature ? '/nature' : '') + (sea ? (material.userData.seaRiver ? '/river' : '/sea') : '') + (rich ? '' : '/twin') : null;
    expandSurface(shader, buildSurface, variant, seaRegion, seaArgs, r25Ground, cinemaBands);
  };
  function buildSurface(shader, seaRegion, seaArgs, r25Ground, cinemaBands) {
    let earthDeclarations=declarations;
    const wildRef = wild && shader.fragmentShader.includes('uniform sampler2D uR25Ref;');
    if(detailed && cinemaBands) {
      earthDeclarations=kindDeclarations+STYLIZED_EARTH.bands.map((band,i)=>
        packedEarthBand(i,band.size,EARTH_CLASS_LAYOUT.bands[i],STYLIZED_EARTH.birthSec)).join('\n');
    } else if(cinemaBands)for(let i=0;i<3;i++){
      const [x,y]=EARTH_CLASS_LAYOUT.bands[i],size=STYLIZED_EARTH.bands[i].size*4;
      // Resolve four texels explicitly. Hardware bilinear filtering cannot
      // wrap within one rectangle of the packed atlas, and clamping at each
      // tile edge creates a visible seam. Readiness travels with each texel,
      // so a late neighbour fades in without a straight tile-shaped cut.
      const bandSize=STYLIZED_EARTH.bands[i].size;
      earthDeclarations=earthDeclarations.replace(`vec4 value = texture2D(uEarthMap${i},(slot+inset)/4.0);`,`
      vec2 appearancePixel=(slot+fract(cell))*${bandSize}.0-.5;
      vec2 appearanceBase=floor(appearancePixel),appearanceFraction=fract(appearancePixel);
      vec4 value=vec4(0.);float appearanceReady=0.;
      for(int ay=0;ay<2;ay++)for(int ax=0;ax<2;ax++){
        vec2 at=mod(appearanceBase+vec2(float(ax),float(ay)),${size}.0);
        vec4 texel=textureLod(uEarthAppearance,(vec2(${x}.0,${y}.0)+at+.5)/vec2(${EARTH_APPEARANCE_LAYOUT.width.toFixed(1)},${EARTH_APPEARANCE_LAYOUT.height.toFixed(1)}),0.);
        int bornIndex=int(floor(at.x/${bandSize}.0))+int(floor(at.y/${bandSize}.0))*4;
        float weight=mix(1.-appearanceFraction.x,appearanceFraction.x,float(ax))*mix(1.-appearanceFraction.y,appearanceFraction.y,float(ay));
        weight*=smoothstep(0.,${STYLIZED_EARTH.birthSec.toFixed(1)},uEarthTime-uEarthBorn${i}[bornIndex])*smoothstep(0.,.24,texel.a);
        value+=texel*weight;appearanceReady+=weight;
      }
      value/=max(.00001,appearanceReady);`);
      earthDeclarations=earthDeclarations.replace(`smoothstep(0.0,${STYLIZED_EARTH.birthSec.toFixed(1)},uEarthTime-uEarthBorn${i}[index])*smoothstep(0.0,0.24,value.a)`, 'appearanceReady');
      earthDeclarations=earthDeclarations.replace(`vec2 pixel=(slot+inset)*${bandSize.toFixed(1)}-.5`, `vec2 pixel=(slot+fract(cell))*${bandSize.toFixed(1)}-.5`);
    }
    // Legacy satellite filtering can read the same three geographic rectangles
    // from the appearance atlas. Its half-texel inset and bilinear filter are
    // identical to the three standalone textures. This keeps the sampler count
    // within the baseline on the Classic review arm too.
    else if (CITY_CONTINUITY_ON) for (let i=0;i<STYLIZED_EARTH.bands.length;i++) {
      const [x,y]=EARTH_CLASS_LAYOUT.bands[i], size=STYLIZED_EARTH.bands[i].size;
      earthDeclarations=earthDeclarations.replace(`texture2D(uEarthMap${i},(slot+inset)/4.0)`,
        `texture2D(uEarthAppearance,(vec2(${x}.,${y}.)+(slot+inset)*${size}.)/vec2(${EARTH_APPEARANCE_LAYOUT.width}.,${EARTH_APPEARANCE_LAYOUT.height}.))`);
    }
    if (cinemaBands) {
      // Both atlases contain only level zero. Divergent band coverage must
      // never rely on implicit texture gradients within a fragment quad.
      earthDeclarations = `struct EarthBandSample {
        float amount; float identity; float confidence;
        vec4 kinds; vec4 paint; vec3 natural; vec4 surface;
      };
      vec4 earthClassTexel(vec2 uv){return textureLod(uEarthClasses,uv,0.0);}
      ` + earthDeclarations.replaceAll('texture2D(uEarthClasses,', 'earthClassTexel(');
    }
    if (own) earthDeclarations = groundClassesDecl(EARTH_CLASS_LAYOUT.bands, STYLIZED_EARTH.bands.map((b) => b.size), STYLIZED_EARTH.birthSec);
    // The painterly pass already blends the four nearest class texels. The wild
    // ground needs the same blend for its own edges.
    if (wild) earthDeclarations = earthDeclarations.replaceAll('if(uPainterly>.5){', 'if(uPainterly>.5||uWildTerrain>.5){');
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEarthWorld;\nvarying vec2 vEarthFlat;\nvarying float vEarthHeight;')
      .replace('float bendD = distance( wPos.xz, uBendCenter );', 'vEarthFlat = wPos.xz;vEarthHeight=wPos.y;\nfloat bendD = distance( wPos.xz, uBendCenter );')
      .replace('vec4 mvPosition = viewMatrix * wPos;', 'vEarthWorld = wPos.xyz;\nvec4 mvPosition = viewMatrix * wPos;');
    const underPaving = own && FINISH_AIRPORTS_ON && LEVEL_ON; // the land under an airport's paving is lit as level
    if (underPaving) shader.vertexShader = shader.vertexShader.replace('varying float vEarthHeight;', `varying float vEarthHeight;\n${LEVEL_DECL}`).replace('vEarthHeight=wPos.y;', `vEarthHeight=wPos.y;${LEVEL_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${r25Ground ? '\nuniform float uR25GroundValue;' : ''}
varying vec3 vEarthWorld;
varying vec2 vEarthFlat;
varying float vEarthHeight;${underPaving && !sea ? `\n${LEVEL_DECL}` : ''}
uniform float uEarthOn;${legacySkim ? '\nuniform vec4 uSkim; uniform float uSkimSpan;' : ''}
uniform float uEarthTime;
uniform vec3 uEarthPattern;
uniform vec2 uEarthMaterialPhase;
uniform float uShowcaseGranite;
uniform vec4 uShowcaseCliffs[4];
uniform vec3 uEarthSun;
uniform vec4 uEarthLight;
uniform sampler2D uEarthClasses;
uniform sampler2D uEarthAppearance;
${detailed ? DETAIL_DECL : ''}
${CINEMATIC_MATERIAL_GLSL}
${WORLD_ART_DECL}
${cinemaOn() ? WORLD_TERRAIN_GLSL.replace('pow(luma/pigmentLuma,.14),.84,1.16','pow(luma/pigmentLuma,.38),.65,1.35').replace('*.22+float(id==3.)*.25','*.42+float(id==3.)*.42') : WORLD_TERRAIN_GLSL}
${land ? CINEMA_GLSL : (WATER_GRID_TOP && cinemaBands ? `#define OCEAN_FIELD_TOP ${WATER_GRID_TOP}.0\n#define WATER_GRID_ATLAS\n` : '') + COASTAL_WATER_GLSL}
${CINEMA_PIGMENT_GLSL}
${wild ? WILD_SURFACE_DECL : ''}${city ? WILD_CITY_GROUND_DECL : ''}${land ? LAND_DECL : ''}${nature && !sea ? NATURE_DECL : nature ? `uniform float uNatSeason[9];
${ICE_GLSL}
` : ''}${earthDeclarations}
// A 4096 m period matches the transported origin phase. Unlike absolute
// Mercator noise, this field neither swims with latitude nor jumps on rebases.
float earthNoise(vec2 p) {
  vec2 cell=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  vec4 h=vec4(dot(mod(cell,128.0),vec2(127.1,311.7)),dot(mod(cell+vec2(1,0),128.0),vec2(127.1,311.7)),dot(mod(cell+vec2(0,1),128.0),vec2(127.1,311.7)),dot(mod(cell+vec2(1,1),128.0),vec2(127.1,311.7)));
  h=fract(sin(h)*43758.5453);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
float earthPaintNoise(vec2 p,vec2 period) {
  vec2 cell=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  vec4 h=vec4(dot(mod(cell,period),vec2(127.1,311.7)),dot(mod(cell+vec2(1,0),period),vec2(127.1,311.7)),dot(mod(cell+vec2(0,1),period),vec2(127.1,311.7)),dot(mod(cell+vec2(1,1),period),vec2(127.1,311.7)));
  h=fract(sin(h)*43758.5453);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
`);
    if (sea) { shader.fragmentShader = seaPart(shader.fragmentShader, own ? 'earthClasses(vEarthFlat, 0.);' : seaBands(earthBandBlends(cinemaBands, SEA_BAND, true)), STYLIZED_EARTH.materials.repeatM.toFixed(1), terrainShadow ? 'earthTerrainLit' : '1.', material.userData.seaRiver === true); if (terrainShadow) applyTerrainShadowPatch(shader, terrainShadow); return; }
    if (own) {
      const f = shader.fragmentShader, face = f.includes('varying vec3 vHillNW;') ? 'normalize(vHillNW)' : 'vec3(0., 1., 0.)';
      // Street light is painted from above: down a steep hillside it would run in streaks. Far off the map of slopes is smooth, the hill's own faces are not.
      const level = `vec3 lampFace = cross(dFdx(vEarthWorld), dFdy(vEarthWorld)); float lampLevel = smoothstep(.80, .94, min(${face}.y, abs(lampFace.y) / max(length(lampFace), 1e-9)));
float lampFar = 1. - uLandMix.w * smoothstep(2400., 6000., length(vEarthWorld - cameraPosition) / max(uEarthPattern.z, 1.)); // there each lamp is a point of its own (finish/land/carpet.js), its pool would be a stroke\n`;
      shader.fragmentShader = natureScans(natureLight(f
        .replace('#include <color_fragment>', groundMain(STYLIZED_EARTH.materials.repeatM.toFixed(1), { read: LAND_READ, photo: NATURE_PHOTO_READ, water: LAND_WATER,
          wild: rich ? natureGround(wildSurfaceLand(f.includes('vec3 r25ReliefN('), wildRef, f.includes('uniform float uLodFadeMix;'))) : '', city: city ? WILD_CITY_GROUND : '',
          lift: natureLiftText(face), season: natureSeasonText(face, rich), paint: landPaintText(`${face}.y`, city, wildRef), onPaint: NATURE_ON_PAINT }))
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${rich ? WILD_SURFACE_NORMAL : ''}${LAND_NORMAL}${underPaving ? LEVEL_NORMAL : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .93, clamp(dot(earthNatural, vec3(1.)), 0., 1.));${LAND_ROUGHNESS}${nature && !sea && rich ? 'roughnessFactor = mix(roughnessFactor, .07, natPond);' : ''}`)
        .replace('#include <opaque_fragment>', `${level}${DISTRICT_GLOW.replace('district=', 'district=lampLevel*')}${LAND_LAMPS.replace('(4. *', '(lampFar * lampLevel * 4. *')}${WATER_TAG}\n#include <opaque_fragment>${LAND_WET}`)));
      if (terrainShadow && rich) applyTerrainShadowPatch(shader, terrainShadow); // without LIGHT's maps
      return;
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
float earthWater = 0.0;
float earthPixelM = 1.0;
vec3 earthWaterImagery = vec3(0.0);
float earthBuilt = 0.0;
float earthWood = 0.0;
float earthCanopyHeight = 0.0;
float earthCanopyAmount = 0.0;
float earthMaterial = -1.0;
float earthMaterialWeight = 0.0;
vec3 earthNatural=vec3(0.);
vec2 cinemaRockGradient=vec2(0.);
float cinemaRockAmount=0.0;
vec4 earthTex = vec4(0.5,0.5,0.5,0.9);
vec4 earthRelief = vec4(0.5,0.5,0.5,1.0);
// Phase in physical metres is supplied separately: constant metre scale at every latitude.
vec2 earthUV = (vEarthFlat / max(1.0,uEarthPattern.z) + uEarthMaterialPhase) / ${STYLIZED_EARTH.materials.repeatM.toFixed(1)};
vec2 earthMetres = vEarthFlat + uEarthPattern.xy;
vec2 earthDomain = earthMetres * 0.00076699039394282;
// The water mask branches later; derive its footprint while the whole quad
// is active so shoreline pixels have the same filtering as interior water.
vec2 earthWaterUV=earthDomain*419.;
float earthWaterFootprint=max(length(dFdx(earthWaterUV)),length(dFdy(earthWaterUV)));
if (uEarthOn > 0.5) {${land ? `
  ${LAND_READ}` : ''}
  vec3 source = diffuseColor.rgb;
  vec3 worldSource=source;
  // Satellite imagery remains the geographic guide. Its high-frequency tree
  // speckle and baked shadows no longer act as the finished natural material.
  // Mips preserve broad real field/geological variation without extra textures.
  #ifdef USE_MAP
  if(uWorldArt>.5)worldSource=texture2D(map,vMapUv,uCohesiveWorld>.5?1.5:uCinema>.5?0.:3.).rgb;
  #ifdef SCENERY_COLOR_REF
  if(uWorldArt>.5)worldSource *= sceneryGain;
  #endif
  #endif
${nature ? `  ${NATURE_PHOTO_READ}\n` : ''}  float sourceLuma = dot(source,vec3(0.2126,0.7152,0.0722));
  // Keep unknown geography, but remove the old lifted photographic black level.
  // This changes material albedo before lighting, not exposure or the final image.
  float quietValue = mix(sourceLuma,pow(max(sourceLuma,0.002),1.08)*0.92,uEarthLight.x*0.65);
  vec3 authored = mix(vec3(sourceLuma),source,1.18)*quietValue/max(0.002,sourceLuma);
  vec3 earthFallback = authored;
  // A broad woodland polygon can include dry soil and exposed rock. Use the
  // imagery's local chroma to modulate its lushness, without changing geometry
  // or inferring new landcover. Bright arid ground must not become green carpet.
  float vegetationSupport = smoothstep(-0.02,0.16,(source.g-max(source.r,source.b))/max(0.02,sourceLuma));
  float worldGreen=(worldSource.g-max(worldSource.r,worldSource.b))/max(.025,dot(worldSource,vec3(.2126,.7152,.0722)));
  float worldFoliage=smoothstep(.08,.38,worldGreen);
  float coverage = 0.0;
  ${earthBandBlends(cinemaBands,`
    float water = smoothstep(0.68,0.99,surface.a);
    float rawClassification = clamp((surface.a*255.0-64.0)/64.0,0.0,1.0);
    float classified = rawClassification;
    float wood = uPainterly>.5${wild ? '||uWildTerrain>.5' : ''}?kinds.x:float(identity==2.);
    float worldDistance=length(cameraPosition-vEarthWorld)/max(1.0,uEarthPattern.z);
    float worldRange=1.-smoothstep(${WORLD_ART.fullRangeM.toFixed(1)},${WORLD_ART.fadeRangeM.toFixed(1)},worldDistance);
    if(uWorldArt>.5)classified=mix(classified,max(classified,worldPaint.a),worldRange);
    // The cinema response below replaces authored albedo outright. Preserve
    // every mask, material weight and water response shared by both paths.
    if(uCinema<=.5){
      vec3 surfaceColor = surface.rgb/max(rawClassification,1.0/64.0);
      // Category data establishes the material, not the crop's current color or
      // reflectance. Preserve photographic field/forest variation instead of
      // lifting every classified patch toward the same pale palette value.
      float paletteLuma=dot(surfaceColor,vec3(.2126,.7152,.0722));
      float nearSurface = 1.0-smoothstep(900.0,2600.0,length(cameraPosition-vEarthWorld)/max(1.0,uEarthPattern.z));
      // At low flight the classified surface owns its albedo. Bounded photographic
      // variation preserves fields without treating baked shadows as material.
      float macroValue = clamp(sqrt(max(.01,sourceLuma)/max(.025,paletteLuma)),.65,1.25);
      vec3 albedo = surfaceColor*macroValue;
      float materialWeight = mix(.55,.94,nearSurface);
      // WorldCover's bare/sparse class does not distinguish sand, soil and rock.
      // Keep its photographic color; only the resolved mineral detail is shared.
      if(identity==14.0){ materialWeight=.55*nearSurface; albedo=mix(vec3(.19,.16,.12),source, .5)*macroValue; }
      if(identity==3.0){ materialWeight=mix(.15,.88,nearSurface); albedo=mix(surfaceColor,source,.25)*macroValue; }
      if(uPainterly>.5){
        // Broad authored colour is local; imagery carries far structure and all
        // unclassified/developed geography. No class or occupancy is invented.
        float paintNear=1.0-smoothstep(${PAINTERLY.nearM.toFixed(1)},${PAINTERLY.farM.toFixed(1)},length(cameraPosition-vEarthWorld)/max(1.0,uEarthPattern.z));
        float fieldValue=clamp(pow(max(.01,sourceLuma)/max(.025,paletteLuma),.22),.78,1.14);
        vec3 paintAlbedo=surfaceColor*fieldValue;
        // Interpolate RESPONSE as well as palette. Branching on a nearest ID
        // stamped a grid even with a filtered colour/coverage atlas. The same
        // four categorical samples provide continuous, conservative weights.
        paintAlbedo=mix(paintAlbedo,source,kinds.z*.32);
        // Grass/shrub labels include dry seasonal cover. In particular a dark,
        // slightly green photographic shadow is not evidence for bright grass.
        // Preserve its value and bound the pigment shift before applying the
        // chroma witness. This keeps the classified map from painting its pixels
        // onto barren mountains while retaining authored washes on real fields.
        float pigmentLuma=max(.002,dot(paintAlbedo,vec3(.2126,.7152,.0722)));
        vec3 vegetationPigment=clamp(paintAlbedo*sourceLuma/pigmentLuma,source*.85,source*1.15);
        paintAlbedo=mix(paintAlbedo,vegetationPigment,kinds.y);
        paintAlbedo=mix(paintAlbedo,source,kinds.y*(1.0-vegetationSupport));
        albedo=mix(source,paintAlbedo,paintNear*.90);
        materialWeight=.94*paintNear*(1.0-kinds.w);
      }
      if(uWorldArt>.5){
        vec3 worldAlbedo=worldPaint.rgb+albedo*(1.-worldPaint.a);
        albedo=mix(albedo,worldAlbedo,worldRange);
        materialWeight=mix(materialWeight,1.,worldRange*worldPaint.a);
        // The appearance atlas feathers EVERY category to the photographic
        // base. Natural-to-natural boundaries now have a continuous material,
        // so keep their coverage instead of exposing a dark photographic ring.
        // Excluded classes have zero alpha in worldPaint and retain that mask.
      }
      // Photographic field boundaries remain; baked shadows no longer dominate.
      authored = mix(authored,mix(earthFallback,mix(earthFallback,albedo,materialWeight),classified),amount);
    }
    earthWater = mix(earthWater,water,amount);
    earthBuilt = mix(earthBuilt,float(identity==7.0)*classified,amount);
    earthWood = mix(earthWood,wood*classified,amount);
    float nextLayer=cmLayer(identity);
    // A different material fades through the photographic base before its ID
    // switches. Switching two fully weighted IDs at the midpoint made a pop
    // whenever a finer classification arrived with a different surface family.
    float nextWeight=nextLayer<0.0?0.0:classified;
    if(uPainterly>.5)nextWeight*=paintConfidence;
    if(nextLayer==earthMaterial) earthMaterialWeight=mix(earthMaterialWeight,nextWeight,amount);
    else if(amount<=0.5) earthMaterialWeight*=1.0-smoothstep(0.0,0.5,amount);
    else {earthMaterial=nextLayer;earthMaterialWeight=nextWeight*smoothstep(0.5,1.0,amount);}
    coverage = mix(coverage,classified,amount);${nature ? 'natCrop=mix(natCrop,float(identity==3.)*classified,amount);' : ''}
    earthNatural=mix(earthNatural,natural*classified,amount);
  `, rich)}
${land ? `  ${LAND_WATER}\n` : ''}  if(uCinema>.5){
    // Real geology, snow lines and field detail survive at native texture LOD.
    // Classification steers the response, not a replacement flat pigment.
    // Use one geographic base across unknown, natural and developed classes.
    // A ready finer tile must not recolor a whole rectangle of scenery. The
    // classification still owns water, surface detail and physical response.
    // Keep the existing pigment/shading. A restrained share of the already
    // sampled mip removes photographic speckle without recoloring category
    // rectangles or changing detail density. Off is exactly the old source.
    vec3 cinemaSource=mix(source,worldSource,.22*uCohesiveWorld);
    float cinemaLuma=mix(sourceLuma,dot(worldSource,vec3(.2126,.7152,.0722)),.22*uCohesiveWorld);${PHOTO_SURFACES_ON&&rich?`
    #ifdef USE_MAP
    // A single orthophoto has no reliable intrinsic/shadow separation. Use
    // only a local, cooler-than-neighbours, underexposed patch in mapped
    // built-up ground as evidence. Open water, runway paint, dark neutral
    // asphalt and unmapped land retain their original ground radiometry.
    vec2 photoMapX=dFdx(vMapUv),photoMapY=dFdy(vMapUv);
    float photoFootM=max(length(dFdx(vEarthFlat)),length(dFdy(vEarthFlat)))/max(1.,uEarthPattern.z);
    if(earthBuilt*(1.-earthWater)>.001){
    float photoSpread=max(1.,15./max(.008,photoFootM));
    vec3 photoArea=textureGrad(map,vMapUv,photoMapX*photoSpread,photoMapY*photoSpread).rgb;
    #ifdef SCENERY_COLOR_REF
    photoArea*=sceneryGain;
    #endif
    float photoAreaY=dot(photoArea,vec3(.2126,.7152,.0722));
    float photoShade=smoothstep(.10,.68,1.-cinemaLuma/max(.008,photoAreaY));
    vec2 photoBands=(cinemaSource.br+.018)/(photoArea.br+.018);
    float photoSkyChrom=smoothstep(.06,.66,photoBands.x/max(.11,photoBands.y)-1.);
    vec2 photoMargin=min(vMapUv,1.-vMapUv)/max(vec2(.000001),photoSpread*(abs(photoMapX)+abs(photoMapY)));
    float photoConfidence=earthBuilt*(1.-earthWater)*photoShade*photoSkyChrom*smoothstep(.4,2.,min(photoMargin.x,photoMargin.y));
    // Restore a bounded portion of missing irradiance before applying the
    // present sun, cloud and DEM shadows. Never divide out a near-black pixel.
    float photoGain=min(.65,max(0.,photoAreaY-cinemaLuma)/max(.045,cinemaLuma))*.68*photoConfidence;
    cinemaSource+=cinemaSource*photoGain;cinemaLuma=dot(cinemaSource,vec3(.2126,.7152,.0722));
    }
    #endif`:''}
    authored=mix(vec3(cinemaLuma),cinemaSource,1.035)*.88;
    if(uCinemaArt>.5){
      // Preserve native imagery's geography while giving the known material
      // families distinct pigment. Unknown/developed areas keep source hue.
      float mineral=clamp(earthNatural.x,0.,1.);
      float foliage=clamp(earthWood+earthNatural.y,0.,1.)*vegetationSupport;
      vec3 pigment=cinemaPigment(cinemaSource,1.27)*.86;
      pigment*=mix(vec3(1.),vec3(1.055,.98,.90),mineral*.65);
      pigment*=mix(vec3(1.),vec3(.86,1.045,.88),foliage*.60);
      authored=mix(authored,pigment,uCinemaLight.x);
    }
  }
  // Broad soil variation plus analytically filtered close detail. No noise textures.
  float pixelM = max(length(dFdx(earthMetres)),length(dFdy(earthMetres))) / max(1.0,uEarthPattern.z);
  float cameraM=length(cameraPosition-vEarthWorld)/max(1.0,uEarthPattern.z);
  // Water reads these after lighting, in non-uniform control flow, so take
  // the footprint and the (already fetched) imagery here, where it is uniform.
  earthPixelM=pixelM;earthWaterImagery=worldSource;
  earthMaterialWeight *= uCinematicMaterials*(1.0-smoothstep(${STYLIZED_EARTH.materials.fadeStartM.toFixed(1)},${STYLIZED_EARTH.materials.fadeEndM.toFixed(1)},cameraM))*(1.0-earthWater);
  ${stableSamples ? 'vec2 materialDx=dFdx(earthUV), materialDy=dFdy(earthUV);' : ''}
${rich ? `  if(earthMaterial>=0.0 && earthMaterialWeight>0.001){
    ${stableSamples ? `// The class changes across a land-use boundary. Only differentiate the
    // continuous coordinates, then apply this fragment's material scale.
    float scale=cmUVScale(earthMaterial);
    vec3 materialUV=vec3(earthUV*scale,earthMaterial);
    earthTex=textureGrad(uCinematicColor,materialUV,materialDx*scale,materialDy*scale);
    earthRelief=textureGrad(uCinematicDetail,materialUV,materialDx*scale,materialDy*scale);` : 'earthTex=cmColor(earthUV,earthMaterial);earthRelief=cmDetail(earthUV,earthMaterial);'}
    // Multiplicative material detail keeps local imagery markings and colour hierarchy.
    vec3 materialDetail=clamp(earthTex.rgb*2.05,vec3(.50),vec3(1.45));
    if(uMaterialScans>.5){
      // The photograph still owns land colour; scans supply resolved surface
      // structure. Leaf litter cannot turn a green meadow brown.
      float scanValue=dot(earthTex.rgb,vec3(.2126,.7152,.0722));
      materialDetail=vec3(clamp(.76+scanValue*.8,.76,1.22));
      materialDetail*=mix(.92,1.,earthRelief.a);
    }
    authored *= mix(vec3(1.0),materialDetail,earthMaterialWeight*mix(.62,.32,uCinema));
    // Known pavement gets its own albedo. Bright photographic markings remain
    // above it; centreline-only airports continue to retain their source imagery.
    if(earthMaterial<1.5){
      vec3 paving=earthMaterial<.5?vec3(.085,.090,.092):vec3(.30,.29,.265);
      float marking=smoothstep(.32,.67,sourceLuma);
      vec3 pavement=paving*clamp(earthTex.rgb*2.3,vec3(.55),vec3(1.45));
      pavement=mix(pavement,source*.80,marking*.86);
      authored=mix(authored,pavement,earthMaterialWeight*.82);
    }
  }
` : ''}  // Apply the albedo range after classification as well: grading only the
  // source photograph left mapped developed land and grass just as washed out.
  // Snow retains its high reflectance. Night keeps the existing visibility floor.
  float daylightMaterial=uCinematicMaterials*uEarthLight.x;
  if(uCinema<.5)authored*=mix(1.0,earthMaterial==7.0?.93:${r25Ground ? 'uR25GroundValue' : STYLIZED_EARTH.materials.groundValue.toFixed(2)},daylightMaterial);
  // Medium-scale soil/grass/rock variation stays visible between fine texels
  // and whole geographic fields. No invented roads, parcels or surface classes.
  float mediumAmount=coverage*(1.0-earthWater)*uCinematicMaterials*(1.0-smoothstep(12.0,40.0,pixelM));
  float groundStructure=earthNoise(earthUV*.125)-.5;
  if(${rich ? 'uPainterly>.5' : 'false'}){
    // Two octave, world-locked washes. Footprint filtering retires the strokes
    // before minification; the transported 4096 m phase has no rebase seam.
    float wash=earthPaintNoise(earthUV*.03125,vec2(32.0))-.5;
    float stroke=earthPaintNoise(earthUV*vec2(.125,.03125),vec2(128.0,32.0))-.5;
    groundStructure=wash*.72+stroke*.28*(1.0-smoothstep(2.0,10.0,pixelM));
  }
  authored*=1.0+groundStructure*.28*mediumAmount;
  if(uWorldArt>.5&&uCinema<.5){
    // Broad, world-locked material variation reads at flight altitude. Avoid
    // adding subpixel grain to terrain that already carries photographic noise.
    float worldWash=earthPaintNoise(earthUV*.00390625,vec2(4.))-.5;
    authored*=1.+worldWash*.18*coverage*(1.-earthWater);
  }
  // Distant woodland retains a broad canopy value; resolved forest texture
  // responds to the real sun without placing millions of individual trees.
  float canopyDetail = 1.0-smoothstep(4.0,18.0,pixelM);
  float canopy = earthNoise(earthUV*.25);
  // Differentiate only the continuous height field. Differentiating the
  // categorical mask drew false black "cliffs" around every forest pixel.
  earthCanopyHeight=canopy*6.0;
  earthCanopyAmount=earthWood*canopyDetail*uCinematicMaterials;
  if(uCinema>.5${wild ? '&&uWildTerrain<.5' : ''}){
    vec3 mineralN=${shader.fragmentShader.includes('varying vec3 vHillNW;')?'normalize(vHillNW)':'vec3(0.,1.,0.)'};
${WATER_DYNAMICS_ON?`    // Suppress water climbing the steep, raised face of a sea cliff.
    earthWater*=1.-(1.-smoothstep(.65,.93,abs(mineralN.y)))*smoothstep(3.,8.,vEarthHeight);
`:''}    float regionalCliff=0.;
    if(uShowcaseGranite>.5){
      for(int mask=0;mask<4;mask++){
        vec4 bounds=uShowcaseCliffs[mask];
        float coverage=1.-smoothstep(.62,1.,length((vEarthFlat-bounds.xy)/bounds.zw));
        regionalCliff=max(regionalCliff,coverage);
      }
      regionalCliff*=smoothstep(.22,.55,1.-abs(mineralN.y))*(1.-earthWater);
      earthNatural.x=max(earthNatural.x,regionalCliff);
      earthCanopyAmount*=1.-regionalCliff;
    }
    vec3 weight=pow(abs(mineralN),vec3(4.));weight/=max(.0001,dot(weight,vec3(1.)));
    vec3 p=vec3(earthUV.x*4.,vEarthHeight,earthUV.y*4.);
    // A cliff pixel spans height as well as map distance. The XZ-only ground
    // footprint underestimates vertical minification and keeps fine bump
    // detail alive on near-vertical faces after it has become subpixel.
    vec3 rockDx=dFdx(p),rockDy=dFdy(p);
    float rockPixelM=max(length(rockDx),length(rockDy));
    ${detailed ? DETAIL_MINERAL : `
    // Triplanar fractures remain defined on cliffs. Metre-scale coordinates
    // and octave retirement keep the surface stable through motion/rebases.
    float coarse=earthNoise(p.yz/32.)*weight.x+earthNoise(p.xz/32.)*weight.y+earthNoise(p.xy/32.)*weight.z;
    float fine=earthNoise(p.yz/8.)*weight.x+earthNoise(p.xz/8.)*weight.y+earthNoise(p.xy/8.)*weight.z;
    // Differentiate only raw height fields. The footprint is itself a first
    // derivative: differentiating a height multiplied by that footprint would
    // ask GLSL for undefined higher derivatives and create false relief.
    float rockCoarseHeight=(1.-abs(coarse*2.-1.))*2.4;
    float rockFineHeight=(fine-.5)*.65;
    vec2 rockCoarseGradient=vec2(dFdx(rockCoarseHeight),dFdy(rockCoarseHeight));
    vec2 rockFineGradient=vec2(dFdx(rockFineHeight),dFdy(rockFineHeight));
    float rockFineResolved=1.-smoothstep(2.,8.,rockPixelM);
    cinemaRockGradient=rockCoarseGradient+rockFineGradient*rockFineResolved;
    cinemaRockAmount=earthNatural.x*(1.-smoothstep(12.,40.,rockPixelM))*(1.-earthWater);
    // Existing DEM normal and triplanar field replace stretched imagery on
    // steep mineral faces. No new samples, textures or density increase.
    float cliff=max(regionalCliff,smoothstep(.45,.82,1.-abs(mineralN.y))*earthNatural.x*(1.-earthWater)*uCohesiveWorld);
    vec3 rockHue=worldSource/max(.025,dot(worldSource,vec3(.2126,.7152,.0722)));
    vec3 rockPaint=mix(vec3(.31,.285,.25),rockHue*.29,.34)*(1.+(coarse-.5)*.13);
    authored=mix(authored,rockPaint,cliff*.68);
    if(uMaterialScans>.5){
      // The scan-height sample and its first derivatives need every fragment
      // in the quad. Keep them inside this UNIFORM branch, before the spatial
      // mineral mask. A mask edge must not become a new bump-map boundary.
      vec4 scanShape=cmDetail(p.yz/4.,5.)*weight.x+cmDetail(p.xz/4.,5.)*weight.y+cmDetail(p.xy/4.,5.)*weight.z;
      float rockScanHeight=(scanShape.b-.5)*.38;
      vec2 rockScanGradient=vec2(dFdx(rockScanHeight),dFdy(rockScanHeight));
      float scanNear=1.-smoothstep(450.,1600.,cameraM);
      float scanResolved=1.-smoothstep(1.5,5.,rockPixelM);
      float rockScanWeight=scanNear*scanResolved*float(cinemaRockAmount>.001);
      cinemaRockGradient=mix(cinemaRockGradient,rockScanGradient,rockScanWeight);
      if(cinemaRockAmount>.001){
      // Same two array samplers; no third terrain texture unit. Projection
      // follows the measured slope, so the cliff doesn't stretch a top-down map.
      // Explicit gradients keep texture LOD defined in this spatial branch.
      float scanScale=cmUVScale(5.)/4.;
      vec4 scanRock=textureGrad(uCinematicColor,vec3(p.yz*scanScale,5.),rockDx.yz*scanScale,rockDy.yz*scanScale)*weight.x
        +textureGrad(uCinematicColor,vec3(p.xz*scanScale,5.),rockDx.xz*scanScale,rockDy.xz*scanScale)*weight.y
        +textureGrad(uCinematicColor,vec3(p.xy*scanScale,5.),rockDx.xy*scanScale,rockDy.xy*scanScale)*weight.z;
      float mineralValue=dot(scanRock.rgb,vec3(.2126,.7152,.0722));
      vec3 mineralAlbedo=mix(vec3(mineralValue),scanRock.rgb,.28)*mix(.88,1.,scanShape.a);
      authored=mix(authored,mineralAlbedo,cliff*scanNear*.58);
      // Granite is a light, neutral mineral. Keep broad fractures at distance
      // while retiring the repeating scan; no forest colour or baked wall stripes.
      // Broad weathering follows vertical fracture fields, not tile UVs or
      // horizontal sine bands. Filter the fine grain before it becomes noise.
      // Vertical changes are eight times slower than horizontal changes.
      // Warping the periodic domain breaks a single rectangular value grid;
      // every horizontal period still divides the transported 4096 m phase.
      float fractures=earthPaintNoise(p.yz*vec2(.0078125,.0625)+vec2(coarse*1.4,coarse*.28),vec2(32.,256.))*weight.x
        +earthPaintNoise(p.xz*.03125+vec2(coarse*.3),vec2(128.))*weight.y
        +earthPaintNoise(p.xy*vec2(.0625,.0078125)+vec2(coarse*.28,coarse*1.4),vec2(256.,32.))*weight.z;
      vec3 granite=${SCENIC_LIGHT_ON ? 'mix(vec3(.13,.143,.165),vec3(.49,.472,.435),smoothstep(.1,.91,fractures*.72+coarse*.28))' : 'mix(vec3(.285,.29,.295),vec3(.365,.36,.35),fractures)'};
      granite*=1.+(fine-.5)*.10*(1.-smoothstep(2.,8.,rockPixelM));
      granite=mix(granite,mineralAlbedo,scanNear*.48);
      authored=mix(authored,granite,regionalCliff*.90);
      // Keep relief smooth on receding faces. Derivatives retire the detail,
      // and the existing aerial perspective remains the far-field owner.
      earthMaterialWeight*=1.-cliff;
      }
    }
    authored*=1.+(coarse-.5)*.16*cinemaRockAmount;
    if(uCinemaArt>.5){
      // Use the existing irregular triplanar field for broad weathering.
      // A height-only 18 m sine previously drew evenly spaced contour rings
      // onto every mineral face, including granite outside showcase masks.
      // The same continuous rock relief above already supplies the bump;
      // adding periodic height to it etched those painted rings into lighting.
      float mineral=cinemaRockAmount*uCinemaLight.x;
      authored*=1.+(coarse-.5)*.12*mineral*(1.-regionalCliff);
      cinemaRockAmount*=1.+.25*uCinemaLight.x;
    }
    `}
    earthCanopyAmount*=.45;
  }
  authored *= 1.0-earthWood*.16+earthWood*canopyDetail*(canopy-.5)*.20;
  ${detailed ? DETAIL_LAND : ''}${wild && rich ? (nature ? natureGround : String)(wildSurfaceLand(shader.fragmentShader.includes('vec3 r25ReliefN('), wildRef, shader.fragmentShader.includes('uniform float uLodFadeMix;'))) : ''}${city ? WILD_CITY_GROUND : ''}${nature ? natureLiftText(shader.fragmentShader.includes('varying vec3 vHillNW;') ? 'vHillNW' : 'vec3(0., 1., 0.)') : ''}${nature ? natureSeasonText(shader.fragmentShader.includes('varying vec3 vHillNW;') ? 'normalize(vHillNW)' : 'vec3(0., 1., 0.)', rich) : ''}${land ? landPaintText(shader.fragmentShader.includes('varying vec3 vHillNW;') ? 'normalize(vHillNW).y' : '1.', city, wildRef) : ''}${nature ? NATURE_ON_PAINT : ''}
  // Developed ground loses the daylight photograph's pale fill. Actual street
  // and entrance pools are added later by the existing light receiver.
  if(uCinema<.5)authored*=mix(vec3(1.),vec3(.42,.50,.67),earthBuilt*uUrbanArt*uEarthLight.y);${CITY_NIGHT_ON && !FINISH_IMAGE_ON ? `
  if(uCinema>.5 && uCinemaLight.y>0.){
    // Compress the bright sand/concrete of the daylight photo. Keep detail
    // in darker ground and leave the separate water and emitter terms alone.
    float pale=smoothstep(.04,.50,dot(authored,vec3(.2126,.7152,.0722)));
    authored*=1.-uCinemaLight.y*(.09+.48*pale);
  }` : ''}
  diffuseColor.rgb = max(authored,vec3(0.0));
}
`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
// cmNormal evaluates first derivatives, so call it for the whole quad. A zero
// strength retains the normal where the spatial material mask has no coverage.
${rich ? 'normal=cmNormal(normal,-vViewPosition,earthUV,earthRelief.xy,earthMaterialWeight>.001?earthMaterialWeight*mix(.68,.35,uCinema):0.);' : ''}
// Broad forest crowns respond to the actual scene lights between individual
// trees. This replaces the old regular sine-grid shading, without new geometry.
vec3 earthDx=dFdx(-vViewPosition),earthDy=dFdy(-vViewPosition);
vec3 earthR1=cross(earthDy,normal),earthR2=cross(normal,earthDx);
float earthDet=dot(earthDx,earthR1);
vec2 earthCanopyGradient=vec2(dFdx(earthCanopyHeight),dFdy(earthCanopyHeight));
if(abs(earthDet)>1e-8){
  vec3 earthGradient=sign(earthDet)*(earthCanopyGradient.x*earthR1+earthCanopyGradient.y*earthR2);
  vec3 rockGradient=sign(earthDet)*(cinemaRockGradient.x*earthR1+cinemaRockGradient.y*earthR2);
  normal=normalize(abs(earthDet)*normal-earthGradient*earthCanopyAmount-rockGradient*cinemaRockAmount);
}
${wild && rich ? WILD_SURFACE_NORMAL : ''}${land ? LAND_NORMAL : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,earthTex.a,earthMaterialWeight*.65);
if(uCinema>.5)roughnessFactor=mix(roughnessFactor,.93,clamp(dot(earthNatural,vec3(1.)),0.,1.));${land ? LAND_ROUGHNESS : ''}${nature && !sea && rich ? 'roughnessFactor = mix(roughnessFactor, .07, natPond);' : ''}
`)
      .replace('#include <opaque_fragment>', `${DISTRICT_GLOW}${land ? LAND_LAMPS : ''}
${land ? WATER_TAG : `if (uEarthOn > 0.5 && earthWater > 0.001) {
  float day = uEarthLight.x, night = uEarthLight.y, overcast = uEarthLight.z;
${WATER_DYNAMICS_ON ? `  vec3 view = normalize(cameraPosition-vEarthWorld);
  vec3 water=coastalWater(vec3(vEarthFlat.x,vEarthHeight,vEarthFlat.y),earthUV*${STYLIZED_EARTH.materials.repeatM.toFixed(1)},view,uEarthSun,uWorldKey,day,night,overcast,uSeaTime,${seaArgs});
` : `  float t = mod(uEarthTime,628.31853);
  float ripple = 1.0-smoothstep(0.4,2.0,earthWaterFootprint);
  vec3 wn = normalize(vec3(sin(dot(earthDomain,vec2(419.0,317.0))+t*.4)*0.014*ripple,1.0,cos(dot(earthDomain,vec2(-157.0,463.0))-t*.3)*0.012*ripple));
  vec3 view = normalize(cameraPosition-vEarthWorld);
  float fresnel = pow(1.0-clamp(dot(wn,view),0.0,1.0),4.0);
  vec3 sky = mix(vec3(0.014,0.025,0.047),vec3(0.24,0.40,0.54),day);
  sky = mix(sky,vec3(dot(sky,vec3(.2126,.7152,.0722))),overcast*.52);
  vec3 water = mix(mix(vec3(.006,.017,.025),vec3(.035,.15,.19),day),sky,.12+fresnel*.76);
  float glint = pow(max(dot(reflect(-view,wn),uEarthSun),0.0),90.0)*day*(1.0-overcast);
  water += vec3(1.0,.84,.62)*glint*.7;
  water += vec3(.008,.014,.025)*night;
  if(uWorldArt>.5){
    vec3 deep=mix(vec3(.009,.025,.050),vec3(.018,.125,.165),day);
    vec3 reflection=mix(vec3(.055,.10,.19),vec3(.27,.48,.61),day);
    vec3 artWater=mix(deep,reflection,.16+.72*fresnel);
    artWater+=vec3(1.,.86,.64)*glint*1.3;
    vec3 moon=reflect(-view,wn);
    artWater+=vec3(.19,.32,.56)*pow(max(0.,dot(moon,uWorldKey)),48.)*night*(1.-overcast);
    water=artWater;
  }
  // Sea-level eligibility is geographic height, before the visual Earth bend.
  // A bent sea drops below -5 m at range; testing it cut reflections on/off.
  if(uUrbanArt>.5)water=coastalWater(vec3(vEarthFlat.x,vEarthHeight,vEarthFlat.y),earthUV*${STYLIZED_EARTH.materials.repeatM.toFixed(1)},view,uEarthSun,uWorldKey,day,night,overcast,uEarthTime,${seaArgs});
`}${legacySkim ? `  if(uSkim.w>.001 && earthWater>.7) {
    vec2 offset=(vEarthFlat-uSkim.xy)/max(1.,uEarthPattern.z);
    vec2 track=vec2(sin(uSkim.z),-cos(uSkim.z));
    float aft=-dot(offset,track);
    float width=abs(dot(offset,vec2(-track.y,track.x)))/uSkimSpan;
    float influence=uSkim.w*smoothstep(-3.,6.,aft)*(1.-smoothstep(9.,46.,aft))*(1.-smoothstep(.4,1.45,width));
    float ripples=sin(1.8*aft+7.*width-8.*t)*ripple;
    water*=1.+influence*(.09+.23*ripples);
    water+=vec3(.05,.08,.09)*day*influence*(.6+.4*ripples);
  }
` : ''}  float coastWeight=mix(earthWater,smoothstep(0.,1.,earthWater),uCohesiveWorld);
  outgoingLight = mix(outgoingLight,water,coastWeight);
  #ifdef FLY_IMAGE // FINISH LINE (IMAGE): the sea mirrors the sky, so the shadow of a cloud takes only a little of its light
  reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,outgoingLight*.72,coastWeight);reflectedLight.indirectSpecular*=1.-coastWeight;
  #endif
}`}
#include <opaque_fragment>${land ? LAND_WET : ''}`);
    // TRUE_SCALE: the water's view ray is a TRUE direction (its normal and the
    // sun it reflects are). Untouched when the flag is off.
    if (!land) shader.fragmentShader = trueScaleShader('earth-surface-water', shader.fragmentShader, [
      ['vec3 view = normalize(cameraPosition-vEarthWorld);', 'vec3 view = tsTrueRayFromScene(cameraPosition-vEarthWorld,viewMatrix);'],
    ]);
    if(!land&&(PHOTO_SURFACES_ON||WATER_DYNAMICS_ON)&&SEA_STATE_ACTIVE&&cinemaOn()){
      shader.fragmentShader='#define PHOTO_WATER_IBL\n'+shader.fragmentShader.replace('void main() {',waterEnvironment(WATER_DYNAMICS_ON)+'\nvoid main() {');
    }
    if (terrainShadow && !rich) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat earthTerrainLit=1.; // the sea asks for it');
    if (terrainShadow && rich) {
      applyTerrainShadowPatch(shader, terrainShadow);
      // The packed band removed a sampler. Spend it on the native filtered
      // DFG table, avoiding four packed uniform lookups per integration.
      if (!detailed) applyTerrainDfg(shader);
    }
    if (nature) shader.fragmentShader = natureScans(natureLight(shader.fragmentShader));
    if (CITY_CONTINUITY_ON) applyCityMass(shader,EARTH_APPEARANCE_LAYOUT);
    // This text only ever runs with the cinema look on (a style switch recompiles).
    // Saying so lets the compiler drop the older paths: half the link time.
    if (wild) shader.fragmentShader = shader.fragmentShader.replace('uniform float uCinema;', 'const float uCinema = 1.;');
  }
  material.customProgramCacheKey = () => `${key}-earth-surface-${legacySkim ? 'skim1-' : WATER_KEY}${SEA_STATE_ACTIVE ? (SEA_REGION_COMPILED ? 'v14-sea-region' : 'v14-sea-uniform') : 'v12-cinema-art'}|rock-field-v3|${PAINTERLY.appearanceKey}${terrainShadowKey(terrainShadow)}${terrainShadow ? '|dfg-uniform-v1' : ''}${SEA_STATE_ACTIVE && LOOK_GRADE_COMPILED ? '|look-grade-water-v7' : ''}${stableSamples ? '|material-grad' : ''}${cinemaOn() ? '|fine-first' : ''}`;
  if (wild) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + '|wild-ground-v1';
  }
  if (city) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + WILD_CITY_KEY;
  }
  if (land) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + LAND_KEY + (nature ? NATURE_GROUND_KEY : '');
  }
  if (CITY_NIGHT_ON) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + CITY_NIGHT_KEY;
  }
  if (CITY_CONTINUITY_ON) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + '|ghsl-city-mass-v2';
  }
  if (BAY_WATER_KEY) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + BAY_WATER_KEY;
  }
  if (detailed) {
    const terrainKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => terrainKey() + '|world-detail-v1';
  }
  addGradeMask(material);
  applyPainterlySurface(material,'terrain');
  applyScenicMaterial(material, 'land');
  if (land) {
    // The pass never turns these off: nobody pays for the branches of a look that cannot come back. A loop keeps a live bound, or it is written out.
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      // Every tile of a kind brings the same text, and three throws it away: its program is there. So the looking through it, two milliseconds, happens once.
      const done = landTexts[(own ? 2 : 0) + (city ? 1 : 0)], before = shader.fragmentShader, known = done.get(before);
      if (known) { shader.fragmentShader = known; return; }
      let t = before.replaceAll('int(uWildTerrain)', 'int(uEarthOn)');
      for (const name of ['uWildTerrain', 'uCinemaArt', 'uPainterly', 'uWorldArt', 'uCohesiveWorld']) t = t.replace(`uniform float ${name};`, `const float ${name} = 1.;`);
      // Asked three and two times over: once is enough. The canvas has the sharper photograph (photo-pages.js), so the tile's own is not sharpened, and its close relief (ground-materials.js) is not grained once more: that grain lay over painted streets as a lattice.
      if (own) t = t.replace('uniform float uR25Sharp;', 'const float uR25Sharp = 0.;').replace('uniform float uNearGroundK;', 'const float uNearGroundK = 0.;').replace('uniform float uDaylightDepth;', 'const float uDaylightDepth = 0.;').replace('uniform float uMicroStrength;', 'const float uMicroStrength = 0.;').replaceAll('wcMass(vEarthFlat)', 'natMass').replaceAll(/r25ReliefN\(\s*normalize\(\s*vHillNW\s*\)\s*\)/g, 'natFace')
        .replace('void main() {', `float natMass = 0.; vec3 natFace = vec3(0., 1., 0.);\nvoid main() {\n${t.includes('vec3 r25ReliefN(') ? 'natFace = r25ReliefN(normalize(vHillNW));' : ''}${city ? 'natMass = uWildCity > 0. ? wcMass(vEarthFlat) : 0.;' : ''}`);
      if (own) t = natureMountains(t);
      done.set(before, t);
      shader.fragmentShader = t;
    };
  }
  material.needsUpdate = true;
}
