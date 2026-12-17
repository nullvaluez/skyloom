import { SCENIC_LIGHT_ON } from './scenic-flags.js';

const surfaces = {
  city: `
// Skylight and reflected light are evaluated on the surface in linear space.
// Keep the sun and the real cascade shadows. A high pane sees more sky than
// a shop front at the bottom of a street canyon.
if (uCinema > .5) {
  float day = uWorldLight.x * (1. - uArchitectureNight);
  float warm = uWorldLight.z;
  float id = fract(seed * .618034);
  float glassWall = SCENIC_CURTAIN;
  float window = clamp(paneMask, 0., 1.) * isWall;
  float tower = max(glassWall, float(family == 3. || family == 4.));
  float exposure = smoothstep(-1., 9., vFacadeMetres.y);
  float upper = smoothstep(6., 85., vFacadeMetres.y);
  float level = mix(.28, .68 + .32 * upper, exposure);
  float floorWidth = max(width.y, .0001);
  float course = archCoverage((cell.y + .08) / 4., .036, floorWidth / 4.);
  float pier = archCoverage((cell.x + seed) / 5., .048, width.x / 5.);
  float curtain = isWall * glassWall * (1. - .72 * pier) * (1. - .40 * course);
  if (day > .001) {
    vec3 N = normalize(nonPerturbedNormal * mat3(viewMatrix));
    vec3 V = normalize(vViewPosition * mat3(viewMatrix));
    vec3 R = reflect(-V, N);
    float up = clamp(N.y, 0., 1.);
    float facing = max(0., dot(N, uWorldKey));
    // Whole bays return different sectors of sky. Low floors also reflect
    // the darker surroundings. Filter the broad panes as the eye recedes.
    float azimuth = dot(R.xz,vec2(.76,-.58));
    float groupSize = 4. + mod(seed,5.);
    float occupiedSky = archCoverage((cell.x+2.*azimuth)/groupSize,.67,width.x/groupSize);
    float skyline = smoothstep(-.30,.33,R.y+.34*upper-.19*occupiedSky);
    float silver = max(0., dot(R, uWorldKey));
    silver = silver * silver; silver *= silver; silver *= silver;
    float fresnel = 1. - abs(dot(N, V));
    vec3 sky = mix(vec3(.20,.31,.43), vec3(.58,.69,.76), 1. - abs(R.y));
    sky = mix(sky, vec3(.90,.50,.29), warm * (.28 + .62 * silver));
    sky = mix(sky, vec3(.42,.47,.54), uWorldLight.w * .85);
    vec3 cladding = max(diffuseColor.rgb, vec3(.025));
    vec3 bounce = cladding * mix(vec3(.25,.31,.42), vec3(.39,.26,.18), .38 + .5 * warm);
    bounce *= (.36 + .64 * (1. - facing)) * (1. - .72 * window);
    bounce *= mix(.20, level, isWall);
    // Stone piers, recessed apartment floors and pale industrial parapets.
    float industry = float(family == 5. || family == 7.);
    float home = float(family == 0. || family == 6.);
    float frame = min(1., pier + course) * isWall * (1. - minify);
    float panes = max(window * .44, curtain);
    float skyView = mix(.10, .78, skyline) * level;
    float finish = fract(seed*.421 + .25);
    vec3 coating = mix(vec3(.53,.75,.85),vec3(.79,.94,.88),smoothstep(.05,.50,finish));
    coating = mix(coating,vec3(1.12,.93,.72),smoothstep(.62,.95,finish));
    vec3 reflection = sky * skyView * (.16 + .56 * fresnel * fresnel + .38 * id);
    reflection += vec3(.62,.51,.34) * silver * (.18+.82*warm) * (1. - uWorldLight.w);
    reflection *= coating * mix(1.17,.72,occupiedSky*(1.-minify));
    vec3 wall = bounce + reflection * panes;
    wall += vec3(.121,.112,.098) * frame * level * (.52 + .48 * facing);
    wall += vec3(.064,.053,.041) * industry * (1. - isWall) * up;
    float base = (1. - exposure) * isWall;
    float shade = (.44 * base + frame * .13) * day;
    outgoingLight = outgoingLight * (1. - shade) + day * wall;
    // Broad roof planes retain their mapped hue and seams. Sun-facing
    // standing seams read at the scale of bays rather than individual ribs.
    float roof = (1. - isWall) * up;
    float roofTone = mix(.56,1.13,id) + .15*industry - .07*home;
    outgoingLight *= 1. + (roofTone - 1.) * day * roof;
  }
  if (uArchitectureNight > .001) {
    // Suites share a floor, service floors stay dark. Integrate the bands at
    // pixel scale and retire the pattern to its area mean in distant blocks.
    float storey = archCoverage(cell.y + .5, .58, width.y);
    float bank = archCoverage((cell.y + seed) / (5. + floor(id*6.)), .52, width.y / (5. + floor(id*6.)));
    float bays = archCoverage((cell.x + seed) / 6., .71, width.x / 6.);
    float rooms = window * (.45 + .55*storey) * (.13 + .87*bank) * (.24 + .76*bays);
    float office = step(.28,id) * tower;
    vec3 light = mix(vec3(1.,.53,.18),vec3(.42,.75,1.),step(.66,fract(seed*.357))*office);
    float glowFloor = archCoverage((cell.y + seed) / 13., .15, width.y/13.);
    float gain = mix(.045, .24, office) * (.46 + .82*id) * (.55 + 1.15*glowFloor);
    gain *= .48 + .52 * archCoverage((cell.x + seed)/3.,.57,width.x/3.);
    outgoingLight += light * rooms * gain * darkBuilding * uArchitectureNight * uArchitectureLighting;
  }
}
`,
  land: `
// Surface-specific response. Reuse the terrain masks, normal, photo and
// current light, with no additional texture or screen-space lookup.
if (uCinema > .5 && uEarthOn > .5) {
  float day = uEarthLight.x;
  vec3 N = normalize(nonPerturbedNormal * mat3(viewMatrix));
  float steep = smoothstep(.12, .74, 1. - abs(N.y));
  float slope = dot(N,uEarthSun);
  float rock = max(earthNatural.x, steep * (1. - earthWood));
  float veg = earthWood * (1. - steep);
  vec3 macro = max(earthWaterImagery, vec3(.0));
  float y = dot(macro,vec3(.2126,.7152,.0722));
  float grass = smoothstep(.005,.06,macro.g - max(macro.r*.86,macro.b)) * (1. - rock);
  vec3 shade = mix(vec3(1.),vec3(.91,.88,.84),max(veg,grass*.66));
  shade = mix(shade,vec3(.57,.65,.75),earthBuilt * (1. - smoothstep(.11,.34,y)));
  vec3 land = outgoingLight * shade;
  // Recover cool reflected light under cliffs, retaining the mapped strata.
  float bounce = (1. - smoothstep(-.22,.42,slope)) * (.22 + steep*.78);
  land += vec3(.080,.106,.138) * bounce * (.24 + .76 * rock);
  if (rock > .005) {
    land += vec3(.092,.081,.065) * rock * max(0.,slope);
  }
  float coast = 4.*earthWater*(1.-earthWater);
  vec3 shallow = mix(vec3(.011,.086,.091),vec3(.075,.24,.25),clamp(y*4.,0.,1.));
  land = mix(land,outgoingLight,earthWater);
  float coastal = smoothstep(.025,.25,y) * (1. - smoothstep(10.,50.,abs(vEarthHeight)));
  land += coast * shallow * .66;
  land += (vec3(.004,.062,.048)*coastal+vec3(.001,.010,.003)) * earthWater;
  outgoingLight = mix(outgoingLight, land, day);
}
`,
  tree: `
// Sky transmission along a leaf card varies from the trunk to the crown.
#ifdef USE_MAP
float crown = 1. - smoothstep(.04,.42,mod(vMapUv.y,.5));
float sunlit = clamp(dot(reflectedLight.directDiffuse,vec3(1.7)),0.,1.);
outgoingLight *= mix(vec3(.72,.78,.84),vec3(1.24,1.29,1.07),crown);
outgoingLight += diffuseColor.rgb * vec3(.26,.39,.17) * crown * sunlit;
#endif
`,
};

export function applyScenicMaterial(material, kind) {
  if (!SCENIC_LIGHT_ON) return;
  const source = surfaces[kind];
  const compile = material.onBeforeCompile, cacheKey = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    const marker = '#include <opaque_fragment>';
    const text = shader.fragmentShader;
    if (!text.includes(marker)) throw Error('Missing scenic material anchor ' + kind);
    const code = kind === 'city'
      ? source.replace('SCENIC_CURTAIN', text.includes('float cityCurtain=') ? 'cityCurtain' : 'isGlass')
      : source;
    shader.fragmentShader = text.replace(marker, code + '\n' + marker);
  };
  material.customProgramCacheKey = () => cacheKey + '|scenic-light-v1-' + kind;
}
